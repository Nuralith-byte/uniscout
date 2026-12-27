from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.db import prepare_database
from app.core.protection import Protection
# Импорт моделей обязателен до prepare_database — иначе таблицы не зарегистрируются в metadata
from app.modules.catalog import models as catalog_models  # noqa: F401
from app.modules.catalog.router import router as catalog_router
from app.modules.favorites import models as favorites_models  # noqa: F401
from app.modules.favorites.router import router as favorites_router
from app.modules.users import models as users_models  # noqa: F401
from app.modules.users.router import router as users_router
from app.modules.admin.router import router as admin_router
from app.modules.scholarships import models as scholarships_models  # noqa: F401
from app.modules.scholarships.router import router as scholarships_router


def create_app() -> FastAPI:
    # Карта всех адресов API нужна разработчику, а не посетителям
    hidden = {} if settings.env == "dev" else {"docs_url": None, "redoc_url": None, "openapi_url": None}
    app = FastAPI(title="UniScout API", version="0.1.0", **hidden)

    app.add_middleware(Protection)
    # CORS добавляется последним и поэтому снаружи: без его заголовков сайт не прочитает ответ об отказе
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    prepare_database()

    api = "/api/v1"
    app.include_router(catalog_router, prefix=api)
    app.include_router(users_router, prefix=api)
    app.include_router(favorites_router, prefix=api)
    app.include_router(admin_router, prefix=api)
    app.include_router(scholarships_router, prefix=api)

    @app.get("/health")
    def health():
        return {"status": "ok"}

    return app


app = create_app()
