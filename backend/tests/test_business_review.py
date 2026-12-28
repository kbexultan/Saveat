"""Review of new businesses by SAVEAT admins."""

import pytest
from sqlalchemy import select

from app.config import settings
from app.models.business import Business
from app.models.notification import Notification
from app.models.user import User
from tests.seed import TEST_PASSWORD


@pytest.fixture
def admin(scenario, db, monkeypatch, auth_headers):
    user = db.get(User, scenario.customer_a_id)
    monkeypatch.setattr(settings, "admin_emails", f" {user.email.upper()} ,")
    return auth_headers(user.id)


def register(client, n=1):
    response = client.post("/business-auth/register", json={
        "full_name": "Pilot owner", "email": f"pilot{n}@example.com", "phone": f"+7701555012{n}",
        "password": TEST_PASSWORD, "business_name": f"Pilot bakery {n}",
    })
    assert response.status_code == 201, response.text
    data = response.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["memberships"][0]["business"]["id"]


def types(client, headers):
    return [row["type"] for row in client.get("/notifications", headers=headers).json()]


def test_only_listed_accounts_are_admins(scenario, client, admin, auth_headers, monkeypatch):
    other = auth_headers(scenario.customer_b_id)
    owner, business_id = register(client)
    assert client.get("/auth/me", headers=admin).json()["is_admin"] is True
    assert client.get("/auth/me", headers=other).json()["is_admin"] is False

    base = "/admin/business-requests"
    for headers in (other, owner):
        assert client.get(base, headers=headers).status_code == 403
        assert client.post(f"{base}/{business_id}/approve", headers=headers).status_code == 403
        assert client.post(f"{base}/{business_id}/reject", json={"reason": "Not a bakery"}, headers=headers).status_code == 403
    assert client.get(base).status_code in (401, 403)

    # An empty list means nobody, not everybody.
    monkeypatch.setattr(settings, "admin_emails", "")
    assert client.get(base, headers=admin).status_code == 403


def test_admin_email_cannot_be_claimed_by_registration(scenario, client, monkeypatch):
    monkeypatch.setattr(settings, "admin_emails", "boss@example.com")
    person = {"full_name": "Someone", "email": "Boss@Example.com", "phone": "+77015550199", "password": TEST_PASSWORD}
    assert client.post("/auth/register", json=person).status_code == 409
    assert client.post("/business-auth/register", json={**person, "business_name": "Fake"}).status_code == 409


def test_approval_opens_the_dashboard_and_notifies_both_sides(client, admin):
    owner, business_id = register(client)
    assert types(client, admin) == ["business_request"]

    requests = client.get("/admin/business-requests", headers=admin).json()
    assert [row["id"] for row in requests] == [business_id]
    assert requests[0]["owner"] == {"full_name": "Pilot owner", "email": "pilot1@example.com", "phone": "+77015550121"}

    url = f"/admin/business-requests/{business_id}/approve"
    assert client.get(f"/offers/business/{business_id}", headers=owner).status_code == 403
    assert client.post(url, headers=admin).json()["status"] == "active"
    assert client.get(f"/offers/business/{business_id}", headers=owner).status_code == 200
    assert types(client, owner) == ["business_approved"]

    assert client.post(url, headers=admin).status_code == 409
    assert types(client, owner) == ["business_approved"]
    assert client.get("/admin/business-requests", headers=admin).json() == []


def test_rejected_owner_sees_the_reason_and_can_resubmit(client, admin, scenario, auth_headers, db):
    owner, business_id = register(client)
    reject = f"/admin/business-requests/{business_id}/reject"
    resubmit = f"/business-auth/businesses/{business_id}/resubmit"
    fixed = {"name": "  Fixed bakery ", "description": "Real address"}

    assert client.post(resubmit, json=fixed, headers=owner).status_code == 409
    assert client.post(reject, json={"reason": "   no   "}, headers=admin).status_code == 422
    assert client.post(reject, json={"reason": "Укажите адрес"}, headers=admin).json()["status"] == "rejected"

    mine = client.get("/business-auth/me", headers=owner).json()["memberships"][0]["business"]
    assert (mine["status"], mine["rejection_reason"]) == ("rejected", "Укажите адрес")
    assert types(client, owner) == ["business_rejected"]
    assert client.get(f"/businesses/{business_id}").status_code == 404
    assert client.get(f"/offers/business/{business_id}", headers=owner).status_code == 403

    stranger = auth_headers(scenario.customer_b_id)
    assert client.post(resubmit, json=fixed, headers=stranger).status_code == 403
    again = client.post(resubmit, json=fixed, headers=owner)
    assert again.status_code == 200, again.text
    assert again.json()["business"]["status"] == "pending"
    business = db.get(Business, business_id)
    assert (business.name, business.rejection_reason) == ("Fixed bakery", None)
    assert types(client, admin) == ["business_request", "business_request"]


def test_second_business_of_an_existing_user_also_notifies(client, admin, scenario, auth_headers, monkeypatch):
    headers = auth_headers(scenario.customer_b_id)
    assert client.post("/businesses", json={"name": "Second"}, headers=headers).status_code == 201
    assert types(client, admin) == ["business_request"]
    # Nothing to review when approval is switched off.
    monkeypatch.setattr(settings, "business_registration_requires_approval", False)
    assert client.post("/businesses", json={"name": "Third"}, headers=headers).json()["status"] == "active"
    assert types(client, admin) == ["business_request"]


def test_cli_approval_notifies_the_owner(client, admin, db):
    from app.approve_business import approve_business

    owner, business_id = register(client)
    with pytest.raises(ValueError):
        approve_business(db, business_id, "Wrong name")
    approve_business(db, business_id, "Pilot bakery 1")
    db.commit()
    assert db.scalars(select(Notification.type).where(Notification.type == "business_approved")).all()
    assert types(client, owner) == ["business_approved"]
