import os
from rest_framework import serializers
from .models import Proposal, PostApprovalReport
from documents.serializers import DocumentSerializer
from reviews.serializers import ReviewSerializer
from meetings.serializers import DecisionLogSerializer
from meetings.models import Meeting


class PostApprovalReportSerializer(serializers.ModelSerializer):
    report_type_display = serializers.CharField(
        source="get_report_type_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    submitted_by_name = serializers.SerializerMethodField()
    reviewed_by_name = serializers.SerializerMethodField()
    attachment_url = serializers.SerializerMethodField()
    attachment_name = serializers.SerializerMethodField()

    def get_submitted_by_name(self, obj):
        if obj.submitted_by:
            return obj.submitted_by.get_full_name() or obj.submitted_by.username
        return ""

    def get_reviewed_by_name(self, obj):
        if obj.reviewed_by:
            return obj.reviewed_by.get_full_name() or obj.reviewed_by.username
        return None

    def get_attachment_url(self, obj):
        if not obj.attachment:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.attachment.url)
        return obj.attachment.url

    def get_attachment_name(self, obj):
        if obj.attachment:
            return os.path.basename(obj.attachment.name)
        return None

    def validate(self, attrs):
        report_type = attrs.get("report_type")
        if report_type == PostApprovalReport.ReportType.EXTENSION and not attrs.get(
            "requested_extension_date"
        ):
            raise serializers.ValidationError(
                {
                    "requested_extension_date": "Хугацаа сунгах хүсэлт гаргахдаа сунгахыг хүссэн огноог заавал оруулна уу."
                }
            )
        if report_type == PostApprovalReport.ReportType.ADVERSE_EVENT:
            attrs["adverse_events_occurred"] = True
        return attrs

    class Meta:
        model = PostApprovalReport
        fields = [
            "id",
            "proposal",
            "report_type",
            "report_type_display",
            "status",
            "status_display",
            "title",
            "content",
            "participants_enrolled",
            "adverse_events_occurred",
            "requested_extension_date",
            "attachment",
            "attachment_url",
            "attachment_name",
            "submitted_by",
            "submitted_by_name",
            "reviewed_by",
            "reviewed_by_name",
            "reviewer_comment",
            "reviewed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "proposal",
            "status",
            "submitted_by",
            "reviewed_by",
            "reviewer_comment",
            "reviewed_at",
            "created_at",
            "updated_at",
        ]


class ProposalSerializer(serializers.ModelSerializer):
    researcher_name = serializers.SerializerMethodField()
    archived_by_name = serializers.SerializerMethodField()
    reviewers = serializers.SerializerMethodField()
    review_progress = serializers.SerializerMethodField()
    is_scheduled = serializers.SerializerMethodField()
    approved_at = serializers.SerializerMethodField()
    approval_expires_at = serializers.SerializerMethodField()

    def get_researcher_name(self, obj):
        if obj.researcher:
            return obj.researcher.get_full_name() or obj.researcher.username
        return ""

    def get_reviewers(self, obj):
        if hasattr(obj, "reviewers"):
            return [
                {
                    "id": rev.id,
                    "username": rev.username,
                    "first_name": rev.first_name,
                    "last_name": rev.last_name,
                    "email": rev.email,
                }
                for rev in obj.reviewers.all()
            ]
        return []

    def get_review_progress(self, obj):
        if not hasattr(obj, "reviewers") or not hasattr(obj, "reviews"):
            return None

        reviewers = obj.reviewers.all()
        total = reviewers.count()

        if total == 0:
            return {
                "total_reviewers": 0,
                "completed_count": 0,
                "is_ready": False,
                "details": [],
            }

        completed_count = 0
        details = []

        for reviewer in reviewers:
            has_submitted = obj.reviews.filter(
                reviewer=reviewer, is_completed=True
            ).exists()

            if has_submitted:
                completed_count += 1

            name = (
                f"{reviewer.first_name} {reviewer.last_name}".strip()
                or reviewer.username
            )

            details.append({"reviewer_name": name, "has_submitted": has_submitted})

        return {
            "total_reviewers": total,
            "completed_count": completed_count,
            "is_ready": total > 0 and total == completed_count,
            "details": details,
        }

    def get_is_scheduled(self, obj):
        return Meeting.objects.filter(
            proposals=obj, status__in=["SCHEDULED", "IN_PROGRESS"]
        ).exists()

    def get_archived_by_name(self, obj):
        if obj.archived_by:
            return obj.archived_by.get_full_name() or obj.archived_by.username
        return None

    def get_approved_at(self, obj):
        if obj.approved_at:
            return obj.approved_at
        if obj.status == Proposal.Status.APPROVED:
            dec = (
                obj.final_decisions.filter(decision="APPROVED")
                .order_by("-created_at")
                .first()
            )
            return dec.created_at if dec else obj.updated_at
        return None

    def get_approval_expires_at(self, obj):
        if obj.approval_expires_at:
            return obj.approval_expires_at
        app_dt = self.get_approved_at(obj)
        if app_dt:
            d = app_dt.date() if hasattr(app_dt, "date") else app_dt
            try:
                return d.replace(year=d.year + 1)
            except ValueError:
                return d.replace(year=d.year + 1, day=28)
        return None

    status_display = serializers.CharField(source="get_status_display", read_only=True)

    documents = DocumentSerializer(many=True, read_only=True)
    reviews = ReviewSerializer(many=True, read_only=True)
    final_decisions = DecisionLogSerializer(many=True, read_only=True)
    post_approval_reports = PostApprovalReportSerializer(many=True, read_only=True)

    class Meta:
        model = Proposal
        fields = [
            "id",
            "application_no",
            "title",
            "summary",
            "status",
            "status_display",
            "researcher",
            "researcher_name",
            "reviewers",
            "review_progress",
            "approved_at",
            "approval_expires_at",
            "created_at",
            "updated_at",
            "documents",
            "reviews",
            "final_decisions",
            "post_approval_reports",
            "is_scheduled",
            # --- АРХИВЫН ТАЛБАРУУД ---
            "is_archived",
            "archive_number",
            "archived_at",
            "archived_by",
            "archived_by_name",
            "retention_until",
            "archive_notes",
        ]
        read_only_fields = [
            "application_no",
            "researcher",
            "approved_at",
            "approval_expires_at",
            "created_at",
            "updated_at",
            "is_archived",
            "archive_number",
            "archived_at",
            "archived_by",
            "retention_until",
        ]
