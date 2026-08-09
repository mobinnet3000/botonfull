import shutil
import tempfile
from datetime import timedelta
from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone

from api.models import AppFile, Project, ProjectMember, ProjectSettings, Transaction
from api.roles import CLIENT, TECHNICIAN
from api.tests.test_access import project_data
from api.tests.test_roles import AuthBase


class ProjectApiTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.tech = self.make_user('proj_tech', role=TECHNICIAN, lab=self.lab)
        self.project = Project.objects.create(owner=self.lab, **project_data(self.lab))

    def test_create_project_bootstraps_structure(self):
        self.client.force_authenticate(self.manager)
        payload = project_data(self.lab, file_number='F-321', project_name='برج نو')
        payload['floor_count'] = 2
        payload['contract_price'] = '1000000.00'
        response = self.client.post('/api/projects/', payload, format='json')
        self.assertEqual(response.status_code, 201, response.data)

        created = Project.objects.get(id=response.data['id'])
        self.assertEqual(created.owner_id, self.lab.id)
        self.assertEqual(created.structural_members.count(), 1)
        self.assertEqual(created.samples.count(), 2)
        self.assertTrue(ProjectSettings.objects.filter(project=created).exists())

    def test_update_settings_endpoint(self):
        self.client.force_authenticate(self.manager)
        response = self.client.patch(
            f'/api/projects/{self.project.id}/settings/',
            {'default_mold_ages': [7, 28], 'default_mold_count': 3}, format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        settings = ProjectSettings.objects.get(project=self.project)
        self.assertEqual(settings.default_mold_ages, [7, 28])
        self.assertEqual(settings.default_mold_count, 3)

    def test_members_endpoint_add_list_and_delete(self):
        member_user = self.make_user('proj_member')
        self.client.force_authenticate(self.manager)

        response = self.client.post(
            f'/api/projects/{self.project.id}/members/',
            {'user': member_user.id, 'role': 'operator'}, format='json',
        )
        self.assertEqual(response.status_code, 201, response.data)
        member_id = response.data['id']
        self.assertEqual(response.data['username'], 'proj_member')

        response = self.client.get(f'/api/projects/{self.project.id}/members/')
        self.assertEqual([m['id'] for m in response.data], [member_id])

        response = self.client.delete(f'/api/projects/{self.project.id}/members/{member_id}/')
        self.assertEqual(response.status_code, 204)
        self.assertFalse(ProjectMember.objects.filter(id=member_id).exists())

    def test_members_endpoint_requires_manager_role(self):
        member_user = self.make_user('proj_member2')
        ProjectMember.objects.create(project=self.project, user=self.tech, role='operator')
        self.client.force_authenticate(self.tech)
        response = self.client.post(
            f'/api/projects/{self.project.id}/members/',
            {'user': member_user.id, 'role': 'operator'}, format='json',
        )
        self.assertEqual(response.status_code, 403)

    def test_accounting_summary(self):
        now = timezone.now()
        Transaction.objects.create(
            project=self.project, type='income', description='پیش‌پرداخت',
            amount=Decimal('1000.00'), date=now, category='other', is_settled=True,
        )
        Transaction.objects.create(
            project=self.project, type='income', description='مطالبات',
            amount=Decimal('500.00'), date=now, category='other', is_settled=False,
        )
        Transaction.objects.create(
            project=self.project, type='expense', description='هزینه',
            amount=Decimal('200.00'), date=now - timedelta(days=40), category='other',
        )

        self.client.force_authenticate(self.manager)
        response = self.client.get(f'/api/projects/{self.project.id}/accounting/')
        self.assertEqual(response.status_code, 200, response.data)

        summary = response.data['summary']
        self.assertEqual(summary['total_income'], Decimal('1000.00'))
        self.assertEqual(summary['total_expense'], Decimal('200.00'))
        self.assertEqual(summary['receivables'], Decimal('500.00'))
        self.assertEqual(summary['balance'], Decimal('800.00'))
        self.assertEqual(summary['transaction_count'], 3)

        self.assertEqual(len(response.data['running_balance']), 3)
        self.assertEqual(response.data['running_balance'][-1]['balance'], 1300.0)
        self.assertEqual(len(response.data['monthly']), 2)
        self.assertEqual(response.data['categories']['other']['expense'], 200.0)

    def test_client_role_cannot_create_project(self):
        outsider = self.make_user('proj_client', role=CLIENT)
        self.client.force_authenticate(outsider)
        response = self.client.post('/api/projects/', project_data(self.lab, file_number='F-999'), format='json')
        self.assertEqual(response.status_code, 403)


@override_settings(MEDIA_ROOT=tempfile.mkdtemp(prefix='botonfull-test-media-'))
class AppFileApiTests(AuthBase):

    @classmethod
    def tearDownClass(cls):
        from django.conf import settings
        shutil.rmtree(settings.MEDIA_ROOT, ignore_errors=True)
        super().tearDownClass()

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.project = Project.objects.create(owner=self.lab, **project_data(self.lab))
        self.other_lab, _ = self.make_lab(name='آزمایشگاه بیگانه')
        self.other_project = Project.objects.create(
            owner=self.other_lab, **project_data(self.other_lab, file_number='F-700'),
        )

    @staticmethod
    def _error_fields(response):
        return response.data['error']['message']

    @staticmethod
    def _upload(name='doc.pdf'):
        return SimpleUploadedFile(name, b'payload', content_type='application/pdf')

    def test_upload_sets_uploader_and_derived_fields(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post('/api/files/', {
            'content_type': 'project', 'object_id': self.project.id,
            'file': self._upload(), 'original_name': 'doc.pdf',
        }, format='multipart')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['file_type'], 'pdf')
        self.assertTrue(response.data['url'].startswith('http'))

        app_file = AppFile.objects.get(id=response.data['id'])
        self.assertEqual(app_file.uploaded_by_id, self.manager.id)

    def test_upload_rejects_unknown_content_type(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post('/api/files/', {
            'content_type': 'project', 'object_id': self.project.id + 999, 'file': self._upload(),
        }, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('object_id', self._error_fields(response))

    def test_upload_rejects_inaccessible_object(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post('/api/files/', {
            'content_type': 'project', 'object_id': self.other_project.id, 'file': self._upload(),
        }, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('object_id', self._error_fields(response))

    def test_upload_rejects_disallowed_extension(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post('/api/files/', {
            'content_type': 'project', 'object_id': self.project.id,
            'file': SimpleUploadedFile('malware.exe', b'x'),
        }, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('file', self._error_fields(response))

    def test_list_is_limited_to_own_uploads(self):
        other_manager = self.other_lab.user
        AppFile.objects.create(
            content_type='project', object_id=self.other_project.id,
            file=self._upload('other.pdf'), uploaded_by=other_manager,
        )
        AppFile.objects.create(
            content_type='project', object_id=self.project.id,
            file=self._upload('mine.pdf'), uploaded_by=self.manager,
        )

        self.client.force_authenticate(self.manager)
        response = self.client.get('/api/files/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 1)
