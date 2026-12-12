# backend/users/audit.py
import logging
from typing import Any, Optional

from .models import AuditLog

logger = logging.getLogger(__name__)


def get_client_ip(request) -> Optional[str]:
    if request is None:
        return None
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def log_audit(
    *,
    category: str,
    action: str,
    description: str,
    actor=None,
    actor_name: str = "",
    actor_role: str = "",
    target_type: str = "",
    target_id: Any = "",
    target_label: str = "",
    details: Optional[dict] = None,
    request=None,
) -> Optional[AuditLog]:
    """
    Аудит лог бүртгэх аюулгүй туслах функц.
    Лог бичих үед алдаа гарсан ч үндсэн бизнесийн үйлдлийг тасалдуулахгүй.
    """
    try:
        resolved_actor = actor if getattr(actor, "pk", None) else None

        if resolved_actor is not None:
            full_name = (
                resolved_actor.get_full_name()
                if hasattr(resolved_actor, "get_full_name")
                else f"{getattr(resolved_actor, 'first_name', '')} {getattr(resolved_actor, 'last_name', '')}".strip()
            )
            username = getattr(resolved_actor, "username", "")
            if not actor_name:
                actor_name = (
                    f"{full_name} (@{username})"
                    if full_name and full_name != username
                    else username
                )
            if not actor_role:
                actor_role = str(getattr(resolved_actor, "role", "") or "")

        return AuditLog.objects.create(
            actor=resolved_actor,
            actor_name=actor_name[:150],
            actor_role=actor_role[:30],
            category=category,
            action=action,
            target_type=str(target_type)[:50],
            target_id=str(target_id) if target_id not in (None, "") else "",
            target_label=str(target_label)[:255],
            description=description,
            details=details or {},
            ip_address=get_client_ip(request),
        )
    except Exception as exc:
        logger.warning("AuditLog бичихэд алдаа гарлаа: %s", exc)
        return None
