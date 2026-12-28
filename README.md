# UniScout

Бесплатный каталог зарубежных университетов и грантов для абитуриентов из Казахстана: стипендии и скидки, требования (SAT, IELTS/TOEFL), стоимость, дедлайны и прямые ссылки на официальные порталы подачи. На русском, казахском и английском. Агент проверяет заявку по баллам и документам, составляет план и готовит ответы для анкеты, а отправляет её сам абитуриент. Цель — сократить поиск информации с часов до минут.

- **Репозиторий:** [github.com/Nuralith-byte/uniscout](https://github.com/Nuralith-byte/uniscout)
- **Полный план проекта (рынок, архитектура, фазы):** см. `docs/plan.md`.
- **Все документы:** [docs/README.md](docs/README.md).

## Стек

- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2.0, Alembic. Модульный монолит (`app/modules/*`).
- **БД:** PostgreSQL (Supabase free tier в проде), SQLite локально — ничего ставить не нужно.
- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS 4, TanStack Query.
- **Хостинг ($0):** фронт — Vercel, API — Render free, БД+Auth — Supabase free.

## Быстрый старт (локально)

Бэкенд (терминал 1), Windows PowerShell:
```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\pip install -r requirements.txt
Copy-Item .env.example .env                       # включает ENV=dev
.venv\Scripts\python -m app.ingest.seed_sample    # 10 демо-вузов
.venv\Scripts\python -m app.ingest.seed_scholarships   # гранты
.venv\Scripts\uvicorn app.main:app --reload       # API: http://localhost:8000/docs
```

То же на macOS / Linux:
```bash
cd backend
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env                              # включает ENV=dev
.venv/bin/python -m app.ingest.seed_sample        # 10 демо-вузов
.venv/bin/python -m app.ingest.seed_scholarships  # гранты
.venv/bin/uvicorn app.main:app --reload           # API: http://localhost:8000/docs
```

Фронтенд (терминал 2), нужен [Node.js](https://nodejs.org) 22 или новее:
```bash
cd frontend
npm install
npm run dev                                       # сайт: http://localhost:5173
```

Всё. SQLite создаётся автоматически, запросы `/api` проксируются в бэкенд.

Без `.env` бэкенд считает, что он в проде: `X-Debug-User` и админские эндпоинты закрыты.

Тесты сервера: `pip install -r requirements-dev.txt`, затем `python -m pytest` из `backend/`. Тесты сайта: `npm test` из `frontend/`. GitHub запускает и те и другие при каждом изменении.

## Структура

```
backend/
  app/core/          конфиг, БД, проверка JWT, защита от частых запросов
  app/modules/       catalog | scholarships | users | favorites | admin — модульный монолит
  app/ingest/        пайплайн данных: seed_sample, seed_scholarships, seed_hipolabs, import_scorecard,
                     import_sheet (Google Sheet — источник истины курации), update_fx, photos
  alembic/           миграции (в dev таблицы создаются автоматически)
frontend/
  src/               pages | components | map | i18n | api | lib | styles
  src/geo/           границы стран для карты, пересобрать: npm run geo
  scripts/           защита страницы при сборке, подготовка карты
  public/photos/     фото вузов, авторы: backend/app/ingest/photos.json
scripts/             запуск тестового сайта на своём компьютере
docs/                план проекта, решения, гайд по курации данных
PRODUCT.md           для кого сайт и что в нём обязательно
DESIGN.md            цвета, шрифт, углы и детали интерфейса
render.yaml          серверы основного и тестового сайта
```

## Пайплайн данных

1. `python -m app.ingest.seed_sample` — демо-данные для разработки (`data_source='sample'`, цифры НЕ проверены).
2. `python -m app.ingest.seed_scholarships` — гранты, скидки и возможности из `scholarships.json`, на трёх языках.
3. `python -m app.ingest.seed_hipolabs` — скелет ~450 вузов по целевым странам (черновики, `is_published=false`).
4. `SCORECARD_API_KEY=... python -m app.ingest.import_scorecard` — обогащение US-вузов (SAT-диапазоны, tuition).
5. Ручная курация в Google Sheet → `python -m app.ingest.import_sheet` (см. `docs/curation_guide_ru.md`). Публикуются только проверенные вузы.
6. `python -m app.ingest.update_fx` — еженедельно, курсы валют + пересчёт `amount_usd`.

Правило №1: у каждого факта есть `data_source`, `source_url`, `last_verified_at`. Устаревшие данные = потеря доверия = смерть продукта.

## Тестовый и основной сайт

- **Тестовый сайт у себя:** двойной клик по `test-site.cmd`. Своя база, основной сайт не затрагивается.
- **Тестовый сайт в интернете** и порядок выпуска изменений: [docs/12-test-site.md](docs/12-test-site.md).
- **Основной сайт** ($0: Vercel, Render, Supabase), безопасность и чеклист запуска: [docs/09-deploy.md](docs/09-deploy.md).

## Роадмап (кратко)

- **Недели 1–8 (MVP):** каталог + фильтры «мой SAT/IELTS/бюджет» + избранное + 100 вручную проверенных вузов → запуск в студенческих Telegram-чатах.
- **Фаза 2:** калькулятор шансов (светофор по SAT p25–p75), email-напоминания о дедлайнах, помощник по заявкам.
- **Фаза 3:** отзывы поступивших, монетизация (лид-ген test-prep, спонсорские профили).
