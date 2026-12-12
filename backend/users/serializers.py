# backend/users/serializers.py
from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import AuditLog

User = get_user_model()

SINGLE_ACTIVE_ROLE_LABELS = {
    "ADMIN": "Системийн Администратор",
    "CHAIR": "Хорооны Дарга",
    "SECRETARY": "Нарийн бичиг",
}


class UserSerializer(serializers.ModelSerializer):
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    password = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
        min_length=8,
        style={"input_type": "password"},
    )

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "role_display",
            "phone_number",
            "department",
            "is_active",
            "date_joined",
            "password",
        ]
        read_only_fields = ["id", "date_joined", "role_display"]

    def validate(self, attrs):
        # 1. Шинэ хэрэглэгч үүсгэх (POST) үед нууц үг заавал шаардана
        if self.instance is None:
            password = attrs.get("password", "")
            if not password:
                raise serializers.ValidationError(
                    {
                        "password": "Шинэ хэрэглэгч үүсгэхэд нууц үг заавал оруулна уу (хамгийн багадаа 8 тэмдэгт)."
                    }
                )

        # 2. Админ өөрийнхөө ADMIN эрхийг өөрчлөх эсвэл идэвхгүй болгохоос хамгаалах
        request = self.context.get("request")
        if (
            self.instance is not None
            and request is not None
            and self.instance == request.user
            and str(getattr(self.instance, "role", "")).upper() == "ADMIN"
        ):
            next_role = str(attrs.get("role", self.instance.role)).upper()
            next_active = attrs.get("is_active", self.instance.is_active)
            if next_role != "ADMIN" or not next_active:
                raise serializers.ValidationError(
                    {
                        "role": "Систем админгүй болох эрсдэлтэй тул та өөрийн админ эрхийг өөрчлөх боломжгүй."
                    }
                )

        # 3. Идэвхтэй ADMIN, CHAIR, SECRETARY тус бүр 1 л байх шалгалт
        target_role = str(
            attrs.get("role") or getattr(self.instance, "role", "")
        ).upper()
        target_active = attrs.get(
            "is_active",
            getattr(self.instance, "is_active", True),
        )

        if target_active and target_role in SINGLE_ACTIVE_ROLE_LABELS:
            existing_qs = User.objects.filter(role=target_role, is_active=True)
            if self.instance is not None:
                existing_qs = existing_qs.exclude(pk=self.instance.pk)

            existing_user = existing_qs.first()
            if existing_user:
                role_label = SINGLE_ACTIVE_ROLE_LABELS[target_role]
                display_name = (
                    f"{existing_user.first_name} {existing_user.last_name}".strip()
                    or existing_user.username
                )
                raise serializers.ValidationError(
                    {
                        "role": (
                            f"Системд идэвхтэй {role_label} ({display_name} / @{existing_user.username}) "
                            f"бүртгэлтэй байна. Шинээр томилохын тулд өмнөх {role_label}-ийн эрхийг "
                            "өөрчлөх эсвэл идэвхгүй болгоно уу."
                        )
                    }
                )

        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = {
            "id": self.user.id,
            "username": self.user.username,
            "email": self.user.email,
            "role": getattr(self.user, "role", "RESEARCHER"),
            "first_name": self.user.first_name,
            "last_name": self.user.last_name,
        }
        return data


class AuditLogSerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(
        source="get_category_display", read_only=True
    )
    action_display = serializers.CharField(source="get_action_display", read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor",
            "actor_name",
            "actor_role",
            "category",
            "category_display",
            "action",
            "action_display",
            "target_type",
            "target_id",
            "target_label",
            "description",
            "details",
            "ip_address",
            "created_at",
        ]
