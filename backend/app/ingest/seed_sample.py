"""Загрузка демо-данных для локальной разработки и тестового сайта.

Демо-вузы обновляются при каждом запуске, проверенные вручную не трогаются.

Запуск из backend/:  python -m app.ingest.seed_sample
"""
import json
from datetime import date
from pathlib import Path

from sqlalchemy import select

from app.core.config import settings
from app.core.db import SessionLocal, prepare_database
from app.ingest.photos import PHOTOS
from app.modules.catalog.models import AdmissionRequirement, Cost, CurrencyRate, Deadline, University
from app.modules.favorites import models as _f  # noqa: F401 — регистрация таблиц
from app.modules.scholarships import models as _s  # noqa: F401
from app.modules.users import models as _u  # noqa: F401

# Курсы для расчёта amount_usd в демо-данных; в реальной работе — app/ingest/update_fx.py
FALLBACK_USD_RATES = {
    "USD": 1.0, "EUR": 1.08, "GBP": 1.27, "CAD": 0.73,
    "KRW": 0.00072, "KZT": 0.0019, "TRY": 0.024, "HKD": 0.128,
}
UNI_FIELDS = (
    "name_en", "name_ru", "name_kk", "short_name", "aliases", "country_code", "city", "city_ru", "city_kk",
    "lat", "lon", "timezone", "website_url", "apply_url", "application_system",
    "description_ru", "description_kk", "description_en", "rankings",
)


def _sync(rows: list, model, fresh: list[dict], key: tuple[str, ...]) -> None:
    """Приводит строки вуза к файлу. Строку из другого источника (например, College Scorecard)
    демо-цифрой не затирает."""
    old = {tuple(getattr(r, k) for k in key): r for r in rows}
    blank = {c.name: None for c in model.__table__.columns if c.nullable}  # чего нет в файле, того нет и в базе
    for values in fresh:
        source = "manual" if values.get("source_url") else "sample"
        values = blank | {"degree_level": "bachelor", "data_source": source} | values
        for field in ("deadline_date", "last_verified_at"):
            if values.get(field):
                values[field] = date.fromisoformat(values[field])
        row = old.pop(tuple(values[k] for k in key), None)
        if row is None:
            rows.append(model(**values))
        elif row.data_source == "sample" or values["data_source"] != "sample":
            for field, value in values.items():
                setattr(row, field, value)
    for row in old.values():
        if row.data_source == "sample":
            rows.remove(row)


def run() -> None:
    if settings.env == "prod":
        raise SystemExit("Это демо-данные с приблизительными цифрами, на основной сайт их загружать нельзя.")
    prepare_database()
    data = json.loads((Path(__file__).parent / "sample_data.json").read_text(encoding="utf-8"))
    db = SessionLocal()
    created = 0
    try:
        rates = FALLBACK_USD_RATES | {r.currency: float(r.usd_per_unit) for r in db.scalars(select(CurrencyRate))}
        for u in data["universities"]:
            uni = db.scalars(select(University).where(University.slug == u["slug"])).first()
            if uni and uni.data_source != "sample":
                continue
            if not uni:
                # last_verified_at пуст: демо-вуз целиком никто не проверял
                uni = University(slug=u["slug"], is_published=True, data_source="sample")
                db.add(uni)
                created += 1
            for field in UNI_FIELDS:
                setattr(uni, field, u.get(field))
            uni.photo = PHOTOS.get(u["slug"])
            requirements = [u["requirements"]] if u.get("requirements") else []
            _sync(uni.requirements, AdmissionRequirement, requirements, ("degree_level",))
            _sync(uni.costs, Cost, u.get("costs", []), ("cost_type",))
            _sync(uni.deadlines, Deadline, u.get("deadlines", []), ("round_name", "intake_term"))
            for cost in uni.costs:
                rate = rates.get(cost.currency)
                cost.amount_usd = round(float(cost.amount) * rate, 2) if rate else None
        db.commit()
        print(f"Готово: новых вузов {created}, всего в файле {len(data['universities'])} (демо-данные)")
    finally:
        db.close()


if __name__ == "__main__":
    run()
