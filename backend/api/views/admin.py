from rest_framework import viewsets
from django.contrib.auth.models import User

from api.serializers import AdminUserSerializer
from api.permissions import IsAdminOrLabManager
from api.roles import ADMIN, get_role


class AdminUserViewSet(viewsets.ModelViewSet):
    serializer_class = AdminUserSerializer
    permission_classes = [IsAdminOrLabManager]
    search_fields = ['username', 'email', 'first_name', 'last_name']
    ordering_fields = ['date_joined', 'username']

    def get_queryset(self):
        qs = User.objects.select_related('profile').order_by('-date_joined')
        if get_role(self.request.user) == ADMIN:
            return qs
        # مدیر آزمایشگاه به حساب‌های مدیر سیستم دسترسی ندارد.
        return qs.exclude(is_staff=True).exclude(is_superuser=True).exclude(profile__role=ADMIN)
