import uuid
from urllib.parse import quote
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from reviews.models import Review
from .models import PostApprovalReport, Proposal
from .serializers import PostApprovalReportSerializer, ProposalSerializer
from .services import (
    ProposalActionError,
    archive_proposal_record,
    build_proposal_archive_zip,
    filter_ready_for_meeting,
    notify_users,
    unarchive_proposal_record,
    update_proposal_archive_metadata,
)

User = get_user_model()


class ProposalViewSet(viewsets.ModelViewSet):
    serializer_class = ProposalSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if not user or user.is_anonymous:
            return Proposal.objects.none()

        user_role = getattr(user, "role", "").upper()

        if user_role == "RESEARCHER":
            base_queryset = Proposal.objects.filter(researcher=user).order_by(
                "-created_at"
            )
        elif user_role in ["CHAIR", "SECRETARY", "REVIEWER"]:
            base_queryset = Proposal.objects.filter(
                Q(researcher=user) | ~Q(status="DRAFT")
            ).order_by("-created_at")
        elif user.is_superuser or user_role == "ADMIN":
            base_queryset = Proposal.objects.all().order_by("-created_at")
        else:
            return Proposal.objects.none()

        is_archived_param = self.request.query_params.get("is_archived")
        if is_archived_param == "true":
            base_queryset = base_queryset.filter(is_archived=True).order_by(
                "-archived_at"
            )
        elif is_archived_param == "false":
            base_queryset = base_queryset.filter(is_archived=False)

        if self.request.query_params.get("ready_for_meeting") == "true":
            base_queryset = filter_ready_for_meeting(base_queryset)

        return base_queryset

    def perform_create(self, serializer):
        app_no = f"IRB-2026-{uuid.uuid4().hex[:6].upper()}"
        serializer.save(researcher=self.request.user, application_no=app_no)

    @action(detail=True, methods=["post"], url_path="assign-reviewer")
    def assign_reviewer(self, request, pk=None):
        if getattr(request.user, "role", "") not in ["CHAIR", "SECRETARY"]:
            return Response(
                {
                    "error": "Зөвхөн Нарийн бичиг болон Дарга шүүмжлэгчийг томилох эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        proposal = self.get_object()
        if proposal.status not in ["SUBMITTED", "UNDER_REVIEW"]:
            return Response(
                {
                    "detail": "Хурлын шийдвэр гарсан эсвэл хянагдаж дууссан төсөлд шүүмжлэгч томилох боломжгүй."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        reviewer_id = request.data.get("reviewer_id")
        if not reviewer_id:
            return Response(
                {"error": "reviewer_id шаардлагатай."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            reviewer = User.objects.get(id=reviewer_id)
        except User.DoesNotExist:
            return Response(
                {"error": "Сонгосон шүүмжлэгч олдсонгүй."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if proposal.researcher_id == reviewer.id:
            return Response(
                {
                    "error": "Ашиг сонирхлын зөрчил: Судлаач өөрийн оруулсан төсөлд шүүмжлэгчээр томилогдох боломжгүй!"
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        proposal.reviewers.add(reviewer)
        if proposal.status != "UNDER_REVIEW":
            proposal.status = "UNDER_REVIEW"
            proposal.save()

        notify_users(
            [reviewer],
            "Шинэ судалгааны хүсэлт томилогдлоо",
            f"Та '{proposal.title[:30]}' хүсэлтэд шүүмжлэгчээр томилогдлоо.",
        )

        return Response(self.get_serializer(proposal).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="remove-reviewer")
    def remove_reviewer(self, request, pk=None):
        if getattr(request.user, "role", "") not in ["CHAIR", "SECRETARY"]:
            return Response(
                {"error": "Зөвхөн Нарийн бичиг болон Дарга шүүмжлэгчийг хасах эрхтэй."},
                status=status.HTTP_403_FORBIDDEN,
            )

        proposal = self.get_object()
        if proposal.status not in ["SUBMITTED", "UNDER_REVIEW"]:
            return Response(
                {
                    "detail": "Хурлын шийдвэр гарсан эсвэл хянагдаж дууссан төслөөс шүүмжлэгч хасах боломжгүй."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        reviewer_id = request.data.get("reviewer_id")
        if not reviewer_id:
            return Response(
                {"error": "reviewer_id шаардлагатай."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            reviewer = User.objects.get(id=reviewer_id)
        except User.DoesNotExist:
            return Response(
                {"error": "Заасан ID-тай шүүмжлэгч олдсонгүй."},
                status=status.HTTP_404_NOT_FOUND,
            )

        Review.objects.filter(proposal=proposal, reviewer=reviewer).delete()
        proposal.reviewers.remove(reviewer)

        if proposal.reviewers.count() == 0:
            proposal.status = "SUBMITTED"
            proposal.save()

        return Response(
            {"detail": "Шүүмжлэгч амжилттай хасагдлаа."}, status=status.HTTP_200_OK
        )

    @action(detail=True, methods=["post"], url_path="submit")
    def submit_proposal(self, request, pk=None):
        """Ноорог (DRAFT) эсвэл засварт буцсан (REVISION_REQUIRED) төслийг албан ёсоор илгээх"""
        proposal = self.get_object()

        if request.user != proposal.researcher:
            return Response(
                {"detail": "Та зөвхөн өөрийн үүсгэсэн төслийг илгээх эрхтэй."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if proposal.status not in ["DRAFT", "REVISION_REQUIRED"]:
            return Response(
                {
                    "detail": f"Энэ төслийг илгээх боломжгүй (Одоогийн төлөв: {proposal.get_status_display()})."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if proposal.status == "REVISION_REQUIRED":
            proposal.status = "UNDER_REVIEW"
            message = (
                "Засварласан төсөл амжилттай илгээгдлээ. Шүүмжлэгчид дахин хянах болно."
            )
            Review.objects.filter(proposal=proposal).update(is_completed=False)
            notify_users(
                proposal.reviewers.all(),
                "Төслийн засвар хийгдлээ",
                f"'{proposal.title[:30]}' төсөлд судлаач засвар оруулсан тул дахин хянана уу.",
            )
        else:
            proposal.status = "SUBMITTED"
            message = "Төсөл амжилттай илгээгдлээ. Нарийн бичиг шалгаж эхлэх болно."

        proposal.save()
        return Response(
            {"detail": message, "status": proposal.status}, status=status.HTTP_200_OK
        )

    # --- POST-APPROVAL ТАЙЛАН БА ХЯНАЛТ ---
    @action(
        detail=True,
        methods=["get", "post"],
        url_path="post-approval-reports",
        parser_classes=[MultiPartParser, FormParser, JSONParser],
    )
    def post_approval_reports(self, request, pk=None):
        """Зөвшөөрөгдсөн төсөл дээр тайлан болон хугацаа сунгах хүсэлт илгээх"""
        proposal = self.get_object()

        if request.method == "GET":
            reports = proposal.post_approval_reports.all().order_by("-created_at")
            serializer = PostApprovalReportSerializer(
                reports, many=True, context={"request": request}
            )
            return Response(serializer.data, status=status.HTTP_200_OK)

        if proposal.researcher_id != request.user.id:
            return Response(
                {
                    "detail": "Зөвхөн тухайн төслийн судлаач зөвшөөрлийн дараах тайлан илгээх эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if proposal.status != Proposal.Status.APPROVED:
            return Response(
                {
                    "detail": "Зөвхөн батлагдсан (APPROVED) төлөвтэй төсөл дээр тайлан илгээх боломжтой."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = PostApprovalReportSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        report = serializer.save(proposal=proposal, submitted_by=request.user)

        is_urgent = report.report_type == PostApprovalReport.ReportType.ADVERSE_EVENT
        notif_title = (
            "🚨 ЯАРАЛТАЙ МЭДЭГДЭЛ (48 цаг): Зөвшөөрлийн дараах тайлан"
            if is_urgent
            else f"Шинэ {report.get_report_type_display()}"
        )
        notif_msg = (
            f"'{proposal.application_no} - {proposal.title[:40]}' төсөл дээр "
            f"судлаач '{report.title}' ({report.get_report_type_display()}) илгээлээ."
        )
        notify_users(
            User.objects.filter(role__in=["CHAIR", "SECRETARY"]), notif_title, notif_msg
        )

        return Response(
            PostApprovalReportSerializer(report, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=False,
        methods=["post"],
        url_path=r"post-approval-reports/(?P<report_id>\d+)/review",
    )
    def review_post_approval_report(self, request, report_id=None):
        """Хорооны дарга эсвэл Нарийн бичиг зөвшөөрлийн дараах тайланг хянах"""
        user_role = (getattr(request.user, "role", "") or "").upper()
        if not (
            request.user.is_superuser or user_role in ["CHAIR", "SECRETARY", "ADMIN"]
        ):
            return Response(
                {
                    "detail": "Зөвхөн Хорооны дарга болон Нарийн бичиг тайланг хянах эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            report = PostApprovalReport.objects.select_related(
                "proposal", "submitted_by"
            ).get(pk=report_id)
        except PostApprovalReport.DoesNotExist:
            return Response(
                {"detail": "Тайлангийн бүртгэл олдсонгүй."},
                status=status.HTTP_404_NOT_FOUND,
            )

        new_status = request.data.get("status")
        valid_statuses = [
            PostApprovalReport.ReportStatus.ACKNOWLEDGED,
            PostApprovalReport.ReportStatus.REVISION_REQUIRED,
        ]
        if new_status not in valid_statuses:
            return Response(
                {
                    "detail": "Хяналтын төлөв буруу байна (ACKNOWLEDGED эсвэл REVISION_REQUIRED)."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        reviewer_comment = str(request.data.get("reviewer_comment", "")).strip()
        if (
            new_status == PostApprovalReport.ReportStatus.REVISION_REQUIRED
            and not reviewer_comment
        ):
            return Response(
                {
                    "detail": "Тодруулга шаардлагатай үед хорооны тэмдэглэл/тайлбар заавал бичнэ үү."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        report.status = new_status
        report.reviewer_comment = reviewer_comment
        report.reviewed_by = request.user
        report.reviewed_at = timezone.now()
        report.save()

        proposal = report.proposal
        if (
            new_status == PostApprovalReport.ReportStatus.ACKNOWLEDGED
            and report.report_type == PostApprovalReport.ReportType.EXTENSION
            and report.requested_extension_date
        ):
            proposal.approval_expires_at = report.requested_extension_date
            proposal.save(update_fields=["approval_expires_at", "updated_at"])

        notify_users(
            [report.submitted_by],
            f"Тайлан хянагдлаа: {report.get_status_display()}",
            f"Таны '{proposal.application_no}' төсөл дээр илгээсэн "
            f"'{report.title}' ({report.get_report_type_display()}) тайланд хороо хариу өглөө.",
        )

        return Response(
            PostApprovalReportSerializer(report, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )

    # --- АРХИВЫН ҮЙЛДЛҮҮД ---
    @action(detail=True, methods=["post"], url_path="archive")
    def archive_proposal(self, request, pk=None):
        if getattr(request.user, "role", "").upper() not in ["CHAIR", "SECRETARY"]:
            return Response(
                {
                    "detail": "Зөвхөн Хорооны дарга болон Нарийн бичиг төслийг архивлах эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            proposal = archive_proposal_record(
                self.get_object(),
                request.user,
                request.data.get("archive_notes", ""),
            )
        except ProposalActionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(self.get_serializer(proposal).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="unarchive")
    def unarchive_proposal(self, request, pk=None):
        if getattr(request.user, "role", "").upper() != "CHAIR":
            return Response(
                {"detail": "Зөвхөн Хорооны дарга архиваас сэргээх эрхтэй."},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            proposal = unarchive_proposal_record(self.get_object())
        except ProposalActionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(self.get_serializer(proposal).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["patch"], url_path="update-archive")
    def update_archive(self, request, pk=None):
        if getattr(request.user, "role", "").upper() not in ["CHAIR", "SECRETARY"]:
            return Response(
                {
                    "detail": "Зөвхөн Хорооны дарга болон Нарийн бичиг архивын мэдээлэл засах эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            proposal = update_proposal_archive_metadata(self.get_object(), request.data)
        except ProposalActionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(self.get_serializer(proposal).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["get"], url_path="export-zip")
    def export_archive_zip(self, request, pk=None):
        user_role = (getattr(request.user, "role", "") or "").upper()
        if not (
            request.user.is_superuser or user_role in ["CHAIR", "SECRETARY", "ADMIN"]
        ):
            return Response(
                {"detail": "Танд архивын багц файл татах эрх байхгүй байна."},
                status=status.HTTP_403_FORBIDDEN,
            )

        zip_bytes, ascii_fallback, safe_utf8_name = build_proposal_archive_zip(
            self.get_object()
        )
        response = HttpResponse(zip_bytes, content_type="application/zip")
        response["Content-Disposition"] = (
            f"attachment; filename=\"{ascii_fallback}\"; filename*=UTF-8''{quote(safe_utf8_name)}"
        )
        return response


class ProposalDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Proposal.objects.all()
    serializer_class = ProposalSerializer
    permission_classes = [permissions.IsAuthenticated]
