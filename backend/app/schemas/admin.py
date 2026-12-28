from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, StringConstraints


class BusinessRequestOwner(BaseModel):
    full_name: str
    email: str | None
    phone: str | None


class BusinessRequestResponse(BaseModel):
    id: UUID
    name: str
    description: str | None
    created_at: datetime
    owner: BusinessRequestOwner | None


class BusinessRejectRequest(BaseModel):
    reason: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=5, max_length=500),
    ]


class BusinessReviewResponse(BaseModel):
    id: UUID
    status: str
