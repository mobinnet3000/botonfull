from django.contrib.auth.models import User
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from api.models import Project, ProjectMember, StructuralMember, ProjectSettings
from api.services.sample_service import SampleService

DEFAULT_MOLD_AGES = [7, 14, 28]


class ProjectService:

    @staticmethod
    @transaction.atomic
    def create_project(validated_data: dict, owner, created_by=None) -> Project:
        project = Project.objects.create(owner=owner, created_by=created_by, **validated_data)

        StructuralMember.objects.create(
            project=project,
            name='General',
            member_type='other',
            description='عضو سازه‌ای پیش‌فرض پروژه',
        )

        ProjectSettings.objects.get_or_create(
            project=project,
            defaults={
                'default_mold_ages': DEFAULT_MOLD_AGES,
                'default_mold_count': 1,
                'pour_name_prefix': 'Truck',
                'member_name_prefix': 'Member',
            },
        )

        SampleService.create_project_samples(project)

        return project

    @staticmethod
    @transaction.atomic
    def sync_members(project: Project, members_data: list[dict], actor=None) -> None:
        """هم‌سازی اعضای پروژه از داده {user, role}.

        داده نامعتبر (نبود کاربر/نقش یا کاربر ناموجود) به‌جای نادیده گرفته شدن
        بی‌صدا، خطای اعتبارسنجی برمی‌گرداند.
        """
        updates = []
        for index, item in enumerate(members_data):
            user_id = item.get('user')
            role = item.get('role')
            if not user_id or not role:
                raise ValidationError({'members': f'ردیف {index + 1}: کاربر و نقش الزامی است.'})
            try:
                user = User.objects.get(pk=user_id)
            except User.DoesNotExist as exc:
                raise ValidationError(
                    {'members': f'ردیف {index + 1}: کاربر با شناسه {user_id} یافت نشد.'},
                ) from exc
            ProjectMember.objects.update_or_create(
                project=project, user=user,
                defaults={'role': role, 'assigned_by': actor},
            )
            updates.append(user_id)
        if updates:
            ProjectMember.objects.filter(project=project).exclude(user_id__in=updates).delete()

    @staticmethod
    @transaction.atomic
    def update_settings(project: Project, validated_data: dict) -> ProjectSettings:
        settings, _ = ProjectSettings.objects.get_or_create(project=project)
        for field, value in validated_data.items():
            setattr(settings, field, value)
        settings.save()
        return settings