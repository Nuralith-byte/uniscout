from datetime import date
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.inputs import Id, is_slug
from app.modules.catalog import service
from app.modules.catalog.models import Cost, OutboundClick, University
from app.modules.catalog.schemas import (
    FilterMeta,
    OutboundClickIn,
    SearchResponse,
    UniversityDetail,
)

router = APIRouter(tags=["catalog"])


@router.get("/universities", response_model=SearchResponse)
def list_universities(
    db: Session = Depends(get_db),
    ids: list[Id] | None = Query(None, max_length=100, description="Только эти вузы (избранное): ids=1&ids=2"),
    q: str | None = Query(None, max_length=100, pattern=r"^[^\x00]*$"),
    country: str | None = Query(None, max_length=300, pattern="^[A-Za-z, ]*$", description="Коды стран: US,KR"),
    degree_level: str = Query("bachelor", pattern="^(bachelor|master|phd|foundation)$"),
    max_tuition_usd: float | None = Query(None, ge=0, le=10_000_000),
    or_full_grant: bool = Query(False, description="Пропускать дорогие вузы, если у них есть полный грант"),
    grant: str | None = Query(None, pattern="^(full|tuition|partial|any)$"),
    max_app_fee_usd: float | None = Query(None, ge=0, le=10_000_000),
    sat: int | None = Query(None, ge=400, le=1600),
    ielts: float | None = Query(None, ge=0, le=9),
    deadline_after: date | None = None,
    deadline_before: date | None = Query(None, description="Ближайший дедлайн от сегодня до этой даты"),
    sort: str = Query("name", pattern="^(grant|name|tuition_asc|deadline_asc)$"),
    page: int = Query(1, ge=1, le=10_000),
    per_page: int = Query(20, ge=1, le=100),
):
    countries = [c for c in (country or "").split(",") if c.strip()] or None
    return service.search_universities(
        db,
        ids=ids,
        q=q,
        countries=countries,
        degree_level=degree_level,
        max_tuition_usd=max_tuition_usd,
        or_full_grant=or_full_grant,
        grant=grant,
        max_app_fee_usd=max_app_fee_usd,
        sat=sat,
        ielts=ielts,
        deadline_after=deadline_after,
        deadline_before=deadline_before,
        sort=sort,
        page=page,
        per_page=per_page,
    )


@router.get("/universities/{slug}", response_model=UniversityDetail)
def university_detail(slug: str, db: Session = Depends(get_db)):
    uni = service.get_university_detail(db, slug) if is_slug(slug) else None
    if not uni:
        raise HTTPException(404, "Университет не найден")
    return uni


@router.get("/meta/filters", response_model=FilterMeta)
def filter_meta(db: Session = Depends(get_db)):
    countries = db.scalars(
        select(University.country_code).where(University.is_published.is_(True)).distinct()
    ).all()
    tuition_min, tuition_max = db.execute(
        select(func.min(Cost.amount_usd), func.max(Cost.amount_usd)).where(Cost.cost_type == "tuition_year")
    ).one()
    return FilterMeta(
        countries=sorted(countries),
        degree_levels=["bachelor", "master"],
        tuition_usd_min=float(tuition_min) if tuition_min is not None else None,
        tuition_usd_max=float(tuition_max) if tuition_max is not None else None,
    )


def _site(url: str | None) -> str | None:
    """https://www.mit.edu/apply → https://www.mit.edu"""
    try:
        parts = urlsplit(url or "")
    except ValueError:
        return None
    return f"{parts.scheme}://{parts.netloc.lower()}" if parts.scheme in ("http", "https") and parts.netloc else None


@router.post("/events/outbound-click", status_code=204)
def outbound_click(body: OutboundClickIn, request: Request, db: Session = Depends(get_db)):
    """Fire-and-forget beacon: клик по apply-ссылке — ключевая метрика ценности.

    Адрес прислать может кто угодно, поэтому принимаем только ссылки, которые есть у нас в базе."""
    if body.university_id is None:
        known = service.is_grant_link(db, body.target_url)
    else:
        uni = db.get(University, body.university_id)
        if not uni or not uni.is_published:
            raise HTTPException(404, "Университет не найден")
        known = _site(body.target_url) in {_site(uni.apply_url), _site(uni.website_url)} - {None}
    if not known:
        raise HTTPException(422, "Такой ссылки у нас нет")
    db.add(
        OutboundClick(
            university_id=body.university_id,
            target_url=body.target_url,
            # заголовок может подставить кто угодно — вне dev ему не верим
            user_id=request.headers.get("X-Debug-User") if settings.env == "dev" else None,
        )
    )
    db.commit()
