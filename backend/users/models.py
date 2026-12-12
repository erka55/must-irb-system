# backend/users/models.py
from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        RESEARCHER = "RESEARCHER", "Судлаач / Багш, Оюутан"
        SECRETARY = "SECRETARY", "Ёс зүйн хорооны Нарийн бичиг"
        REVIEWER = "REVIEWER", "Шүүмжлэгч / Гишүүн"
        CHAIR = "CHAIR", "Ёс зүйн хорооны Дарга"
        ADMIN = "ADMIN", "Системийн Администратор"

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.RESEARCHER,
        verbose_name="Хэрэглэгчийн үүрэг",
    )
    phone_number = models.CharField(
        max_length=20, blank=True, null=True, verbose_name="Утасны дугаар"
    )
    department = models.CharField(
        max_length=100, blank=True, null=True, verbose_name="Сургууль / Тэнхим / Салбар"
    )

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"

    def get_full_name(self):
        full_name = f"{self.first_name} {self.last_name}".strip()
        return full_name if full_name else self.username


class AuditLog(models.Model):
    class Category(models.TextChoices):
        AUTH = "AUTH", "Нэвтрэлт"
        USER = "USER", "Хэрэглэгч ба Эрх"
        PROPOSAL = "PROPOSAL", "Төсөл ба Архив"
        MEETING = "MEETING", "Хурал ба Шийдвэр"
        SYSTEM = "SYSTEM", "Систем"

    class Action(models.TextChoices):
        USER_LOGIN = "USER_LOGIN", "Системд нэвтэрсэн"
        USER_CREATED = "USER_CREATED", "Шинэ хэрэглэгч бүртгэсэн"
        USER_UPDATED = "USER_UPDATED", "Хэрэглэгчийн мэдээлэл зассан"
        ROLE_CHANGED = "ROLE_CHANGED", "Хэрэглэгчийн эрх өөрчилсөн"
        USER_STATUS_CHANGED = "USER_STATUS_CHANGED", "Хэрэглэгчийн төлөв өөрчилсөн"
        USER_DELETED = "USER_DELETED", "Хэрэглэгчийг бүрмөсөн устгасан"
        PASSWORD_RESET = "PASSWORD_RESET", "Нууц үг шинэчилсэн"
        PROPOSAL_CREATED = "PROPOSAL_CREATED", "Шинэ төсөл бүртгэсэн"
        PROPOSAL_STATUS_CHANGED = "PROPOSAL_STATUS_CHANGED", "Төслийн төлөв өөрчлөгдсөн"
        PROPOSAL_ARCHIVED = "PROPOSAL_ARCHIVED", "Төслийг архивт шилжүүлсэн"
        PROPOSAL_UNARCHIVED = "PROPOSAL_UNARCHIVED", "Төслийг архиваас сэргээсэн"
        MEETING_CREATED = "MEETING_CREATED", "Шинэ хурал товлосон"
        MEETING_UPDATED = "MEETING_UPDATED", "Хурлын төлөв өөрчлөгдсөн"
        DECISION_RECORDED = "DECISION_RECORDED", "Хурлын шийдвэр бүртгэсэн"
        LETTER_FINALIZED = "LETTER_FINALIZED", "Албан бичиг эцэслэн баталгаажуулсан"

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
        verbose_name="Үйлдэл хийсэн хэрэглэгч",
    )
    actor_name = models.CharField(
        max_length=150, blank=True, default="", verbose_name="Хэрэглэгчийн нэр"
    )
    actor_role = models.CharField(
        max_length=30, blank=True, default="", verbose_name="Тухайн үеийн эрх"
    )
    category = models.CharField(
        max_length=20,
        choices=Category.choices,
        default=Category.SYSTEM,
        db_index=True,
        verbose_name="Ангилал",
    )
    action = models.CharField(
        max_length=40,
        choices=Action.choices,
        db_index=True,
        verbose_name="Үйлдлийн төрөл",
    )
    target_type = models.CharField(
        max_length=50, blank=True, default="", verbose_name="Объектын төрөл"
    )
    target_id = models.CharField(
        max_length=50, blank=True, default="", verbose_name="Объектын ID"
    )
    target_label = models.CharField(
        max_length=255, blank=True, default="", verbose_name="Объектын нэр/дугаар"
    )
    description = models.TextField(verbose_name="Дэлгэрэнгүй тайлбар")
    details = models.JSONField(default=dict, blank=True, verbose_name="Нэмэлт өгөгдөл")
    ip_address = models.GenericIPAddressField(
        null=True, blank=True, verbose_name="IP хаяг"
    )
    created_at = models.DateTimeField(
        auto_now_add=True, db_index=True, verbose_name="Огноо, цаг"
    )

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Системийн үйлдлийн түүх"
        verbose_name_plural = "Системийн үйлдлийн түүхүүд"

    def __str__(self):
        return f"[{self.created_at:%Y-%m-%d %H:%M}] {self.actor_name or 'Систем'} - {self.get_action_display()}"
