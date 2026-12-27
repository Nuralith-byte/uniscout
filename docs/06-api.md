# API

Все эндпоинты под `/api/v1`. При `ENV=dev` FastAPI показывает живую документацию на `/docs` (Swagger UI), на тестовом и основном сайте она выключена. Реализация: `backend/app/modules/*/router.py`.

Лимиты на одного посетителя в минуту: 600 запросов на чтение, 60 на запись, 10 к `/admin`. Дальше ответ 429 с заголовком `Retry-After`. Запрос больше 64 КБ получает 413.

## Каталог (публичный)

### `GET /universities` — поиск с фильтрами
| Параметр | Пример | Смысл |
|---|---|---|
| `q` | `каист` | поиск по названию/городу/русским алиасам (ILIKE; в Postgres + pg_trgm) |
| `country` | `US,KR` | ISO-коды через запятую |
| `degree_level` | `bachelor` | по умолчанию bachelor |
| `ids` | `ids=1&ids=2` | только эти вузы (избранное), до 100 за запрос |
| `sat` | `1350` | **мои баллы**: балл не ниже `sat_min`, а если минимум неизвестен — не ниже `sat_p25`. Вузы без данных и те, где SAT `optional` / `not_used`, проходят всегда |
| `ielts` | `7.0` | `ielts_min <= 7.0` ИЛИ `ielts_min IS NULL` |
| `max_tuition_usd` | `30000` | бюджет на обучение в год |
| `or_full_grant` | `true` | вместе с бюджетом: дорогой вуз тоже подходит, если у него есть полный грант |
| `grant` | `full` / `tuition` / `partial` / `any` | у вуза есть грант такого уровня. Уровни описаны в [11-grants-and-redesign.md](11-grants-and-redesign.md) |
| `max_app_fee_usd` | `100` | максимум за подачу |
| `deadline_after` | `2026-10-01` | «ещё успеваю подать» |
| `deadline_before` | `2027-01-31` | ближайший дедлайн не позже этой даты |
| `sort` | `name` / `grant` / `tuition_asc` / `deadline_asc` | `grant`: сначала вузы с полным грантом |
| `page`, `per_page` | `1`, `20` | пагинация |

Ответ: `{ items: UniversityCard[], total, page, per_page }`. Карточка содержит: название, страну/город, ≈tuition в USD, диапазон SAT p25–p75, минимум IELTS, ближайший дедлайн, лучший грант (`grant_level`) и число грантов, систему подачи (`application_system`) и минимальный средний балл (`gpa_min`) для агента, фото с автором, координаты для карты, флаг `requirements_unknown` (бейдж «уточняйте на сайте»), `data_source` (`sample` → бейдж «демо-данные»), `last_verified_at`.

**Принцип eligibility-фильтра:** обычные SQL WHERE, без ML и «предсказаний шансов» в v1. Вуз с неизвестными требованиями не скрывается, а помечается — честность важнее ложной точности.

### `GET /universities/{slug}` — детальная страница
Полные требования по уровням, стоимость (оригинальная валюта + ≈USD), дедлайны, ссылки; у каждого блока — источник и дата проверки. `scholarships` — гранты этого вуза, `country_scholarships` — гранты его страны, про которые надо уточнить, участвует ли вуз.

### `GET /meta/filters`
Справочник для UI фильтров: доступные страны, min/max tuition, уровни.

### `GET /scholarships`
Все гранты, скидки и возможности одним списком. Их десятки, поэтому фильтрует и сортирует сайт.

### `GET /scholarships/{slug}`
Один грант целиком: кому подходит, как подать, что покрывает, сроки, источники, список вузов.

## События

### `POST /events/outbound-click`
Fire-and-forget beacon (`navigator.sendBeacon` на фронте) при клике «Подать заявку» → таблица `outbound_clicks`. Ключевая метрика ценности продукта. Для ссылки на грант `university_id` пустой. Адрес, которого нет в базе, получает 422.

## Приватные (Bearer JWT от Supabase)

| Эндпоинт | Смысл |
|---|---|
| `GET /me/profile` / `PUT /me/profile` | баллы (SAT/IELTS/TOEFL/GPA), бюджет, целевой уровень — предзаполняют фильтры |
| `GET /me/favorites` | карточки избранного |
| `POST /me/favorites` | добавить `{university_id}` |
| `POST /me/favorites/merge` | мёрдж localStorage-избранного при первом логине: `{university_ids: [...]}` |
| `DELETE /me/favorites/{university_id}` | убрать |

## Админские

### `POST /admin/import` (заголовок `X-Admin-Key`)
Триггер импорта курации из Google Sheet. Возвращает отчёт: created/updated/rejected со строками и причинами, `missing_rates` — валюты без курса. Пока `ADMIN_API_KEY` не задан (или в проде остался ключ из `.env.example`), отвечает 403.

## Auth: как устроено

**Эндпоинтов `/auth/*` в API нет — и это осознанно.**

- Фронт общается с Supabase напрямую через `@supabase/supabase-js`: регистрация, логин (email + Google OAuth), подтверждение почты, сброс пароля — всё из коробки. Это ровно тот муторный security-sensitive код, который новичку **не надо** писать самому для прода.
- Бэкенд только **проверяет** JWT: FastAPI-dependency (~30 строк, `app/core/security.py`) валидирует подпись HS256 секретом проекта (`SUPABASE_JWT_SECRET`), audience `authenticated`, достаёт `user_id` из `sub`.
- **Dev-режим (`ENV=dev`):** пока Supabase не подключён, работает заголовок `X-Debug-User: <любой-id>` — избранное и профиль тестируются локально без auth.
- Учебное упражнение (рекомендуется): пройти официальный туториал FastAPI OAuth2/JWT в отдельной ветке, чтобы понять, что Supabase делает под капотом — а в прод отдать Supabase.

CORS замкнут на домен фронта (`CORS_ORIGINS`).

## Примеры

```bash
# Корея, мой IELTS 6.5, дешевле сначала
curl 'localhost:8000/api/v1/universities?country=KR&ielts=6.5&sort=tuition_asc'

# кириллический поиск с опечаткой
curl -G 'localhost:8000/api/v1/universities' --data-urlencode 'q=каист'

# избранное в dev без Supabase
curl -X POST localhost:8000/api/v1/me/favorites \
  -H 'X-Debug-User: test-1' -H 'Content-Type: application/json' \
  -d '{"university_id": 2}'
```
