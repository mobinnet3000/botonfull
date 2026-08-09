from rest_framework import serializers
from django.core.exceptions import ValidationError
from django.utils import timezone

from api.models import Sample, SamplingSeries
from api.validators import validate_specimen_type
from api.access import can_write_lab_resource, project_of
from api.services.sample_service import SampleService
from api.serializers.sampling_series import SamplingSeriesReadSerializer
from api.serializers.pourseries import PourSeriesReadSerializer
from api.constants import (
    DEFAULT_CONCRETE_TEMPERATURE, DEFAULT_SLUMP,
    SERIES_VOLUME_DIVISOR,
)
from utils.naming import generate_series_name


class SampleWriteSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Sample
        fields = [
            'id', 'project', 'code', 'barcode', 'qr_token', 'date',
            'casting_date', 'sampling_date', 'receiving_date',
            'status', 'status_display', 'current_location',
            'sampling_volume', 'cement_grade', 'cement_type',
            'category', 'weather_condition', 'ambient_temperature',
            'concrete_factory', 'specimen_type', 'specimen_size',
            'sampling_location', 'concrete_production_method',
            'sample_type', 'weight', 'dimensions', 'description',
            'technician', 'responsible_engineer', 'received_by',
        ]
        read_only_fields = ['id', 'code', 'barcode', 'qr_token', 'status_display']

    def validate_project(self, value):
        user = self.context['request'].user
        if not can_write_lab_resource(user, value):
            raise serializers.ValidationError('شما به این پروژه دسترسی نوشتن ندارید.')
        return value

    def validate(self, attrs: dict) -> dict:
        specimen_type = attrs.get('specimen_type')
        specimen_size = attrs.get('specimen_size')
        if specimen_type and specimen_size:
            try:
                validate_specimen_type(specimen_type, specimen_size)
            except ValidationError as e:
                raise serializers.ValidationError(str(e))
        return attrs

    def create(self, validated_data: dict) -> Sample:
        request = self.context.get('request')
        actor = request.user if request and request.user.is_authenticated else None
        return SampleService.create_sample_with_series(validated_data, actor=actor)


class SampleReadSerializer(SampleWriteSerializer):
    age_in_days = serializers.IntegerField(read_only=True)
    series = SamplingSeriesReadSerializer(many=True, read_only=True)
    sample_type_name = serializers.CharField(source='sample_type.name', read_only=True, default=None)
    project_name = serializers.CharField(source='project.project_name', read_only=True, default=None)
    pour_series = PourSeriesReadSerializer(many=True, read_only=True)

    class Meta(SampleWriteSerializer.Meta):
        fields = SampleWriteSerializer.Meta.fields + [
            'age_in_days', 'sample_type_name', 'project_name', 'pour_series', 'series',
        ]

    @staticmethod
    def _molds(obj):
        return [m for p in obj.pour_series.all() for m in p.molds.all()]

    @staticmethod
    def _is_overdue(m):
        return bool(m.deadline) and m.deadline.date() < timezone.now().date() and not m.is_done


class SampleListSerializer(SampleReadSerializer):
    """Serializer سبک برای لیست نمونه‌ها؛ بدون تو در توی سنگین، به همراه شمارش قالب‌ها."""

    project_name = serializers.CharField(source='project.project_name', read_only=True, default=None)
    member_names = serializers.SerializerMethodField()
    mold_count = serializers.SerializerMethodField()
    molds_pending = serializers.SerializerMethodField()
    molds_overdue = serializers.SerializerMethodField()
    molds_completed = serializers.SerializerMethodField()
    has_overdue = serializers.SerializerMethodField()

    class Meta(SampleReadSerializer.Meta):
        fields = [
            'id', 'code', 'barcode', 'project', 'project_name', 'category',
            'status', 'status_display', 'date', 'casting_date',
            'sampling_volume', 'cement_grade', 'cement_type',
            'specimen_type', 'specimen_size', 'concrete_factory',
            'current_location', 'sampling_location', 'age_in_days',
            'member_names', 'mold_count', 'molds_pending', 'molds_overdue',
            'molds_completed', 'has_overdue',
        ]
        read_only_fields = fields

    def get_member_names(self, obj):
        seen, out = set(), []
        for p in obj.pour_series.all():
            name = p.structural_member.name
            if name and name not in seen:
                seen.add(name)
                out.append(name)
        return out[:3]

    def get_mold_count(self, obj):
        return len(self._molds(obj))

    def get_molds_pending(self, obj):
        return sum(1 for m in self._molds(obj) if not m.is_done and not self._is_overdue(m))

    def get_molds_overdue(self, obj):
        return sum(1 for m in self._molds(obj) if self._is_overdue(m))

    def get_molds_completed(self, obj):
        return sum(1 for m in self._molds(obj) if m.is_done)

    def get_has_overdue(self, obj):
        return any(self._is_overdue(m) for m in self._molds(obj))
