# Модель данных

Реализация: `backend/app/modules/*/models.py`. Здесь — схема и решения, стоящие за ней.

## Принципы

1. **Свежесть — колонка первого класса.** Анализ конкурентов показал: устаревшие данные убили доверие ко всем. Каждая таблица с фактами несёт `data_source`, `source_url`, `last_verified_at`; UI показывает «проверено N дней назад».
2. **Оригинальная валюта — всегда.** Конверсии протухают, исходные цифры — нет. `amount` + `currency` хранятся как на сайте вуза, `amount_usd` — денормализованное поле, пересчитываемое скриптом курсов еженедельно. Фильтр по бюджету бежит по `amount_usd`, UI показывает оригинал + ≈USD/₸ с датой курса.
3. **Компромисс гранулярности требований.** Реальность: «требования различаются по программам». Но курировать пер-программно 300 вузов соло невозможно. Решение: требования привязаны к `(university, degree_level)` как дефолт + опциональный `program_id` для исключений. UI пишет: «типично для бакалавриата; отдельные программы могут отличаться» + ссылка наружу. Схема готова к пер-программной глубине без миграций — просто больше строк.
4. **Черновики и публикация.** `is_published=false` для всего, что пришло из автоматических источников. Публикация — только после ручной проверки.
5. **i18n парными колонками** (`name_en`/`name_ru`/`name_kk`), а не таблицей переводов — проще.

## Таблицы

### universities
| Поле | Тип | Назначение |
|---|---|---|
| id | PK | |
| slug | text UNIQUE | `mit`, `kaist` — человекочитаемый URL |
| name_en, name_ru, name_kk | text | официальное название + переводы |
| short_name | text | `MIT`, `НУ`: подпись на карте и там, где мало места |
| aliases | JSON (список) | «Гарвард», «Havard», «каист» — русские написания и опечатки для поиска |
| country_code | char(2) | ISO 3166-1 |
| city, city_ru, city_kk | text | |
| lat, lon, timezone | | точка на карте и разница во времени (`America/New_York`) |
| photo | JSON | ссылка на фото, автор, лицензия. Заполняет `app/ingest/photos.py` |
| website_url | text | главный сайт |
| **apply_url** | text | **прямая ссылка на портал подачи — самое ценное поле продукта** |
| application_system | text | `common_app` / `ucas` / `direct` |
| logo_url, description_ru / _kk / _en | text | описание пишем своими словами (копирайт!) |
| rankings | JSON | `{"qs": 145}` — только номер + ссылка наружу, таблицы рейтингов не воспроизводим (лицензия QS/THE) |
| external_ids | JSON | `{"scorecard_id": 166027}` — ключи upsert'а для импортёров |
| is_published | bool | workflow курации |
| data_source / source_url / last_verified_at | | паттерн свежести |

### admission_requirements
Привязка: `university_id` + `degree_level` (+ `program_id` NULL = дефолт вуза). UNIQUE по этой тройке.

| Поле | Комментарий |
|---|---|
| sat_min, sat_p25, sat_p75 | минимум и диапазон поступивших (p25/p75 приходят из College Scorecard) |
| sat_required | `required` / `optional` / `not_used` — в США сейчас много test-optional |
| ielts_min (numeric 2,1), toefl_ibt_min | минимумы для admission (не для стипендий) |
| gpa_min | numeric(3,2) |
| extracurriculars_weight | `none` / `considered` / `important` |
| notes_ru, notes_kk, notes_en | нюансы одной-двумя фразами («нужен Foundation-год») |
| extra | JSON — страновые особенности: `{"ent_accepted": true, "topik_level": 3}` |

**NULL-семантика:** `sat_min IS NULL` = «неизвестно/не требуется». Тогда фильтр сравнивает балл с `sat_p25`, а если нет и его — вуз **проходит** фильтр, но получает бейдж «требования уточняйте на сайте». Не скрываем — честно помечаем.

### costs
`university_id` + `degree_level` + `cost_type` (UNIQUE). Типы: `tuition_year`, `application_fee`, `living_estimate_year`.
`amount` + `currency` (оригинал) + `amount_usd` (пересчёт) + `academic_year` ('2026/27'). `amount_max` заполнен, если цена зависит от программы: на сайте будет «от …».

### scholarships
Гранты, скидки и возможности. Источник истины — `backend/app/ingest/scholarships.json`, в базу его переносит `seed_scholarships`.

| Поле | Комментарий |
|---|---|
| kind | `grant` / `discount` / `opportunity` |
| level | `full` / `tuition` / `partial`, см. [11-grants-and-redesign.md](11-grants-and-redesign.md) |
| provider | кто платит: `kz_state` / `foreign_state` / `university` / `fund` |
| coverage | JSON — что покрывает: `{"tuition": "full", "stipend": {"amount": 52372, "currency": "KZT", "period": "month"}}` |
| title, summary, who, how, note | по три колонки: `_ru`, `_kk`, `_en`. В `who` и `how` один пункт на строку |
| opens_on, closes_on, dates_status | `estimated` означает «дата по прошлому году», на сайте всегда подписано «ожидается» |
| apply_url, source_url, extra_sources, is_official_source | откуда взяли |

### scholarship_universities
Какой грант действует в каком вузе. Связь ставится руками по правилам программы, а не по стране.

### deadlines
`university_id` + `degree_level` + `round_name` ('Early Action' / 'Regular' / 'Fall intake') + `deadline_date` + `intake_term` ('Fall 2027'). Индекс по `deadline_date` — для напоминаний фазы 2.

### programs (в MVP почти пустая)
Только для исключений/флагманских программ. `degree_level`: `bachelor` / `master` / `phd` / `foundation`.

### profiles
`user_id` (UUID = Supabase `auth.users.id`, Supabase ведёт auth-таблицы сам) + баллы (sat/ielts/toefl/gpa) + `budget_usd_year` + `target_degree`.
Смысл: «заполнил один раз — фильтруешь всегда» — крючок удержания.

### favorites
Композитный PK `(user_id, university_id)`. До логина избранное живёт в localStorage; при первом логине мёрджится эндпоинтом `POST /me/favorites/merge`.

### outbound_clicks
Каждый клик по apply-ссылке: `university_id`, `user_id` (nullable — анонимы ок), `target_url`, `clicked_at`.
Это ключевая метрика ценности и будущая база прайсинга спонсорских профилей — храним у себя, не отдаём только в аналитику.

### app_meta
Служебные отметки. `env` — какому сайту принадлежит база, основному или тестовому: чужой сервер на ней не запустится.

### currency_rates
`currency` PK, `usd_per_unit`, `fetched_at`. Обновляется `update_fx.py` еженедельно (open.er-api.com, бесплатно).

## Индексы

- `universities`: GIN trigram по `name_en` (+ tsvector в Postgres), индексы по `country_code`, `is_published`
- `admission_requirements(degree_level, sat_min, ielts_min)` — под eligibility-фильтр
- `costs(cost_type, amount_usd)` — под фильтр бюджета
- `deadlines(deadline_date)` — под напоминания
- RLS включён у всех таблиц и без разрешений: Supabase отдаёт схему `public` через свой API, и без RLS любой мог бы менять данные в обход FastAPI

## Portability: SQLite (dev) ↔ Postgres (prod)

- `degree_level` хранится строкой (не Postgres ENUM) — работает в обеих БД.
- JSON вместо JSONB/ARRAY в моделях; сериализация с `ensure_ascii=False` (иначе русские алиасы хранятся эскейпами и поиск по ним ломается — уже наступали).
- Специфика Postgres (pg_trgm, tsvector GENERATED, RLS) добавляется отдельной миграцией, помеченной «Postgres-only».
