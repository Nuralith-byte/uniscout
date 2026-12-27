"""Загрузка грантов из scholarships.json — источника истины по грантам.

Новые гранты добавляются, существующие обновляются по slug. Удалённый из файла грант остаётся
в базе: сними ему is_published вручную.

Запуск из backend/:  python -m app.ingest.seed_scholarships
"""
import json
from datetime import date
from pathlib import Path

from sqlalchemy import select

from app.core.db import SessionLocal, prepare_database
from app.modules.catalog.models import University
from app.modules.scholarships.models import Scholarship

LANGS = ("ru", "kk", "en")
PLAIN = (
    "kind", "level", "provider", "country_code", "degree_levels", "coverage", "dates_status",
    "apply_url", "source_url", "extra_sources", "is_official_source",
)


def run() -> None:
    prepare_database()
    data = json.loads((Path(__file__).parent / "scholarships.json").read_text(encoding="utf-8"))
    db = SessionLocal()
    try:
        by_slug = {u.slug: u for u in db.scalars(select(University))}
        known = {s.slug: s for s in db.scalars(select(Scholarship))}
        created = 0
        for item in data["scholarships"]:
            grant = known.get(item["slug"])
            if not grant:
                grant = Scholarship(slug=item["slug"])
                db.add(grant)
                created += 1
            for field in PLAIN:
                setattr(grant, field, item.get(field))
            for field in ("title", "summary", "who", "how", "note"):
                texts = item.get(field) or {}
                for lang in LANGS:
                    setattr(grant, f"{field}_{lang}", texts.get(lang))
            for field in ("opens_on", "closes_on", "last_verified_at"):
                value = item.get(field)
                setattr(grant, field, date.fromisoformat(value) if value else None)
            grant.is_official_source = bool(item.get("is_official_source"))
            grant.is_published = item.get("is_published", True)
            # вуза из списка может ещё не быть в базе — связь появится при следующем запуске
            grant.universities = [by_slug[s] for s in item.get("universities", []) if s in by_slug]
        db.commit()
        print(f"Готово: новых грантов {created}, всего в файле {len(data['scholarships'])}")
    finally:
        db.close()


if __name__ == "__main__":
    run()
