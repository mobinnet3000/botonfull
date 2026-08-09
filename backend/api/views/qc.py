"""خلاصه کنترل کیفیت: تحلیل آماری نتایج آزمون‌ها برای ماژول کنترل کیفیت."""

from django.utils import timezone
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from api.access import scope_by_project
from api.models import TestExecution


def _stat(values):
    if not values:
        return {'count': 0, 'mean': None, 'stdev': None, 'cv': None, 'min': None, 'max': None}
    n = len(values)
    mean = sum(values) / n
    var = sum((v - mean) ** 2 for v in values) / n
    stdev = var ** 0.5
    return {
        'count': n, 'mean': round(mean, 2), 'stdev': round(stdev, 2),
        'cv': round(stdev / mean * 100, 2) if mean else None,
        'min': min(values), 'max': max(values),
    }


class QcSummaryView(APIView):
    """مقایسه آماری نتایج آزمون‌ها به تفکیک نوع آزمون + روند ماهانه + لیست اخیر."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from collections import defaultdict
        now = timezone.now()
        tests = scope_by_project(
            request.user, TestExecution.objects.all(),
            'sample__project',
        )

        rows = [r for r in tests.order_by('-start_time').values_list(
            'id', 'result', 'result_status', 'start_time',
            'test_type__name', 'sample__code',
            'sample__project__project_name', 'sample__project_id',
        )]

        by_type: dict[str, list[float]] = defaultdict(list)
        monthly: dict[str, dict[str, int]] = defaultdict(lambda: {'approved': 0, 'rejected': 0})
        approved = rejected = pending = 0
        for _id, result, rstatus, start_time, tname, _code, _pname, _pid in rows:
            if rstatus == 'approved':
                approved += 1
            elif rstatus == 'rejected':
                rejected += 1
            else:
                pending += 1
            if result is not None and tname:
                by_type[tname].append(result)
            if start_time:
                key = f'{start_time.year}-{start_time.month:02d}'
                if rstatus == 'approved':
                    monthly[key]['approved'] += 1
                elif rstatus == 'rejected':
                    monthly[key]['rejected'] += 1

        month_keys = []
        y, m = now.year, now.month
        for _ in range(8):
            month_keys.append(f'{y}-{m:02d}')
            m -= 1
            if not m:
                m, y = 12, y - 1
        month_keys.reverse()
        trend = [
            {'name': k, 'approved': monthly[k]['approved'], 'rejected': monthly[k]['rejected']}
            for k in month_keys
        ]

        by_type_summary = [
            {'test_type': name, **stat} for name, values in by_type.items() for stat in [_stat(values)]
        ]
        by_type_summary.sort(key=lambda x: x['count'], reverse=True)

        recent = [
            {
                'id': r[0], 'result': r[1], 'result_status': r[2],
                'start_time': r[3].isoformat() if r[3] else None,
                'test_type': r[4], 'sample_code': r[5], 'project_name': r[6],
                'project_id': r[7],
            }
            for r in rows[:20]
        ]

        total = len(rows)
        done = approved + rejected
        compliance = round(approved / done * 100, 1) if done else None

        return Response({
            'overview': {
                'total': total, 'approved': approved, 'rejected': rejected,
                'pending_result': pending, 'compliance': compliance,
            },
            'by_type': by_type_summary,
            'trend': trend,
            'recent': recent,
        })