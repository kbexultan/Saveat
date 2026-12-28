"""
Проверка новых заведений командой SAVEAT.

Администраторы заданы списком ADMIN_EMAILS в настройках сервера, а не
в базе: выдать себе права через API нельзя. Email при регистрации не
подтверждается, поэтому занять адрес из списка тоже нельзя — аккаунт
администратора создают до того, как внести его в список.
"""

from uuid import UUID

from fastapi import Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import settings
from app.models.business import Business
from app.models.user import User
from app.notifications import (
    BUSINESS_APPROVED,
    BUSINESS_REJECTED,
    BUSINESS_REQUEST,
    create_notification,
    notify_business_members,
)


def admin_emails() -> set[str]:
    return {
        email.strip().lower()
        for email in settings.admin_emails.split(",")
        if email.strip()
    }


def is_admin(user: User) -> bool:
    return bool(user.email) and user.email.lower() in admin_emails()


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")

    return current_user


def refuse_admin_email(email: str) -> None:
    if email in admin_emails():
        raise HTTPException(status_code=409, detail="Email cannot be registered")


def notify_admins(db: Session, business: Business) -> None:
    """Без commit, как и остальные уведомления."""
    emails = admin_emails()

    if business.status != "pending" or not emails:
        return

    for user_id in db.scalars(
        select(User.id).where(func.lower(User.email).in_(emails))
    ).all():
        create_notification(
            db,
            user_id=user_id,
            type=BUSINESS_REQUEST,
            title="Новая заявка заведения",
            body=f"«{business.name}» ждёт проверки.",
        )


def _pending_for_update(db: Session, business_id: UUID) -> Business:
    business = db.scalar(
        select(Business).where(Business.id == business_id).with_for_update()
    )

    if business is None:
        raise LookupError("Business not found")

    # Второй администратор мог решить раньше.
    if business.status != "pending":
        raise ValueError("Only pending businesses can be reviewed")

    return business


def approve(db: Session, business_id: UUID) -> Business:
    business = _pending_for_update(db, business_id)
    business.status = "active"
    business.rejection_reason = None

    notify_business_members(
        db,
        business_id=business.id,
        type=BUSINESS_APPROVED,
        title="Заведение одобрено",
        body=f"«{business.name}» проверено. Добавьте филиал, товары и первое предложение.",
    )

    return business


def reject(db: Session, business_id: UUID, reason: str) -> Business:
    business = _pending_for_update(db, business_id)
    business.status = "rejected"
    business.rejection_reason = reason

    notify_business_members(
        db,
        business_id=business.id,
        type=BUSINESS_REJECTED,
        title="Заявка отклонена",
        body=f"«{business.name}»: {reason}",
    )

    return business
