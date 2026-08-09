from rest_framework import viewsets, permissions

from api.permissions import RoleWritePermission
from api.roles import ADMIN


class ReadWriteSerializerMixin:
    """انتخاب سریالایزر بر اساس اکشن (خواندن، فهرست، نوشتن).

    برای ویوهایی که سریالایزر خواندن و نوشتن جداگانه دارند؛ `list_serializer_class`
    اختیاری است و در نبود آن فهرست هم از سریالایزر خواندن استفاده می‌کند.
    """

    read_serializer_class = None
    write_serializer_class = None
    list_serializer_class = None

    def get_serializer_class(self):
        if self.action == 'list' and self.list_serializer_class:
            return self.list_serializer_class
        if self.action in ('list', 'retrieve') and self.read_serializer_class:
            return self.read_serializer_class
        return self.write_serializer_class or super().get_serializer_class()


class ScopedModelViewSet(ReadWriteSerializerMixin, viewsets.ModelViewSet):
    """ModelViewSet با محدوده کوئری بر اساس نقش و کنترل نوشتن مبتنی بر نقش.

    اگر اکشن خاصی `permission_classes` داشته باشد (مثلا تأیید گزارش)،
    همان کلاس‌ها استفاده می‌شوند؛ در غیر این صورت اجازه نوشتن بر اساس
    `write_roles` و اجازه خواندن برای هر کاربر احراز هویت شده صادر می‌شود.
    """

    permission_classes = ()
    write_roles = (ADMIN,)

    def get_permissions(self):
        if self.permission_classes:
            return [permission() for permission in self.permission_classes]
        return [permissions.IsAuthenticated(), RoleWritePermission(self.write_roles)]
