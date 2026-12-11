import uuid

from schemas import Ticket


def test_create_ticket(ticket_client):
    response = ticket_client.post("/api/v1/tickets", json={"text": "My first ticket"})
    assert response.status_code == 201
    ticket = Ticket.model_validate(response.json())
    assert ticket.text == "My first ticket"
    assert isinstance(ticket.id, uuid.UUID)
    
    response = ticket_client.post("/api/v1/tickets", json={"text": " "})
    assert response.status_code == 422
    
    response = ticket_client.post("/api/v1/tickets", json={"text": "My second ticket", "customer_id": "12345", "ticket_metadata": {"description": "This is a test ticket."}})
    assert response.status_code == 201
    ticket = Ticket.model_validate(response.json())
    assert ticket.ticket_metadata == {"description": "This is a test ticket."}
    assert ticket.customer_id == "12345"
    
def test_get_ticket(ticket_client):
    created = ticket_client.post("/api/v1/tickets", json={"text": "My first ticket"})
    assert created.status_code == 201
    ticket_id = created.json()["id"]
    
    retrieved = ticket_client.get(f"/api/v1/tickets/{ticket_id}")
    assert retrieved.status_code == 200
    assert retrieved.json() == created.json()
    
    invalid_ticket_id = str(uuid.uuid4())
    invalid_ticket = ticket_client.get(f"/api/v1/tickets/{invalid_ticket_id}")
    assert invalid_ticket.status_code == 404