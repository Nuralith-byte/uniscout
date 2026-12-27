import json

from sqlalchemy import String, Text, create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from app.core.config import settings

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    # ensure_ascii=False — иначе русские алиасы в JSON хранятся как к... и поиск по ним ломается
    json_serializer=lambda obj: json.dumps(obj, ensure_ascii=False),
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def teach_sqlite_cyrillic(connection, _):
        """Встроенный lower() понимает только латиницу, и локально «мит» не находил «МИТ»."""
        connection.create_function("lower", 1, lambda s: s.lower() if isinstance(s, str) else s, deterministic=True)


class Base(DeclarativeBase):
    pass


class AppMeta(Base):
    """Служебные отметки. env — какому сайту принадлежит база: основному (prod) или тестовому (test)."""

    __tablename__ = "app_meta"

    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[str] = mapped_column(Text)


def sync_dev_schema(bind) -> None:
    """Только для локальной базы: create_all не добавляет новые колонки в уже созданные таблицы,
    и после обновления кода старый dev.db переставал открываться. На сервере это делает alembic."""
    Base.metadata.create_all(bind)
    inspector = inspect(bind)
    with bind.begin() as conn:
        for table in Base.metadata.sorted_tables:
            existing = {c["name"] for c in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name not in existing:
                    kind = column.type.compile(bind.dialect)
                    conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {kind}'))


def claim_database(bind, env: str) -> None:
    """Первый сайт отмечает базу своей, и другой на ней уже не запустится. Иначе тестовый сайт
    с перепутанным DATABASE_URL испортил бы данные основного."""
    with Session(bind) as db, db.begin():
        mark = db.get(AppMeta, "env")
        if mark is None:
            db.add(AppMeta(key="env", value=env))
        elif mark.value != env:
            raise RuntimeError(
                f"Эта база принадлежит сайту «{mark.value}», а запущен «{env}». Проверь DATABASE_URL и ENV."
            )


def prepare_database() -> None:
    """Вызывается перед работой с базой: сервером и скриптами загрузки."""
    if settings.env == "dev":
        # В dev таблицы создаются сами для мгновенного старта; на сервере — alembic upgrade head
        sync_dev_schema(engine)
    else:
        claim_database(engine, settings.env)


def get_db():
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()
