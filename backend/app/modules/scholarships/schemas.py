from datetime import date

from pydantic import BaseModel, ConfigDict


class ScholarshipCard(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    kind: str
    level: str | None = None
    provider: str
    country_code: str | None = None
    degree_levels: list[str] | None = None
    coverage: dict | None = None
    title_ru: str
    title_kk: str
    title_en: str
    summary_ru: str
    summary_kk: str
    summary_en: str
    opens_on: date | None = None
    closes_on: date | None = None
    dates_status: str
    is_official_source: bool
    last_verified_at: date | None = None


class UniversityRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name_en: str
    name_ru: str | None = None
    name_kk: str | None = None
    country_code: str
    photo: dict | None = None


class ScholarshipDetail(ScholarshipCard):
    who_ru: str | None = None
    who_kk: str | None = None
    who_en: str | None = None
    how_ru: str | None = None
    how_kk: str | None = None
    how_en: str | None = None
    note_ru: str | None = None
    note_kk: str | None = None
    note_en: str | None = None
    apply_url: str | None = None
    source_url: str | None = None
    extra_sources: list[str] | None = None
    universities: list[UniversityRef] = []
