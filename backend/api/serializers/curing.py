from rest_framework import serializers

from api.models import CuringTank, CuringRecord
from api.serializers.base import (
    ActorOnCreateMixin, SAMPLE_WRITE_DENIED, validate_project_write_access,
)


class CuringTankSerializer(serializers.ModelSerializer):
    current_sample_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = CuringTank
        fields = [
            'id', 'code', 'name', 'capacity', 'water_temperature',
            'location', 'notes', 'is_active', 'current_sample_count',
        ]
        read_only_fields = ['id', 'current_sample_count']


class CuringRecordSerializer(ActorOnCreateMixin, serializers.ModelSerializer):
    actor_field = 'operator'
    actor_field_overwrite = False

    sample_code = serializers.CharField(source='sample.code', read_only=True)
    tank_name = serializers.CharField(source='tank.name', read_only=True)

    class Meta:
        model = CuringRecord
        fields = [
            'id', 'tank', 'tank_name', 'sample', 'sample_code',
            'entry_date', 'exit_date', 'operator', 'notes',
        ]
        read_only_fields = ['id', 'operator']

    def validate_sample(self, value):
        return validate_project_write_access(self, value, SAMPLE_WRITE_DENIED)
