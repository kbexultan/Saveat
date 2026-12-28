"""
Освежает витрину: заводит новые активные офферы на уже существующие
товары и точки.

Офферы живут до pickup_end, и через пару дней после seed_full витрина
снова пустая. seed_full при этом пропускает уже созданные заведения,
а seed_demo сносит их вместе с заказами — поэтому отдельный сид.

Ничего не удаляет и не трогает старые офферы. Пары «точка + товар», у
которых уже есть живой оффер, пропускаются, так что повторный запуск
безопасен.

    uv run python -m scripts.seed_offers
"""

import random
import uuid
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.branch import Branch
from app.models.business import Business
from app.models.offer import Offer
from app.models.product import Product


ALMATY = ZoneInfo("Asia/Almaty")

# На сколько дней вперёд раскидывать окна выдачи: витрина не опустеет
# уже к вечеру, и видны офферы и на сегодня, и на ближайшие дни.
DAYS_AHEAD = 3

rng = random.Random()


def pickup_window(day_offset):
    """Окно выдачи по Алматы, day_offset дней от сегодня."""
    now = datetime.now(ALMATY)

    base = now.replace(
        minute=0,
        second=0,
        microsecond=0,
    ) + timedelta(days=day_offset)

    start = base.replace(hour=rng.choice([17, 18, 19]))
    end = base.replace(hour=rng.choice([21, 22, 23]))

    return start, end


def sale_price(base_price):
    """Скидка 35–60 %, цена округлена до 50 ₸."""
    discount = rng.randint(35, 60)
    raw = base_price * Decimal(100 - discount) / 100
    price = (raw / 50).quantize(Decimal("1")) * 50

    return max(price, Decimal("50"))


def seed():
    db: Session = SessionLocal()

    try:
        now = db.execute(select(func.now())).scalar_one()

        live_pairs = set(
            db.execute(
                select(Offer.branch_id, Offer.product_id).where(
                    Offer.status == "active",
                    Offer.quantity_remaining > 0,
                    Offer.pickup_end > now,
                )
            ).all()
        )

        branches = db.execute(
            select(Branch)
            .join(Business, Branch.business_id == Business.id)
            .where(Business.status == "active")
        ).scalars().all()

        products_by_business = {}

        for product in db.execute(
            select(Product).where(Product.is_active.is_(True))
        ).scalars().all():
            products_by_business.setdefault(
                product.business_id, []
            ).append(product)

        # Сегодняшнее окно имеет смысл, только пока оно не закончилось.
        first_day = 0 if datetime.now(ALMATY).hour < 21 else 1

        new_offers = []

        for branch in branches:
            for product in products_by_business.get(branch.business_id, []):
                if (branch.id, product.id) in live_pairs:
                    continue

                original = product.base_price
                sale = sale_price(original)
                discount = round((1 - sale / original) * 100)

                start, end = pickup_window(
                    rng.randint(first_day, DAYS_AHEAD - 1)
                )

                total = rng.randint(3, 8)

                new_offers.append(
                    Offer(
                        id=uuid.uuid4(),
                        branch_id=branch.id,
                        product_id=product.id,
                        type="product",
                        title=f"{product.name} -{discount}%",
                        description=product.description,
                        original_price=original,
                        sale_price=sale,
                        quantity_total=total,
                        quantity_remaining=rng.randint(1, total),
                        pickup_start=start,
                        pickup_end=end,
                        status="active",
                    )
                )

        if not new_offers:
            print("У всех точек уже есть живые офферы — добавлять нечего.")
            return

        # Один commit на весь набор: до Supabase ~300 мс на round-trip.
        db.add_all(new_offers)
        db.commit()

        # После commit поля перечитываются из базы уже в UTC.
        last_end = max(
            offer.pickup_end for offer in new_offers
        ).astimezone(ALMATY)

        print("\nSAVEAT: витрина обновлена\n")
        print(f"  offers  +{len(new_offers)}")
        print(f"  точек   {len({o.branch_id for o in new_offers})}")
        print(f"\nПоследний оффер виден до {last_end:%d.%m %H:%M} (Алматы)")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    seed()
