import datetime
import uuid
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, SecretStr, StringConstraints


class CreateTicket(BaseModel):
    text: Annotated[str, StringConstraints(min_length=1, strip_whitespace=True)]
    customer_id: Annotated[str, StringConstraints(max_length=255)] | None = None
    ticket_metadata: dict[str, Any] = Field(default_factory=dict)
    
class Ticket(CreateTicket):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    created_at: datetime.datetime
    status: str = "received"
    
class LoginRequest(BaseModel):
    email: str
    password: SecretStr
    
class EmployeePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    
    id: int
    email: str