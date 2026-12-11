# backend/users/views.py
from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView

from .serializers import UserSerializer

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


# 1. JWT Токен авахад хэрэглэгчийн ролийг JSON хариунд хавсаргах Custom Serializer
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


# 2. Шинэчилсэн Custom Token View
class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


# 3. Нэвтэрсэн хэрэглэгчийн өөрийн мэдээллийг авах View
class UserProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)


# 4. Хэрэглэгчдийн жагсаалт (GET) болон шинэ хэрэглэгч үүсгэх (POST - зөвхөн Админ)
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

        # Админ ?include_inactive=true дамжуулбал идэвхгүй хэрэглэгчдийг ч харна
        if is_admin and include_inactive:
            queryset = User.objects.all().order_by("-date_joined")
        else:
            queryset = User.objects.filter(is_active=True).order_by("id")

        role = self.request.query_params.get("role", None)
        if role:
            role_list = [r.strip().upper() for r in role.split(",")]
            queryset = queryset.filter(role__in=role_list)

        return queryset


# 5. Хэрэглэгчийн мэдээллийг засах, идэвхгүйжүүлэх болон бүрмөсөн устгах View (зөвхөн Админ)
class UserDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated, IsAdminUserRole]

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

        if permanent:
            # CASCADE-аар судалгааны түүх, архив устахаас хамгаалах шалгалт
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
            return

        # Энгийн DELETE үед идэвхгүй болгоно (Soft delete)
        instance.is_active = False
        instance.save(update_fields=["is_active"])


# 6. Админ хэрэглэгчийн нууц үгийг шинэчлэх View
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
        return Response(
            {
                "detail": f"{target_user.username} хэрэглэгчийн нууц үг амжилттай шинэчлэгдлээ."
            }
        )
