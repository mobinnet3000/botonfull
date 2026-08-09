from datetime import timedelta

from django.utils import timezone
from django.utils.dateparse import parse_date

from api.models import Mold, PourSeries, Project, StructuralMember
from api.roles import TECHNICIAN
from api.tests.test_access import project_data
from api.tests.test_roles import AuthBase

URL = '/api/calendar/schedule/'


class CalendarScheduleTests(AuthBase):

    def setUp(self):
        self.lab, self.manager = self.make_lab()
        self.tech = self.make_user('cal_tech', role=TECHNICIAN, lab=self.lab)
        self.now = timezone.now()
        self.project = Project.objects.create(
            owner=self.lab, end_date=(self.now + timedelta(days=5)).date(),
            **project_data(self.lab),
        )
        self.member = StructuralMember.objects.create(
            project=self.project, name='Column A', member_type='column',
        )
        self.pour = PourSeries.objects.create(
            structural_member=self.member, name='Truck-1', pour_date=self.now,
        )
        self.overdue = self._mold('m-overdue', days=-2)
        self.today = self._mold('m-today', days=0)
        self.upcoming = self._mold('m-upcoming', days=5, priority='urgent')
        self.completed = self._mold('m-done', days=3, status='completed', breaking_load=310.0)

        self.other_lab, _ = self.make_lab(name='آزمایشگاه دیگر')
        other_project = Project.objects.create(
            owner=self.other_lab, **project_data(self.other_lab, file_number='F-900'),
        )
        other_member = StructuralMember.objects.create(project=other_project, name='Wall')
        other_pour = PourSeries.objects.create(
            structural_member=other_member, name='Truck-X', pour_date=self.now,
        )
        Mold.objects.create(
            pour_series=other_pour, age_in_days=7, sample_identifier='other-7R',
            deadline=self.now + timedelta(days=1),
        )

    def _mold(self, identifier, days, **extra):
        defaults = {
            'pour_series': self.pour,
            'age_in_days': 7,
            'sample_identifier': identifier,
            'deadline': self.now + timedelta(days=days),
        }
        defaults.update(extra)
        return Mold.objects.create(**defaults)

    def test_requires_authentication(self):
        self.assertEqual(self.client.get(URL).status_code, 401)

    def test_default_window_and_stats(self):
        self.client.force_authenticate(self.tech)
        response = self.client.get(URL)
        self.assertEqual(response.status_code, 200, response.data)

        stats = response.data['stats']
        self.assertEqual(stats['total'], 4)
        self.assertEqual(stats['overdue'], 1)
        self.assertEqual(stats['today'], 1)
        self.assertEqual(stats['pending'], 1)
        self.assertEqual(stats['completed'], 1)
        self.assertEqual(stats['rejected'], 0)
        self.assertEqual(stats['urgent'], 1)

        self.assertEqual(response.data['today'], self.now.date().isoformat())
        self.assertEqual(len(response.data['molds']), 4)

    def test_days_buckets_exclude_completed_molds(self):
        self.client.force_authenticate(self.tech)
        days = self.client.get(URL).data['days']

        overdue_key = self.overdue.deadline.date().isoformat()
        today_key = self.today.deadline.date().isoformat()
        upcoming_key = self.upcoming.deadline.date().isoformat()
        done_key = self.completed.deadline.date().isoformat()

        self.assertEqual(days[overdue_key]['overdue'], 1)
        self.assertEqual(days[today_key]['today'], 1)
        self.assertEqual(days[upcoming_key]['pending'], 1)
        self.assertEqual(days[upcoming_key]['urgent'], 1)
        self.assertEqual(days[upcoming_key]['molds'], [self.upcoming.id])
        self.assertNotIn(done_key, days)

    def test_pours_and_project_deadlines_are_included(self):
        self.client.force_authenticate(self.tech)
        data = self.client.get(URL).data

        self.assertEqual([p['id'] for p in data['pours']], [self.pour.id])
        self.assertEqual(data['pours'][0]['project'], self.project.project_name)
        self.assertEqual(data['pours'][0]['member'], self.member.name)

        self.assertEqual(
            [d['id'] for d in data['deadlines']], [self.project.id],
        )
        self.assertEqual(
            data['deadlines'][0]['end_date'], self.project.end_date.isoformat(),
        )

    def test_explicit_range_filters_molds(self):
        self.client.force_authenticate(self.tech)
        start = (self.now - timedelta(days=1)).date().isoformat()
        end = (self.now + timedelta(days=1)).date().isoformat()
        response = self.client.get(URL, {'from': start, 'to': end})

        self.assertEqual(response.data['start'], start)
        self.assertEqual(response.data['end'], end)
        self.assertEqual(response.data['stats']['total'], 1)

    def test_range_is_capped_at_92_days(self):
        self.client.force_authenticate(self.tech)
        start = self.now.date()
        response = self.client.get(URL, {
            'from': start.isoformat(),
            'to': (start + timedelta(days=400)).isoformat(),
        })
        span = parse_date(response.data['end']) - parse_date(response.data['start'])
        self.assertEqual(span.days, 92)

    def test_invalid_date_returns_400(self):
        self.client.force_authenticate(self.tech)
        response = self.client.get(URL, {'from': 'not-a-date'})
        self.assertEqual(response.status_code, 400)

    def test_query_filters(self):
        self.client.force_authenticate(self.tech)

        cases = [
            ({'project': self.project.id}, 4),
            ({'project': self.project.id + 999}, 0),
            ({'member': self.member.id}, 4),
            ({'pour': self.pour.id}, 4),
            ({'status': 'completed'}, 1),
            ({'priority': 'urgent'}, 1),
            ({'technician': self.tech.id}, 0),
        ]
        for params, expected in cases:
            with self.subTest(params=params):
                response = self.client.get(URL, params)
                self.assertEqual(response.data['stats']['total'], expected)

        self.upcoming.technician = self.tech
        self.upcoming.save()
        response = self.client.get(URL, {'technician': self.tech.id})
        self.assertEqual(response.data['stats']['total'], 1)

    def test_results_are_scoped_to_user_lab(self):
        self.client.force_authenticate(self.tech)
        identifiers = {m['sample_identifier'] for m in self.client.get(URL).data['molds']}
        self.assertNotIn('other-7R', identifiers)
