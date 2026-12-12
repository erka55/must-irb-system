# backend/users/urls.py
from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    AdminResetPasswordView,
    AuditLogListView,
    CustomTokenObtainPairView,
    UserDetailView,
    UserListView,
    UserProfileView,
)

app_name = "users"

urlpatterns = [
    # Токен авах болон шинэчлэх (Login / Refresh)
    path("token/", CustomTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    # Одоогийн нэвтэрсэн хэрэглэгчийн профайл татах эндпойнтууд
    path("me/", UserProfileView.as_view(), name="user_me"),
    path("profile/", UserProfileView.as_view(), name="user_profile"),
    # Системийн үйлдлийн түүх (Audit Log - зөвхөн Админ)
    path("audit-logs/", AuditLogListView.as_view(), name="audit_log_list"),
    # Хэрэглэгчдийн удирдлага
    path("", UserListView.as_view(), name="user_list"),
    path("<int:pk>/", UserDetailView.as_view(), name="user_detail"),
    path(
        "<int:pk>/reset-password/",
        AdminResetPasswordView.as_view(),
        name="user_reset_password",
    ),
]
