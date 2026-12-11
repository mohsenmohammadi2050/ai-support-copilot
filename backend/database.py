from collections.abc import Iterator
from functools import lru_cache

from config import Settings
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    url = Settings().database_url_dev.get_secret_value()
    return create_engine(url, pool_pre_ping=True)

def get_session() -> Iterator[Session]:
    with Session(get_engine()) as session:
        yield session

    