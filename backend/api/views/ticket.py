from rest_framework import viewsets

from api.access import scope_own_records
from api.models import Ticket, TicketMessage
from api.serializers import TicketSerializer, TicketMessageSerializer
from api.permissions import OwnResourcePermission
from api.filters import TicketFilter


class TicketViewSet(viewsets.ModelViewSet):
    serializer_class = TicketSerializer
    permission_classes = [OwnResourcePermission]
    filterset_class = TicketFilter
    filterset_fields = ['status', 'priority']
    search_fields = ['title']

    def get_queryset(self):
        return scope_own_records(
            self.request.user,
            Ticket.objects.select_related('user').prefetch_related('messages'),
        )

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class TicketMessageViewSet(viewsets.ModelViewSet):
    serializer_class = TicketMessageSerializer
    permission_classes = [OwnResourcePermission]

    def get_queryset(self):
        return scope_own_records(
            self.request.user,
            TicketMessage.objects.select_related('ticket', 'user'),
            'ticket__user',
        )

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)
