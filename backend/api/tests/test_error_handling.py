from datetime import timedelta

from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework.test import APIRequestFactory, APITestCase

from api.exceptions import custom_exception_handler
from api.models import Mold, PourSeries, Project, StructuralMember
from api.roles import LAB_MANAGER, TECHNICIAN
from api.services.project_service import ProjectService
from api.tests.test_access import project_data
from api.tests.test_roles import AuthBase


class ExceptionHandlerTests(APITestCase):
    """خطاهای جنگو باید به پاسخ ۴۰۰ استاندارد تبدیل شوند، نه ۵۰۰."""

    def _handle(self, exc):
        request = APIRequestFactory().get('/api/test/')
        return custom_exception_handler(exc, {'view': None, 'request': request})

    def test_django_validation_error_becomes_400(self):
        response = self._handle(DjangoValidationError('مقدار نامعتبر است.'))
        self.assertIsNotNone(response)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['error']['code'], 'invalid')

    def test_django_validation_error_with_message_dict(self):
        response = self._handle(DjangoValidationError({'name': ['الزامی است.']}))
        self.assertEqual(response.status_code, 400)
        self.assertIn('name', response.data['error']['message'])

    def test_unhandled_exception_is_logged_and_reraised_to_django(self):
        with self.assertLogs('api.exceptions', level='ERROR') as logs:
            response = self._handle(RuntimeError('boom'))
        self.assertIsNone(response)
        self.assertIn('Unhandled exception', logs.output[0])


class ActivityLogFailureTests(AuthBase):

    def test_log_activity_failure_is_logged(self):
        from unittest import mock
        from api.audit import log_activity

        user = self.make_user('logger_user')
        with mock.patch('api.audit.ActivityLog.objects.create', side_effect=RuntimeError('db down')):
            with self.assertLogs('api.audit', level='ERROR') as logs:
                log_activity('login', user, new={'username': user.username})
        self.assertIn('Failed to write activity log', logs.output[0])


class ApiErrorPropagationTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.tech = self.make_user('tech_err', role=TECHNICIAN, lab=self.lab)
        self.project = Project.objects.create(owner=self.lab, **project_data(self.lab))
        member = StructuralMember.objects.create(
            project=self.project, name='ستون A', member_type='column',
        )
        pour = PourSeries.objects.create(
            structural_member=member, name='Truck-1', pour_date=timezone.now(),
        )
        self.mold = Mold.objects.create(
            pour_series=pour, age_in_days=7, sample_identifier='M-1',
            deadline=timezone.now() + timedelta(days=7),
        )

    def test_calendar_invalid_date_returns_error_envelope(self):
        self.client.force_authenticate(self.manager)
        response = self.client.get('/api/calendar/schedule/?from=not-a-date')
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.data)
        self.assertIn('from', response.data['error']['message'])

    def test_mold_bulk_update_rejects_invalid_status(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post('/api/molds/bulk_update/', {
            'ids': [self.mold.id], 'status': 'bogus',
        }, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        self.mold.refresh_from_db()
        self.assertEqual(self.mold.status, 'pending')

    def test_mold_bulk_update_rejects_inaccessible_ids(self):
        other_lab, other_manager = self.make_lab(name='آزمایشگاه دیگر')
        self.client.force_authenticate(other_manager)
        response = self.client.post('/api/molds/bulk_update/', {
            'ids': [self.mold.id], 'status': 'completed',
        }, format='json')
        self.assertEqual(response.status_code, 400, response.data)
        self.mold.refresh_from_db()
        self.assertEqual(self.mold.status, 'pending')

    def test_project_member_delete_unknown_id_returns_404(self):
        self.client.force_authenticate(self.manager)
        response = self.client.delete(f'/api/projects/{self.project.id}/members/999999/')
        self.assertEqual(response.status_code, 404)


class SyncMembersTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.project = Project.objects.create(owner=self.lab, **project_data(self.lab))

    def test_unknown_user_raises_validation_error(self):
        from rest_framework.exceptions import ValidationError

        with self.assertRaises(ValidationError):
            ProjectService.sync_members(self.project, [{'user': 999999, 'role': 'operator'}])
        self.assertEqual(self.project.members.count(), 0)

    def test_missing_role_raises_validation_error(self):
        from rest_framework.exceptions import ValidationError

        user = self.make_user('member_user', role=LAB_MANAGER)
        with self.assertRaises(ValidationError):
            ProjectService.sync_members(self.project, [{'user': user.id}])
        self.assertEqual(self.project.members.count(), 0)
