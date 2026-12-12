# backend/users/views.py
from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView

from .audit import log_audit
from .models import AuditLog
from .serializers import AuditLogSerializer, UserSerializer

User = get_user_model()


class IsAdminUserRole(permissions.BasePermission):
    """Зөвхөн ADMIN рольтой эсвэл superuser хэрэглэгчид зөвшөөрнө."""

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and (getattr(user, "role", "") == "ADMIN" or user.is_superuser)
        )


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = {
            "id": self.user.id,
            "username": self.user.username,
            "email": self.user.email,
            "role": getattr(self.user, "role", ""),
            "first_name": self.user.first_name,
            "last_name": self.user.last_name,
        }
        return data


class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            user_data = response.data.get("user", {})
            user_id = user_data.get("id")
            logged_user = User.objects.filter(pk=user_id).first() if user_id else None
            username = user_data.get("username", request.data.get("username", ""))
            log_audit(
                category=AuditLog.Category.AUTH,
                action=AuditLog.Action.USER_LOGIN,
                description=f"@{username} хэрэглэгч системд амжилттай нэвтэрлээ.",
                actor=logged_user,
                actor_name=username,
                actor_role=user_data.get("role", ""),
                target_type="User",
                target_id=user_id or "",
                target_label=username,
                request=request,
            )
        return response


class UserProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)


class UserListView(generics.ListCreateAPIView):
    serializer_class = UserSerializer

    def get_permissions(self):
        if self.request.method == "POST":
            return [permissions.IsAuthenticated(), IsAdminUserRole()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        is_admin = getattr(user, "role", "") == "ADMIN" or user.is_superuser
        include_inactive = (
            self.request.query_params.get("include_inactive", "false").lower() == "true"
        )

        if is_admin and include_inactive:
            queryset = User.objects.all().order_by("-date_joined")
        else:
            queryset = User.objects.filter(is_active=True).order_by("id")

        role = self.request.query_params.get("role", None)
        if role:
            role_list = [r.strip().upper() for r in role.split(",")]
            queryset = queryset.filter(role__in=role_list)

        return queryset

    def perform_create(self, serializer):
        created_user = serializer.save()
        log_audit(
            category=AuditLog.Category.USER,
            action=AuditLog.Action.USER_CREATED,
            description=(
                f"Шинэ хэрэглэгч бүртгэгдлээ: @{created_user.username} "
                f"({created_user.get_role_display()})"
            ),
            actor=self.request.user,
            target_type="User",
            target_id=created_user.pk,
            target_label=created_user.username,
            details={
                "role": created_user.role,
                "email": created_user.email,
                "department": created_user.department,
            },
            request=self.request,
        )


class UserDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated, IsAdminUserRole]

    def perform_update(self, serializer):
        instance = self.get_object()
        old_role = instance.role
        old_active = instance.is_active
        old_department = instance.department

        updated_user = serializer.save()

        if old_role != updated_user.role:
            log_audit(
                category=AuditLog.Category.USER,
                action=AuditLog.Action.ROLE_CHANGED,
                description=(
                    f"@{updated_user.username} хэрэглэгчийн эрх '{old_role}' → "
                    f"'{updated_user.role}' ({updated_user.get_role_display()}) болж өөрчлөгдлээ."
                ),
                actor=self.request.user,
                target_type="User",
                target_id=updated_user.pk,
                target_label=updated_user.username,
                details={
                    "before": {"role": old_role},
                    "after": {"role": updated_user.role},
                },
                request=self.request,
            )
        elif old_active != updated_user.is_active:
            status_label = "Идэвхтэй" if updated_user.is_active else "Идэвхгүй"
            log_audit(
                category=AuditLog.Category.USER,
                action=AuditLog.Action.USER_STATUS_CHANGED,
                description=f"@{updated_user.username} бүртгэлийн төлөв '{status_label}' болж өөрчлөгдлээ.",
                actor=self.request.user,
                target_type="User",
                target_id=updated_user.pk,
                target_label=updated_user.username,
                details={
                    "before": {"is_active": old_active},
                    "after": {"is_active": updated_user.is_active},
                },
                request=self.request,
            )
        else:
            log_audit(
                category=AuditLog.Category.USER,
                action=AuditLog.Action.USER_UPDATED,
                description=f"@{updated_user.username} хэрэглэгчийн мэдээлэл шинэчлэгдлээ.",
                actor=self.request.user,
                target_type="User",
                target_id=updated_user.pk,
                target_label=updated_user.username,
                details={
                    "before": {"department": old_department},
                    "after": {"department": updated_user.department},
                },
                request=self.request,
            )

    def perform_destroy(self, instance):
        if instance == self.request.user:
            raise ValidationError(
                {
                    "detail": "Та өөрийн админ бүртгэлийг устгах эсвэл идэвхгүй болгох боломжгүй."
                }
            )

        permanent = (
            self.request.query_params.get("permanent", "false").lower() == "true"
        )
        target_id = instance.pk
        target_username = instance.username
        target_role = instance.role

        if permanent:
            proposals_rel = getattr(instance, "proposals", None)
            reviews_rel = getattr(instance, "assigned_reviews", None)

            proposal_count = proposals_rel.count() if proposals_rel is not None else 0
            review_count = reviews_rel.count() if reviews_rel is not None else 0

            if proposal_count > 0 or review_count > 0:
                raise ValidationError(
                    {
                        "detail": (
                            f"Энэ хэрэглэгчид {proposal_count} төсөл, {review_count} шүүмж бүртгэлтэй байгаа тул "
                            "бүрмөсөн устгах боломжгүй (судалгааны архив устах эрсдэлтэй). "
                            "Оронд нь 'Идэвхгүй болгох' товчийг ашиглана уу."
                        )
                    }
                )

            instance.delete()
            log_audit(
                category=AuditLog.Category.USER,
                action=AuditLog.Action.USER_DELETED,
                description=f"@{target_username} ({target_role}) хэрэглэгчийн бүртгэлийг системээс бүрмөсөн устгалаа.",
                actor=self.request.user,
                target_type="User",
                target_id=target_id,
                target_label=target_username,
                details={"deleted_role": target_role},
                request=self.request,
            )
            return

        instance.is_active = False
        instance.save(update_fields=["is_active"])
        log_audit(
            category=AuditLog.Category.USER,
            action=AuditLog.Action.USER_STATUS_CHANGED,
            description=f"@{target_username} хэрэглэгчийн бүртгэлийг идэвхгүй болголоо.",
            actor=self.request.user,
            target_type="User",
            target_id=target_id,
            target_label=target_username,
            details={"before": {"is_active": True}, "after": {"is_active": False}},
            request=self.request,
        )


class AdminResetPasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminUserRole]

    def post(self, request, pk):
        target_user = get_object_or_404(User, pk=pk)
        new_password = request.data.get("new_password", "").strip()

        if len(new_password) < 8:
            return Response(
                {"detail": "Шинэ нууц үг хамгийн багадаа 8 тэмдэгттэй байх ёстой."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_user.set_password(new_password)
        target_user.save(update_fields=["password"])

        log_audit(
            category=AuditLog.Category.USER,
            action=AuditLog.Action.PASSWORD_RESET,
            description=f"Админ @{target_user.username} хэрэглэгчийн нууц үгийг шинэчиллээ.",
            actor=request.user,
            target_type="User",
            target_id=target_user.pk,
            target_label=target_user.username,
            request=request,
        )

        return Response(
            {
                "detail": f"{target_user.username} хэрэглэгчийн нууц үг амжилттай шинэчлэгдлээ."
            }
        )


class AuditLogListView(APIView):
    """Зөвхөн Системийн Админ харах боломжтой үйлдлийн түүхийн жагсаалт"""

    permission_classes = [permissions.IsAuthenticated, IsAdminUserRole]

    def get(self, request):
        queryset = AuditLog.objects.all().order_by("-created_at")

        # Ангиллаар нэгдсэн тоо авах
        raw_counts = AuditLog.objects.values("category").annotate(total=Count("id"))
        summary = {
            "ALL": AuditLog.objects.count(),
            "AUTH": 0,
            "USER": 0,
            "PROPOSAL": 0,
            "MEETING": 0,
            "SYSTEM": 0,
        }
        for row in raw_counts:
            cat = row["category"]
            if cat in summary:
                summary[cat] = row["total"]

        # Шүүлтүүрүүд
        category = request.query_params.get("category", "").strip().upper()
        if category and category != "ALL":
            queryset = queryset.filter(category=category)

        action = request.query_params.get("action", "").strip().upper()
        if action:
            queryset = queryset.filter(action=action)

        date_from = request.query_params.get("date_from", "").strip()
        if date_from:
            queryset = queryset.filter(created_at__date__gte=date_from)

        date_to = request.query_params.get("date_to", "").strip()
        if date_to:
            queryset = queryset.filter(created_at__date__lte=date_to)

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(actor_name__icontains=search)
                | Q(target_label__icontains=search)
                | Q(description__icontains=search)
                | Q(ip_address__icontains=search)
            )

        try:
            limit = min(max(int(request.query_params.get("limit", 200)), 1), 500)
        except ValueError:
            limit = 200

        filtered_count = queryset.count()
        logs = queryset[:limit]
        serializer = AuditLogSerializer(logs, many=True)

        return Response(
            {
                "total": filtered_count,
                "summary": summary,
                "results": serializer.data,
            }
        )
