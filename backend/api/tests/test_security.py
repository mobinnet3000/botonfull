from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from api.models import Ticket
from api.roles import ADMIN, CLIENT, QUALITY_MANAGER, get_role
from api.services.auth_service import ProfileService
from api.tests.test_roles import AuthBase


class RegistrationSecurityTests(AuthBase):

    def test_privileged_role_not_registrable(self):
        response = self.client.post('/api/register/', {
            'username': 'sneaky', 'password': 'pass12345', 'role': QUALITY_MANAGER,
        }, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(username='sneaky').exists())

    def test_weak_password_rejected(self):
        response = self.client.post('/api/register/', {
            'username': 'weak', 'password': '123', 'role': CLIENT,
        }, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(username='weak').exists())


class AdminUserSecurityTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.admin = User.objects.create_superuser('root', password='pass12345')
        ProfileService.ensure_profile(self.admin, role=ADMIN)

    def test_lab_manager_cannot_create_admin(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post('/api/users/', {
            'username': 'newadmin', 'password': 'pass12345', 'role': ADMIN,
        }, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(username='newadmin').exists())

    def test_lab_manager_cannot_grant_staff(self):
        self.client.force_authenticate(self.manager)
        response = self.client.post('/api/users/', {
            'username': 'staffy', 'password': 'pass12345', 'role': 'operator', 'is_staff': True,
        }, format='json')
        self.assertEqual(response.status_code, 400)

    def test_lab_manager_cannot_reset_admin_password(self):
        self.client.force_authenticate(self.manager)
        response = self.client.patch(f'/api/users/{self.admin.id}/', {
            'password': 'takeover12345',
        }, format='json')
        self.assertEqual(response.status_code, 404)
        self.admin.refresh_from_db()
        self.assertFalse(self.admin.check_password('takeover12345'))

    def test_admin_still_manages_users(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post('/api/users/', {
            'username': 'qm', 'password': 'pass12345', 'role': QUALITY_MANAGER,
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(get_role(User.objects.get(username='qm')), QUALITY_MANAGER)


class TicketMessageSecurityTests(AuthBase):

    def test_cannot_post_message_on_other_users_ticket(self):
        owner = self.make_user('owner')
        attacker = self.make_user('attacker')
        ticket = Ticket.objects.create(user=owner, title='مشکل من')
        self.client.force_authenticate(attacker)
        response = self.client.post('/api/ticket-messages/', {
            'ticket': ticket.id, 'message': 'نفوذ',
        }, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(ticket.messages.count(), 0)

    def test_owner_can_post_message(self):
        owner = self.make_user('owner2')
        ticket = Ticket.objects.create(user=owner, title='مشکل من')
        self.client.force_authenticate(owner)
        response = self.client.post('/api/ticket-messages/', {
            'ticket': ticket.id, 'message': 'سلام',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)


class SchemaExposureTests(APITestCase):

    def test_schema_requires_authentication(self):
        self.assertEqual(self.client.get('/api/schema/').status_code, 401)
        self.assertEqual(self.client.get('/api/docs/').status_code, 401)
