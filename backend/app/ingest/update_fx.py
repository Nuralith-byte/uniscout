"""Еженедельное обновление курсов валют + пересчёт amount_usd во всех costs.

Источник: open.er-api.com (бесплатно, без ключа).
Запуск: python -m app.ingest.update_fx  (в проде — GitHub Actions cron, он же keep-alive Supabase)
"""
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import Base, SessionLocal, engine
from app.modules.catalog.models import Cost, CurrencyRate

API = "https://open.er-api.com/v6/latest/USD"


def refresh_rates(db: Session) -> int:
    """Скачивает курсы в currency_rates. Коммит — на вызывающем."""
    resp = httpx.get(API, timeout=30)
    resp.raise_for_status()
    rates_from_usd = resp.json()["rates"]  # {"KZT": 525.3, ...} — сколько валюты за 1 USD
    for code, per_usd in rates_from_usd.items():
        if not per_usd:
            continue
        rate = db.get(CurrencyRate, code)
        usd_per_unit = 1.0 / per_usd
        if rate:
            rate.usd_per_unit = usd_per_unit
        else:
            db.add(CurrencyRate(currency=code, usd_per_unit=usd_per_unit))
    db.flush()
    return len(rates_from_usd)


def recalc_amount_usd(db: Session) -> int:
    """Пересчитывает amount_usd по сохранённым курсам. Коммит — на вызывающем."""
    rates = {r.currency: float(r.usd_per_unit) for r in db.scalars(select(CurrencyRate))}
    rates["USD"] = 1.0
    updated = 0
    for cost in db.scalars(select(Cost)):
        rate = rates.get(cost.currency)
        if rate is not None:
            cost.amount_usd = round(float(cost.amount) * rate, 2)
            updated += 1
    db.flush()
    return updated


def run() -> None:
    if settings.env == "dev":
        # В проде таблицы создаёт только alembic — иначе первая миграция упадёт на «уже существует»
        Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        fetched = refresh_rates(db)
        updated = recalc_amount_usd(db)
        db.commit()
        print(f"Курсы обновлены ({fetched} валют), пересчитано costs: {updated}")
    finally:
        db.close()


if __name__ == "__main__":
    run()
