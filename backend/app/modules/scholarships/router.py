from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.inputs import is_slug
from app.modules.scholarships.models import Scholarship
from app.modules.scholarships.schemas import ScholarshipCard, ScholarshipDetail, UniversityRef

router = APIRouter(prefix="/scholarships", tags=["scholarships"])


@router.get("", response_model=list[ScholarshipCard])
def list_scholarships(db: Session = Depends(get_db)):
    """Все гранты сразу: их десятки, поэтому фильтры и сортировка живут на сайте."""
    return db.scalars(
        select(Scholarship).where(Scholarship.is_published.is_(True)).order_by(Scholarship.id).limit(500)
    ).all()


@router.get("/{slug}", response_model=ScholarshipDetail)
def scholarship_detail(slug: str, db: Session = Depends(get_db)):
    stmt = select(Scholarship).where(Scholarship.slug == slug, Scholarship.is_published.is_(True))
    grant = db.scalars(stmt).first() if is_slug(slug) else None
    if not grant:
        raise HTTPException(404, "Грант не найден")
    detail = ScholarshipDetail.model_validate(grant)
    detail.universities = [UniversityRef.model_validate(u) for u in grant.universities if u.is_published]
    return detail
