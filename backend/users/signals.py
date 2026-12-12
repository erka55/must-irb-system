# backend/users/signals.py
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from .audit import log_audit
from .models import AuditLog


@receiver(pre_save, sender="proposals.Proposal")
def cache_proposal_old_state(sender, instance, **kwargs):
    if not instance.pk:
        instance._old_status = None
        instance._old_is_archived = False
        return
    try:
        old = sender.objects.only("status", "is_archived").get(pk=instance.pk)
        instance._old_status = old.status
        instance._old_is_archived = old.is_archived
    except sender.DoesNotExist:
        instance._old_status = None
        instance._old_is_archived = False


@receiver(post_save, sender="proposals.Proposal")
def log_proposal_changes(sender, instance, created, **kwargs):
    label = f"{instance.application_no} — {instance.title[:80]}"

    if created:
        log_audit(
            category=AuditLog.Category.PROPOSAL,
            action=AuditLog.Action.PROPOSAL_CREATED,
            description=f"Шинэ судалгааны төсөл бүртгэгдлээ: {label}",
            actor=getattr(instance, "researcher", None),
            target_type="Proposal",
            target_id=instance.pk,
            target_label=instance.application_no or f"Proposal #{instance.pk}",
            details={"status": instance.status},
        )
        return

    old_archived = getattr(instance, "_old_is_archived", False)
    if not old_archived and instance.is_archived:
        log_audit(
            category=AuditLog.Category.PROPOSAL,
            action=AuditLog.Action.PROPOSAL_ARCHIVED,
            description=(
                f"Төслийг архивт шилжүүллээ ({instance.archive_number or '-'}): {label}"
            ),
            actor=getattr(instance, "archived_by", None),
            target_type="Proposal",
            target_id=instance.pk,
            target_label=instance.archive_number or instance.application_no,
            details={
                "application_no": instance.application_no,
                "archive_number": instance.archive_number,
                "retention_until": (
                    str(instance.retention_until) if instance.retention_until else None
                ),
            },
        )
        return

    if old_archived and not instance.is_archived:
        log_audit(
            category=AuditLog.Category.PROPOSAL,
            action=AuditLog.Action.PROPOSAL_UNARCHIVED,
            description=f"Төслийг архиваас сэргээлээ: {label}",
            target_type="Proposal",
            target_id=instance.pk,
            target_label=instance.application_no,
            details={"status": instance.status},
        )
        return

    old_status = getattr(instance, "_old_status", None)
    if old_status and old_status != instance.status:
        log_audit(
            category=AuditLog.Category.PROPOSAL,
            action=AuditLog.Action.PROPOSAL_STATUS_CHANGED,
            description=(
                f"Төслийн төлөв '{old_status}' → '{instance.status}' ({instance.get_status_display()}) "
                f"болон өөрчлөгдлөө: {label}"
            ),
            target_type="Proposal",
            target_id=instance.pk,
            target_label=instance.application_no,
            details={"before": old_status, "after": instance.status},
        )


@receiver(pre_save, sender="meetings.Meeting")
def cache_meeting_old_state(sender, instance, **kwargs):
    if not instance.pk:
        instance._old_status = None
        return
    try:
        old = sender.objects.only("status").get(pk=instance.pk)
        instance._old_status = old.status
    except sender.DoesNotExist:
        instance._old_status = None


@receiver(post_save, sender="meetings.Meeting")
def log_meeting_changes(sender, instance, created, **kwargs):
    if created:
        log_audit(
            category=AuditLog.Category.MEETING,
            action=AuditLog.Action.MEETING_CREATED,
            description=f"Шинэ хурал товлогдлоо: {instance.title} ({instance.meeting_date:%Y-%m-%d %H:%M})",
            target_type="Meeting",
            target_id=instance.pk,
            target_label=instance.title,
            details={"status": instance.status},
        )
        return

    old_status = getattr(instance, "_old_status", None)
    if old_status and old_status != instance.status:
        log_audit(
            category=AuditLog.Category.MEETING,
            action=AuditLog.Action.MEETING_UPDATED,
            description=f"Хурлын төлөв '{old_status}' → '{instance.status}' боллоо: {instance.title}",
            target_type="Meeting",
            target_id=instance.pk,
            target_label=instance.title,
            details={"before": old_status, "after": instance.status},
        )


@receiver(post_save, sender="meetings.DecisionLog")
def log_decision_recorded(sender, instance, created, **kwargs):
    proposal = getattr(instance, "proposal", None)
    meeting = getattr(instance, "meeting", None)
    prop_no = getattr(proposal, "application_no", "")
    meeting_title = getattr(meeting, "title", "")

    log_audit(
        category=AuditLog.Category.MEETING,
        action=AuditLog.Action.DECISION_RECORDED,
        description=(
            f"Хурлын шийдвэр бүртгэгдлээ [{instance.get_decision_display()}]: "
            f"{prop_no} ({meeting_title})"
        ),
        actor=getattr(instance, "recorded_by", None),
        target_type="DecisionLog",
        target_id=instance.pk,
        target_label=prop_no or f"Decision #{instance.pk}",
        details={
            "decision": instance.decision,
            "meeting": meeting_title,
            "proposal": prop_no,
        },
    )


@receiver(pre_save, sender="meetings.DecisionLetter")
def cache_letter_old_state(sender, instance, **kwargs):
    if not instance.pk:
        instance._old_status = None
        return
    try:
        old = sender.objects.only("status").get(pk=instance.pk)
        instance._old_status = old.status
    except sender.DoesNotExist:
        instance._old_status = None


@receiver(post_save, sender="meetings.DecisionLetter")
def log_letter_finalized(sender, instance, created, **kwargs):
    old_status = getattr(instance, "_old_status", None)
    if instance.status == "FINALIZED" and (created or old_status != "FINALIZED"):
        proposal = getattr(getattr(instance, "decision_log", None), "proposal", None)
        prop_no = getattr(proposal, "application_no", "")
        log_audit(
            category=AuditLog.Category.MEETING,
            action=AuditLog.Action.LETTER_FINALIZED,
            description=f"Албан бичиг эцэслэн баталгаажиж түгжигдлээ: {prop_no}",
            actor=getattr(instance, "approved_by", None),
            target_type="DecisionLetter",
            target_id=instance.pk,
            target_label=prop_no or f"Letter #{instance.pk}",
            details={"status": instance.status},
        )
