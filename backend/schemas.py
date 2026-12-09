import datetime
import uuid
from typing import Annotated, Any

from pydantic import BaseModel, Field, StringConstraints


class CreateTicket(BaseModel):
    text: Annotated[str, StringConstraints(min_length=1, strip_whitespace=True)]
    customer_id: Annotated[str, StringConstraints(max_length=255)] | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    
class Ticket(CreateTicket):
    id: uuid.UUID
    created_at: datetime.datetime
    status: str = "received"