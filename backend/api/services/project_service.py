from django.db import transaction
from django.utils import timezone

from api.models import Project, ProjectMember, ProjectMembershipRequest, StructuralMember, ProjectSettings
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
        """هم‌سازی اعضای پروژه از داده {user, role}؛ کاربرهای ناآشنا نادیده گرفته می‌شوند."""
        from django.contrib.auth.models import User
        updates = []
        for item in members_data:
            user_id = item.get('user')
            role = item.get('role')
            if not user_id or not role:
                continue
            try:
                user = User.objects.get(pk=user_id)
            except User.DoesNotExist:
                continue
            ProjectMember.objects.update_or_create(
                project=project, user=user,
                defaults={'role': role, 'assigned_by': actor},
            )
            updates.append(user_id)
        if updates:
            ProjectMember.objects.filter(project=project).exclude(user_id__in=updates).delete()

    @staticmethod
    @transaction.atomic
    def send_membership_invite(project: Project, user, role: str, actor=None) -> ProjectMembershipRequest:
        """ارسال درخواست پیوستن به یک کاربر برای پروژه؛ بدون افشای اطلاعات خصوصی کاربر."""
        if ProjectMember.objects.filter(project=project, user=user).exists():
            raise ValueError('این کاربر از قبل عضو پروژه است.')
        if ProjectMembershipRequest.objects.filter(project=project, user=user, status='pending').exists():
            raise ValueError('درخواست در انتظار برای این کاربر قبلاً ثبت شده است.')
        request = ProjectMembershipRequest.objects.create(
            project=project, user=user, role=role, requested_by=actor,
        )
        from api.services.notification_service import NotificationService
        NotificationService.notify(
            user,
            'membership_invite',
            f'درخواست عضویت در پروژه: {project.project_name}',
            f'از شما دعوت شده است با نقش «{dict(ProjectMembershipRequest._meta.get_field("role").choices).get(role, role)}» به این پروژه بپیوندید.',
            link=f'/projects/{project.id}/',
            metadata={'kind': 'membership_invite', 'request_id': request.id},
        )
        return request

    @staticmethod
    @transaction.atomic
    def respond_membership_invitation(request: ProjectMembershipRequest, accept: bool) -> ProjectMember | None:
        """پاسخ کاربر دعوت‌شده؛ در صورت پذیرش، عضو پروژه می‌شود."""
        from django.contrib.auth import get_user_model
        request.status = 'accepted' if accept else 'rejected'
        request.responded_at = timezone.now()
        request.save(update_fields=['status', 'responded_at'])
        member = None
        if accept:
            member, _ = ProjectMember.objects.get_or_create(
                project=request.project, user=request.user,
                defaults={'role': request.role, 'assigned_by': request.requested_by},
            )
        if request.requested_by:
            from api.services.notification_service import NotificationService
            state = 'پذیرفت' if accept else 'رد کرد'
            NotificationService.notify(
                request.requested_by,
                'project_update',
                f'{request.user.username} درخواست عضویت را {state}',
                f'پروژه: {request.project.project_name}',
                link=f'/projects/{request.project_id}/',
            )
        return member

    @staticmethod
    @transaction.atomic
    def update_settings(project: Project, validated_data: dict) -> ProjectSettings:
        settings, _ = ProjectSettings.objects.get_or_create(project=project)
        for field, value in validated_data.items():
            setattr(settings, field, value)
        settings.save()
        return settings