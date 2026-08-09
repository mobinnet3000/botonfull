from datetime import timedelta

from django.utils import timezone

from api.models import LabProfile, Mold, PourSeries, Project, StructuralMember
from api.roles import ADMIN, CLIENT, TECHNICIAN
from api.tests.test_access import project_data
from api.tests.test_roles import AuthBase


class MoldViewSetTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.tech = self.make_user('mold_tech', role=TECHNICIAN, lab=self.lab)
        self.now = timezone.now()
        self.project = Project.objects.create(owner=self.lab, **project_data(self.lab))
        self.member = StructuralMember.objects.create(project=self.project, name='Column A')
        self.pour = PourSeries.objects.create(
            structural_member=self.member, name='Truck-1', pour_date=self.now,
        )
        self.overdue = self._mold('m-overdue', days=-3)
        self.due_today = self._mold('m-today', days=0)
        self.due_tomorrow = self._mold('m-tomorrow', days=1)
        self.upcoming = self._mold('m-upcoming', days=10)
        self.completed = self._mold('m-done', days=2, status='completed', breaking_load=300.0)
        self.rejected = self._mold('m-rejected', days=2, status='rejected', breaking_load=50.0)

    def _mold(self, identifier, days, **extra):
        defaults = {
            'pour_series': self.pour,
            'age_in_days': 7,
            'sample_identifier': identifier,
            'deadline': self.now + timedelta(days=days),
        }
        defaults.update(extra)
        return Mold.objects.create(**defaults)

    def test_register_result_marks_completed_and_stamps_time(self):
        self.client.force_authenticate(self.tech)
        response = self.client.post(
            f'/api/molds/{self.overdue.id}/register_result/',
            {'breaking_load': 355.5, 'mass': 8.2}, format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.overdue.refresh_from_db()
        self.assertEqual(self.overdue.status, 'completed')
        self.assertEqual(self.overdue.breaking_load, 355.5)
        self.assertIsNotNone(self.overdue.completed_at)

    def test_register_result_respects_explicit_rejected_status(self):
        self.client.force_authenticate(self.tech)
        response = self.client.patch(
            f'/api/molds/{self.due_today.id}/register_result/',
            {'status': 'rejected', 'breaking_load': 10}, format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.due_today.refresh_from_db()
        self.assertEqual(self.due_today.status, 'rejected')
        self.assertIsNotNone(self.due_today.completed_at)

    def test_register_result_without_load_keeps_status(self):
        self.client.force_authenticate(self.tech)
        response = self.client.post(
            f'/api/molds/{self.due_today.id}/register_result/',
            {'test_notes': 'در انتظار آزمون'}, format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.due_today.refresh_from_db()
        self.assertEqual(self.due_today.status, 'pending')
        self.assertIsNone(self.due_today.completed_at)

    def test_bulk_update_requires_ids_and_fields(self):
        self.client.force_authenticate(self.tech)

        response = self.client.post('/api/molds/bulk_update/', {}, format='json')
        self.assertEqual(response.status_code, 400)

        response = self.client.post(
            '/api/molds/bulk_update/', {'ids': [self.overdue.id], 'status': ''}, format='json',
        )
        self.assertEqual(response.status_code, 400)

    def test_bulk_update_sets_status_and_completion(self):
        self.client.force_authenticate(self.tech)
        response = self.client.post('/api/molds/bulk_update/', {
            'ids': [self.overdue.id, self.upcoming.id], 'status': 'completed',
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['updated'], 2)

        self.overdue.refresh_from_db()
        self.assertEqual(self.overdue.status, 'completed')
        self.assertIsNotNone(self.overdue.completed_at)

    def test_bulk_update_ignores_molds_outside_scope(self):
        other_lab, _ = self.make_lab(name='آزمایشگاه غیر')
        other_project = Project.objects.create(
            owner=other_lab, **project_data(other_lab, file_number='F-800'),
        )
        other_member = StructuralMember.objects.create(project=other_project, name='Wall')
        other_pour = PourSeries.objects.create(
            structural_member=other_member, name='Truck-Z', pour_date=self.now,
        )
        foreign = Mold.objects.create(
            pour_series=other_pour, age_in_days=7, sample_identifier='foreign-7R',
            deadline=self.now,
        )

        self.client.force_authenticate(self.tech)
        response = self.client.post('/api/molds/bulk_update/', {
            'ids': [self.overdue.id, foreign.id], 'priority': 'high',
        }, format='json')
        self.assertEqual(response.data['updated'], 1)
        foreign.refresh_from_db()
        self.assertEqual(foreign.priority, 'medium')

    def test_assign_technician(self):
        self.client.force_authenticate(self.tech)

        response = self.client.post('/api/molds/assign/', {'ids': [self.overdue.id]}, format='json')
        self.assertEqual(response.status_code, 400)

        response = self.client.post('/api/molds/assign/', {
            'ids': [self.overdue.id, self.upcoming.id], 'technician': self.tech.id,
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['updated'], 2)
        self.overdue.refresh_from_db()
        self.assertEqual(self.overdue.technician_id, self.tech.id)

    def test_groups_buckets(self):
        self.client.force_authenticate(self.tech)
        response = self.client.get('/api/molds/groups/')
        self.assertEqual(response.status_code, 200, response.data)

        counts = {key: bucket['count'] for key, bucket in response.data.items()}
        self.assertEqual(counts['overdue'], 1)
        self.assertEqual(counts['due_today'], 1)
        self.assertEqual(counts['due_tomorrow'], 1)
        self.assertEqual(counts['upcoming'], 1)
        self.assertEqual(counts['completed'], 1)
        self.assertEqual(counts['failed'], 1)

        self.assertEqual(
            [m['sample_identifier'] for m in response.data['overdue']['items']], ['m-overdue'],
        )

    def test_groups_respects_filters(self):
        self.client.force_authenticate(self.tech)
        response = self.client.get('/api/molds/groups/', {'pour': self.pour.id + 999})
        self.assertTrue(all(bucket['count'] == 0 for bucket in response.data.values()))

    def test_list_serializer_exposes_derived_fields(self):
        self.client.force_authenticate(self.tech)
        response = self.client.get('/api/molds/', {'search': 'm-overdue'})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['count'], 1)

        item = response.data['results'][0]
        self.assertTrue(item['is_overdue'])
        self.assertFalse(item['is_done'])
        self.assertEqual(item['project_name'], self.project.project_name)
        self.assertEqual(item['member_name'], self.member.name)
        self.assertEqual(item['pour_name'], self.pour.name)
        self.assertLess(item['remaining_days'], 0)

    def test_client_role_cannot_write_molds(self):
        outsider = self.make_user('mold_client', role=CLIENT)
        self.client.force_authenticate(outsider)
        response = self.client.post('/api/molds/assign/', {
            'ids': [self.overdue.id], 'technician': self.tech.id,
        }, format='json')
        self.assertEqual(response.status_code, 403)


class LabProfileApiTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.tech = self.make_user('lp_tech', role=TECHNICIAN, lab=self.lab)
        self.admin = self.make_user('lp_admin', role=ADMIN)
        self.other_lab, self.other_manager = self.make_lab(name='آزمایشگاه دوم')

    def test_admin_sees_all_profiles(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get('/api/profiles/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], LabProfile.objects.count())

    def test_lab_members_see_only_their_lab(self):
        for user in (self.manager, self.tech):
            with self.subTest(user=user.username):
                self.client.force_authenticate(user)
                response = self.client.get('/api/profiles/')
                self.assertEqual(response.status_code, 200)
                self.assertEqual(
                    [item['id'] for item in response.data['results']], [self.lab.id],
                )

    def test_other_roles_are_forbidden(self):
        outsider = self.make_user('lp_client', role=CLIENT)
        self.client.force_authenticate(outsider)
        self.assertEqual(self.client.get('/api/profiles/').status_code, 403)

    def test_only_admin_can_create(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post('/api/profiles/', {
            'lab_name': 'جدید', 'lab_mobile_number': '0912',
            'lab_address': 'آدرس', 'province': 'تهران', 'city': 'تهران',
        }, format='json')
        self.assertEqual(response.status_code, 403)

    def test_lab_manager_updates_own_profile_only(self):
        self.client.force_authenticate(self.manager)
        response = self.client.patch(
            f'/api/profiles/{self.lab.id}/',
            {'lab_phone_number': '02112345678', 'first_name': 'علی'}, format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.lab.refresh_from_db()
        self.manager.refresh_from_db()
        self.assertEqual(self.lab.lab_phone_number, '02112345678')
        self.assertEqual(self.manager.first_name, 'علی')

        response = self.client.patch(
            f'/api/profiles/{self.other_lab.id}/', {'lab_phone_number': '021'}, format='json',
        )
        self.assertEqual(response.status_code, 404)

    def test_technician_cannot_update_lab_profile(self):
        self.client.force_authenticate(self.tech)
        response = self.client.patch(
            f'/api/profiles/{self.lab.id}/', {'lab_phone_number': '021'}, format='json',
        )
        self.assertEqual(response.status_code, 403)

    def test_lab_code_is_generated(self):
        self.assertTrue(self.lab.lab_code)
        self.assertNotEqual(self.lab.lab_code, self.other_lab.lab_code)
