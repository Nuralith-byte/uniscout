import time

import jwt
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, settings
from app.main import create_app
from app.modules.catalog.models import OutboundClick, University
from app.modules.scholarships.models import Scholarship

PROFILE = "/api/v1/me/profile"
IMPORT = "/api/v1/admin/import"
UNIS = "/api/v1/universities"
CLICK = "/api/v1/events/outbound-click"
SECRET = "a-test-secret-that-is-long-enough-for-hs256"


@pytest.fixture
def prod(monkeypatch):
    monkeypatch.setattr(settings, "env", "prod")


@pytest.fixture
def mit(db):
    uni = University(
        slug="mit", name_en="MIT", country_code="US", is_published=True,
        website_url="https://www.mit.edu", apply_url="https://apply.mitadmissions.org/start",
    )
    db.add(uni)
    db.commit()
    return uni


# --- Забытые настройки и вход ---


def test_forgotten_env_vars_are_safe(monkeypatch):
    for name in ("ENV", "ADMIN_API_KEY", "SUPABASE_JWT_SECRET"):
        monkeypatch.delenv(name, raising=False)
    defaults = Settings(_env_file=None)
    assert (defaults.env, defaults.admin_api_key) == ("prod", "")


def test_debug_user_works_only_in_dev(client, monkeypatch):
    headers = {"X-Debug-User": "victim"}
    assert client.get(PROFILE, headers=headers).status_code == 200
    for env in ("prod", "test"):
        monkeypatch.setattr(settings, "env", env)
        assert client.get(PROFILE, headers=headers).status_code == 401
    assert client.get(PROFILE, headers={"Authorization": "Bearer x.y.z"}).status_code == 401


def test_token_must_be_signed_and_expire(client, prod, monkeypatch):
    monkeypatch.setattr(settings, "supabase_jwt_secret", SECRET)
    good = {"sub": "user", "aud": "authenticated", "exp": time.time() + 60}

    def status(payload, key=SECRET, **kw):
        token = jwt.encode(payload, key, **kw)
        return client.get(PROFILE, headers={"Authorization": f"Bearer {token}"})

    assert status(good).status_code == 200
    assert status(good, key="b" * 40).status_code == 401
    assert status(good, key="", algorithm="none").status_code == 401
    for missing in good:
        assert status({k: v for k, v in good.items() if k != missing}).status_code == 401
    # причина отказа помогает только тому, кто подбирает токен
    assert status(good | {"exp": 1}).json() == {"detail": "Войди заново"}


@pytest.mark.parametrize("configured", ["", "dev-admin-key"])
def test_admin_closed_without_real_key(client, prod, monkeypatch, configured):
    monkeypatch.setattr(settings, "admin_api_key", configured)
    for sent in ("", "dev-admin-key"):
        assert client.post(IMPORT, headers={"X-Admin-Key": sent}).status_code == 403


def test_admin_with_real_key(client, prod, monkeypatch):
    monkeypatch.setattr(settings, "admin_api_key", "long-random-key")
    assert client.post(IMPORT, headers={"X-Admin-Key": "wrong"}).status_code == 403
    assert client.post(IMPORT, headers={"X-Admin-Key": "long-random-key"}).status_code == 200


@pytest.mark.parametrize(("env", "status"), [("dev", 200), ("test", 404), ("prod", 404)])
def test_api_map_is_hidden_from_visitors(db, monkeypatch, env, status):
    monkeypatch.setattr(settings, "env", env)
    api = TestClient(create_app())
    for page in ("/docs", "/redoc", "/openapi.json"):
        assert api.get(page).status_code == status


# --- Частые и большие запросы ---


def test_admin_key_cannot_be_guessed_by_trying(client, prod, monkeypatch):
    monkeypatch.setattr(settings, "admin_api_key", "long-random-key")
    codes = [client.post(IMPORT, headers={"X-Admin-Key": str(i)}).status_code for i in range(12)]
    assert codes == [403] * 10 + [429] * 2
    assert client.post(IMPORT, headers={"X-Admin-Key": "long-random-key"}).status_code == 429


def test_one_visitor_cannot_block_others(client, mit):
    body = {"university_id": mit.id, "target_url": mit.apply_url}
    me = {"CF-Connecting-IP": "10.0.0.1"}
    codes = [client.post(CLICK, json=body, headers=me).status_code for _ in range(61)]
    assert codes == [204] * 60 + [429]

    # X-Forwarded-For посетитель может придумать сам, считать по нему нельзя
    fake = client.post(CLICK, json=body, headers=me | {"X-Forwarded-For": "8.8.8.8"})
    assert fake.status_code == 429 and int(fake.headers["Retry-After"]) <= 60
    assert client.get(UNIS, headers=me).status_code == 200  # каталог при этом открывается
    assert client.post(CLICK, json=body, headers={"CF-Connecting-IP": "10.0.0.2"}).status_code == 204


def test_limit_is_over_in_a_minute(client, mit, monkeypatch):
    from app.core import protection

    now = [1000.0]
    monkeypatch.setattr(protection, "monotonic", lambda: now[0])
    body = {"university_id": mit.id, "target_url": mit.apply_url}
    for _ in range(61):
        last = client.post(CLICK, json=body)
    assert last.status_code == 429
    now[0] += 61
    assert client.post(CLICK, json=body).status_code == 204


def test_browser_can_read_the_limit_answer(client, prod, monkeypatch):
    """Без CORS-заголовков сайт увидел бы «нет сети» вместо «слишком много запросов»."""
    site = {"Origin": "http://localhost:5173"}
    for _ in range(11):
        last = client.post(IMPORT, headers=site)
    assert last.status_code == 429
    assert last.headers["access-control-allow-origin"] == site["Origin"]
    assert "access-control-allow-origin" not in client.get(UNIS, headers={"Origin": "https://evil.test"}).headers


def test_huge_body_is_refused(client, mit):
    big = b'{"target_url": "' + b"a" * 70_000 + b'"}'
    headers = {"Content-Type": "application/json"}
    assert client.post(CLICK, content=big, headers=headers).status_code == 413
    # без Content-Length размер становится известен только по ходу чтения
    assert client.post(CLICK, content=iter([big]), headers=headers).status_code == 413


def test_answers_carry_protective_headers(client, prod):
    headers = client.get(UNIS).headers
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["x-frame-options"] == "DENY"
    assert "default-src 'none'" in headers["content-security-policy"]
    assert "max-age" in headers["strict-transport-security"]


# --- Странные данные: ответ 4xx, а не падение 500 ---


@pytest.mark.parametrize("params", [
    {"q": "a\x00b"}, {"q": "а" * 101}, {"ids": 2**40}, {"country": "US\x00"}, {"degree_level": "x"},
    {"page": 10**9}, {"max_tuition_usd": "nan"}, {"max_tuition_usd": -1}, {"max_app_fee_usd": "inf"},
])
def test_strange_search_values_are_refused(client, db, params):
    assert client.get(UNIS, params=params).status_code == 422


@pytest.mark.parametrize("path", ["universities", "scholarships"])
@pytest.mark.parametrize("slug", ["%00", "a%00b", "..%5C..", "a" * 101, "no-such-page"])
def test_strange_page_address_is_just_not_found(client, db, path, slug):
    assert client.get(f"/api/v1/{path}/{slug}").status_code == 404


def test_favorites_merge_is_limited(client, db):
    headers = {"X-Debug-User": "me"}
    url = "/api/v1/me/favorites"
    assert client.post(f"{url}/merge", json={"university_ids": list(range(1, 502))}, headers=headers).status_code == 422
    assert client.post(f"{url}/merge", json={"university_ids": [2**40]}, headers=headers).status_code == 422
    assert client.post(url, json={"university_id": 2**40}, headers=headers).status_code == 422
    assert client.delete(f"{url}/{2**40}", headers=headers).status_code == 422


# --- Клики по ссылкам «Подать заявку» ---


def test_click_ignores_spoofed_user_in_prod(client, db, prod, mit):
    body = {"university_id": mit.id, "target_url": "https://www.mit.edu/admissions"}
    assert client.post(CLICK, json=body, headers={"X-Debug-User": "victim"}).status_code == 204
    assert db.query(OutboundClick).one().user_id is None


@pytest.mark.parametrize("url", [
    "https://evil.test/", "javascript:alert(1)", "https://mit.edu.evil.test/", "https://www.mit.edu@evil.test/", "x",
])
def test_click_statistics_accept_only_known_links(client, db, mit, url):
    assert client.post(CLICK, json={"university_id": mit.id, "target_url": url}).status_code == 422
    assert db.query(OutboundClick).count() == 0


def test_click_on_missing_university(client, db):
    """На Postgres такой запрос ронял сервер с ошибкой 500."""
    body = {"university_id": 1, "target_url": "https://www.mit.edu"}
    assert client.post(CLICK, json=body).status_code == 404


def test_click_on_grant_link(client, db):
    text = {f"{f}_{lang}": "x" for f in ("title", "summary") for lang in ("ru", "kk", "en")}
    db.add(Scholarship(
        slug="g", kind="grant", provider="kz_state", is_published=True,
        apply_url="https://egov.kz", source_url="https://testcenter.kz/grants", **text,
    ))
    db.commit()
    for url, status in (("https://egov.kz", 204), ("https://testcenter.kz/grants", 204), ("https://evil.test", 422)):
        assert client.post(CLICK, json={"target_url": url}).status_code == status
