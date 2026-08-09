from django.utils import timezone

from api.models import Mold, PourSeries, Project, ProjectSettings, StructuralMember
from api.roles import CLIENT, TECHNICIAN
from api.tests.test_access import project_data
from api.tests.test_roles import AuthBase


class StructuralMemberApiTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.tech = self.make_user('sm_tech', role=TECHNICIAN, lab=self.lab)
        self.project = Project.objects.create(owner=self.lab, **project_data(self.lab))
        self.member = StructuralMember.objects.create(
            project=self.project, name='Column A', member_type='column',
        )
        pour = PourSeries.objects.create(
            structural_member=self.member, name='Truck-1', pour_date=timezone.now(),
        )
        Mold.objects.create(
            pour_series=pour, age_in_days=7, sample_identifier='col-7R',
            deadline=timezone.now(),
        )

        self.other_lab, _ = self.make_lab(name='آزمایشگاه رقیب')
        other_project = Project.objects.create(
            owner=self.other_lab, **project_data(self.other_lab, file_number='F-600'),
        )
        StructuralMember.objects.create(project=other_project, name='Foreign Wall')

    def test_list_is_scoped_and_annotated(self):
        self.client.force_authenticate(self.tech)
        response = self.client.get('/api/structural-members/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['count'], 1)

        item = response.data['results'][0]
        self.assertEqual(item['name'], 'Column A')
        self.assertEqual(item['project_name'], self.project.project_name)
        self.assertEqual(item['pour_count'], 1)
        self.assertEqual(item['mold_count'], 1)

    def test_retrieve_computes_counts_without_annotation(self):
        self.client.force_authenticate(self.tech)
        response = self.client.get(f'/api/structural-members/{self.member.id}/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['pour_count'], 1)
        self.assertEqual(response.data['mold_count'], 1)

    def test_search_filter(self):
        self.client.force_authenticate(self.tech)
        self.assertEqual(
            self.client.get('/api/structural-members/', {'search': 'Column'}).data['count'], 1,
        )
        self.assertEqual(
            self.client.get('/api/structural-members/', {'search': 'Foreign'}).data['count'], 0,
        )

    def test_create_member(self):
        self.client.force_authenticate(self.tech)
        response = self.client.post('/api/structural-members/', {
            'project': self.project.id, 'name': 'Beam B', 'member_type': 'beam',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(
            StructuralMember.objects.filter(project=self.project, name='Beam B').exists(),
        )

    def test_create_in_foreign_project_is_rejected(self):
        foreign_project = Project.objects.get(owner=self.other_lab)
        self.client.force_authenticate(self.tech)
        response = self.client.post('/api/structural-members/', {
            'project': foreign_project.id, 'name': 'Sneaky', 'member_type': 'wall',
        }, format='json')
        self.assertEqual(response.status_code, 400)

    def test_client_role_cannot_write(self):
        outsider = self.make_user('sm_client', role=CLIENT)
        self.client.force_authenticate(outsider)
        response = self.client.post('/api/structural-members/', {
            'project': self.project.id, 'name': 'Nope',
        }, format='json')
        self.assertEqual(response.status_code, 403)


class PourSeriesApiTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.tech = self.make_user('ps_tech', role=TECHNICIAN, lab=self.lab)
        self.project = Project.objects.create(owner=self.lab, **project_data(self.lab))
        ProjectSettings.objects.create(
            project=self.project, default_mold_ages=[7, 28], default_mold_count=1,
        )
        self.member = StructuralMember.objects.create(project=self.project, name='Slab')

    def test_create_pour_generates_molds_from_settings(self):
        self.client.force_authenticate(self.tech)
        response = self.client.post('/api/pour-series/', {
            'structural_member': self.member.id, 'name': 'Truck-1',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)

        pour = PourSeries.objects.get(id=response.data['id'])
        self.assertEqual(
            sorted(pour.molds.values_list('age_in_days', flat=True)), [7, 28],
        )

    def test_create_pour_with_explicit_ages(self):
        self.client.force_authenticate(self.tech)
        response = self.client.post('/api/pour-series/', {
            'structural_member': self.member.id, 'name': 'Truck-2',
            'mold_ages': [3], 'mold_count': 2,
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(PourSeries.objects.get(id=response.data['id']).molds.count(), 2)

    def test_structural_member_is_required(self):
        self.client.force_authenticate(self.tech)
        response = self.client.post('/api/pour-series/', {'name': 'Truck-3'}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_read_serializer_embeds_molds(self):
        self.client.force_authenticate(self.tech)
        self.client.post('/api/pour-series/', {
            'structural_member': self.member.id, 'name': 'Truck-4', 'mold_ages': [7],
        }, format='json')

        response = self.client.get('/api/pour-series/')
        self.assertEqual(response.status_code, 200)
        item = response.data['results'][0]
        self.assertEqual(item['member_name'], self.member.name)
        self.assertEqual(item['project_name'], self.project.project_name)
        self.assertEqual(len(item['molds']), 1)
        self.assertFalse(item['molds'][0]['is_done'])
