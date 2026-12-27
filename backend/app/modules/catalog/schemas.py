from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.core.inputs import Id
from app.modules.scholarships.schemas import ScholarshipCard


class RequirementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    degree_level: str
    sat_min: int | None = None
    sat_p25: int | None = None
    sat_p75: int | None = None
    sat_required: str | None = None
    ielts_min: float | None = None
    toefl_ibt_min: int | None = None
    gpa_min: float | None = None
    extracurriculars_weight: str | None = None
    notes_ru: str | None = None
    notes_kk: str | None = None
    notes_en: str | None = None
    extra: dict | None = None
    data_source: str
    source_url: str | None = None
    last_verified_at: date | None = None


class CostOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    degree_level: str
    cost_type: str
    amount: float
    amount_max: float | None = None
    currency: str
    amount_usd: float | None = None
    academic_year: str | None = None
    data_source: str
    source_url: str | None = None
    last_verified_at: date | None = None


class DeadlineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    degree_level: str
    round_name: str
    deadline_date: date
    intake_term: str | None = None
    data_source: str
    source_url: str | None = None
    last_verified_at: date | None = None


class UniversityCard(BaseModel):
    """Карточка в выдаче поиска."""

    id: int
    slug: str
    name_en: str
    name_ru: str | None = None
    name_kk: str | None = None
    short_name: str | None = None
    country_code: str
    city: str | None = None
    city_ru: str | None = None
    city_kk: str | None = None
    lat: float | None = None
    lon: float | None = None
    timezone: str | None = None
    logo_url: str | None = None
    photo: dict | None = None
    tuition_usd: float | None = None
    tuition_from: bool = False  # цена зависит от программы, показана нижняя граница
    application_fee_usd: float | None = None
    sat_min: int | None = None
    sat_p25: int | None = None
    sat_p75: int | None = None
    sat_required: str | None = None
    ielts_min: float | None = None
    toefl_ibt_min: int | None = None
    gpa_min: float | None = None
    application_system: str | None = None  # common_app | ucas | direct: от неё зависит анкета
    grant_level: str | None = None  # лучший грант вуза: full | tuition | partial
    grants_count: int = 0
    next_deadline: date | None = None
    requirements_unknown: bool = False  # бейдж «требования уточняйте на сайте»
    data_source: str  # 'sample' → бейдж «демо-данные»
    last_verified_at: date | None = None


class SearchResponse(BaseModel):
    items: list[UniversityCard]
    total: int
    page: int
    per_page: int


class UniversityDetail(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name_en: str
    name_ru: str | None = None
    name_kk: str | None = None
    short_name: str | None = None
    country_code: str
    city: str | None = None
    city_ru: str | None = None
    city_kk: str | None = None
    lat: float | None = None
    lon: float | None = None
    timezone: str | None = None
    website_url: str | None = None
    apply_url: str | None = None
    application_system: str | None = None
    logo_url: str | None = None
    photo: dict | None = None
    description_ru: str | None = None
    description_kk: str | None = None
    description_en: str | None = None
    rankings: dict | None = None
    data_source: str
    source_url: str | None = None
    last_verified_at: date | None = None
    requirements: list[RequirementOut] = []
    costs: list[CostOut] = []
    deadlines: list[DeadlineOut] = []
    scholarships: list[ScholarshipCard] = []
    # гранты страны без привязки к этому вузу: участвует ли он, надо проверить
    country_scholarships: list[ScholarshipCard] = []


class FilterMeta(BaseModel):
    countries: list[str]
    degree_levels: list[str]
    tuition_usd_min: float | None = None
    tuition_usd_max: float | None = None


class OutboundClickIn(BaseModel):
    university_id: Id | None = None  # пусто — ссылка на грант
    target_url: str = Field(max_length=2000)
