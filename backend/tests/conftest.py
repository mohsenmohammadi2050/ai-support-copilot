from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from config import Settings
from database import get_session
from fastapi.testclient import TestClient
from main import app
from sqlalchemy import create_engine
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
        
