from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Все настройки через переменные окружения или backend/.env (см. .env.example)."""

    # Забытая переменная не должна открывать dev-лазейки на сервере, поэтому по умолчанию prod.
    # Локально ENV=dev приходит из backend/.env
    env: Literal["dev", "test", "prod"] = "prod"  # test — тестовый сайт, docs/12-test-site.md
    database_url: str = "sqlite:///./dev.db"  # в проде: postgresql+psycopg://... (Supabase)
    cors_origins: str = "http://localhost:5173"
    supabase_jwt_secret: str = ""  # Project Settings -> API -> JWT Secret
    admin_api_key: str = ""  # пусто — админские эндпоинты закрыты
    sheet_csv_urls: str = ""  # CSV-export URL вкладок Google Sheet через запятую
    client_ip_header: str = "CF-Connecting-IP"  # откуда брать адрес посетителя, см. app/core/protection.py

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
