from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.business_review import approve, reject, require_admin
from app.database import get_db
from app.models.business import Business
from app.models.business_member import BusinessMember
from app.models.user import User
from app.schemas.admin import (
    BusinessRejectRequest,
    BusinessRequestOwner,
    BusinessRequestResponse,
    BusinessReviewResponse,
)


router = APIRouter(
    prefix="/admin",
    tags=["Admin"],
    dependencies=[Depends(require_admin)],
)


@router.get("/business-requests", response_model=list[BusinessRequestResponse])
def get_business_requests(db: Session = Depends(get_db)):
    # Старые заявки сверху: их ждут дольше.
    rows = db.execute(
        select(Business, User)
        .outerjoin(
            BusinessMember,
            and_(
                BusinessMember.business_id == Business.id,
                BusinessMember.role == "owner",
            ),
        )
        .outerjoin(User, User.id == BusinessMember.user_id)
        .where(Business.status == "pending")
        .order_by(Business.created_at, Business.id)
    ).all()

    requests: dict[UUID, BusinessRequestResponse] = {}

    for business, owner in rows:
        requests.setdefault(
            business.id,
            BusinessRequestResponse(
                id=business.id,
                name=business.name,
                description=business.description,
                created_at=business.created_at,
                owner=owner and BusinessRequestOwner(
                    full_name=owner.full_name,
                    email=owner.email,
                    phone=owner.phone,
                ),
            ),
        )

    return list(requests.values())


def _review(db: Session, action) -> BusinessReviewResponse:
    try:
        business = action()
        result = BusinessReviewResponse(id=business.id, status=business.status)
        db.commit()
        return result
    except LookupError:
        db.rollback()
        raise HTTPException(404, "Business not found") from None
    except ValueError:
        db.rollback()
        raise HTTPException(409, "Business is already reviewed") from None


@router.post(
    "/business-requests/{business_id}/approve",
    response_model=BusinessReviewResponse,
)
def approve_request(business_id: UUID, db: Session = Depends(get_db)):
    return _review(db, lambda: approve(db, business_id))


@router.post(
    "/business-requests/{business_id}/reject",
    response_model=BusinessReviewResponse,
)
def reject_request(
    business_id: UUID,
    data: BusinessRejectRequest,
    db: Session = Depends(get_db),
):
    return _review(db, lambda: reject(db, business_id, data.reason))
