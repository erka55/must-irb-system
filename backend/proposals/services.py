import io
import os
import zipfile
from django.db.models import Count
from django.utils import timezone

from notifications.models import Notification
from .models import Proposal


class ProposalActionError(Exception):
    """Төслийн төлөв болон бизнес дүрмийн зөрчлийг илэрхийлэх алдаа"""


def notify_users(recipients, title: str, message: str) -> None:
    """Нэг болон түүнээс дээш хэрэглэгч рүү систем доторх мэдэгдэл илгээх"""
    for user in recipients:
        if not user:
            continue
        try:
            Notification.objects.create(
                recipient=user,
                title=title,
                message=message,
            )
        except Exception as exc:
            print("Notification error:", exc)


def filter_ready_for_meeting(base_queryset):
    """Бүх томилогдсон шүүмжлэгч нь дүгнэлтээ дуусгасан төслүүдийг шүүх"""
    candidates = base_queryset.filter(
        status="UNDER_REVIEW", is_archived=False
    ).annotate(total_assignments=Count("reviewers", distinct=True))

    ready_ids = []
    for proposal in candidates:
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

    return Proposal.objects.filter(id__in=ready_ids).order_by("-updated_at")


def archive_proposal_record(
    proposal: Proposal, user, archive_notes: str = ""
) -> Proposal:
    """Шийдвэр гарч, гарын үсэгтэй албан бичиг орсон төслийг 5 жилийн хугацаатай архивлах"""
    if proposal.is_archived:
        raise ProposalActionError("Энэ төсөл аль хэдийн архивлагдсан байна.")

    if proposal.status not in ["APPROVED", "REJECTED"]:
        raise ProposalActionError(
            "Зөвхөн хурлын эцсийн шийдвэр гарсан (Батлагдсан эсвэл Татгалзсан) төслийг архивлана."
        )

    has_signed_letter = (
        proposal.final_decisions.filter(decision_letter__scanned_pdf__isnull=False)
        .exclude(decision_letter__scanned_pdf="")
        .exists()
    )
    if not has_signed_letter:
        raise ProposalActionError(
            "Архивлахын өмнө гарын үсэг, тамгатай эцсийн албан бичгийн PDF файлыг заавал оруулсан байх шаардлагатай."
        )

    now = timezone.now()
    today = timezone.localdate()

    try:
        retention_date = today.replace(year=today.year + 5)
    except ValueError:
        retention_date = today.replace(year=today.year + 5, day=28)

    proposal.is_archived = True
    proposal.archive_number = f"ARC-{now.year}-{proposal.id:04d}"
    proposal.archived_at = now
    proposal.archived_by = user
    proposal.retention_until = retention_date
    proposal.archive_notes = archive_notes
    proposal.save()
    return proposal


def unarchive_proposal_record(proposal: Proposal) -> Proposal:
    """Архивлагдсан төслийг архиваас сэргээх"""
    if not proposal.is_archived:
        raise ProposalActionError("Энэ төсөл архивлагдаагүй байна.")

    proposal.is_archived = False
    proposal.archive_number = None
    proposal.archived_at = None
    proposal.archived_by = None
    proposal.retention_until = None
    proposal.save()
    return proposal


def update_proposal_archive_metadata(proposal: Proposal, data: dict) -> Proposal:
    """Архивын бүртгэлийн дугаар болон байршил/тэмдэглэлийг шинэчлэх"""
    if not proposal.is_archived:
        raise ProposalActionError(
            "Зөвхөн архивлагдсан төслийн мэдээллийг засах боломжтой."
        )

    if "archive_number" in data:
        new_archive_no = str(data.get("archive_number", "")).strip()
        if not new_archive_no:
            raise ProposalActionError("Архивын бүртгэлийн дугаар хоосон байж болохгүй.")
        if (
            Proposal.objects.filter(archive_number=new_archive_no)
            .exclude(pk=proposal.pk)
            .exists()
        ):
            raise ProposalActionError(
                "Энэ архивын дугаар өөр төсөл дээр бүртгэлтэй байна."
            )
        proposal.archive_number = new_archive_no

    if "archive_notes" in data:
        proposal.archive_notes = data.get("archive_notes", "")

    proposal.save()
    return proposal


def build_proposal_archive_zip(proposal: Proposal) -> tuple[bytes, str, str]:
    """Төслийн бүх баримт бичиг, шүүмж, шийдвэр, тайланг нэг ZIP багц болгон угсрах"""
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

    lines.append("--- 4. ЗӨВШӨӨРЛИЙН ДАРААХ ТАЙЛАН, ХЯНАЛТ ---")
    reports = proposal.post_approval_reports.all().order_by("id")
    if reports.exists():
        for idx, rep in enumerate(reports, start=1):
            lines.extend(
                [
                    f"[{idx}] {rep.get_report_type_display()} | Төлөв: {rep.get_status_display()}",
                    f"    Гарчиг: {rep.title} | Огноо: {rep.created_at.strftime('%Y-%m-%d %H:%M')}",
                    f"    Агуулга: {rep.content}",
                    f"    Хорооны тэмдэглэл: {rep.reviewer_comment or '-'}",
                    "",
                ]
            )
    else:
        lines.append("Зөвшөөрлийн дараах тайлангийн бүртгэл байхгүй.\n")

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
        zip_file.writestr("00_Archiviin_Burtgel.txt", "\n".join(lines).encode("utf-8"))

        for idx, doc in enumerate(proposal.documents.all(), start=1):
            try:
                if doc.file and os.path.exists(doc.file.path):
                    orig_name = os.path.basename(doc.file.name)
                    arc_path = f"01_Havsralt_Materialuud/{idx:02d}_{doc.document_type}_{orig_name}"
                    zip_file.write(doc.file.path, arc_path)
            except Exception as exc:
                print("Document zip error:", exc)

        for idx, dec in enumerate(decisions, start=1):
            try:
                if dec.protocol_file and os.path.exists(dec.protocol_file.path):
                    orig_proto = os.path.basename(dec.protocol_file.name)
                    zip_file.write(
                        dec.protocol_file.path,
                        f"02_Hurliin_Protokol/{idx:02d}_{orig_proto}",
                    )
            except Exception as exc:
                print("Protocol zip error:", exc)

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
            except Exception as exc:
                print("Decision letter zip error:", exc)

        for idx, rep in enumerate(reports, start=1):
            try:
                if rep.attachment and os.path.exists(rep.attachment.path):
                    orig_rep = os.path.basename(rep.attachment.name)
                    zip_file.write(
                        rep.attachment.path,
                        f"04_Post_Approval_Tailan/{idx:02d}_{rep.report_type}_{orig_rep}",
                    )
            except Exception as exc:
                print("Post approval report zip error:", exc)

    buffer.seek(0)
    raw_prefix = (
        proposal.archive_number or proposal.application_no or f"proposal_{proposal.id}"
    )
    safe_utf8_name = f"{raw_prefix}.zip".replace("/", "_")
    ascii_fallback = (
        safe_utf8_name.encode("ascii", "ignore").decode("ascii").strip()
        or f"IRB_Archive_{proposal.id}.zip"
    )
    return buffer.getvalue(), ascii_fallback, safe_utf8_name
