import csv
import io

import httpx
import pytest
from sqlalchemy import select

from app.ingest import import_scorecard, import_sheet, seed_sample
from app.modules.catalog.models import CurrencyRate, University

URL = "/api/v1/universities"


def import_rows(monkeypatch, db, *rows):
    base = {
        "name_en": "Test", "country_code": "DE", "is_published": "TRUE",
        "source_url": "https://example.edu", "last_verified_at": "2026-12-01",
    }
    rows = [base | r for r in rows]
    buf = io.StringIO()
    writer = csv.DictWriter(buf, sorted({k for r in rows for k in r}))
    writer.writeheader()
    writer.writerows(rows)
    monkeypatch.setattr(
        import_sheet.httpx, "get",
        lambda url, **_: httpx.Response(200, text=buf.getvalue(), request=httpx.Request("GET", url)),
    )
    return import_sheet.import_from_urls(db, ["https://sheet.test/csv"])


@pytest.fixture
def eur_rate(db):
    db.add(CurrencyRate(currency="EUR", usd_per_unit=1.1))
    db.commit()


def test_imported_prices_work_in_budget_filter(client, db, eur_rate, monkeypatch):
    report = import_rows(
        monkeypatch, db,
        {"slug": "eur", "tuition_amount": "10000", "tuition_currency": "EUR"},
        {"slug": "usd", "tuition_amount": "12000", "tuition_currency": "USD"},
    )
    assert (report["created"], report["rejected"], report["missing_rates"]) == (2, [], [])

    items = client.get(URL, params={"max_tuition_usd": 11500}).json()["items"]
    assert [(u["slug"], u["tuition_usd"]) for u in items] == [("eur", 11000)]


def test_reimport_updates_usd_price(client, db, eur_rate, monkeypatch):
    for amount in ("10000", "20000"):
        import_rows(monkeypatch, db, {"slug": "eur", "tuition_amount": amount, "tuition_currency": "EUR"})
    assert client.get(URL).json()["items"][0]["tuition_usd"] == 22000


def test_missing_rate_is_reported_not_stale(client, db, eur_rate, monkeypatch):
    import_rows(monkeypatch, db, {"slug": "price-change", "tuition_amount": "10000", "tuition_currency": "EUR"})
    report = import_rows(monkeypatch, db, {"slug": "price-change", "tuition_amount": "500", "tuition_currency": "XXX"})
    assert report["missing_rates"] == ["XXX"]
    assert client.get(URL).json()["items"][0]["tuition_usd"] is None


def test_first_import_fetches_rates(client, db, monkeypatch):
    def fake_refresh(session):
        session.add(CurrencyRate(currency="EUR", usd_per_unit=1.1))
        session.flush()

    monkeypatch.setattr(import_sheet, "refresh_rates", fake_refresh)
    import_rows(monkeypatch, db, {"slug": "eur", "tuition_amount": "10000", "tuition_currency": "EUR"})
    assert client.get(URL).json()["items"][0]["tuition_usd"] == 11000


def test_import_survives_unavailable_rates(client, db, monkeypatch):
    def broken(session):
        raise httpx.ConnectError("нет сети")

    monkeypatch.setattr(import_sheet, "refresh_rates", broken)
    report = import_rows(monkeypatch, db, {"slug": "eur", "tuition_amount": "1", "tuition_currency": "EUR"})
    assert (report["created"], report["missing_rates"]) == (1, ["EUR"])


def test_sample_data_never_looks_verified(client, db):
    seed_sample.run()
    items = client.get(URL).json()["items"]
    assert len(items) == 10
    assert {(u["data_source"], u["last_verified_at"]) for u in items} == {("sample", None)}


def test_scorecard_does_not_mark_whole_university_verified(db, monkeypatch):
    seed_sample.run()
    monkeypatch.setattr(
        import_scorecard, "fetch_school", lambda *_: {"id": 166683, "latest.cost.tuition.out_of_state": 66720}
    )
    mit = db.scalars(select(University).where(University.slug == "mit")).one()
    assert import_scorecard.enrich(db, None, "key", mit)
    assert (mit.data_source, mit.last_verified_at) == ("sample", None)


def test_seed_again_refreshes_demo_but_not_curated(client, db):
    """Повторная загрузка обновляет демо-вузы, а проверенные вручную не трогает."""
    seed_sample.run()
    demo = db.scalars(select(University).where(University.slug == "mit")).one()
    curated = db.scalars(select(University).where(University.slug == "tum")).one()
    demo_id = demo.id
    demo.name_ru, demo.photo = "старое имя", None
    curated.name_ru, curated.data_source = "проверено вручную", "manual"
    db.commit()

    seed_sample.run()
    db.expire_all()
    demo = db.scalars(select(University).where(University.slug == "mit")).one()
    assert demo.id == demo_id  # иначе пропадёт избранное: в браузере лежат id
    assert demo.name_ru != "старое имя"
    assert demo.photo["author"]
    assert len(demo.costs) == 3
    assert db.scalars(select(University).where(University.slug == "tum")).one().name_ru == "проверено вручную"


def test_sheet_without_new_columns_keeps_them(db, eur_rate, monkeypatch):
    """В старой таблице курации нет колонок с казахским: импорт не должен стирать перевод."""
    import_rows(monkeypatch, db, {"slug": "tum", "name_kk": "Мюнхен техникалық университеті", "lat": "48.1", "lon": "11.6"})
    import_rows(monkeypatch, db, {"slug": "tum", "name_ru": "ТУМ"})

    uni = db.scalars(select(University).where(University.slug == "tum")).one()
    assert (uni.name_ru, uni.name_kk, uni.lat) == ("ТУМ", "Мюнхен техникалық университеті", 48.1)


def test_sheet_brings_minimum_gpa(client, db, eur_rate, monkeypatch):
    """Агент сверяет с ним средний балл аттестата. Шкала казахстанская, до 5."""
    import_rows(monkeypatch, db, {"slug": "strict", "gpa_min": "4.5"})
    assert client.get(URL).json()["items"][0]["gpa_min"] == 4.5
    import_rows(monkeypatch, db, {"slug": "strict"})  # колонки ещё нет в таблице
    assert client.get(URL).json()["items"][0]["gpa_min"] == 4.5
    assert len(import_rows(monkeypatch, db, {"slug": "strict", "gpa_min": "85"})["rejected"]) == 1


def test_sheet_rejects_wrong_coordinates(db, eur_rate, monkeypatch):
    report = import_rows(monkeypatch, db, {"slug": "bad", "lat": "148", "lon": "11.6"})
    assert (report["created"], len(report["rejected"])) == (0, 1)


def test_old_local_database_gets_new_columns(tmp_path):
    """Локальная база создана до обновления: сайт должен запуститься, а не упасть с «no such column»."""
    from sqlalchemy import create_engine, inspect, text

    from app.core.db import sync_dev_schema

    old = create_engine(f"sqlite:///{(tmp_path / 'old.db').as_posix()}")
    with old.begin() as c:
        c.execute(text("CREATE TABLE universities (id INTEGER PRIMARY KEY, slug VARCHAR, name_en VARCHAR)"))
        c.execute(text("INSERT INTO universities (slug, name_en) VALUES ('mit', 'MIT')"))
    sync_dev_schema(old)
    sync_dev_schema(old)  # второй запуск ничего не ломает

    assert {"name_kk", "photo", "lat"} <= {c["name"] for c in inspect(old).get_columns("universities")}
    assert "scholarships" in inspect(old).get_table_names()
    with old.connect() as c:
        assert c.execute(text("SELECT slug, name_kk FROM universities")).one() == ("mit", None)
    old.dispose()


def test_value_removed_from_file_disappears_from_database(client, db):
    seed_sample.run()
    nu = db.scalars(select(University).where(University.slug == "nu-kz")).one()
    nu.requirements[0].toefl_ibt_min = 79  # раньше было в демо-данных, теперь убрано
    nu.requirements[0].data_source = "sample"
    db.commit()

    seed_sample.run()
    db.expire_all()
    assert nu.requirements[0].toefl_ibt_min is None


def test_demo_numbers_cannot_reach_the_main_site(db, monkeypatch):
    monkeypatch.setattr(seed_sample.settings, "env", "prod")
    with pytest.raises(SystemExit, match="основной сайт"):
        seed_sample.run()
    assert db.scalars(select(University)).all() == []
