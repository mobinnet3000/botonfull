from datetime import timedelta

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APITestCase

from api.models import (
    Equipment, Mold, Notification, PourSeries, Project, ProjectMember,
    ProjectSettings, StructuralMember,
)
from api.roles import ADMIN, LAB_MANAGER, TECHNICIAN
from api.services.equipment_service import EquipmentService
from api.services.mold_service import MoldService
from api.services.pourseries_service import PourSeriesService
from api.services.project_service import DEFAULT_MOLD_AGES, ProjectService
from api.tests.test_access import project_data
from api.tests.test_roles import AuthBase


class ProjectServiceTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()

    def test_create_project_bootstraps_member_settings_and_samples(self):
        data = project_data(self.lab)
        data['floor_count'] = 3
        project = ProjectService.create_project(data, owner=self.lab, created_by=self.manager)

        self.assertEqual(project.owner_id, self.lab.id)
        self.assertEqual(project.created_by_id, self.manager.id)

        member = StructuralMember.objects.get(project=project)
        self.assertEqual(member.name, 'General')
        self.assertEqual(member.member_type, 'other')

        settings = ProjectSettings.objects.get(project=project)
        self.assertEqual(settings.default_mold_ages, DEFAULT_MOLD_AGES)
        self.assertEqual(settings.default_mold_count, 1)

        self.assertEqual(project.samples.count(), 3)

    def test_sync_members_creates_updates_and_prunes(self):
        project = Project.objects.create(owner=self.lab, **project_data(self.lab))
        first = self.make_user('member1')
        second = self.make_user('member2')

        ProjectService.sync_members(
            project,
            [{'user': first.id, 'role': 'operator'}, {'user': second.id, 'role': 'client'}],
            actor=self.manager,
        )
        self.assertEqual(ProjectMember.objects.filter(project=project).count(), 2)
        self.assertEqual(
            ProjectMember.objects.get(project=project, user=first).assigned_by_id,
            self.manager.id,
        )

        ProjectService.sync_members(project, [{'user': first.id, 'role': 'supervisor'}])
        remaining = ProjectMember.objects.filter(project=project)
        self.assertEqual(remaining.count(), 1)
        self.assertEqual(remaining.first().role, 'supervisor')

    def test_sync_members_ignores_incomplete_and_unknown_users(self):
        project = Project.objects.create(owner=self.lab, **project_data(self.lab))
        known = self.make_user('member3')
        ProjectMember.objects.create(project=project, user=known, role='client')

        missing_id = User.objects.order_by('-id').first().id + 100
        ProjectService.sync_members(project, [
            {'user': None, 'role': 'operator'},
            {'user': known.id, 'role': None},
            {'user': missing_id, 'role': 'operator'},
        ])

        # هیچ به‌روزرسانی معتبری نبوده، بنابراین عضو موجود حذف نمی‌شود
        self.assertEqual(ProjectMember.objects.filter(project=project).count(), 1)

    def test_update_settings_creates_then_updates(self):
        project = Project.objects.create(owner=self.lab, **project_data(self.lab))

        settings = ProjectService.update_settings(project, {'default_mold_count': 4})
        self.assertEqual(settings.default_mold_count, 4)

        again = ProjectService.update_settings(project, {'pour_name_prefix': 'Mixer'})
        self.assertEqual(again.id, settings.id)
        self.assertEqual(again.pour_name_prefix, 'Mixer')
        self.assertEqual(again.default_mold_count, 4)


class PourSeriesServiceTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.project = Project.objects.create(owner=self.lab, **project_data(self.lab))
        self.member = StructuralMember.objects.create(
            project=self.project, name='Column A', member_type='column',
        )

    def _pour_payload(self, **extra):
        data = {
            'structural_member': self.member,
            'name': 'Truck-1',
            'pour_date': timezone.now(),
        }
        data.update(extra)
        return data

    def test_requires_structural_member(self):
        with self.assertRaises(ValidationError):
            PourSeriesService.create_pour_with_molds(
                self._pour_payload(structural_member=None),
            )

    def test_uses_project_settings_defaults(self):
        ProjectSettings.objects.create(
            project=self.project, default_mold_ages=[7, 28], default_mold_count=2,
        )
        pour = PourSeriesService.create_pour_with_molds(self._pour_payload())

        molds = pour.molds.order_by('age_in_days')
        self.assertEqual(molds.count(), 4)
        self.assertEqual(sorted({m.age_in_days for m in molds}), [7, 28])
        self.assertEqual(
            molds.filter(age_in_days=7).first().deadline,
            pour.pour_date + timedelta(days=7),
        )

    def test_explicit_ages_override_settings_and_are_deduplicated(self):
        ProjectSettings.objects.create(
            project=self.project, default_mold_ages=[7, 28], default_mold_count=5,
        )
        pour = PourSeriesService.create_pour_with_molds(
            self._pour_payload(mold_ages=[14, 14, 0, -3, 3], mold_count=1),
        )
        self.assertEqual(
            sorted(pour.molds.values_list('age_in_days', flat=True)), [3, 14],
        )

    def test_pour_date_defaults_to_now(self):
        before = timezone.now()
        pour = PourSeriesService.create_pour_with_molds(
            self._pour_payload(pour_date=None, mold_ages=[7]),
        )
        self.assertGreaterEqual(pour.pour_date, before)

    def test_without_ages_no_molds_are_created(self):
        pour = PourSeriesService.create_pour_with_molds(self._pour_payload())
        self.assertEqual(pour.molds.count(), 0)

    def test_mold_defaults_and_identifier(self):
        pour = PourSeriesService.create_pour_with_molds(
            self._pour_payload(mold_ages=[7], mold_count=1),
        )
        mold = pour.molds.get()
        self.assertEqual(mold.status, 'pending')
        self.assertEqual(mold.priority, 'medium')
        self.assertEqual(mold.mass, 0.0)
        self.assertEqual(mold.breaking_load, 0.0)
        self.assertEqual(mold.sample_identifier, 'column-a-truck-1-7R')

    def test_non_positive_count_falls_back_to_one(self):
        pour = PourSeries.objects.create(
            structural_member=self.member, name='Truck-2', pour_date=timezone.now(),
        )
        molds = PourSeriesService._bulk_create_molds(pour, [7], 0, None)
        self.assertEqual(len(molds), 1)

    def test_custom_age_labels_do_not_break_creation(self):
        settings = ProjectSettings.objects.create(
            project=self.project, custom_age_labels={'7': 'یک هفته'},
        )
        self.assertEqual(settings.get_age_label(7), 'یک هفته')
        self.assertEqual(settings.get_age_label(28), '28 روزه')


class MoldServiceTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        project = Project.objects.create(owner=self.lab, **project_data(self.lab))
        member = StructuralMember.objects.create(project=project, name='Beam')
        pour = PourSeries.objects.create(
            structural_member=member, name='Truck-1', pour_date=timezone.now(),
        )
        self.mold = Mold.objects.create(
            pour_series=pour, age_in_days=7, sample_identifier='beam-7R',
            deadline=timezone.now() + timedelta(days=7),
        )

    def test_update_mold_applies_only_provided_fields(self):
        completed_at = timezone.now()
        updated = MoldService.update_mold(self.mold, {'mass': 8.1, 'completed_at': completed_at})
        updated.refresh_from_db()
        self.assertEqual(updated.mass, 8.1)
        self.assertEqual(updated.breaking_load, 0.0)
        self.assertEqual(updated.completed_at, completed_at)

        MoldService.update_mold(self.mold, {'breaking_load': 320.0})
        self.mold.refresh_from_db()
        self.assertEqual(self.mold.mass, 8.1)
        self.assertEqual(self.mold.breaking_load, 320.0)

    def test_is_done_property(self):
        self.assertFalse(self.mold.is_done)
        MoldService.update_mold(self.mold, {'breaking_load': 10.0})
        self.assertTrue(self.mold.is_done)


class EquipmentServiceTests(AuthBase):

    def test_validate_usable(self):
        from rest_framework.exceptions import ValidationError as DrfValidationError

        EquipmentService.validate_usable(None)

        active = Equipment.objects.create(code='EQ-OK', name='جک بتن', status='active')
        EquipmentService.validate_usable(active)

        inactive = Equipment.objects.create(code='EQ-OFF', name='جک خراب', status='maintenance')
        with self.assertRaises(DrfValidationError):
            EquipmentService.validate_usable(inactive)

        expired = Equipment.objects.create(
            code='EQ-EXP', name='جک منقضی', status='active',
            next_calibration_date=timezone.now().date() - timedelta(days=1),
        )
        with self.assertRaises(DrfValidationError):
            EquipmentService.validate_usable(expired)

    def test_notify_calibration_due_targets_managers_only(self):
        admin = self.make_user('cal_admin', role=ADMIN)
        manager = self.make_user('cal_manager', role=LAB_MANAGER)
        technician = self.make_user('cal_tech', role=TECHNICIAN)

        Equipment.objects.create(
            code='EQ-DUE', name='جک نزدیک', status='active',
            next_calibration_date=timezone.now().date() + timedelta(days=3),
        )
        Equipment.objects.create(
            code='EQ-FAR', name='جک دور', status='active',
            next_calibration_date=timezone.now().date() + timedelta(days=90),
        )

        EquipmentService.notify_calibration_due(within_days=14)

        notifications = Notification.objects.filter(ntype='equipment_calibration')
        self.assertEqual(notifications.count(), 2)
        self.assertEqual(
            set(notifications.values_list('user_id', flat=True)), {admin.id, manager.id},
        )
        self.assertFalse(notifications.filter(user=technician).exists())

    def test_notify_due_events_command(self):
        self.make_user('cmd_admin', role=ADMIN)
        Equipment.objects.create(
            code='EQ-CMD', name='جک دستوری', status='active',
            next_calibration_date=timezone.now().date(),
        )
        call_command('notify_due_events', '--within-days', '5')
        self.assertTrue(Notification.objects.filter(ntype='equipment_calibration').exists())
