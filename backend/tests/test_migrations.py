import io
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config

from app.core.config import settings
from app.core.db import Base

INI = str(Path(__file__).parents[1] / "alembic.ini")


@pytest.fixture
def alembic(monkeypatch):
    def configure(url):
        monkeypatch.setattr(settings, "database_url", url)
        return Config(INI, output_buffer=io.StringIO())

    return configure


def test_models_match_migrations(alembic, tmp_path):
    """Добавил поле в модель и забыл миграцию — на сервере всё упадёт, хотя локально работает."""
    cfg = alembic(f"sqlite:///{(tmp_path / 'new.db').as_posix()}")
    command.upgrade(cfg, "head")
    command.check(cfg)


@pytest.mark.parametrize("password", ["simple", "with%40special%25"])
def test_supabase_tables_are_closed_from_the_public_api(alembic, password):
    """Supabase отдаёт все таблицы наружу через свой REST API, ключ от него публичный. Закрывает их только RLS."""
    cfg = alembic(f"postgresql+psycopg://postgres:{password}@db.test:5432/postgres")
    command.upgrade(cfg, "head", sql=True)
    sql = cfg.output_buffer.getvalue()

    for table in [*Base.metadata.tables, "alembic_version"]:
        assert f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY' in sql, table
