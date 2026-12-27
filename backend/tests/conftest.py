import os
import tempfile
from pathlib import Path

# До импорта app: настройки и engine создаются при импорте модулей
_tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ.update(
    ENV="dev",
    # TEST_DATABASE_URL: прогнать те же тесты на Postgres, как на сервере. База должна быть пустой и ненужной:
    # перед каждым тестом все таблицы в ней удаляются
    DATABASE_URL=os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{(Path(_tmp.name) / 'test.db').as_posix()}",
    SUPABASE_JWT_SECRET="",
    ADMIN_API_KEY="dev-admin-key",
    SHEET_CSV_URLS="",
)

import pytest
from fastapi.testclient import TestClient

from app.core import protection
from app.core.db import Base, SessionLocal, engine
from app.main import app


@pytest.fixture
def db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def client(db):
    protection.hits.clear()  # лимит запросов общий на весь процесс
    return TestClient(app)
