"""Тестовый сайт не должен случайно подключиться к базе основного."""
import importlib.util
import socket
from pathlib import Path

import pytest
import yaml
from sqlalchemy import create_engine

from app.core.config import Settings
from app.core.db import Base, claim_database

PROJECT = Path(__file__).resolve().parents[2]


@pytest.fixture
def empty_db(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'site.db').as_posix()}")
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


def test_first_site_marks_the_database_as_its_own(empty_db):
    claim_database(empty_db, "prod")
    claim_database(empty_db, "prod")  # перезапуск того же сайта


@pytest.mark.parametrize(("owner", "guest"), [("prod", "test"), ("test", "prod")])
def test_other_site_refuses_to_start_on_it(empty_db, owner, guest):
    claim_database(empty_db, owner)
    with pytest.raises(RuntimeError, match=owner):
        claim_database(empty_db, guest)
    claim_database(empty_db, owner)  # отметка не испорчена


@pytest.fixture
def launcher():
    spec = importlib.util.spec_from_file_location("test_site", PROJECT / "scripts" / "test_site.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    return script


def test_test_site_on_your_computer_knows_nothing_about_the_main_one(launcher, monkeypatch):
    """Ключи основного сайта могли остаться в терминале, в backend/.env или во frontend/.env."""
    names = {name.upper() for name in Settings.model_fields}
    for name in names:
        monkeypatch.setenv(name, "main-secret")
    env = launcher.server_env()
    assert env["ENV"] == "test"
    assert env["DATABASE_URL"].startswith("sqlite")
    assert [name for name, value in env.items() if value == "main-secret"] == []
    assert names <= env.keys()  # чего нет в переменных, то сервер возьмёт из .env

    monkeypatch.setenv("VITE_API_URL", "https://main-site-api")
    assert launcher.site_env()["VITE_API_URL"] == ""


def test_double_click_twice_does_not_start_two_copies(launcher, monkeypatch):
    """Вторая копия стирала бы базу, на которой уже работает первая."""
    with socket.socket() as probe:  # свободный порт: настоящий тестовый сайт может быть открыт прямо сейчас
        probe.bind(("127.0.0.1", 0))
        monkeypatch.setattr(launcher, "LOCK", probe.getsockname()[1])
    with launcher.only_copy(), pytest.raises(SystemExit, match="уже"):
        launcher.only_copy()
    launcher.only_copy().close()  # окно закрыли: можно запускать снова


def test_test_site_online_knows_nothing_about_the_main_one():
    services = yaml.safe_load((PROJECT / "render.yaml").read_text(encoding="utf-8"))["services"]
    main, test = ({"branch": s["branch"], **{v["key"]: v for v in s["envVars"]}} for s in services)
    assert (main["branch"], main["ENV"]["value"]) == ("main", "prod")
    assert (test["branch"], test["ENV"]["value"]) == ("test", "test")
    assert test["DATABASE_URL"]["value"].startswith("sqlite")
    # Что Render спросит при создании. Перепутать нечего: базу он спрашивает только для основного
    asked = [[v["key"] for v in s["envVars"] if v.get("sync") is False] for s in services]
    assert asked == [["DATABASE_URL", "CORS_ORIGINS"], ["CORS_ORIGINS"]]
