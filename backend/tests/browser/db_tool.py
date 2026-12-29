"""
Test-database helper for run_acceptance.mjs. Run from backend/:

    uv run python tests/browser/db_tool.py seed [quantity]
    uv run python tests/browser/db_tool.py state

Goes through tests.safety, so it only works on the local test database.
"""

import json
import os
import sys

sys.path.insert(0, os.getcwd())

from tests.safety import configure_test_environment  # noqa: E402

configure_test_environment()

from sqlalchemy import text  # noqa: E402

from app.database import SessionLocal, engine  # noqa: E402
from app.security import hash_password  # noqa: E402
from tests.seed import (  # noqa: E402
    LAST_ITEM_OFFER_ID,
    TEST_PASSWORD,
    seed_reservation_scenario,
)


def main():
    command = sys.argv[1]

    if command == "seed":
        quantity = int(sys.argv[2]) if len(sys.argv) > 2 else 1
        with SessionLocal() as db:
            seed_reservation_scenario(db, password_hash=hash_password(TEST_PASSWORD))
            db.execute(
                text(
                    "UPDATE offers SET quantity_total = :q, quantity_remaining = :q "
                    "WHERE id = :id"
                ),
                {"q": quantity, "id": LAST_ITEM_OFFER_ID},
            )
            db.commit()

    elif command == "start-pickup":
        # Only guarded test orders. Exercise US8 without wall-clock sleeps.
        with engine.begin() as connection:
            connection.execute(text(
                "UPDATE orders SET pickup_start = clock_timestamp() - interval '1 second', "
                # Past the 10 minutes in which a fresh order can still be cancelled.
                "created_at = created_at - interval '11 minutes' "
                "WHERE id IN (SELECT order_id FROM order_items WHERE offer_id = :id)"
            ), {"id": LAST_ITEM_OFFER_ID})

    with engine.connect() as connection:
        row = connection.execute(
            text(
                "SELECT quantity_remaining, status, "
                "(SELECT count(*) FROM orders), "
                "(SELECT min(quantity_remaining) FROM offers) "
                "FROM offers WHERE id = :id"
            ),
            {"id": LAST_ITEM_OFFER_ID},
        ).one()

    print(
        json.dumps(
            {
                "quantity_remaining": row[0],
                "status": row[1],
                "orders": row[2],
                "min_quantity": row[3],
            }
        )
    )


main()
