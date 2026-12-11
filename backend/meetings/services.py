from django.utils import timezone
from rest_framework import status

from notifications.models import Notification
from proposals.models import Proposal
from .models import DecisionLetter, DecisionLog, Meeting


class MeetingActionError(Exception):
    """Хурал болон албан бичгийн бизнес дүрмийн алдааг илэрхийлэх"""

    def __init__(self, detail: str, status_code: int = status.HTTP_400_BAD_REQUEST):
        self.detail = detail
        self.status_code = status_code
        super().__init__(detail)


def record_meeting_decision(
    meeting: Meeting,
    user,
    proposal_id,
    decision_val: str,
    minutes: str = "",
    protocol_file=None,
) -> DecisionLog:
    """Хурлаар хэлэлцсэн төслийн эцсийн шийдвэрийг бүртгэж, хурал болон төслийн төлөвийг шинэчлэх"""
    if not proposal_id or not decision_val:
        raise MeetingActionError("proposal_id болон decision шаардлагатай.")

    try:
        proposal = Proposal.objects.get(id=proposal_id)
    except Proposal.DoesNotExist:
        raise MeetingActionError(
            "Заасан Proposal олдсонгүй.", status_code=status.HTTP_404_NOT_FOUND
        )

    defaults_data = {
        "decision": decision_val,
        "meeting_minutes": minutes,
        "recorded_by": user,
    }
    if protocol_file:
        defaults_data["protocol_file"] = protocol_file

    decision_log, _ = DecisionLog.objects.update_or_create(
        meeting=meeting, proposal=proposal, defaults=defaults_data
    )

    # Хурлын явц болон төлөвийг шинэчлэх
    total_proposals = meeting.proposals.count()
    decided_proposals = (
        DecisionLog.objects.filter(meeting=meeting)
        .values("proposal")
        .distinct()
        .count()
    )

    if decided_proposals >= total_proposals:
        if meeting.status != Meeting.Status.COMPLETED:
            meeting.status = Meeting.Status.COMPLETED
            meeting.save()
    else:
        if meeting.status != Meeting.Status.IN_PROGRESS:
            meeting.status = Meeting.Status.IN_PROGRESS
            meeting.save()

    # Төслийн төлөвийг шийдвэрийн дагуу шинэчлэх
    status_map = {
        DecisionLog.FinalDecision.APPROVED: Proposal.Status.APPROVED,
        DecisionLog.FinalDecision.REJECTED: Proposal.Status.REJECTED,
        DecisionLog.FinalDecision.REVISION_REQUIRED: Proposal.Status.REVISION_REQUIRED,
    }
    if decision_val in status_map:
        proposal.status = status_map[decision_val]
    proposal.save()

    if proposal.researcher:
        Notification.objects.create(
            recipient=proposal.researcher,
            title="Хурлын шийдвэр гарлаа",
            message=(
                f"Таны '{proposal.title}' судалгааны хүсэлт хурлаар орж, "
                f"дараах шийдвэр гарлаа: {proposal.get_status_display()}."
            ),
        )

    return decision_log


def release_undecided_proposals(
    meeting: Meeting, clear_proposals: bool = False
) -> None:
    """Хурал устгах эсвэл цуцлах үед эцсийн шийдвэр гараагүй төслүүдийг буцааж чөлөөлөх"""
    final_statuses = [
        Proposal.Status.APPROVED,
        Proposal.Status.REJECTED,
        Proposal.Status.REVISION_REQUIRED,
    ]
    for proposal in meeting.proposals.all():
        if proposal.status not in final_statuses:
            proposal.status = Proposal.Status.UNDER_REVIEW
            proposal.save()

    if clear_proposals:
        meeting.proposals.clear()


def finalize_decision_letter(
    letter: DecisionLetter, user, draft_text=None
) -> DecisionLetter:
    """Албан бичгийн нооргийг эцэслэн баталгаажуулж түгжих"""
    if letter.status == DecisionLetter.Status.FINALIZED:
        raise MeetingActionError("Энэ албан бичиг аль хэдийн баталгаажсан байна.")

    if draft_text is not None:
        letter.draft_text = draft_text

    letter.status = DecisionLetter.Status.FINALIZED
    letter.approved_by = user
    letter.approved_at = timezone.now()
    letter.save()
    return letter


def attach_decision_letter_pdf(letter: DecisionLetter, pdf_file) -> DecisionLetter:
    """Баталгаажсан албан бичиг дээр гарын үсэг, тамгатай скан PDF хавсаргах"""
    if letter.status != DecisionLetter.Status.FINALIZED:
        raise MeetingActionError(
            "Дарга албан бичгийг баталгаажуулсны дараа скан PDF хуулах боломжтой."
        )

    if letter.scanned_pdf:
        raise MeetingActionError(
            "Эцсийн скан PDF файл аль хэдийн орсон тул дахин хуулах боломжгүй."
        )

    if not pdf_file:
        raise MeetingActionError("PDF файл илгээгээгүй байна.")

    letter.scanned_pdf = pdf_file
    letter.save()
    return letter
