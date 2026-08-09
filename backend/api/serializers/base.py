"""ابزارهای مشترک لایه سریالایز (کاربر جاری، کنترل دسترسی نوشتن)."""

from rest_framework import serializers

from api.access import can_write_lab_resource, project_of

PROJECT_WRITE_DENIED = 'شما به این پروژه دسترسی نوشتن ندارید.'
SAMPLE_WRITE_DENIED = 'دسترسی به این نمونه ندارید.'


def request_user(serializer):
    """کاربر احراز هویت‌شده درخواست یا None."""
    request = serializer.context.get('request')
    if request is None:
        return None
    user = request.user
    return user if user.is_authenticated else None


def validate_project_write_access(serializer, value, message=PROJECT_WRITE_DENIED):
    """بررسی اجازه نوشتن روی پروژه متناظر مقدار (پروژه، نمونه، عضو سازه‌ای و...)."""
    if not can_write_lab_resource(request_user(serializer), project_of(value)):
        raise serializers.ValidationError(message)
    return value


# ثبت کاربر جاری در فیلد مسئول (`created_by`، `operator`، ...) هنگام ایجاد؛
# با `actor_field_overwrite = False` تنها در صورت ارسال‌نشدن مقدار توسط کلاینت
# کاربر جاری نشانده می‌شود. (docstring ندارد تا در توضیحات OpenAPI ظاهر نشود)
class ActorOnCreateMixin:
    actor_field: str | None = None
    actor_field_overwrite: bool = True

    def create(self, validated_data):
        user = request_user(self)
        if self.actor_field and user is not None:
            if self.actor_field_overwrite:
                validated_data[self.actor_field] = user
            else:
                validated_data.setdefault(self.actor_field, user)
        return super().create(validated_data)
