import datetime
import uuid
from typing import Annotated

from auth import require_employee
from database import get_session
from fastapi import APIRouter, Depends, HTTPException, status
from models import TicketRow
from schemas import CreateTicket, Ticket
from sqlalchemy import select
from sqlalchemy.orm import Session

router = APIRouter(prefix="/api/v1", tags=["tickets"])
    
@router.post("/tickets", response_model=Ticket, status_code=status.HTTP_201_CREATED)
def create_ticket(payload: CreateTicket, session: Annotated[Session, Depends(get_session)]) -> Ticket:
    with session.begin():
        ticket_row = TicketRow(
            id=uuid.uuid4(),
            text=payload.text,
            customer_id=payload.customer_id,
            ticket_metadata=payload.ticket_metadata,
            created_at=datetime.datetime.now(datetime.UTC)
        )
        session.add(ticket_row)
        session.flush()
        session.refresh(ticket_row)
        ticket = Ticket.model_validate(ticket_row)
    return ticket

@router.get(
    "/tickets/{ticket_id}",
    response_model=Ticket,
    dependencies=[Depends(require_employee)],
)
def get_ticket(
    ticket_id: uuid.UUID, session: Annotated[Session, Depends(get_session)]
) -> Ticket:
    ticket = session.get(TicketRow, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    return Ticket.model_validate(ticket)

@router.get(
    "/tickets",
    response_model=list[Ticket],
    dependencies=[Depends(require_employee)],
)
def get_tickets(session: Annotated[Session, Depends(get_session)]) -> list[Ticket]:
    statement = select(TicketRow).order_by(TicketRow.created_at.desc())
    rows = session.scalars(statement).all()
    return [Ticket.model_validate(row) for row in rows]