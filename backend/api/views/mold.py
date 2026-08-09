from rest_framework import viewsets, permissions, parsers
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from django.db import models, transaction
from django.utils import timezone

from api.models import Mold
from api.models.mold import MOLD_PRIORITY_CHOICES, MOLD_STATUS_CHOICES
from api.serializers import MoldSerializer
from api.access import scope_by_project
from api.roles import ADMIN, LAB_MANAGER, TECHNICIAN, OPERATOR
from api.views.base import ScopedModelViewSet
from api.filters import MoldFilter


class MoldViewSet(ScopedModelViewSet):
    write_roles = (ADMIN, LAB_MANAGER, TECHNICIAN, OPERATOR)
    serializer_class = MoldSerializer
    filterset_class = MoldFilter
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, parsers.JSONParser]
    search_fields = ['sample_identifier', 'test_notes', 'pour_series__name',
                     'pour_series__structural_member__name',
                     'pour_series__structural_member__project__project_name']
    ordering_fields = ['deadline', 'age_in_days', 'created_at', 'status', 'priority']

    def get_queryset(self):
        qs = scope_by_project(
            self.request.user,
            Mold.objects.select_related(
                'pour_series__structural_member__project',
                'technician',
            ),
            'pour_series__structural_member__project',
        )

        if self.action == 'list':
            qs = qs.prefetch_related('pour_series__structural_member')

        return qs

    @action(detail=True, methods=['post', 'patch'])
    def register_result(self, request, pk=None):
        """ثبت مستقیم نتیجه آزمایش قالب توسط تکنسین."""
        mold = self.get_object()
        data = dict(request.data)
        status = data.get('status', mold.status)
        breaking_load = data.get('breaking_load', mold.breaking_load)

        if status not in ('completed', 'rejected') and breaking_load not in (None, '', 0):
            status = 'completed'
        if status in ('completed', 'rejected') and not data.get('completed_at'):
            data['completed_at'] = timezone.now().isoformat()
        data['status'] = status

        serializer = self.get_serializer(mold, data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def bulk_update(self, request):
        """به‌روزرسانی گروهی وضعیت/اولویت/تکنسین قالب‌ها."""
        ids = request.data.get('ids') or []
        if not ids:
            raise ValidationError({'ids': 'قالبی انتخاب نشده است.'})

        allowed = _accessible_molds(request.user, ids)

        updates = {}
        for field in ('status', 'priority', 'technician', 'deadline'):
            if field in request.data and request.data[field] not in (None, ''):
                updates[field] = request.data[field]

        if not updates:
            raise ValidationError({'detail': 'مقداری برای به‌روزرسانی ارسال نشده است.'})

        _validate_choice(updates, 'status', MOLD_STATUS_CHOICES)
        _validate_choice(updates, 'priority', MOLD_PRIORITY_CHOICES)

        with transaction.atomic():
            if 'status' in updates and updates['status'] in ('completed', 'rejected'):
                updates['completed_at'] = timezone.now()
            count = allowed.update(**updates)

        return Response({'updated': count})

    @action(detail=False, methods=['post'])
    def assign(self, request):
        """انتساب سریع تکنسین به چند قالب."""
        ids = request.data.get('ids') or []
        technician = request.data.get('technician')
        if not ids or not technician:
            raise ValidationError({'detail': 'شناسه قالب‌ها و تکنسین الزامی است.'})

        allowed = _accessible_molds(request.user, ids)

        with transaction.atomic():
            count = allowed.update(technician_id=technician)

        return Response({'updated': count})

    @action(detail=False, methods=['get'])
    def groups(self, request):
        """صف کار قالب‌ها: سطل‌های دیرکرد/امروز/فردا/آینده/تکمیل/ردشده."""
        from datetime import timedelta

        qs = self.filter_queryset(self.get_queryset())
        now = timezone.now()
        today = now.date()
        tomorrow = today + timedelta(days=1)

        done = models.Q(status__in=['completed', 'rejected']) | models.Q(breaking_load__gt=0)
        buckets = {
            'overdue': qs.filter(deadline__date__lt=today).exclude(done),
            'due_today': qs.filter(deadline__date=today).exclude(done),
            'due_tomorrow': qs.filter(deadline__date=tomorrow).exclude(done),
            'upcoming': qs.filter(deadline__date__gt=tomorrow).exclude(done),
            'completed': qs.filter(status='completed').filter(done),
            'failed': qs.filter(status='rejected').filter(done),
        }
        result = {}
        for key, bucket in buckets.items():
            items = bucket.order_by('deadline')[:50]
            result[key] = {
                'count': bucket.count(),
                'items': MoldSerializer(items, many=True, context={'request': request}).data,
            }
        return Response(result)

def _accessible_molds(user, ids):
    """قالب‌های قابل دسترسی کاربر؛ در نبود دسترسی به هیچ‌کدام خطا می‌دهد."""
    allowed = scope_by_project(
        user, Mold.objects.all(), 'pour_series__structural_member__project',
    ).filter(id__in=ids)
    if not allowed.exists():
        raise ValidationError({'ids': 'قالبی با این شناسه‌ها در دسترس شما نیست.'})
    return allowed


def _validate_choice(updates: dict, field: str, choices) -> None:
    value = updates.get(field)
    if value is None:
        return
    valid = [key for key, _ in choices]
    if value not in valid:
        raise ValidationError({field: f'مقدار نامعتبر است؛ مقادیر مجاز: {", ".join(valid)}'})
