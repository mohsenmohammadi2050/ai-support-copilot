import datetime
import uuid

from auth import COOKIE_NAME, hash_session_token
from models import EmployeeSessionRow
from schemas import Ticket
from sqlalchemy.orm import Session


def test_login_and_logout(ticket_client, employee_credentials, auth_headers, test_engine):
    created = ticket_client.post("/api/v1/tickets", json={"text": "Test sign-in flow"})
    assert created.status_code == 201
    ticket_id = created.json()["id"]
    ticket_paths = ["/api/v1/tickets", f"/api/v1/tickets/{ticket_id}"]

    for path in ticket_paths:
        assert ticket_client.get(path).status_code == 401

    bad_credentials = {**employee_credentials, "password": "incorrect"}
    failed = ticket_client.post("/api/v1/auth/login", json=bad_credentials, headers=auth_headers)
    assert failed.status_code == 401

    signed_in = ticket_client.post(
        "/api/v1/auth/login", json=employee_credentials, headers=auth_headers
    )
    assert signed_in.status_code == 200
    assert set(signed_in.json()) == {"id", "email"}
    assert signed_in.json()["email"] == employee_credentials["email"]
    assert "httponly" in signed_in.headers["set-cookie"].lower()
    assert ticket_client.get("/api/v1/auth/me").json() == signed_in.json()
    for path in ticket_paths:
        assert ticket_client.get(path).status_code == 200

    token = ticket_client.cookies.get(COOKIE_NAME)
    assert token is not None
    signed_out = ticket_client.post("/api/v1/auth/logout", headers=auth_headers)
    assert signed_out.status_code == 204
    assert signed_out.content == b""
    assert ticket_client.cookies.get(COOKIE_NAME) is None
    with Session(test_engine) as session:
        assert session.get(EmployeeSessionRow, hash_session_token(token)) is None

    for path in ticket_paths:
        assert ticket_client.get(path).status_code == 401


def test_expired_session(signed_in_ticket_client, test_engine):
    token = signed_in_ticket_client.cookies.get(COOKIE_NAME)
    assert token is not None
    with Session(test_engine) as session, session.begin():
        row = session.get(EmployeeSessionRow, hash_session_token(token))
        assert row is not None
        row.expires_at = datetime.datetime.now(datetime.UTC) - datetime.timedelta(seconds=1)

    assert signed_in_ticket_client.get("/api/v1/auth/me").status_code == 401


def test_login_requires_a_trusted_origin(ticket_client, employee_credentials, auth_headers):
    response = ticket_client.post(
        "/api/v1/auth/login",
        json=employee_credentials,
        headers={"Origin": "http://127.0.0.1:9999"},
    )
    assert response.status_code == 403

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
    
def test_get_ticket(ticket_client, employee_credentials, auth_headers):
    created = ticket_client.post("/api/v1/tickets", json={"text": "My first ticket"})
    assert created.status_code == 201
    ticket_id = created.json()["id"]
    
    ticket_client.post(
        "/api/v1/auth/login", json=employee_credentials, headers=auth_headers
    )
    
    retrieved = ticket_client.get(f"/api/v1/tickets/{ticket_id}")
    assert retrieved.status_code == 200
    assert retrieved.json() == created.json()
    
    invalid_ticket_id = str(uuid.uuid4())
    invalid_ticket = ticket_client.get(f"/api/v1/tickets/{invalid_ticket_id}")
    assert invalid_ticket.status_code == 404