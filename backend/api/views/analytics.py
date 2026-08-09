"""تحلیل داده‌ها: خلاصه‌های تجمیعی برای ماژول تحلیل (پیشرفته)."""

from collections import Counter
from datetime import timedelta

from django.db.models import Count
from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from api.access import scope_by_project, scope_projects
from api.models import Mold, Project, Sample, TestExecution, LabRequest, Equipment

DONE_STATUS = {'completed', 'rejected'}


class AnalyticsView(APIView):
    """خلاصه گسترده برای داشبورد تحلیلی (محدود به دسترسی کاربر)."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        now = timezone.now()
        today = now.date()
        tomorrow = today + timedelta(days=1)

        project_qs = scope_projects(request.user)
        samples_qs = scope_by_project(request.user, Sample.objects.all(), 'project')
        tests_qs = scope_by_project(request.user, TestExecution.objects.all(), 'sample__project')
        molds_qs = scope_by_project(
            request.user, Mold.objects.all(),
            'pour_series__structural_member__project',
        )
        requests_qs = scope_by_project(request.user, LabRequest.objects.all(), 'project')

        top = (
            project_qs
            .annotate(
                _molds=Count('structural_members__pour_series__molds', distinct=True),
                _samples=Count('samples', distinct=True),
            )
            .order_by('-_molds')[:8]
            .values_list('id', 'code', 'project_name', '_molds', '_samples')
        )
        projects_top = [
            {'id': p[0], 'code': p[1], 'name': p[2], 'molds': p[3], 'samples': p[4]}
            for p in top
        ]

        molds_rows = list(molds_qs.values_list('status', 'deadline', 'priority', 'breaking_load'))
        molds_by_status = Counter()
        workload = Counter()
        urgent = 0
        for status, deadline, priority, breaking_load in molds_rows:
            is_done = status in DONE_STATUS or (breaking_load and breaking_load > 0)
            state = 'rejected' if status == 'rejected' else 'completed' if status == 'completed' else status
            molds_by_status[state] += 1
            if priority == 'urgent' and not is_done:
                urgent += 1
            if is_done:
                workload[state] += 1
            elif deadline and deadline.date() < today:
                workload['overdue'] += 1
            elif deadline and deadline.date() == today:
                workload['due_today'] += 1
            elif deadline and deadline.date() == tomorrow:
                workload['due_tomorrow'] += 1
            else:
                workload['upcoming'] += 1
        molds_total = len(molds_rows)

        samples_by_status = [
            {'name': k, 'value': v}
            for k, v in Counter(samples_qs.values_list('status', flat=True)).items()
        ]

        test_rows = list(tests_qs.values_list('start_time', 'result_status', 'test_type__name'))
        tests_by_month = Counter()
        tests_by_type = Counter()
        tests_approved = tests_rejected = 0
        for start_time, rstatus, ttype in test_rows:
            if start_time:
                tests_by_month[f'{start_time.year:04d}-{start_time.month:02d}'] += 1
            if ttype:
                tests_by_type[ttype] += 1
            if rstatus == 'approved':
                tests_approved += 1
            elif rstatus == 'rejected':
                tests_rejected += 1
        tests_total = len(test_rows)

        month_labels = []
        y, m = today.year, today.month
        for _ in range(12):
            month_labels.append(f'{y:04d}-{m:02d}')
            m -= 1
            if not m:
                m, y = 12, y - 1
        month_labels.reverse()
        tests_by_month = [{'name': k, 'value': tests_by_month.get(k, 0)} for k in month_labels]
        tests_by_type = [{'name': k, 'value': v} for k, v in tests_by_type.most_common(10)]

        recent_tests = [
            {
                'id': t[0], 'sample_code': t[1], 'test_type': t[2], 'project': t[3],
                'result': t[4], 'result_status': t[5], 'status': t[6],
                'start_time': t[7].isoformat() if t[7] else None,
            }
            for t in tests_qs.select_related('sample').order_by('-start_time')[:10].values_list(
                'id', 'sample__code', 'test_type__name', 'sample__project__project_name',
                'result', 'result_status', 'status', 'start_time',
            )
        ]

        return Response({
            'kpis': {
                'projects': project_qs.count(),
                'samples': samples_qs.count(),
                'molds_total': molds_total,
                'molds_completed': workload['completed'],
                'molds_overdue': workload['overdue'],
                'tests_total': tests_total,
                'tests_approved': tests_approved,
                'tests_rejected': tests_rejected,
                'urgent': urgent,
                'requests': requests_qs.count(),
            },
            'projects_top': projects_top,
            'samples_by_status': samples_by_status,
            'tests_by_month': tests_by_month,
            'tests_by_type': tests_by_type,
            'molds_by_status': [{'name': k, 'value': v} for k, v in molds_by_status.items()],
            'workload': dict(workload),
            'urgent': urgent,
            'requests_total': requests_qs.count(),
            'requests_by_status': [
                {'name': k, 'value': v}
                for k, v in Counter(requests_qs.values_list('status', flat=True)).items()
            ],
            'equipment_by_status': [
                {'name': k, 'value': v}
                for k, v in Counter(Equipment.objects.all().values_list('status', flat=True)).items()
            ],
            'recent_tests': recent_tests,
        })