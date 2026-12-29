"""
Закрывает заказы, за которыми не пришли.

Без этого заказ навсегда оставался «забронирован» и считался в выручке.
Ждём час после конца выдачи: покупатель мог опоздать, а сотрудник —
отметить выдачу не сразу. Выдать такой заказ по коду всё ещё можно.
Остаток не возвращаем: предложение к этому времени уже закрыто.
"""

import asyncio
import logging

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import SessionLocal

logger = logging.getLogger(__name__)

NOT_PICKED_UP = "not_picked_up"
WORKER_INTERVAL_SECONDS = 300

_CLOSE_SQL = text(
    """
    UPDATE orders
       SET status = 'not_picked_up'
     WHERE status IN ('reserved', 'ready')
       AND pickup_end <= now() - interval '1 hour'
    """
)


def close_missed_orders(db: Session) -> int:
    """The caller owns the transaction."""
    return db.execute(_CLOSE_SQL).rowcount or 0


def _close_once() -> int:
    with SessionLocal.begin() as db:
        return close_missed_orders(db)


async def run_missed_order_worker(stop: asyncio.Event) -> None:
    """Runs at startup and then every WORKER_INTERVAL_SECONDS."""
    while not stop.is_set():
        try:
            closed = await asyncio.to_thread(_close_once)
            if closed:
                logger.info("Closed %s orders nobody picked up", closed)
        except Exception:
            logger.exception("Closing missed orders failed; retrying later")

        try:
            await asyncio.wait_for(stop.wait(), timeout=WORKER_INTERVAL_SECONDS)
        except TimeoutError:
            pass
