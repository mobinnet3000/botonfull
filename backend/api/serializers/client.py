from rest_framework import serializers

from api.models import Client
from api.serializers.base import ActorOnCreateMixin


class ClientSerializer(ActorOnCreateMixin, serializers.ModelSerializer):
    actor_field = 'created_by'

    class Meta:
        model = Client
        fields = [
            'id', 'client_type', 'name', 'contact_person', 'phone_number',
            'email', 'address', 'tax_id', 'notes', 'created_by', 'created_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at']
