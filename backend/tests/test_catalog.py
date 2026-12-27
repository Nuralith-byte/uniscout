from datetime import date, timedelta

from app.modules.catalog.models import AdmissionRequirement, Deadline, University

URL = "/api/v1/universities"


def add_uni(db, slug, *, deadlines=(), **req):
    uni = University(slug=slug, name_en=slug, country_code="US", is_published=True)
    uni.requirements.append(AdmissionRequirement(degree_level="bachelor", **req))
    for days in deadlines:
        uni.deadlines.append(
            Deadline(
                degree_level="bachelor",
                round_name=f"round {days}",
                deadline_date=date.today() + timedelta(days=days),
            )
        )
    db.add(uni)
    db.commit()
    return uni.id


def slugs(client, **params):
    return [u["slug"] for u in client.get(URL, params=params).json()["items"]]


def test_sat_filter(client, db):
    add_uni(db, "min-only", sat_min=1300, sat_required="required")
    add_uni(db, "range-only", sat_p25=1520, sat_p75=1580, sat_required="required")
    add_uni(db, "min-beats-range", sat_min=1000, sat_p25=1400, sat_required="required")
    add_uni(db, "optional", sat_p25=1500, sat_required="optional")
    add_uni(db, "unknown")

    assert set(slugs(client, sat=1000)) == {"min-beats-range", "optional", "unknown"}
    assert "min-only" in slugs(client, sat=1300)
    assert "range-only" not in slugs(client, sat=1510)
    assert "range-only" in slugs(client, sat=1520)


def test_uncollected_requirements_do_not_hide_university(client, db):
    db.add(University(slug="no-row", name_en="no-row", country_code="US", is_published=True))
    add_uni(db, "too-hard", sat_min=1500, sat_required="required", ielts_min=8)

    assert slugs(client, sat=1000, ielts=6) == ["no-row"]


def test_deadline_sort_ignores_past_rounds(client, db):
    add_uni(db, "only-past", deadlines=[-30])
    add_uni(db, "past-and-far", deadlines=[-60, 90])
    add_uni(db, "soon", deadlines=[10])
    add_uni(db, "today", deadlines=[0])

    assert slugs(client, sort="deadline_asc") == ["today", "soon", "past-and-far", "only-past"]


def test_pages_cover_everything_once(client, db):
    for i in range(45):
        add_uni(db, f"uni-{i:02d}")  # без цены и дедлайна: ключ сортировки у всех одинаковый

    for sort in ("name", "tuition_asc", "deadline_asc"):
        seen = [s for page in (1, 2, 3) for s in slugs(client, sort=sort, page=page)]
        assert len(seen) == len(set(seen)) == 45


def test_ids_return_favorites_beyond_first_page(client, db):
    ids = [add_uni(db, f"uni-{i:02d}") for i in range(45)]

    assert slugs(client, ids=[ids[0], ids[44]], per_page=100) == ["uni-00", "uni-44"]
    assert client.get(URL, params={"ids": list(range(1, 102))}).status_code == 422


def test_deadline_soon_filter(client, db):
    add_uni(db, "soon", deadlines=[-5, 10])
    add_uni(db, "far", deadlines=[-5, 90])
    add_uni(db, "past", deadlines=[-5])

    until = (date.today() + timedelta(days=30)).isoformat()
    assert slugs(client, deadline_before=until) == ["soon"]


def test_search_finds_kazakh_and_city_names(client, db):
    uni_id = add_uni(db, "snu")
    uni = db.get(University, uni_id)
    uni.name_kk, uni.city, uni.city_ru, uni.city_kk = "Сеул ұлттық университеті", "Seoul", "Сеул", "Сеул"
    db.commit()
    add_uni(db, "other")

    assert slugs(client, q="ұлттық") == ["snu"]
    assert slugs(client, q="Сеул") == ["snu"]


def test_card_carries_photo_and_place(client, db):
    uni = db.get(University, add_uni(db, "mit"))
    uni.lat, uni.lon, uni.timezone, uni.short_name = 42.36, -71.09, "America/New_York", "MIT"
    uni.photo = {"url": "/photos/mit.webp", "author": "A", "license": "CC BY 4.0", "source_url": "https://x.org"}
    db.commit()

    card = client.get(URL).json()["items"][0]
    assert (card["lat"], card["lon"], card["timezone"], card["short_name"]) == (42.36, -71.09, "America/New_York", "MIT")
    assert card["photo"]["author"] == "A"


def test_card_carries_what_the_agent_checks(client, db):
    """Агент проверяет все заявки сразу и не должен ходить за каждым вузом отдельно."""
    uni = db.get(University, add_uni(db, "uoft", gpa_min=4.5))
    uni.application_system = "direct"
    db.commit()
    db.add(University(slug="no-row", name_en="no-row", country_code="US", is_published=True))
    db.commit()

    cards = {card["slug"]: card for card in client.get(URL).json()["items"]}
    assert (cards["uoft"]["gpa_min"], cards["uoft"]["application_system"]) == (4.5, "direct")
    assert (cards["no-row"]["gpa_min"], cards["no-row"]["application_system"]) == (None, None)


def test_search_ignores_letter_case_and_wildcards(client, db):
    """Локально (SQLite) поиск по-русски различал большие и маленькие буквы, а на сервере нет."""
    uni = db.get(University, add_uni(db, "uoft"))
    uni.name_ru, uni.short_name, uni.aliases = "Университет Торонто", "UofT", ["Торонто"]
    db.commit()
    add_uni(db, "other")

    for q in ("торонто", "ТОРОНТО", "УНИВЕРСИТЕТ ТОР", "uoft", " торонто "):
        assert slugs(client, q=q) == ["uoft"], q
    assert slugs(client, q="%") == slugs(client, q="_") == []
