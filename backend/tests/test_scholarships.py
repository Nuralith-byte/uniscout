import json
from datetime import date, timedelta
from pathlib import Path

import pytest

from app.ingest import seed_scholarships
from app.modules.catalog.models import Cost, Deadline, University
from app.modules.scholarships.models import Scholarship

URL = "/api/v1/scholarships"
UNIS = "/api/v1/universities"
DATA = json.loads((Path(seed_scholarships.__file__).parent / "scholarships.json").read_text(encoding="utf-8"))
LANGS = ("ru", "kk", "en")


def add_uni(db, slug, tuition=None, country="US"):
    uni = University(slug=slug, name_en=slug, country_code=country, is_published=True)
    if tuition is not None:
        uni.costs.append(
            Cost(degree_level="bachelor", cost_type="tuition_year", amount=tuition, currency="USD", amount_usd=tuition)
        )
    db.add(uni)
    db.commit()
    return uni


def add_grant(db, slug, level="full", unis=(), **kw):
    grant = Scholarship(
        slug=slug, kind=kw.pop("kind", "grant"), level=level, provider=kw.pop("provider", "university"),
        title_ru=slug, title_kk=slug, title_en=slug, summary_ru="s", summary_kk="s", summary_en="s",
        is_published=kw.pop("is_published", True), universities=list(unis), **kw,
    )
    db.add(grant)
    db.commit()
    return grant


def uni_slugs(client, **params):
    return {u["slug"] for u in client.get(UNIS, params=params).json()["items"]}


# --- файл с грантами ---

@pytest.mark.parametrize("item", DATA["scholarships"], ids=lambda s: s["slug"])
def test_grant_file_is_complete(item):
    """Пустой перевод или грант без источника не должен попасть на сайт."""
    for field in ("title", "summary", "who", "how"):
        assert set(item[field]) == set(LANGS), field
        assert all(item[field][lang].strip() for lang in LANGS), field
    for field in ("who", "how"):  # агент запоминает галочку по номеру пункта, поэтому пункты в переводах должны совпадать
        lines = {lang: item[field][lang].count("\n") for lang in LANGS}
        assert len(set(lines.values())) == 1, f"{field}: пунктов в переводах разное число: {lines}"
    assert item["source_url"].startswith("https://")
    assert date.fromisoformat(item["last_verified_at"]) <= date.today()
    if item["dates_status"] in ("confirmed", "estimated"):
        closes = date.fromisoformat(item["closes_on"])
        assert date.fromisoformat(item.get("opens_on") or item["closes_on"]) <= closes
    else:
        assert not item.get("closes_on")


def test_seed_twice_updates_instead_of_duplicating(db):
    add_uni(db, "mit")
    seed_scholarships.run()
    grant = db.query(Scholarship).filter_by(slug="mit-aid").one()
    grant.title_ru = "старое название"
    db.commit()
    seed_scholarships.run()

    db.expire_all()
    assert db.query(Scholarship).count() == len(DATA["scholarships"])
    grant = db.query(Scholarship).filter_by(slug="mit-aid").one()
    assert grant.title_ru != "старое название"
    assert [u.slug for u in grant.universities] == ["mit"]


# --- API грантов ---

def test_list_hides_drafts(client, db):
    add_grant(db, "public")
    add_grant(db, "draft", is_published=False)

    assert [s["slug"] for s in client.get(URL).json()] == ["public"]
    assert client.get(f"{URL}/draft").status_code == 404
    assert client.get(f"{URL}/nope").status_code == 404


def test_detail_shows_only_published_universities(client, db):
    shown = add_uni(db, "shown")
    hidden = add_uni(db, "hidden")
    hidden.is_published = False
    db.commit()
    add_grant(db, "g", unis=[shown, hidden], who_ru="кто", how_ru="раз\nдва")

    body = client.get(f"{URL}/g").json()
    assert [u["slug"] for u in body["universities"]] == ["shown"]
    assert (body["who_ru"], body["how_ru"]) == ("кто", "раз\nдва")


# --- гранты в каталоге ---

def test_card_shows_best_grant(client, db):
    both, none = add_uni(db, "both"), add_uni(db, "none")
    add_grant(db, "small", level="partial", unis=[both])
    add_grant(db, "big", level="full", unis=[both])
    add_grant(db, "draft", level="full", unis=[none], is_published=False)

    cards = {u["slug"]: (u["grant_level"], u["grants_count"]) for u in client.get(UNIS).json()["items"]}
    assert cards == {"both": ("full", 2), "none": (None, 0)}


def test_grant_filter(client, db):
    for level in ("full", "tuition", "partial"):
        add_grant(db, f"g-{level}", level=level, unis=[add_uni(db, level)])
    add_uni(db, "nothing")
    add_grant(db, "draft", level="full", unis=[add_uni(db, "draft-only")], is_published=False)

    assert uni_slugs(client, grant="full") == {"full"}
    assert uni_slugs(client, grant="tuition") == {"full", "tuition"}
    assert uni_slugs(client, grant="any") == {"full", "tuition", "partial"}
    assert client.get(UNIS, params={"grant": "free"}).status_code == 422


def test_best_grant_first(client, db):
    """Все приходят за грантом: сначала вузы с полным, внутри одного уровня — где ближе дедлайн."""
    add_grant(db, "g-part", level="partial", unis=[add_uni(db, "part")])
    add_uni(db, "none")
    late, soon = add_uni(db, "a-late"), add_uni(db, "b-soon")
    today = date.today()
    late.deadlines = [Deadline(degree_level="bachelor", round_name="R", deadline_date=today + timedelta(90))]
    soon.deadlines = [Deadline(degree_level="bachelor", round_name="R", deadline_date=today + timedelta(9))]
    add_grant(db, "g-full", level="full", unis=[late, soon])
    add_grant(db, "g-free", level="tuition", unis=[add_uni(db, "free")])
    db.commit()
    items = client.get(UNIS, params={"sort": "grant"}).json()["items"]
    assert [u["slug"] for u in items] == ["b-soon", "a-late", "free", "part", "none"]


def test_full_grant_beats_budget(client, db):
    """Дорогой вуз с полным грантом подходит тому, у кого маленький бюджет."""
    add_uni(db, "cheap", tuition=5_000)
    add_uni(db, "expensive", tuition=60_000)
    add_grant(db, "g", level="full", unis=[add_uni(db, "expensive-with-grant", tuition=60_000)])
    add_grant(db, "d", level="partial", unis=[add_uni(db, "expensive-with-discount", tuition=60_000)])

    assert uni_slugs(client, max_tuition_usd=10_000) == {"cheap"}
    assert uni_slugs(client, max_tuition_usd=10_000, or_full_grant=True) == {"cheap", "expensive-with-grant"}


def test_university_page_splits_own_and_country_grants(client, db):
    uni = add_uni(db, "snu", country="KR")
    add_grant(db, "own", unis=[uni], country_code="KR")
    add_grant(db, "country", provider="foreign_state", country_code="KR")
    add_grant(db, "other-uni", country_code="KR", unis=[add_uni(db, "kaist", country="KR")])
    add_grant(db, "other-country", provider="foreign_state", country_code="TR")

    body = client.get(f"{UNIS}/snu").json()
    assert [s["slug"] for s in body["scholarships"]] == ["own"]
    assert [s["slug"] for s in body["country_scholarships"]] == ["country"]


def test_grant_of_unknown_size_does_not_break_catalogue(client, db):
    """level пуст, когда источник не говорит, сколько платят."""
    add_grant(db, "mystery", level=None, unis=[add_uni(db, "a")])

    card = client.get(UNIS).json()["items"][0]
    assert (card["grant_level"], card["grants_count"]) == (None, 1)
    assert uni_slugs(client, grant="any") == {"a"}
    assert uni_slugs(client, grant="partial") == set()
