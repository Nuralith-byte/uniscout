from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    String,
    Table,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.modules.catalog.models import University

# Связь ставится руками по правилам программы: общая страна ещё не значит, что вуз в ней участвует
scholarship_universities = Table(
    "scholarship_universities",
    Base.metadata,
    Column("scholarship_id", ForeignKey("scholarships.id", ondelete="CASCADE"), primary_key=True),
    Column("university_id", ForeignKey("universities.id", ondelete="CASCADE"), primary_key=True, index=True),
)


class Scholarship(Base):
    """Грант, скидка или другая возможность. Значения level и dates_status описаны
    в docs/11-grants-and-redesign.md."""

    __tablename__ = "scholarships"
    __table_args__ = (
        CheckConstraint("kind IN ('grant','discount','opportunity')", name="ck_scholarships_kind"),
        CheckConstraint("level IN ('full','tuition','partial')", name="ck_scholarships_level"),
        CheckConstraint(
            "provider IN ('kz_state','foreign_state','university','fund')", name="ck_scholarships_provider"
        ),
        CheckConstraint(
            "dates_status IN ('confirmed','estimated','with_admission','always','unknown')",
            name="ck_scholarships_dates_status",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    kind: Mapped[str] = mapped_column(String(20))
    level: Mapped[str | None] = mapped_column(String(20))  # пусто — неизвестно, что именно оплачивают
    provider: Mapped[str] = mapped_column(String(20))
    country_code: Mapped[str | None] = mapped_column(String(2), index=True)  # где учиться; пусто — разные страны
    degree_levels: Mapped[list | None] = mapped_column(JSON)
    # {"tuition": "full", "stipend": {"amount": 350000, "currency": "KRW", "period": "month"}, "housing": true}
    coverage: Mapped[dict | None] = mapped_column(JSON)

    title_ru: Mapped[str] = mapped_column(String(300))
    title_kk: Mapped[str] = mapped_column(String(300))
    title_en: Mapped[str] = mapped_column(String(300))
    summary_ru: Mapped[str] = mapped_column(Text)
    summary_kk: Mapped[str] = mapped_column(Text)
    summary_en: Mapped[str] = mapped_column(Text)
    # Списки: один пункт на строку
    who_ru: Mapped[str | None] = mapped_column(Text)
    who_kk: Mapped[str | None] = mapped_column(Text)
    who_en: Mapped[str | None] = mapped_column(Text)
    how_ru: Mapped[str | None] = mapped_column(Text)
    how_kk: Mapped[str | None] = mapped_column(Text)
    how_en: Mapped[str | None] = mapped_column(Text)
    # Что обязательно знать: чьи это цифры, за какой год, чего мы не нашли
    note_ru: Mapped[str | None] = mapped_column(Text)
    note_kk: Mapped[str | None] = mapped_column(Text)
    note_en: Mapped[str | None] = mapped_column(Text)

    opens_on: Mapped[date | None] = mapped_column(Date)
    closes_on: Mapped[date | None] = mapped_column(Date, index=True)
    dates_status: Mapped[str] = mapped_column(String(20), default="unknown")

    apply_url: Mapped[str | None] = mapped_column(Text)
    source_url: Mapped[str | None] = mapped_column(Text)
    extra_sources: Mapped[list | None] = mapped_column(JSON)
    is_official_source: Mapped[bool] = mapped_column(Boolean, default=False)
    last_verified_at: Mapped[date | None] = mapped_column(Date)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    universities: Mapped[list[University]] = relationship(
        secondary=scholarship_universities, backref="scholarships", order_by=University.name_en
    )
