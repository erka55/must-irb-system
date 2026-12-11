from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from users.models import User
from .models import DecisionLetter, DecisionLog, Meeting
from .serializers import (
    DecisionLetterSerializer,
    DecisionLogSerializer,
    MeetingSerializer,
)
from .services import (
    MeetingActionError,
    attach_decision_letter_pdf,
    finalize_decision_letter,
    record_meeting_decision,
    release_undecided_proposals,
)


class MeetingViewSet(viewsets.ModelViewSet):
    serializer_class = MeetingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        queryset = Meeting.objects.all().order_by("-meeting_date")

        if getattr(user, "role", None) is None:
            return queryset.none()

        if user.role in ["CHAIR", "SECRETARY", "REVIEWER"] or user.is_staff:
            return queryset

        if user.role in ["PI", "RESEARCHER"]:
            return queryset.filter(proposals__researcher=user).distinct()

        return queryset

    @action(detail=True, methods=["get", "post"])
    def record_decision(self, request, pk=None):
        """Хурлаар хэлэлцсэн Proposal-д эцсийн шийдвэр гаргаж, Proposal-ийн төлвийг шинэчлэх"""
        meeting = self.get_object()

        if request.method == "GET":
            return Response(
                {
                    "detail": "Хурлын шийдвэр оруулахын тулд доорх маягтаар proposal_id болон decision-ийг POST илгээгээрэй.",
                    "meeting_id": meeting.id,
                    "meeting_title": meeting.title,
                }
            )

        if (
            request.user.role not in [User.Role.SECRETARY, User.Role.CHAIR]
            and not request.user.is_staff
        ):
            return Response(
                {
                    "detail": "Зөвхөн Нарийн бичиг болон Дарга хурлын шийдвэр оруулах эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            decision_log = record_meeting_decision(
                meeting=meeting,
                user=request.user,
                proposal_id=request.data.get("proposal_id"),
                decision_val=request.data.get("decision"),
                minutes=request.data.get("meeting_minutes", ""),
                protocol_file=request.FILES.get("protocol_file"),
            )
        except MeetingActionError as exc:
            return Response({"detail": exc.detail}, status=exc.status_code)

        return Response(
            DecisionLogSerializer(decision_log).data, status=status.HTTP_201_CREATED
        )

    def perform_destroy(self, instance):
        """Хурал устгах үед шийдвэр гараагүй төслүүдийг буцааж чөлөөлөх"""
        release_undecided_proposals(instance, clear_proposals=False)
        instance.delete()

    def perform_update(self, serializer):
        """Хурлын төлөв өөрчлөх (Цуцлах) үед төслүүдийг чөлөөлөх"""
        instance = serializer.save()
        if instance.status == Meeting.Status.CANCELLED:
            release_undecided_proposals(instance, clear_proposals=True)


class DecisionLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = DecisionLog.objects.all().order_by("-created_at")
    serializer_class = DecisionLogSerializer
    permission_classes = [permissions.IsAuthenticated]


class DecisionLetterViewSet(viewsets.ModelViewSet):
    queryset = DecisionLetter.objects.all().order_by("-created_at")
    serializer_class = DecisionLetterSerializer
    permission_classes = [permissions.IsAuthenticated]

    def update(self, request, *args, **kwargs):
        letter = self.get_object()
        if letter.status == DecisionLetter.Status.FINALIZED:
            return Response(
                {
                    "detail": "Энэ албан бичиг баталгаажсан тул засвар оруулах боломжгүй."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().update(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def finalize(self, request, pk=None):
        """Дарга албан бичгийн нооргийг эцэслэн баталгаажуулж түгжих"""
        if request.user.role != User.Role.CHAIR and not request.user.is_staff:
            return Response(
                {"detail": "Зөвхөн хорооны дарга албан бичгийг баталгаажуулах эрхтэй."},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            letter = finalize_decision_letter(
                self.get_object(),
                request.user,
                draft_text=request.data.get("draft_text"),
            )
        except MeetingActionError as exc:
            return Response({"detail": exc.detail}, status=exc.status_code)

        return Response(
            DecisionLetterSerializer(letter, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser, FormParser])
    def upload_pdf(self, request, pk=None):
        """Сканнердсан эцсийн PDF файлыг хавсаргах"""
        if (
            request.user.role not in [User.Role.CHAIR, User.Role.SECRETARY]
            and not request.user.is_staff
        ):
            return Response(
                {
                    "detail": "Зөвхөн Хорооны дарга болон Нарийн бичиг скан PDF хуулах эрхтэй."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            letter = attach_decision_letter_pdf(
                self.get_object(), request.FILES.get("scanned_pdf")
            )
        except MeetingActionError as exc:
            return Response({"detail": exc.detail}, status=exc.status_code)

        return Response(
            {
                "message": "Албан бичгийн PDF файл амжилттай хадгалагдлаа.",
                "pdf_url": request.build_absolute_uri(letter.scanned_pdf.url),
            },
            status=status.HTTP_200_OK,
        )
