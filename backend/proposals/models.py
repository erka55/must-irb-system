# backend/proposals/models.py
from django.db import models
from django.conf import settings


class Proposal(models.Model):
    class ReviewLevel(models.TextChoices):
        EXEMPTED = "EXEMPTED", "Чөлөөлөгдөх (Маш бага эрсдэлтэй)"
        EXPEDITED = "EXPEDITED", "Хялбаршуулсан (Бага эрсдэлтэй)"
        FULL_BOARD = "FULL_BOARD", "Бүрэн хэлэлцүүлэг (Өндөр эрсдэлтэй)"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Ноорог"
        SUBMITTED = "SUBMITTED", "Илгээсэн (Хянагдаж байгаа)"
        UNDER_REVIEW = "UNDER_REVIEW", "Шүүмжлэгчдэд хуваарилсан"
        APPROVED = "APPROVED", "Батлагдсан / Зөвшөөрөгдсөн"
        REJECTED = "REJECTED", "Татгалзсан"
        REVISION_REQUIRED = "REVISION_REQUIRED", "Засвар шаардлагатай"

    application_no = models.CharField(
        max_length=30, unique=True, verbose_name="Хүсэлтийн дугаар"
    )
    title = models.CharField(max_length=255, verbose_name="Судалгааны сэдэв")
    summary = models.TextField(verbose_name="Товч хураангуй")
    methodology = models.TextField(verbose_name="Арга зүй")

    researcher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="proposals",
        verbose_name="Судлаач",
    )
    review_level = models.CharField(
        max_length=20,
        choices=ReviewLevel.choices,
        default=ReviewLevel.EXEMPTED,
        verbose_name="Эрсдэлийн түвшин",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        verbose_name="Төлөв",
    )
    reviewers = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        related_name="assigned_proposals",
        blank=True,
        verbose_name="Томилогдсон шүүмжлэгчид",
    )

    # --- ЗӨВШӨӨРЛИЙН ХУГАЦАА (Post-Approval хяналт) ---
    approved_at = models.DateTimeField(
        null=True, blank=True, verbose_name="Зөвшөөрөл батлагдсан огноо"
    )
    approval_expires_at = models.DateField(
        null=True, blank=True, verbose_name="Зөвшөөрлийн хүчинтэй хугацаа дуусах огноо"
    )
    # -------------------------------------------------

    # --- АРХИВЫН МЭДЭЭЛЭЛ (Журмын дагуу 5 жил хадгална) ---
    is_archived = models.BooleanField(default=False, verbose_name="Архивлагдсан эсэх")
    archive_number = models.CharField(
        max_length=50,
        unique=True,
        null=True,
        blank=True,
        verbose_name="Архивын бүртгэлийн дугаар",
    )
    archived_at = models.DateTimeField(
        null=True, blank=True, verbose_name="Архивласан огноо"
    )
    archived_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="archived_proposals",
        verbose_name="Архивласан ажилтан",
    )
    retention_until = models.DateField(
        null=True, blank=True, verbose_name="Хадгалах хугацаа дуусах огноо"
    )
    archive_notes = models.TextField(
        blank=True,
        null=True,
        verbose_name="Архивын тэмдэглэл (Цаасан баримтын шүүгээ/хавтасны дугаар г.м)",
    )
    # -------------------------------------------------------

    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Үүсгэсэн огноо")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Шинэчилсэн огноо")

    def __str__(self):
        return f"{self.application_no} - {self.title}"


class PostApprovalReport(models.Model):
    class ReportType(models.TextChoices):
        PROGRESS = "PROGRESS", "Явцын тайлан (6 сар тутам)"
        FINAL = "FINAL", "Эцсийн тайлан"
        ADVERSE_EVENT = "ADVERSE_EVENT", "Яаралтай мэдэгдэл (48 цагийн дотор)"
        EXTENSION = "EXTENSION", "Хугацаа сунгах хүсэлт"
        AMENDMENT = "AMENDMENT", "Судалгаанд өөрчлөлт оруулах хүсэлт"

    class ReportStatus(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Илгээсэн (Хянагдаж байгаа)"
        ACKNOWLEDGED = "ACKNOWLEDGED", "Хүлээн авсан / Зөвшөөрсөн"
        REVISION_REQUIRED = "REVISION_REQUIRED", "Тодруулга шаардлагатай"

    proposal = models.ForeignKey(
        Proposal,
        on_delete=models.CASCADE,
        related_name="post_approval_reports",
        verbose_name="Төсөл",
    )
    report_type = models.CharField(
        max_length=20,
        choices=ReportType.choices,
        default=ReportType.PROGRESS,
        verbose_name="Тайлан / Хүсэлтийн төрөл",
    )
    status = models.CharField(
        max_length=20,
        choices=ReportStatus.choices,
        default=ReportStatus.SUBMITTED,
        verbose_name="Хяналтын төлөв",
    )
    title = models.CharField(max_length=255, verbose_name="Гарчиг / Товч утга")
    content = models.TextField(verbose_name="Дэлгэрэнгүй тайлан / Үндэслэл")

    participants_enrolled = models.PositiveIntegerField(
        default=0,
        blank=True,
        verbose_name="Хамрагдсан оролцогчдын тоо",
    )
    adverse_events_occurred = models.BooleanField(
        default=False,
        verbose_name="Сөрөг нөлөө / Зөрчил илэрсэн эсэх",
    )
    requested_extension_date = models.DateField(
        null=True,
        blank=True,
        verbose_name="Сунгахыг хүссэн огноо",
    )
    attachment = models.FileField(
        upload_to="post_approval_reports/%Y/%m/",
        null=True,
        blank=True,
        verbose_name="Хавсралт баримт",
    )

    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="submitted_post_approval_reports",
        verbose_name="Илгээсэн судлаач",
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_post_approval_reports",
        verbose_name="Хянасан албан тушаалтан",
    )
    reviewer_comment = models.TextField(
        blank=True,
        null=True,
        verbose_name="Хорооны дүгнэлт / Тэмдэглэл",
    )
    reviewed_at = models.DateTimeField(
        null=True, blank=True, verbose_name="Хянасан огноо"
    )

    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Илгээсэн огноо")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Шинэчилсэн огноо")

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Зөвшөөрлийн дараах тайлан"
        verbose_name_plural = "Зөвшөөрлийн дараах тайлангууд"

    def __str__(self):
        return f"{self.proposal.application_no} - {self.get_report_type_display()} ({self.title})"
