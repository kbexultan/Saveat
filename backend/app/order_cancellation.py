"""Правила отмены заказа, общие для покупателя и заведения."""

from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.offer import Offer
from app.models.order import Order
from app.models.order_item import OrderItem

# Время передумать: действует, даже если выдача уже началась.
CANCEL_GRACE = timedelta(minutes=10)

CANCELLED_BY_CUSTOMER = "customer"
CANCELLED_BY_BUSINESS = "business"


def cancellation_time(db: Session) -> datetime:
    """Actual database time, including time spent waiting for row locks."""
    return db.execute(select(func.clock_timestamp())).scalar_one()


def cancellable_until(order: Order) -> datetime | None:
    """
    До какого момента (не включая его) покупатель может отменить заказ:
    до начала выдачи или 10 минут после оформления — что позже, но не
    дольше самой выдачи.
    """
    if order.pickup_start is None:
        return None

    deadline = max(order.pickup_start, order.created_at + CANCEL_GRACE)

    if order.pickup_end is not None:
        deadline = min(deadline, order.pickup_end)

    return deadline


def lock_order_offers(
    db: Session, order: Order
) -> tuple[list[OrderItem], dict]:
    """Блокирует предложения заказа в том же порядке, что и checkout."""
    items = list(
        db.scalars(select(OrderItem).where(OrderItem.order_id == order.id)).all()
    )
    offer_ids = {item.offer_id for item in items if item.offer_id is not None}
    offers = db.scalars(
        select(Offer).where(Offer.id.in_(offer_ids)).order_by(Offer.id).with_for_update()
    ).all() if offer_ids else []

    return items, {offer.id: offer for offer in offers}


def return_stock(items: list[OrderItem], offers: dict, now: datetime) -> None:
    for item in items:
        offer = offers.get(item.offer_id)

        if offer is None:
            continue

        offer.quantity_remaining = min(
            offer.quantity_total,
            offer.quantity_remaining + item.quantity,
        )

        if offer.status == "sold_out" and offer.pickup_end > now:
            offer.status = "active"
