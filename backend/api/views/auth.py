from rest_framework import generics, permissions
from rest_framework.authtoken.views import ObtainAuthToken
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework.response import Response
from django.contrib.auth.models import User
from drf_spectacular.utils import extend_schema

from api.serializers import (
    UserRegistrationSerializer, FullUserDataSerializer, MeSerializer,
)
from api.selectors import FullDataSelector


class LoginView(ObtainAuthToken):
    """دریافت توکن ورود با محدودیت نرخ درخواست (جلوگیری از حمله جستجوی فراگیر)."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'


class UserRegistrationView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = [permissions.AllowAny]
    serializer_class = UserRegistrationSerializer


class FullUserDataView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses=FullUserDataSerializer)
    def get(self, request, *args, **kwargs):
        data = FullDataSelector.get_full_user_data(request.user)
        serializer = FullUserDataSerializer(data)
        return Response(serializer.data)


class MeView(APIView):
    """مشاهده و ویرایش مشخصات کاربر جاری."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses=FullUserDataSerializer)
    def get(self, request, *args, **kwargs):
        data = FullDataSelector.get_full_user_data(request.user)
        serializer = FullUserDataSerializer(data)
        return Response(serializer.data)

    def patch(self, request, *args, **kwargs):
        serializer = MeSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        data = FullDataSelector.get_full_user_data(request.user)
        return Response(FullUserDataSerializer(data).data)


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        from django.contrib.auth.password_validation import validate_password
        from rest_framework import serializers as drf_serializers
        from rest_framework.response import Response

        old_password = request.data.get('old_password', '')
        new_password = request.data.get('new_password', '')
        if not request.user.check_password(old_password):
            return Response({'detail': 'رمز عبور فعلی اشتباه است.'}, status=400)
        try:
            validate_password(new_password, user=request.user)
        except drf_serializers.ValidationError as e:
            return Response({'detail': e.messages[0]}, status=400)
        request.user.set_password(new_password)
        request.user.save()
        return Response({'detail': 'رمز عبور تغییر کرد.'})
