from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from django.utils import timezone

from api.models import TestExecution
from api.serializers import TestExecutionSerializer
from api.access import scope_by_project
from api.roles import ADMIN, LAB_MANAGER, TECHNICIAN, OPERATOR, OPERATOR, QUALITY_MANAGER
from api.views.base import ScopedModelViewSet
from api.filters import TestExecutionFilter
from api.services.report_service import ReportService
from api.permissions import ReportApprovalPermission
from api.audit import log_activity


class TestExecutionViewSet(ScopedModelViewSet):
    write_roles = (ADMIN, LAB_MANAGER, TECHNICIAN, OPERATOR, QUALITY_MANAGER)
    serializer_class = TestExecutionSerializer
    filterset_class = TestExecutionFilter
    filterset_fields = ['test_type', 'status', 'result_status', 'machine']
    search_fields = ['sample__code', 'test_type__name']

    def get_queryset(self):
        return scope_by_project(
            self.request.user,
            TestExecution.objects.select_related(
                'sample__project', 'test_type', 'machine', 'operator', 'lab_request',
            ).prefetch_related('sample__pour_series__structural_member'),
            'sample__project',
        )

    @action(detail=False, methods=['get'])
    def summary(self, request):
        """خلاصه‌ی آمار آزمون‌ها برای داشبورد ماژول آزمون‌ها."""
        qs = self.filter_queryset(self.get_queryset())
        now = timezone.now()
        total = qs.count()
        planned = qs.filter(status='planned').count()
        in_progress = qs.filter(status='in_progress').count()
        completed = qs.filter(status='completed').count()
        pending_result = qs.filter(status='completed', result_status='pending').count()
        approved = qs.filter(result_status='approved').count()
        rejected = qs.filter(result_status='rejected').count()
        due_today = qs.filter(status__in=['planned', 'in_progress'], start_time__date=now.date()).count()
        overdue = qs.filter(status__in=['planned', 'in_progress'], start_time__lt=now).count()
        return Response({
            'total': total,
            'planned': planned,
            'in_progress': in_progress,
            'completed': completed,
            'pending_result': pending_result,
            'approved': approved,
            'rejected': rejected,
            'due_today': due_today,
            'overdue': overdue,
        })

    @action(detail=True, methods=['post'], permission_classes=[ReportApprovalPermission])
    def approve(self, request, pk=None):
        test = self.get_object()
        if test.result_status == 'approved':
            raise ValidationError({'result_status': 'نتیجه قبلاً تأیید شده است.'})
        test = ReportService.approve_test(test, request.user)
        log_activity('approval', test, new={'result_status': 'approved'})
        return Response(TestExecutionSerializer(test, context={'request': request}).data)

    @action(detail=True, methods=['post'], permission_classes=[ReportApprovalPermission])
    def reject(self, request, pk=None):
        test = self.get_object()
        test.result_status = 'rejected'
        test.save(update_fields=['result_status'])
        log_activity('approval', test, new={'result_status': 'rejected'})
        return Response(TestExecutionSerializer(test, context={'request': request}).data)
