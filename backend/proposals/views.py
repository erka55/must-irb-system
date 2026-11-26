# Файлын хамгийн дээд талын импорт хэсэгт нэмэх:
import io
import os
import zipfile
from urllib.parse import quote
from django.http import HttpResponse
import uuid
from django.contrib.auth import get_user_model
from django.db.models import Count, Q, F
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from notifications.models import Notification
from .models import Proposal
from .serializers import ProposalSerializer

User = get_user_model()


class ProposalViewSet(viewsets.ModelViewSet):
    serializer_class = ProposalSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user

        if not user or user.is_anonymous:
            return Proposal.objects.none()

        user_role = getattr(user, "role", "").upper()

        # 1. Үндсэн QuerySet-ийг хэрэглэгчийн дүрээр тодорхойлох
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

        # 1.5 Архивын төлөвөөр шүүх (?is_archived=true эсвэл ?is_archived=false)
        is_archived_param = self.request.query_params.get("is_archived", None)
        if is_archived_param == "true":
            base_queryset = base_queryset.filter(is_archived=True).order_by(
                "-archived_at"
            )
        elif is_archived_param == "false":
            base_queryset = base_queryset.filter(is_archived=False)

        # 2. Хурал товлох модалын шүүлтүүр (ready_for_meeting)
        ready_for_meeting = self.request.query_params.get("ready_for_meeting", None)
        if ready_for_meeting == "true":
            base_queryset = base_queryset.filter(
                status="UNDER_REVIEW", is_archived=False
            ).annotate(total_assignments=Count("reviewers", distinct=True))

            ready_ids = []
            for proposal in base_queryset:
                total_reviewers = proposal.reviewers.count()
                if total_reviewers == 0:
                    continue

                completed_count = 0
                for reviewer in proposal.reviewers.all():
                    latest_review = (
                        proposal.reviews.filter(reviewer=reviewer)
                        .order_by("-updated_at")
                        .first()
                    )
                    if latest_review and latest_review.is_completed:
                        completed_count += 1

                if total_reviewers == completed_count:
                    ready_ids.append(proposal.id)

            base_queryset = Proposal.objects.filter(id__in=ready_ids).order_by(
                "-updated_at"
            )

        return base_queryset

    def perform_create(self, serializer):
        user = self.request.user
        app_no = f"IRB-2026-{uuid.uuid4().hex[:6].upper()}"
        serializer.save(researcher=user, application_no=app_no)

    @action(detail=True, methods=["post"], url_path="assign-reviewer")
    def assign_reviewer(self, request, pk=None):
        # Зөвхөн Нарийн бичиг, Дарга томилох эрхтэй
        if getattr(request.user, "role", "") not in [
            "CHAIR",
            "SECRETARY",
        ]:
            return Response(
                {
                    "error": "Зөвхөн Нарийн бичиг болон Дарга шүүмжлэгчийг томилох эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        proposal = self.get_object()

        # Төлөв шалгах: Зөвхөн илгээгдсэн эсвэл хянагдаж буй төсөлд л шүүмжлэгч томилно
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

        # --- АШИГ СОНИРХЛЫН ЗӨРЧЛИЙН ШАЛГАЛТ (COI Check) ---
        if proposal.researcher_id == reviewer.id:
            return Response(
                {
                    "error": "Ашиг сонирхлын зөрчил: Судлаач өөрийн оруулсан төсөлд шүүмжлэгчээр томилогдох боломжгүй!"
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        # ---------------------------------------------------

        # Шүүмжлэгчийг proposal-д нэмэх (ManyToMany)
        proposal.reviewers.add(reviewer)

        # Статусыг хянагдаж байгаа (UNDER_REVIEW) болгох
        if hasattr(proposal, "status") and proposal.status != "UNDER_REVIEW":
            proposal.status = "UNDER_REVIEW"
            proposal.save()

        # Мэдэгдэл үүсгэх
        try:
            Notification.objects.create(
                recipient=reviewer,
                title="Шинэ судалгааны хүсэлт томилогдлоо",
                message=f"Та '{proposal.title[:30]}' хүсэлтэд шүүмжлэгчээр томилогдлоо.",
            )
        except Exception as e:
            print("Notification error:", e)

        serializer = self.get_serializer(proposal)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(
        detail=True,
        methods=["post"],
        url_path="remove-reviewer",
        permission_classes=[permissions.IsAuthenticated],
    )
    def remove_reviewer(self, request, pk=None):
        # Зөвхөн Нарийн бичиг, Дарга хасах эрхтэй
        if getattr(request.user, "role", "") not in [
            "CHAIR",
            "SECRETARY",
        ]:
            return Response(
                {"error": "Зөвхөн Нарийн бичиг болон Дарга шүүмжлэгчийг хасах эрхтэй."},
                status=status.HTTP_403_FORBIDDEN,
            )

        proposal = self.get_object()

        # Төлөв шалгах: Хурлын шийдвэр гарсан үед шүүмжлэгч хасахыг хориглоно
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

        # 1. Review моделиос устгах (хэрэв байгаа бол)
        from reviews.models import Review

        Review.objects.filter(proposal=proposal, reviewer=reviewer).delete()

        # 2. Proposal-ийн reviewers M2M талбараас хасах (хэрэв байгаа бол)
        if hasattr(proposal, "reviewers"):
            proposal.reviewers.remove(reviewer)

        # Төслийн төлөвийг шинэчлэх (Хэрэв ямар ч шүүмжлэгч үлдээгүй бол төлөвийг буцааж SUBMITTED болгож болно)
        if hasattr(proposal, "reviewers") and proposal.reviewers.count() == 0:
            proposal.status = "SUBMITTED"
            proposal.save()

        return Response(
            {"detail": "Шүүмжлэгч амжилттай хасагдлаа."}, status=status.HTTP_200_OK
        )

    @action(detail=True, methods=["post"], url_path="submit")
    def submit_proposal(self, request, pk=None):
        """Ноорог (DRAFT) эсвэл засварт буцсан (REVISION_REQUIRED) төслийг албан ёсоор илгээх"""
        proposal = self.get_object()

        # Зөвхөн Судлаач өөрөө л төслөө илгээх эрхтэй
        if request.user != proposal.researcher:
            return Response(
                {"detail": "Та зөвхөн өөрийн үүсгэсэн төслийг илгээх эрхтэй."},
                status=status.HTTP_403_FORBIDDEN,
            )

        # Зөвхөн DRAFT эсвэл REVISION_REQUIRED үед л илгээж болно
        if proposal.status not in ["DRAFT", "REVISION_REQUIRED"]:
            return Response(
                {
                    "detail": f"Энэ төслийг илгээх боломжгүй (Одоогийн төлөв: {proposal.get_status_display()})."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if proposal.status == "REVISION_REQUIRED":
            # 1. Засварлаад буцааж байгаа бол шууд ХЯНАГДАЖ БАЙГАА (UNDER_REVIEW) руу шилжинэ
            proposal.status = "UNDER_REVIEW"
            message = (
                "Засварласан төсөл амжилттай илгээгдлээ. Шүүмжлэгчид дахин хянах болно."
            )

            # 2. Шүүмжлэгчид дахин хянаж шийдвэр оруулах боломжтой болгож review-үүдийг нээнэ
            from reviews.models import Review

            Review.objects.filter(proposal=proposal).update(is_completed=False)

            # 3. Шүүмжлэгчид рүү дахин хянах шаардлагатай тухай мэдэгдэл илгээх
            for reviewer in proposal.reviewers.all():
                try:
                    Notification.objects.create(
                        recipient=reviewer,
                        title="Төслийн засвар хийгдлээ",
                        message=f"'{proposal.title[:30]}' төсөлд судлаач засвар оруулсан тул дахин хянана уу.",
                    )
                except Exception as e:
                    print("Notification error:", e)

        else:
            # Шинэ төсөл (DRAFT) илгээж байгаа бол SUBMITTED (Нарийн бичиг рүү) очино
            proposal.status = "SUBMITTED"
            message = "Төсөл амжилттай илгээгдлээ. Нарийн бичиг шалгаж эхлэх болно."

        proposal.save()

        return Response(
            {
                "detail": message,
                "status": proposal.status,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], url_path="archive")
    def archive_proposal(self, request, pk=None):
        """Шийдвэр гарч, сканнердсан албан бичиг орсон төслийг архивт шилжүүлэх"""
        if getattr(request.user, "role", "").upper() not in ["CHAIR", "SECRETARY"]:
            return Response(
                {
                    "detail": "Зөвхөн Хорооны дарга болон Нарийн бичиг төслийг архивлах эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        proposal = self.get_object()

        if proposal.is_archived:
            return Response(
                {"detail": "Энэ төсөл аль хэдийн архивлагдсан байна."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 1. Эцсийн шийдвэр гарсан эсэхийг шалгах
        if proposal.status not in ["APPROVED", "REJECTED"]:
            return Response(
                {
                    "detail": "Зөвхөн хурлын эцсийн шийдвэр гарсан (Батлагдсан эсвэл Татгалзсан) төслийг архивлана."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 2. Гарын үсэг, тамгатай эцсийн албан бичиг (scanned_pdf) орсон эсэхийг шалгах
        has_signed_letter = (
            proposal.final_decisions.filter(decision_letter__scanned_pdf__isnull=False)
            .exclude(decision_letter__scanned_pdf="")
            .exists()
        )
        if not has_signed_letter:
            return Response(
                {
                    "detail": "Архивлахын өмнө гарын үсэг, тамгатай эцсийн албан бичгийн PDF файлыг заавал оруулсан байх шаардлагатай."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        today = timezone.localdate()

        # Журмын дагуу 5 жил хадгалах хугацаа тооцоолох (Өндөр жилийг тооцсон)
        try:
            retention_date = today.replace(year=today.year + 5)
        except ValueError:
            retention_date = today.replace(year=today.year + 5, day=28)

        proposal.is_archived = True
        proposal.archive_number = f"ARC-{now.year}-{proposal.id:04d}"
        proposal.archived_at = now
        proposal.archived_by = request.user
        proposal.retention_until = retention_date
        proposal.archive_notes = request.data.get("archive_notes", "")
        proposal.save()

        serializer = self.get_serializer(proposal)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="unarchive")
    def unarchive_proposal(self, request, pk=None):
        """Давж заалдах эсвэл дахин хянах үед Даргын эрхээр архиваас сэргээх"""
        if getattr(request.user, "role", "").upper() != "CHAIR":
            return Response(
                {"detail": "Зөвхөн Хорооны дарга архиваас сэргээх эрхтэй."},
                status=status.HTTP_403_FORBIDDEN,
            )

        proposal = self.get_object()

        if not proposal.is_archived:
            return Response(
                {"detail": "Энэ төсөл архивлагдаагүй байна."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        proposal.is_archived = False
        proposal.archive_number = None
        proposal.archived_at = None
        proposal.archived_by = None
        proposal.retention_until = None
        proposal.save()

        serializer = self.get_serializer(proposal)
        return Response(serializer.data, status=status.HTTP_200_OK)

    # ProposalViewSet дотор unarchive_proposal-ийн доор нэмэх:

    @action(detail=True, methods=["patch"], url_path="update-archive")
    def update_archive(self, request, pk=None):
        """Архивлагдсан төслийн архивын дугаар болон байршил/тэмдэглэлийг засах"""
        if getattr(request.user, "role", "").upper() not in ["CHAIR", "SECRETARY"]:
            return Response(
                {
                    "detail": "Зөвхөн Хорооны дарга болон Нарийн бичиг архивын мэдээлэл засах эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        proposal = self.get_object()

        if not proposal.is_archived:
            return Response(
                {"detail": "Зөвхөн архивлагдсан төслийн мэдээллийг засах боломжтой."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if "archive_number" in request.data:
            new_archive_no = str(request.data.get("archive_number", "")).strip()
            if not new_archive_no:
                return Response(
                    {"detail": "Архивын бүртгэлийн дугаар хоосон байж болохгүй."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if (
                Proposal.objects.filter(archive_number=new_archive_no)
                .exclude(pk=proposal.pk)
                .exists()
            ):
                return Response(
                    {"detail": "Энэ архивын дугаар өөр төсөл дээр бүртгэлтэй байна."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            proposal.archive_number = new_archive_no

        if "archive_notes" in request.data:
            proposal.archive_notes = request.data.get("archive_notes", "")

        proposal.save()
        serializer = self.get_serializer(proposal)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["get"], url_path="export-zip")
    def export_archive_zip(self, request, pk=None):
        """Төслийн архивын бүх баримт бичиг, шүүмж, шийдвэрийг нэг ZIP болгон татах"""
        user_role = (getattr(request.user, "role", "") or "").upper()
        if not (
            request.user.is_superuser or user_role in ["CHAIR", "SECRETARY", "ADMIN"]
        ):
            return Response(
                {"detail": "Танд архивын багц файл татах эрх байхгүй байна."},
                status=status.HTTP_403_FORBIDDEN,
            )

        proposal = self.get_object()

        # 1. Нэгдсэн бүртгэлийн текст файл бэлтгэх
        researcher_name = (
            proposal.researcher.get_full_name() or proposal.researcher.username
            if proposal.researcher
            else "-"
        )
        archived_by_name = (
            proposal.archived_by.get_full_name() or proposal.archived_by.username
            if proposal.archived_by
            else "-"
        )

        lines = [
            "====================================================================",
            "ШУТИС - СУДАЛГААНЫ АЖЛЫН ЁС ЗҮЙН ХЯНАЛТЫН ХОРОО (MUST IRB)",
            "АРХИВЫН БАРИМТ БИЧГИЙН НЭГДСЭН БҮРТГЭЛ",
            "====================================================================",
            f"Архивын бүртгэлийн дугаар : {proposal.archive_number or 'Архивлагдаагүй'}",
            f"Архивласан огноо          : {proposal.archived_at.strftime('%Y-%m-%d %H:%M') if proposal.archived_at else '-'}",
            f"Архивласан ажилтан        : {archived_by_name}",
            f"Хадгалах хугацаа (5 жил)  : {proposal.retention_until or '-'} хүртэл",
            f"Архивын байршил/тэмдэглэл : {proposal.archive_notes or '-'}",
            "",
            "--- 1. СУДАЛГААНЫ ТӨСЛИЙН ЕРӨНХИЙ МЭДЭЭЛЭЛ ---",
            f"Хүсэлтийн дугаар  : {proposal.application_no}",
            f"Судалгааны сэдэв  : {proposal.title}",
            f"Судлаач           : {researcher_name} ({getattr(proposal.researcher, 'email', '')})",
            f"Эрсдэлийн түвшин  : {proposal.get_review_level_display()}",
            f"Эцсийн төлөв      : {proposal.get_status_display()}",
            f"Бүртгэсэн огноо   : {proposal.created_at.strftime('%Y-%m-%d %H:%M') if proposal.created_at else '-'}",
            "",
            "Товч хураангуй:",
            proposal.summary or "-",
            "",
            "Арга зүй:",
            proposal.methodology or "-",
            "",
            "--- 2. ШҮҮМЖЛЭГЧДИЙН ҮНЭЛГЭЭ, ДҮГНЭЛТ ---",
        ]

        # order_by("id") ашигласнаар талбарын нэр зөрөх эрсдэлгүй
        reviews = proposal.reviews.all().order_by("id")
        if reviews.exists():
            for idx, rev in enumerate(reviews, start=1):
                rev_name = (
                    rev.reviewer.get_full_name() or rev.reviewer.username
                    if rev.reviewer
                    else "-"
                )
                dec_disp = (
                    rev.get_decision_display()
                    if hasattr(rev, "get_decision_display")
                    else getattr(rev, "decision", "-")
                )
                lines.extend(
                    [
                        f"[{idx}] Шүүмжлэгч: {rev_name} | Шийдвэр: {dec_disp}",
                        f"    Тайлбар: {rev.comments or '-'}",
                        "",
                    ]
                )
        else:
            lines.append("Шүүмжийн бүртгэл байхгүй.\n")

        lines.append("--- 3. ХУРЛЫН ШИЙДВЭР БА ПРОТОКОЛ ---")
        decisions = proposal.final_decisions.all().order_by("id")
        if decisions.exists():
            for idx, dec in enumerate(decisions, start=1):
                meeting_title = dec.meeting.title if dec.meeting else "-"
                lines.extend(
                    [
                        f"[{idx}] Хурал: {meeting_title} | Шийдвэр: {dec.get_decision_display()}",
                        f"    Огноо: {dec.created_at.strftime('%Y-%m-%d %H:%M') if dec.created_at else '-'}",
                        f"    Хурлын тэмдэглэл: {dec.meeting_minutes or '-'}",
                        "",
                    ]
                )
        else:
            lines.append("Хурлын шийдвэрийн бүртгэл байхгүй.\n")

        # 2. Санах ойд ZIP файл угсрах
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
            zip_file.writestr(
                "00_Archiviin_Burtgel.txt", "\n".join(lines).encode("utf-8")
            )

            # Хавсралт материалууд
            for idx, doc in enumerate(proposal.documents.all(), start=1):
                try:
                    if doc.file and os.path.exists(doc.file.path):
                        orig_name = os.path.basename(doc.file.name)
                        arc_path = f"01_Havsralt_Materialuud/{idx:02d}_{doc.document_type}_{orig_name}"
                        zip_file.write(doc.file.path, arc_path)
                except Exception as e:
                    print("Document zip error:", e)

            # Хурлын протокол болон Гарын үсэг, тамгатай албан бичиг
            for idx, dec in enumerate(decisions, start=1):
                try:
                    if dec.protocol_file and os.path.exists(dec.protocol_file.path):
                        orig_proto = os.path.basename(dec.protocol_file.name)
                        zip_file.write(
                            dec.protocol_file.path,
                            f"02_Hurliin_Protokol/{idx:02d}_{orig_proto}",
                        )
                except Exception as e:
                    print("Protocol zip error:", e)

                try:
                    letter = getattr(dec, "decision_letter", None)
                    if (
                        letter
                        and letter.scanned_pdf
                        and os.path.exists(letter.scanned_pdf.path)
                    ):
                        orig_letter = os.path.basename(letter.scanned_pdf.name)
                        zip_file.write(
                            letter.scanned_pdf.path,
                            f"03_Alban_Bichig/{idx:02d}_{orig_letter}",
                        )
                except Exception as e:
                    print("Decision letter zip error:", e)

        buffer.seek(0)
        raw_prefix = (
            proposal.archive_number
            or proposal.application_no
            or f"proposal_{proposal.id}"
        )
        safe_utf8_name = f"{raw_prefix}.zip".replace("/", "_")
        # Кирилл болон тусгай тэмдэгтээс болж header гацахаас сэргийлнэ
        ascii_fallback = (
            safe_utf8_name.encode("ascii", "ignore").decode("ascii").strip()
            or f"IRB_Archive_{proposal.id}.zip"
        )

        response = HttpResponse(buffer.getvalue(), content_type="application/zip")
        response["Content-Disposition"] = (
            f"attachment; filename=\"{ascii_fallback}\"; filename*=UTF-8''{quote(safe_utf8_name)}"
        )
        return response


class ProposalDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Proposal.objects.all()
    serializer_class = ProposalSerializer
    permission_classes = [permissions.IsAuthenticated]
