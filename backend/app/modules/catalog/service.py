from datetime import date

from sqlalchemy import String, case, cast, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.modules.catalog.models import AdmissionRequirement, Cost, Deadline, University
from app.modules.catalog.schemas import SearchResponse, UniversityCard, UniversityDetail
from app.modules.scholarships.models import Scholarship, scholarship_universities
from app.modules.scholarships.schemas import ScholarshipCard

# От лучшего к худшему; фильтр grant=X пропускает уровень X и всё, что лучше него
GRANT_LEVELS = ("full", "tuition", "partial")


def _has_grant(levels: tuple[str, ...] | None = None):
    stmt = (
        select(Scholarship.id)
        .join(scholarship_universities, scholarship_universities.c.scholarship_id == Scholarship.id)
        .where(scholarship_universities.c.university_id == University.id, Scholarship.is_published.is_(True))
    )
    if levels:
        stmt = stmt.where(Scholarship.level.in_(levels))
    return stmt.exists()


def search_universities(
    db: Session,
    *,
    ids: list[int] | None = None,
    q: str | None = None,
    countries: list[str] | None = None,
    degree_level: str = "bachelor",
    max_tuition_usd: float | None = None,
    or_full_grant: bool = False,
    grant: str | None = None,
    max_app_fee_usd: float | None = None,
    sat: int | None = None,
    ielts: float | None = None,
    deadline_after: date | None = None,
    deadline_before: date | None = None,
    sort: str = "name",
    page: int = 1,
    per_page: int = 20,
) -> SearchResponse:
    stmt = select(University).where(University.is_published.is_(True))

    if ids is not None:
        stmt = stmt.where(University.id.in_(ids))
    if q:
        # В Postgres сюда добавится pg_trgm similarity (см. план §7);
        # cast(aliases) — грубый, но рабочий поиск по русским алиасам в JSON.
        fields = (
            University.name_en, University.name_ru, University.name_kk, University.short_name,
            University.city, University.city_ru, University.city_kk, cast(University.aliases, String),
        )
        stmt = stmt.where(or_(*(f.icontains(q.strip(), autoescape=True) for f in fields)))
    if countries:
        stmt = stmt.where(University.country_code.in_([c.upper() for c in countries]))

    req = AdmissionRequirement
    req_conditions = []
    # Неизвестные требования проходят фильтр: не скрываем вуз, а показываем бейдж «уточняйте» (план §6)
    if sat is not None:
        # Минимум публикуют немногие — без него сравниваем с нижней границей поступивших (p25).
        # Где SAT необязателен, подать можно и без него, поэтому такой вуз балл не отсекает.
        sat_threshold = func.coalesce(req.sat_min, req.sat_p25)
        req_conditions.append(
            or_(
                req.sat_required.in_(("optional", "not_used")),
                sat_threshold.is_(None),
                sat_threshold <= sat,
            )
        )
    if ielts is not None:
        req_conditions.append(or_(req.ielts_min.is_(None), req.ielts_min <= ielts))
    if req_conditions:
        known = select(req.id).where(req.university_id == University.id, req.degree_level == degree_level)
        stmt = stmt.where(or_(~known.exists(), known.where(*req_conditions).exists()))

    if grant is not None:
        levels = None if grant == "any" else GRANT_LEVELS[: GRANT_LEVELS.index(grant) + 1]
        stmt = stmt.where(_has_grant(levels))

    if max_tuition_usd is not None:
        affordable = (
            select(Cost.id)
            .where(
                Cost.university_id == University.id,
                Cost.degree_level == degree_level,
                Cost.cost_type == "tuition_year",
                Cost.amount_usd <= max_tuition_usd,
            )
            .exists()
        )
        stmt = stmt.where(or_(affordable, _has_grant(("full",))) if or_full_grant else affordable)
    if max_app_fee_usd is not None:
        stmt = stmt.where(
            select(Cost.id)
            .where(
                Cost.university_id == University.id,
                Cost.degree_level == degree_level,
                Cost.cost_type == "application_fee",
                Cost.amount_usd <= max_app_fee_usd,
            )
            .exists()
        )
    if deadline_after is not None:
        stmt = stmt.where(
            select(Deadline.id)
            .where(
                Deadline.university_id == University.id,
                Deadline.degree_level == degree_level,
                Deadline.deadline_date >= deadline_after,
            )
            .exists()
        )

    if deadline_before is not None:
        stmt = stmt.where(
            select(Deadline.id)
            .where(
                Deadline.university_id == University.id,
                Deadline.degree_level == degree_level,
                Deadline.deadline_date.between(date.today(), deadline_before),
            )
            .exists()
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    tuition_subq = (
        select(Cost.amount_usd)
        .where(
            Cost.university_id == University.id,
            Cost.degree_level == degree_level,
            Cost.cost_type == "tuition_year",
        )
        .scalar_subquery()
    )
    if sort == "tuition_asc":
        stmt = stmt.order_by(tuition_subq.asc().nulls_last())
    elif sort in ("deadline_asc", "grant"):
        if sort == "grant":
            best = [(_has_grant((level,)), place) for place, level in enumerate(GRANT_LEVELS)]
            stmt = stmt.order_by(case(*best, else_=len(GRANT_LEVELS)))
        next_deadline_subq = (
            select(func.min(Deadline.deadline_date))
            .where(
                Deadline.university_id == University.id,
                Deadline.degree_level == degree_level,
                # прошедшие раунды не считаются ближайшими
                Deadline.deadline_date >= date.today(),
            )
            .scalar_subquery()
        )
        stmt = stmt.order_by(next_deadline_subq.asc().nulls_last())
    else:
        stmt = stmt.order_by(University.name_en.asc())
    # При равных ключах порядок должен быть стабильным, иначе вузы дублируются между страницами
    stmt = stmt.order_by(University.id.asc())

    stmt = stmt.options(
        selectinload(University.requirements),
        selectinload(University.costs),
        selectinload(University.deadlines),
        selectinload(University.scholarships),
    ).offset((page - 1) * per_page).limit(per_page)

    unis = db.scalars(stmt).all()
    items = [_to_card(u, degree_level) for u in unis]
    return SearchResponse(items=items, total=total, page=page, per_page=per_page)


def _to_card(u: University, degree_level: str) -> UniversityCard:
    req = next((r for r in u.requirements if r.degree_level == degree_level and r.program_id is None), None)
    tuition = next(
        (c for c in u.costs if c.degree_level == degree_level and c.cost_type == "tuition_year"), None
    )
    app_fee = next(
        (c for c in u.costs if c.degree_level == degree_level and c.cost_type == "application_fee"), None
    )
    future = [d.deadline_date for d in u.deadlines if d.degree_level == degree_level and d.deadline_date >= date.today()]
    grants = [s for s in u.scholarships if s.is_published]
    return UniversityCard(
        id=u.id,
        slug=u.slug,
        name_en=u.name_en,
        name_ru=u.name_ru,
        name_kk=u.name_kk,
        short_name=u.short_name,
        country_code=u.country_code,
        city=u.city,
        city_ru=u.city_ru,
        city_kk=u.city_kk,
        lat=u.lat,
        lon=u.lon,
        timezone=u.timezone,
        logo_url=u.logo_url,
        photo=u.photo,
        tuition_usd=float(tuition.amount_usd) if tuition and tuition.amount_usd is not None else None,
        application_fee_usd=float(app_fee.amount_usd) if app_fee and app_fee.amount_usd is not None else None,
        tuition_from=bool(tuition and tuition.amount_max is not None),
        sat_min=req.sat_min if req else None,
        sat_p25=req.sat_p25 if req else None,
        sat_p75=req.sat_p75 if req else None,
        sat_required=req.sat_required if req else None,
        ielts_min=float(req.ielts_min) if req and req.ielts_min is not None else None,
        toefl_ibt_min=req.toefl_ibt_min if req else None,
        gpa_min=float(req.gpa_min) if req and req.gpa_min is not None else None,
        application_system=u.application_system,
        grant_level=min((s.level for s in grants if s.level), key=GRANT_LEVELS.index, default=None),
        grants_count=len(grants),
        next_deadline=min(future) if future else None,
        requirements_unknown=req is None or (req.sat_min is None and req.ielts_min is None),
        data_source=u.data_source,
        last_verified_at=u.last_verified_at,
    )


def is_grant_link(db: Session, url: str) -> bool:
    stmt = select(Scholarship.id).where(
        Scholarship.is_published.is_(True), or_(Scholarship.apply_url == url, Scholarship.source_url == url)
    )
    return db.scalars(stmt.limit(1)).first() is not None


def get_university_detail(db: Session, slug: str) -> UniversityDetail | None:
    stmt = (
        select(University)
        .where(University.slug == slug, University.is_published.is_(True))
        .options(
            selectinload(University.requirements),
            selectinload(University.costs),
            selectinload(University.deadlines),
            selectinload(University.scholarships),
        )
    )
    uni = db.scalars(stmt).first()
    if not uni:
        return None
    detail = UniversityDetail.model_validate(uni)
    detail.scholarships = [ScholarshipCard.model_validate(s) for s in uni.scholarships if s.is_published]
    country_wide = db.scalars(
        select(Scholarship)
        .where(
            Scholarship.is_published.is_(True),
            Scholarship.country_code == uni.country_code,
            # гранты чужих вузов этой страны сюда не относятся
            Scholarship.provider != "university",
            Scholarship.id.not_in([s.id for s in uni.scholarships]),
        )
        .order_by(Scholarship.id)
    ).all()
    detail.country_scholarships = [ScholarshipCard.model_validate(s) for s in country_wide]
    return detail
