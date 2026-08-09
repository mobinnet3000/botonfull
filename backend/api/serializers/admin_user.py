from rest_framework import serializers
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError

from api.models import LabProfile, Factory, Profile
from api.roles import ADMIN, CLIENT, ROLE_CHOICES, get_role, role_label
from api.services.auth_service import ProfileService


class AdminUserSerializer(serializers.ModelSerializer):
    role = serializers.ChoiceField(choices=ROLE_CHOICES, required=False)
    role_display = serializers.SerializerMethodField()
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    phone_number = serializers.CharField(source='profile.phone_number', required=False, allow_blank=True, default='')
    lab = serializers.PrimaryKeyRelatedField(
        queryset=LabProfile.objects.all(), required=False, allow_null=True,
    )
    factory = serializers.PrimaryKeyRelatedField(
        queryset=Factory.objects.all(), required=False, allow_null=True,
    )

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name',
            'is_active', 'is_staff', 'role', 'role_display',
            'password', 'phone_number', 'lab', 'factory', 'date_joined',
        ]
        read_only_fields = ['id', 'date_joined']
        extra_kwargs = {'username': {'required': False}}

    def get_role_display(self, obj):
        return role_label(get_role(obj))

    def validate_password(self, value):
        if value:
            try:
                validate_password(value)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(list(exc.messages))
        return value

    def validate(self, attrs):
        """فقط مدیر سیستم می‌تواند نقش مدیریتی یا دسترسی پنل ادمین بدهد."""
        request = self.context.get('request')
        actor = getattr(request, 'user', None)
        if get_role(actor) == ADMIN:
            return attrs
        if attrs.get('role') == ADMIN:
            raise serializers.ValidationError({'role': 'تخصیص نقش مدیر سیستم مجاز نیست.'})
        if attrs.get('is_staff'):
            raise serializers.ValidationError({'is_staff': 'تخصیص دسترسی مدیریتی مجاز نیست.'})
        target = self.instance
        if target is not None and (target.is_staff or target.is_superuser or get_role(target) == ADMIN):
            raise serializers.ValidationError({'detail': 'ویرایش کاربران مدیر سیستم مجاز نیست.'})
        return attrs

    def create(self, validated_data):
        role = validated_data.pop('role', CLIENT)
        lab = validated_data.pop('lab', None)
        factory = validated_data.pop('factory', None)
        profile_data = validated_data.pop('profile', {})
        phone_number = profile_data.pop('phone_number', '')
        password = validated_data.pop('password', None)
        user = User.objects.create_user(**validated_data) if password else User.objects.create(**validated_data)
        if password:
            user.set_password(password)
            user.save()
        profile, _ = Profile.objects.get_or_create(user=user)
        ProfileService.ensure_profile(user, role=role, lab=lab, factory=factory)
        if phone_number:
            profile.phone_number = phone_number
            profile.save()
        return user

    def update(self, instance, validated_data):
        role = validated_data.pop('role', None)
        lab = validated_data.pop('lab', None)
        factory = validated_data.pop('factory', None)
        profile_data = validated_data.pop('profile', {})
        phone_number = profile_data.pop('phone_number', None)
        password = validated_data.pop('password', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        profile, _ = Profile.objects.get_or_create(user=instance)
        if role is not None:
            profile.role = role
        if lab is not None:
            profile.lab = lab
        if factory is not None:
            profile.factory = factory
        if phone_number is not None:
            profile.phone_number = phone_number
        profile.save()
        return instance
