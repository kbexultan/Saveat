"""Ten minutes to change one's mind, cancellation by the bakery, no-shows."""

from datetime import timedelta
from uuid import UUID

import pytest
from sqlalchemy import func, select

import app.routers.orders as orders_router
from app.missed_orders import close_missed_orders
from app.models.business import Business
from app.models.business_member import BusinessMember
from app.models.notification import Notification
from app.models.offer import Offer
from app.models.order import Order
from tests.test_pickup_flow import reserve, url


def stored(db, order):
    db.expire_all()
    return db.get(Order, UUID(order["id"]))


def stock(db, scenario):
    db.expire_all()
    offer = db.get(Offer, scenario.offer_id)
    return offer.quantity_remaining, offer.status


def cancel_url(scenario, order):
    return f"/business-orders/{scenario.business_id}/{order['id']}/cancel"


# ---------- customer: 10 minutes after checkout ----------


@pytest.mark.parametrize("offset,expected", [(-1, 200), (0, 409)])
def test_grace_after_checkout_when_pickup_already_started(
    scenario, db, client, auth_headers, monkeypatch, offset, expected,
):
    order = reserve(scenario, client, auth_headers)
    row = stored(db, order)
    row.pickup_start = row.created_at - timedelta(hours=3)
    db.commit()
    deadline = row.created_at + timedelta(minutes=10)
    monkeypatch.setattr(orders_router, "cancellation_time", lambda _: deadline + timedelta(microseconds=offset))

    headers = auth_headers(scenario.customer_a_id)
    shown = client.get(f"/orders/{order['id']}", headers=headers).json()["cancellable_until"]
    assert db.scalar(select(func.cast(shown, Order.created_at.type))) == deadline
    assert client.post(f"/orders/{order['id']}/cancel", headers=headers).status_code == expected
    assert stock(db, scenario) == ((1, "active") if expected == 200 else (0, "sold_out"))
    assert stored(db, order).cancelled_by == ("customer" if expected == 200 else None)


def test_grace_never_outlives_the_pickup_window(scenario, db, client, auth_headers):
    order = reserve(scenario, client, auth_headers)
    row = stored(db, order)
    row.pickup_start = row.created_at - timedelta(hours=3)
    row.pickup_end = row.created_at
    db.commit()
    response = client.post(f"/orders/{order['id']}/cancel", headers=auth_headers(scenario.customer_a_id))
    assert response.status_code == 409
    assert stored(db, order).status == "reserved"


# ---------- bakery ----------


@pytest.mark.parametrize("restock,expected", [(None, (0, "sold_out")), (True, (1, "active"))])
def test_bakery_cancels_with_a_reason(scenario, db, client, auth_headers, restock, expected):
    order = reserve(scenario, client, auth_headers)
    # The bakery can cancel after pickup has started, unlike the customer.
    row = stored(db, order)
    row.pickup_start = row.created_at - timedelta(hours=1)
    db.commit()
    body = {"reason": "  Торт испортился "} | ({} if restock is None else {"restock": restock})
    response = client.post(cancel_url(scenario, order), json=body, headers=auth_headers(scenario.owner_id))
    assert response.status_code == 200, response.text
    assert stock(db, scenario) == expected

    seen = client.get(f"/orders/{order['id']}", headers=auth_headers(scenario.customer_a_id)).json()
    assert (seen["status"], seen["cancelled_by"], seen["cancel_reason"]) == ("cancelled", "business", "Торт испортился")
    notes = db.scalars(select(Notification).where(
        Notification.user_id == scenario.customer_a_id, Notification.type == "order_cancelled")).all()
    assert len(notes) == 1 and "Торт испортился" in notes[0].body

    again = client.post(cancel_url(scenario, order), json=body, headers=auth_headers(scenario.owner_id))
    assert again.status_code == 409
    assert stock(db, scenario) == expected
    assert client.post(url(scenario, order), headers=auth_headers(scenario.owner_id)).status_code == 409


def test_bakery_cancel_is_guarded(scenario, db, client, auth_headers):
    order = reserve(scenario, client, auth_headers)
    good = {"reason": "Товар закончился"}
    assert client.post(cancel_url(scenario, order), json={"reason": "  нет "}, headers=auth_headers(scenario.owner_id)).status_code == 422
    assert client.post(cancel_url(scenario, order), json=good, headers=auth_headers(scenario.customer_a_id)).status_code == 403

    # Owner of another bakery, through their own business id.
    other = Business(name="Other", status="active")
    db.add(other)
    db.flush()
    db.add(BusinessMember(business_id=other.id, user_id=scenario.customer_b_id, role="owner", status="active"))
    db.commit()
    foreign = f"/business-orders/{other.id}/{order['id']}/cancel"
    assert client.post(foreign, json=good, headers=auth_headers(scenario.customer_b_id)).status_code == 404

    row = stored(db, order)
    row.status = "paid"
    db.commit()
    assert client.post(cancel_url(scenario, order), json=good, headers=auth_headers(scenario.owner_id)).status_code == 409
    assert stored(db, order).status == "paid"


# ---------- nobody came ----------


def test_missed_order_is_closed_an_hour_after_pickup(scenario, db, client, auth_headers):
    order = reserve(scenario, client, auth_headers)
    now = db.scalar(select(func.now()))
    row = stored(db, order)
    row.pickup_end = now - timedelta(minutes=59)
    db.commit()
    assert close_missed_orders(db) == 0
    db.commit()

    stored(db, order).pickup_end = now - timedelta(minutes=61)
    db.commit()
    assert close_missed_orders(db) == 1
    db.commit()
    assert close_missed_orders(db) == 0
    db.commit()
    assert stored(db, order).status == "not_picked_up"
    assert stock(db, scenario) == (0, "sold_out")
    assert client.post(f"/orders/{order['id']}/cancel", headers=auth_headers(scenario.customer_a_id)).status_code == 409
    assert client.post(cancel_url(scenario, order), json={"reason": "Не пришли"}, headers=auth_headers(scenario.owner_id)).status_code == 409

    # The customer came late and the bakery still handed the order over.
    assert client.post(url(scenario, order), headers=auth_headers(scenario.owner_id)).status_code == 200
    assert stored(db, order).status == "picked_up"


@pytest.mark.parametrize("status", ["picked_up", "cancelled", "paid"])
def test_other_orders_are_never_marked_missed(scenario, db, client, auth_headers, status):
    order = reserve(scenario, client, auth_headers)
    row = stored(db, order)
    row.status = status
    row.pickup_end = db.scalar(select(func.now())) - timedelta(days=2)
    db.commit()
    assert close_missed_orders(db) == 0
    db.commit()
    assert stored(db, order).status == status
