import datetime
import uuid

from fastapi import APIRouter, HTTPException, status
from schemas import CreateTicket, Ticket

router = APIRouter(prefix="/api/v1", tags=["tickets"])
    
temp_tickets = {}

@router.post("/tickets", response_model=Ticket, status_code=status.HTTP_201_CREATED)
def create_ticket(payload: CreateTicket) -> Ticket:
    id = uuid.uuid4()
    if temp_tickets.get(id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ticket already exists")
    temp_ticket = {}
    temp_ticket["text"] = payload.text
    temp_ticket["customer_id"] = payload.customer_id
    temp_ticket["metadata"] = payload.metadata
    temp_ticket["created_at"] = datetime.datetime.now(datetime.UTC)
    temp_ticket["status"] = "received"
    ticket = Ticket(id=id, **temp_ticket)
    temp_tickets[id] = ticket
    
    return ticket


@router.get("/tickets/{ticket_id}", response_model=Ticket)
def get_ticket(ticket_id: uuid.UUID) -> Ticket:
    ticket = temp_tickets.get(ticket_id)
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    return ticket