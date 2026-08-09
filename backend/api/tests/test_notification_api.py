from api.models import Notification
from api.roles import ADMIN, TECHNICIAN
from api.services.notification_service import NotificationService
from api.tests.test_roles import AuthBase


class NotificationApiTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.tech = self.make_user('notif_tech', role=TECHNICIAN, lab=self.lab)
        self.admin = self.make_user('notif_admin', role=ADMIN)
        self.mine = Notification.objects.create(
            user=self.tech, ntype='general', title='برای من',
        )
        self.theirs = Notification.objects.create(
            user=self.manager, ntype='late_test', title='برای مدیر',
        )

    def test_user_sees_only_own_notifications(self):
        self.client.force_authenticate(self.tech)
        response = self.client.get('/api/notifications/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual([n['id'] for n in response.data['results']], [self.mine.id])

    def test_admin_sees_all_notifications(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get('/api/notifications/')
        self.assertEqual(response.data['count'], Notification.objects.count())

    def test_filter_by_type_and_read_state(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get('/api/notifications/', {'ntype': 'late_test'})
        self.assertEqual([n['id'] for n in response.data['results']], [self.theirs.id])

        response = self.client.get('/api/notifications/', {'is_read': 'true'})
        self.assertEqual(response.data['count'], 0)

    def test_mark_single_as_read(self):
        self.client.force_authenticate(self.tech)
        response = self.client.post(f'/api/notifications/{self.mine.id}/read/')
        self.assertEqual(response.status_code, 200)
        self.mine.refresh_from_db()
        self.assertTrue(self.mine.is_read)

    def test_cannot_mark_other_users_notification(self):
        self.client.force_authenticate(self.tech)
        response = self.client.post(f'/api/notifications/{self.theirs.id}/read/')
        self.assertEqual(response.status_code, 404)

    def test_read_all_only_affects_own_notifications(self):
        Notification.objects.create(user=self.tech, ntype='general', title='دومی')
        self.client.force_authenticate(self.tech)
        response = self.client.post('/api/notifications/read_all/')
        self.assertEqual(response.status_code, 200)

        self.assertEqual(Notification.objects.filter(user=self.tech, is_read=False).count(), 0)
        self.theirs.refresh_from_db()
        self.assertFalse(self.theirs.is_read)

    def test_requires_authentication(self):
        self.assertEqual(self.client.get('/api/notifications/').status_code, 401)

    def test_notify_ignores_missing_user(self):
        before = Notification.objects.count()
        NotificationService.notify(None, 'general', 'بدون کاربر')
        self.assertEqual(Notification.objects.count(), before)
