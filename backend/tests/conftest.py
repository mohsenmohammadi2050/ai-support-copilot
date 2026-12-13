from pathlib import Path
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from auth import password_hasher
from config import Settings
from database import get_session
from fastapi.testclient import TestClient
from main import app
from models import EmployeeRow
from sqlalchemy import create_engine, delete
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session


@pytest.fixture(scope="session")
def test_engine():
    secret = Settings().database_url_test.get_secret_value()
    url = make_url(secret)
    
    if url.database != "copilot_test" or url.username != "copilot_test":
        pytest.fail("Ticket tests require the local copilot_test database and login.")

    alembic_ini = Path(__file__).resolve().parents[1] / "alembic.ini"
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("COPILOT_DATABASE_URL_DEV", secret)
        command.upgrade(Config(str(alembic_ini)), "head")
    
    engine = create_engine(secret)
    try:
        yield engine
    finally:
        engine.dispose()
        

@pytest.fixture
def ticket_client(test_engine):
    def get_test_session():
        with Session(test_engine) as session:
            yield session
    
    app.dependency_overrides[get_session] = get_test_session
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.pop(get_session, None)
        

@pytest.fixture
def employee_credentials(test_engine):
    credentials = {
        "email": f"employee-{uuid4().hex}@example.test",
        "password": "passphrase-for-pytest-only",
    }
    
    with Session(test_engine) as session, session.begin():
        employee = EmployeeRow(
            email=credentials["email"],
            password_hash=password_hasher.hash(credentials["password"]),
        )
        session.add(employee)
        session.flush()
        employee_id = employee.id
        
    try:
        yield credentials
    finally:
        with Session(test_engine) as session, session.begin():
            session.execute(delete(EmployeeRow).where(EmployeeRow.id == employee_id))
    


@pytest.fixture
def auth_headers(monkeypatch):
    monkeypatch.setenv("COPILOT_AUTH_COOKIE_SECURE", "false")
    monkeypatch.setenv("COPILOT_AUTH_ALLOWED_ORIGINS", '["http://127.0.0.1:8000"]')
    return {"Origin": "http://127.0.0.1:8000"}


@pytest.fixture
def signed_in_ticket_client(ticket_client, employee_credentials, auth_headers):
    response = ticket_client.post("/api/v1/auth/login", json=employee_credentials, headers=auth_headers)
    assert response.status_code == 200
    return ticket_client