# Модель данных

> Этот каталог описывает срез 19.09.2026 и не включает все таблицы и поля
> последующих миграций. Актуальная сквозная карта `web` ↔ `client` ↔ `parser`,
> ER-связи, ClickHouse и сверка с локальными БД —
> [backend-data-map-2026-09-25.md](backend-data-map-2026-09-25.md).

Фронтенд собственной БД не имеет. Ниже — подробный каталог полей этого среза;
view-model сайта — в конце файла.

**Источник истины по коду** — `client`: SQLAlchemy-модели `app/db/postgres/models/*.py`,
миграции `app/db/postgres/alembic/versions/`, ClickHouse `app/db/clickhouse/migrations/*.sql`.
Обзорное описание слоями — `/Users/step/Documents/client/docs/ARCHITECTURE.md`.

Сверено по коду: 19.09.2026 (SMI-14, `client` на `feat/release-v1`, голова миграций
`d8a1f5c7e930`). **Docker не запущен** — сверка с `\d` живой БД `smip_fresh` не
проводилась, все данные ниже взяты из моделей/миграций/тестов. Решения и расхождения —
черновик [ADR-017](decisions/ADR-017-audit-modeli-dannyh.md).

## Как читать этот документ

- **Каскады** — поведение `ON DELETE` внешнего ключа: `CASCADE` (удаляется вместе),
  `SET NULL` (ссылка обнуляется), без пометки — **RESTRICT/NO ACTION по умолчанию
  Postgres** (удаление родителя падает, пока есть ссылающиеся строки).
- Все таблицы Postgres используют общий миксин `TimestampMixin`
  (`app/db/postgres/models/base_model.py`): `created_at`, `updated_at` —
  `TIMESTAMP(timezone=True)` / `DateTime(timezone=True)`, `server_default=now()`,
  `updated_at` дополнительно `onupdate=now()`. **Везде `timezone=True`** — известный
  прод-баг «500 из-за naive datetime» не оставил следов на уровне схемы (раздел
  «Сверка» ниже).
- `id` везде `UUID`, `server_default=gen_random_uuid()` (расширение `pgcrypto`,
  включено в базовой миграции), кроме `user_profiles` (PK = `user_id`, таблица 1:1 с `users`).
- Мягкое удаление — `is_active=false` (креаторы, продукты, воркспейсы, blogger-связи,
  content_keys) или `revoked_at` (сессии, инвайты). Жёстких `DELETE` в доменном коде
  для этих сущностей нет.

---

## 1. Идентичность и доступ

### `workspaces`

Пространство одной контент-команды — единица изоляции данных и тарификации.

| | |
|---|---|
| **PK** | `id UUID` |
| **FK исходящие** | `owner_user_id → users.id` **SET NULL** |
| **FK входящие (кто ссылается)** | `users.workspace_id` (RESTRICT), `content_keys.workspace_id` (RESTRICT), `parsing_jobs.workspace_id` (RESTRICT), `team_invites.workspace_id` (RESTRICT), `user_bloggers.workspace_id` (RESTRICT), `parsing_schedules.workspace_id` (CASCADE), `products.workspace_id` (CASCADE), `product_articles.workspace_id` (CASCADE), `product_assignments.workspace_id` (CASCADE), `plan_categories.workspace_id` (CASCADE), `plan_assignments.workspace_id` (CASCADE), `workspace_wb_credentials.workspace_id` (CASCADE, 1:1) |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `name` | `VARCHAR(255)` | да | — | |
| `owner_user_id` | `UUID` | нет | — | владелец; при удалении владельца поле обнуляется, воркспейс не удаляется |
| `is_active` | `BOOLEAN` | да | `true` | блокировка платформенным админом (F2.5); при `false` все не-суперпользователи получают 403 (`app/services/workspace_access.py`) |

**Индексы:** `ix_workspaces_owner_user_id`.
**Ограничения:** нет CHECK.
**Объём:** десятки–сотни строк (B2B-кабинет, не self-serve на миллионы).
**Частые запросы:** `SELECT` по `id` (почти каждый запрос — скоуп по воркспейсу текущего пользователя), листинг для `/admin/workspaces`.
**Архивирование:** `is_active=false`, данные не удаляются.
**Дефект, зафиксированный владельцем (см. открытый вопрос В-1 memory + задача SMI-3):**
удаление воркспейса упирается не в `refresh_sessions`/`user_api_tokens` напрямую (это
FK от `users`, на шаг дальше), а в первую очередь — в `users.workspace_id`, у которого
**нет `ondelete`**: нельзя удалить воркспейс, пока у него есть хотя бы один `user`. Полная
цепочка блокировки — в ADR-017.

### `users`

Единая таблица для всех пяти ролей иерархии (ADR-004): `owner | manager | curator |
creator` в кабинете + флаг `is_superuser` для платформенного админа (отдельного от
`workspace_id` измерения). Креатор — обычная строка с `role='creator'`, `email`/`password`
могут быть `NULL` (человек не заходит сам, пока не принял инвайт).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK исходящие** | `workspace_id → workspaces.id` (без ondelete → RESTRICT) |
| **FK входящие** | `user_profiles.user_id` (CASCADE, PK), `user_profiles.curator_user_id`/`manager_user_id` (SET NULL), `refresh_sessions.user_id` (RESTRICT), `user_api_tokens.user_id` (RESTRICT, 1:1), `content_keys.creator_user_id` (RESTRICT), `parsing_jobs.requested_by_user_id` (RESTRICT), `team_invites.invited_by_user_id` (RESTRICT), `team_invites.curator_user_id` (SET NULL), `team_invites.target_user_id` (CASCADE), `user_bloggers.creator_user_id`/`created_by_user_id` (SET NULL), `workspaces.owner_user_id` (SET NULL), `plan_assignments.creator_user_id` (CASCADE), `plan_assignments.assigned_by_user_id` (SET NULL) |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `workspace_id` | `UUID` | нет | — | `NULL` не используется в текущем коде (регистрация всегда создаёт воркспейс), но колонка nullable |
| `email` | `VARCHAR(100)` | нет | — | уникальный индекс, `NULL` у креатора без принятого инвайта |
| `password` | `VARCHAR(255)` | нет | — | Argon2-хэш; `NULL` у не залогиненного креатора |
| `role` | `VARCHAR(50)` | да | `'owner'` | CHECK `role IN ('owner','manager','curator','creator')` (расширен миграцией F2 с трёх до четырёх значений) |
| `reset_password_token_hash` | `VARCHAR(64)` | нет | — | индекс |
| `reset_password_expires_at` | `TIMESTAMPTZ` | нет | — | |
| `is_active` | `BOOLEAN` | да | `true` (Python-default, без `server_default`) | soft-delete пользователя |
| `is_superuser` | `BOOLEAN` | да | `false` | платформенный админ, назначается только CLI `make_superuser` |

**Индексы:** `ix_users_workspace_id`, `ix_users_email` (unique), `ix_users_reset_password_token_hash`.
**Ограничения:** `ck_users_role`.
**Объём:** десятки на воркспейс (владелец + менеджеры + кураторы + креаторы) × сотни воркспейсов.
**Частые запросы:** логин по `email`, `current_user` по JWT `user_id`, листинг команды по `workspace_id`+`role`, портал креатора по `id`.
**Архивирование:** `is_active=false`; жёсткого удаления пользователя в коде нет — только мягкая деактивация. Реальный `DELETE` упёрся бы в 5 RESTRICT-связей (см. `workspaces` выше).
**Расхождение с миграцией:** `is_active` в модели объявлен `default=True` без `server_default`
(в отличие от почти всех остальных boolean-полей проекта, где есть оба). На вставках через
ORM разницы нет; риск — только прямой `INSERT` в обход ORM получит `NULL`→ ошибку NOT NULL
(это не 500, а честный отказ, не критично, но неконсистентно — отмечено в ADR-017).

### `user_profiles`

Профиль поверх `users`: отображаемое имя, кто ведёт куратора/креатора, теги. Разнесено
с `users`, чтобы не раздувать таблицу авторизации профильными полями.

| | |
|---|---|
| **PK** | `user_id UUID` (он же FK, отношение 1:1 с `users`) |
| **FK** | `user_id → users.id` **CASCADE**; `curator_user_id → users.id` **SET NULL**; `manager_user_id → users.id` **SET NULL** |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `display_name` | `VARCHAR(255)` | да | `''` | |
| `curator_user_id` | `UUID` | нет | — | для роли `creator` — куратор, ведущий его |
| `manager_user_id` | `UUID` | нет | — | добавлено миграцией F2; только для роли `curator` — менеджер, ведущий куратора (доменное правило, не CHECK) |
| `tags` | `JSON` | нет | — | произвольные метки |

**Индексы:** `ix_user_profiles_curator_user_id`, `ix_user_profiles_manager_user_id`.
**Ограничения:** нет CHECK на `curator_user_id`/`manager_user_id` — «только для нужной роли» проверяется в сервисном слое, не в БД.
**Объём:** 1 строка на пользователя (создаётся вместе с `users`, судя по коду регистрации/инвайтов).
**Частые запросы:** join к `users` при листинге команды/креаторов.
**Архивирование:** нет отдельного — живёт по CASCADE с `users`, если бы тот удалялся.

### `refresh_sessions`

Ротация refresh-токенов (token family).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `user_id → users.id` **без ondelete (RESTRICT)**; `replaced_by_session_id → refresh_sessions.id` **SET NULL** (self-ref) |

| Поле | Тип | Обяз. | Заметка |
|---|---|---|---|
| `token_hash` | `VARCHAR(64)` | да | SHA-256, `UNIQUE` |
| `family_id` | `UUID` | да | индекс; вся семья отзывается при reuse-атаке |
| `replaced_by_session_id` | `UUID` | нет | цепочка ротации |
| `expires_at` | `TIMESTAMPTZ` | да | |
| `rotated_at` / `revoked_at` | `TIMESTAMPTZ` | нет | soft-lifecycle |
| `user_agent` | `TEXT` | нет | |
| `ip_address` | `VARCHAR(64)` | нет | |

**Индексы:** `ix_refresh_sessions_user_id`, `_token_hash` (unique), `_family_id`, `_replaced_by_session_id`.
**Объём:** растёт с каждым логином/рефрешем — потенциально самая быстрорастущая таблица без TTL (15 мин access token → рефреш каждые 15 мин активной сессии).
**Частые запросы:** `SELECT` по `token_hash` на каждый `/auth/refresh`, отзыв по `family_id`.
**Архивирование:** **не реализовано** — нет job'а, чистящего истёкшие/отозванные строки. Находка аудита (см. ADR-017): таблица не ограничена по объёму и не имеет ретеншна.

### `user_api_tokens`

Баланс кредитов на сбор данных (квота), 1:1 с `users` (фактически используется только у Owner — `GET /me/quota` доступен только ему).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `user_id → users.id` **без ondelete (RESTRICT)**, `UNIQUE` |

| Поле | Тип | Обяз. | По умолчанию |
|---|---|---|---|
| `monthly_remaining` / `purchased_remaining` | `INTEGER` | да | `0` |
| `monthly_reserved` / `purchased_reserved` | `INTEGER` | да | `0` |
| `monthly_allowance` | `INTEGER` | да | `0` |
| `spent_total` | `INTEGER` | да | `0` |
| `refilled_at` | `TIMESTAMPTZ` | нет | — |

**Индексы:** `ix_user_api_tokens_user_id` (unique).
**Объём:** 1 строка на Owner-пользователя.
**Частые запросы:** чтение/декремент при каждом `POST /parsing-jobs` (резерв → списание после сохранения контента).
**Архивирование:** не нужно, таблица не растёт построчно.

### `team_invites`

Одноразовые инвайты в команду (ADR-013 — предпросмотр без нового паблик-эндпоинта).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` (RESTRICT); `invited_by_user_id → users.id` (RESTRICT); `curator_user_id → users.id` **SET NULL**; `target_user_id → users.id` **CASCADE** (добавлено F2 — инвайт на существующего креатора без email) |

| Поле | Тип | Обяз. | Заметка |
|---|---|---|---|
| `token_hash` | `VARCHAR(64)` | да | `UNIQUE` |
| `encrypted_token` | `VARCHAR(512)` | да | Fernet, для идемпотентного повтора показа ссылки |
| `idempotency_key` / `idempotency_fingerprint` | `VARCHAR` | да | защита от дублей `POST /team/invites` |
| `role` | `VARCHAR(50)` | да | индекс, без CHECK на допустимые значения |
| `email` | `VARCHAR(100)` | да | индекс |
| `display_name` | `VARCHAR(255)` | нет | |
| `curator_user_id` | `UUID` | нет | куратор для приглашаемого креатора |
| `target_user_id` | `UUID` | нет | инвайт на уже существующего креатора-без-email |
| `tags` | `JSON` | нет | |
| `expires_at` | `TIMESTAMPTZ` | да | индекс |
| `used_at` / `revoked_at` | `TIMESTAMPTZ` | нет | индексы, soft-lifecycle |

**Индексы:** по `workspace_id`, `invited_by_user_id`, `token_hash` (unique), `role`, `email`, `curator_user_id`, `expires_at`, `used_at`, `revoked_at`.
**Ограничения:** `uq_team_invites_workspace_key` (workspace_id + idempotency_key).
**Объём:** десятки на воркспейс, не переиспользуются.
**Частые запросы:** `SELECT ... FOR UPDATE` по `token_hash` на accept (защита от гонок).
**Архивирование:** старые использованные/истёкшие инвайты не чистятся — не критично (низкий объём), но нет ретеншна.

---

## 2. Блогеры и парсинг

### `bloggers`

Глобальный справочник аккаунтов площадок — **не привязан к воркспейсу**, один и тот же
блогер может быть известен нескольким клиентам.

| | |
|---|---|
| **PK** | `id UUID` |
| **FK входящие** | `user_bloggers.blogger_id` (RESTRICT) |

| Поле | Тип | Обяз. | Заметка |
|---|---|---|---|
| `platform` | `VARCHAR(50)` | да | индекс; код площадки (`TT/YT/IG/TH/VK/LK/DZ`, `PI` зарезервирован, см. `SocialPlatform`) |
| `username` | `VARCHAR(255)` | да | |
| `full_name` | `VARCHAR(255)` | нет | |
| `external_id` | `VARCHAR(255)` | нет | индекс; id аккаунта на площадке от парсера |
| `followers_count` | `BIGINT` | да, `0` | обновляется парсером |

**Ограничения:** `uq_bloggers_platform_username` (platform + username).
**Объём:** растёт с каждым новым уникальным аккаунтом площадки во всей системе — не ограничен воркспейсом, потенциально тысячи строк.
**Частые запросы:** upsert по `(platform, username)` при добавлении блогера воркспейсом.
**Архивирование:** нет — глобальный справочник, удаление одним воркспейсом не должно ломать других (отсюда и RESTRICT на `user_bloggers.blogger_id`, что корректно).

### `user_bloggers`

Привязка блогера к конкретному воркспейсу и (опционально) креатору. Ключевая
связующая таблица — на неё ссылаются `parsing_jobs`, `parsing_schedules`,
`blogger_parsing_info`, `product_assignments`, и ClickHouse (`user_blogger_id`).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` (RESTRICT); `blogger_id → bloggers.id` (RESTRICT); `creator_user_id → users.id` **SET NULL**; `created_by_user_id → users.id` **SET NULL** |
| **FK входящие** | `blogger_parsing_info.user_blogger_id` (RESTRICT, 1:1), `parsing_jobs.user_blogger_id` (RESTRICT), `parsing_schedules.user_blogger_id` (CASCADE), `product_assignments.user_blogger_id` (CASCADE) |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `collaboration_started_at` | `DATE` | нет | — | дата начала сотрудничества (ADR-012 — снимает потолок глубины первого сбора) |
| `status` | `VARCHAR(50)` | да | `'active'` | здоровье привязки: `active\|error\|banned`, без CHECK в БД |
| `is_active` | `BOOLEAN` | да | `true` | мягкое удаление привязки |
| `parsing_status` | `VARCHAR(50)` | да | `'pending'` | индекс; `pending\|parsing\|done\|error`, без CHECK в БД |

**Индексы:** по `workspace_id`, `creator_user_id`, `blogger_id`, `status`, `is_active`, `parsing_status`.
**Ограничения:** `uq_user_bloggers_workspace_blogger_active` — один и тот же `blogger_id` нельзя привязать к воркспейсу дважды, пока привязка активна (частичный индекс `WHERE is_active=true`).
**Объём:** сотни–тысячи на воркспейс (по числу площадок × креаторов).
**Частые запросы:** листинг креатора с аккаунтами, выборка активных для планировщика, workspace-scoping ClickHouse-аналитики.
**Архивирование:** `is_active=false`.
**Расхождение/риск (открытый вопрос В-6 памяти проекта):** `status`/`parsing_status` — свободный `VARCHAR` без `CHECK` в БД, набор значений живёт только в Python-константах — новое значение опечаткой пройдёт на уровень БД незамеченным.

### `blogger_parsing_info`

Конфиг парсинга на один аккаунт (1:1 с `user_bloggers`).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `user_blogger_id → user_bloggers.id` **без ondelete (RESTRICT)**, `UNIQUE` |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `is_search_articles` | `BOOLEAN` | да | `false` | legacy-флаг, синхронизируется с `article_search_mode != 'OFF'` сервисным кодом (не БД-триггером) |
| `article_search_mode` | `VARCHAR(10)` | да | `'OFF'` | CHECK `IN ('OFF','FILTER','TAG')`; добавлено миграцией F4.1 с бэкфиллом из `is_search_articles` |
| `refresh_days` | `INTEGER` | да | `7` | CHECK `BETWEEN 0 AND 90` — окно перечитывания метрик уже известных роликов |
| `first_parsing_date` / `last_parsing_date` | `DATE` | нет | — | |
| `logs` | `TEXT` | нет | — | свободный текст последнего запуска |

**Индексы:** `ix_blogger_parsing_info_user_blogger_id` (unique).
**Объём:** 1:1 с `user_bloggers`.
**Частые запросы:** чтение при формировании `parse.requested`.
**Архивирование:** не нужно (1 строка на привязку).

### `parsing_schedules`

Расписание автозапуска сбора (F4.3, ADR-008) — либо общее на воркспейс
(`user_blogger_id IS NULL`), либо переопределение на один аккаунт.

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` **CASCADE**; `user_blogger_id → user_bloggers.id` **CASCADE** |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `is_enabled` | `BOOLEAN` | да | `true` | |
| `frequency` | `VARCHAR(10)` | да | `'daily'` | CHECK `IN ('daily','weekly','manual')` |
| `run_at_time` | `TIME` | да | `06:00` | **московское локальное время**, не момент — см. ADR-008 |
| `days_of_week` | `JSONB` | нет | — | `[1..7]`, пн=1; `NULL` для daily |
| `limit_per_day` | `INTEGER` | нет | — | CHECK `NULL OR BETWEEN 1 AND 500` |
| `next_run_at` / `last_run_at` | `TIMESTAMPTZ` | нет | — | `next_run_at IS NULL` = правило не запускается само |

**Индексы:** `ix_parsing_schedules_workspace_id`; частичные уникальные `uq_parsing_schedules_workspace` (WHERE `user_blogger_id IS NULL`) и `uq_parsing_schedules_user_blogger` (WHERE `user_blogger_id IS NOT NULL`) — гарантируют ровно одно общее правило и ровно одно правило на аккаунт; частичный `ix_parsing_schedules_next_run_at` (WHERE `is_enabled AND next_run_at IS NOT NULL`) обслуживает выборку `scheduler_worker`.
**Объём:** 1 (общее) + N (на аккаунт с переопределением) на воркспейс — малый.
**Частые запросы:** `scheduler_worker` каждый тик выбирает `next_run_at <= now()` по частичному индексу.
**Архивирование:** не нужно — CASCADE от `workspaces`/`user_bloggers`.

---

## 3. Задачи парсинга и outbox

### `parsing_jobs`

Задача сбора одного медиа-аккаунта.

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` (RESTRICT); `user_blogger_id → user_bloggers.id` (RESTRICT); `requested_by_user_id → users.id` (RESTRICT) |
| **FK входящие** | `outbox_events.job_id` (RESTRICT, `UNIQUE` — 1:1), `parsing_job_batches.job_id` (RESTRICT) |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `idempotency_key` / `idempotency_fingerprint` | `VARCHAR` | да | — | защита повторного `POST /parsing-jobs` |
| `parameters` | `JSON` | да | — | payload задачи (`after_date` и т.п.) |
| `status` | `VARCHAR(50)` | да | `'queued'` | без CHECK в БД |
| `saved_items_count` | `INTEGER` | да | `0` | источник истины по сохранённым материалам |
| `tokens_spent` | `INTEGER` | да | `0` | источник истины по списанным кредитам |
| `error_code` / `error_message` | `VARCHAR(100)` / `TEXT` | нет | — | |
| `lease_expires_at` | `TIMESTAMPTZ` | нет | — | индекс; лизинг для воркера |
| `started_at` / `finished_at` | `TIMESTAMPTZ` | нет | — | |
| `finish_sequence` | `INTEGER` | нет | — | порядок финализации при параллельных батчах |
| `finish_reason` | `TEXT` | нет | — | |

**Индексы:** `ix_parsing_jobs_workspace_id`, `_user_blogger_id`, `_lease_expires_at`.
**Ограничения:** `uq_parsing_jobs_workspace_key` (workspace_id + idempotency_key).
**Объём:** растёт с каждым запуском сбора — потенциально тысячи строк в месяц на активный воркспейс; **без TTL/архивирования**.
**Частые запросы:** `GET /parsing-jobs/{id}` по PK, листинг по `workspace_id`, выборка по `lease_expires_at` для релиза зависших лизов.
**Архивирование:** не реализовано — находка аудита (см. ADR-017).

### `parsing_job_batches`

Порции результата одной задачи (для трассировки решений `parse.batch_decision`).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `job_id → parsing_jobs.id` **без ondelete (RESTRICT)** |
| **Миксин** | только `CreatedAtMixin` — **нет `updated_at`** (единственная таблица в проекте без него; согласуется с тем, что батч — иммутабельная запись решения, не редактируется) |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `batch_id` | `UUID` | да | — | id порции от парсера |
| `sequence` | `INTEGER` | да | — | порядковый номер |
| `accepted_items_count` | `INTEGER` | да | — | |
| `accepted_links` | `JSON` | да | — | список ссылок |
| `accepted_items` | `JSON` | да | — | принятые материалы порции |
| `reserved_monthly_tokens` / `reserved_purchased_tokens` | `INTEGER` | да | `0` | резерв кредитов на порцию |
| `action` | `VARCHAR(20)` | да | — | |
| `stop_reason` | `VARCHAR(100)` | нет | — | |
| `content_persisted_at` / `decision_published_at` | `TIMESTAMPTZ` | нет | — | |

**Индексы:** `ix_parsing_job_batches_job_id`.
**Ограничения:** `uq_parsing_job_batches_job_batch` (job_id+batch_id), `uq_parsing_job_batches_job_sequence` (job_id+sequence) — гарантируют идемпотентную обработку повторной доставки одной порции.
**Объём:** N порций на job (парсер шлёт результат батчами) — растёт быстрее, чем `parsing_jobs`, без TTL.
**Частые запросы:** upsert по `(job_id, batch_id)` при получении `content.parsed`.
**Архивирование:** не реализовано.

### `outbox_events`

Исходящие команды `parse.requested`, создаются одной транзакцией с `parsing_jobs`
(транзакционный outbox — защита от потери сообщений при падении между записью в БД и публикацией в RabbitMQ).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `job_id → parsing_jobs.id` **без ondelete (RESTRICT)**, `UNIQUE` (1 событие на job) |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `event_type` | `VARCHAR(100)` | да | — | |
| `payload` | `JSON` | да | — | тело сообщения RabbitMQ |
| `attempts` | `INTEGER` | да | `0` | |
| `last_error` | `TEXT` | нет | — | |
| `next_attempt_at` | `TIMESTAMPTZ` | нет | — | outbox worker выбирает по этому полю |
| `dead_at` | `TIMESTAMPTZ` | нет | — | безнадёжное событие, не блокирует следующие |
| `published_at` | `TIMESTAMPTZ` | нет | — | |

**Индексы:** только PK и уникальный `job_id` — **нет индекса по `next_attempt_at`**, хотя outbox worker выбирает по нему каждый тик. При росте таблицы это станет последовательным сканированием — находка аудита (ADR-017, план миграций).
**Объём:** 1 строка на `parsing_job` — растёт линейно с `parsing_jobs`.
**Архивирование:** не реализовано.

---

## 4. Контентные ключи

### `content_keys`

Единая таблица ключей поиска по контенту (сейчас — только WB): ключевые слова и
подменные артикулы, которые парсер ищет в описании ролика.

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` (RESTRICT); `creator_user_id → users.id` **без ondelete (RESTRICT)** |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `key_type` | `VARCHAR(50)` | да | — | `ContentKeyType`: `wb_keyword`\|`wb_article`, без CHECK в БД |
| `value` | `VARCHAR(255)` | да | — | |
| `is_active` | `BOOLEAN` | да | `true` | |

**Индексы:** по `workspace_id`, `creator_user_id`, `key_type`, `is_active`.
**Ограничения:** два частичных уникальных индекса — `uq_content_keys_workspace_active` (scope = воркспейс, когда `creator_user_id IS NULL`) и `uq_content_keys_creator_active` (scope = креатор, когда `creator_user_id IS NOT NULL`), оба `WHERE ... AND is_active=true`. Область действия ключа (весь воркспейс или один креатор) задаётся тем, заполнен ли `creator_user_id` — не отдельным полем.
**Объём:** десятки на воркспейс.
**Частые запросы:** выборка активных ключей воркспейса+креатора для формирования запроса парсеру.
**Архивирование:** `is_active=false`.

---

## 5. Продукты и Wildberries

### `products`

Продукт клиента — то, что продвигают блогеры (F7, ADR-011).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` **CASCADE** |
| **FK входящие** | `product_articles.product_id` **CASCADE** |

| Поле | Тип | Обяз. | По умолчанию |
|---|---|---|---|
| `name` | `TEXT` | да | — |
| `brand` | `TEXT` | нет | — |
| `is_active` | `BOOLEAN` | да | `true` |

**Индексы:** `ix_products_workspace_id`.
**Ограничения:** `uq_products_workspace_name_brand` — частичный уникальный индекс по `(workspace_id, lower(trim(name)), coalesce(brand,''))` `WHERE is_active` (для SQLite-тестов тот же индекс продублирован через `sqlite_where`, чтобы тесты проверяли то же правило, что и прод). Архивный продукт из-под ограничения выходит — имя переиспользуемо.
**Объём:** десятки–сотни на воркспейс.
**Частые запросы:** листинг витрины продуктов, join к `product_articles`/`product_assignments`.
**Архивирование:** `is_active=false`.

### `product_articles`

Артикул, по которому продукт узнаётся в описании ролика.

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` **CASCADE**; `product_id → products.id` **CASCADE** |
| **FK входящие** | `product_assignments.product_article_id` **CASCADE** |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `article` | `TEXT` | да | — | нормализован (нижний регистр, без пробелов); реальный `nmID` или подменный (`WW…`, `YM…`) |
| `is_substitute` | `BOOLEAN` | да | `false` | `true` — подменный артикул для отслеживания рекламы, не настоящий `nmID` WB |

**Индексы:** `ix_product_articles_product_id`.
**Ограничения:** `uq_product_articles_workspace_article` — артикул не может принадлежать двум продуктам в одном воркспейсе (`workspace_id` здесь продублирован ради этого индекса).
**Объём:** несколько артикулов на продукт.
**Частые запросы:** резолв артикула из описания ролика → `product_id`; для WB-воронки — фильтр `is_substitute=false` и приведение `article` к `nm_id (Int64)` как ключ в ClickHouse `wb_sales_daily`.
**Архивирование:** живёт по CASCADE с продуктом.

### `product_assignments`

Кто ведёт артикул: площадка блогера и (опционально) сценарист.

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` **CASCADE**; `product_article_id → product_articles.id` **CASCADE**; `user_blogger_id → user_bloggers.id` **CASCADE** |

| Поле | Тип | Обяз. | Заметка |
|---|---|---|---|
| `screenwriter` | `TEXT` | нет | свободный текст, не роль доступа (ADR-011) |

**Индексы:** `ix_product_assignments_workspace_id`, `_user_blogger_id`.
**Ограничения:** `uq_product_assignments_article_blogger` — одна и та же пара артикул+аккаунт не дублируется.
**Объём:** N назначений на артикул.
**Архивирование:** живёт по CASCADE.

### `workspace_wb_credentials`

Ключ поставщика Wildberries — один на воркспейс, зашифрован в покое (ADR-014).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` **CASCADE**, `UNIQUE` (1:1) |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `encrypted_key` | `TEXT` | да | — | Fernet, `app/services/secret_box.py`; **наружу API никогда не отдаётся** — только факт «настроен» |
| `last_sync_at` | `TIMESTAMPTZ` | нет | — | |
| `last_sync_status` | `TEXT` | нет | — | CHECK `IN ('ok','error')` (допускает `NULL` — «ещё не синхронизировалось») |
| `last_error_message` | `TEXT` | нет | — | |
| `last_sync_rows` | `INTEGER` | да | `0` | строк (nmID×день), записанных последней синхронизацией |

**Объём:** 1 строка на воркспейс с подключённым WB.
**Частые запросы:** чтение при каждой периодической синхронизации `scheduler_worker` (почасово).
**Архивирование:** CASCADE при удалении воркспейса; отключение WB — не проверено по коду сервиса отключения, вне периметра этой задачи.

---

## 6. План/KPI креатора (F45)

### `plan_categories`

Именованный набор целей на месяц (вариант A спеки — только `views`/`videos`, без денежной «ставки»).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` **CASCADE** |
| **FK входящие** | `plan_assignments.category_id` **SET NULL** |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `name` | `TEXT` | да | — | |
| `description` | `TEXT` | да | `''` | |
| `progress_metric` | `TEXT` | да | `'views'` | CHECK `IN ('views','videos')` — сужено намеренно: `buyouts/clicks/cart/orders` из старого бота не добавлены, пока нет WB-воронки на уровне креатора |
| `plan_views` / `plan_videos` | `INTEGER` | нет | — | |
| `is_active` | `BOOLEAN` | да | `true` | |

**Индексы:** `ix_plan_categories_workspace_id`.
**Объём:** единицы–десятки на воркспейс.
**Архивирование:** `is_active=false`.

### `plan_assignments`

Назначение категории плана креатору на конкретный месяц (на человека, не на площадку —
осознанное отличие от старого бота, см. комментарий в модели).

| | |
|---|---|
| **PK** | `id UUID` |
| **FK** | `workspace_id → workspaces.id` **CASCADE**; `creator_user_id → users.id` **CASCADE**; `category_id → plan_categories.id` **SET NULL**; `assigned_by_user_id → users.id` **SET NULL** |

| Поле | Тип | Обяз. | По умолчанию | Заметка |
|---|---|---|---|---|
| `plan_month` | `DATE` | да | — | первое число месяца |
| `status` | `TEXT` | да | `'active'` | CHECK `IN ('active','removed')` |

**Индексы:** `ix_plan_assignments_workspace_id`, `_creator_user_id`.
**Ограничения:** `uq_plan_assignments_creator_month_active` — один активный план на креатора в месяц (частичный `WHERE status='active'`); повторное назначение снимает старое (переводит в `removed`), не создаёт параллельное — история сохраняется.
**Объём:** 1 строка на креатора в месяц (при активном плане) + история снятых.
**Частые запросы:** текущий план креатора (`status='active' AND plan_month=<текущий>`), история по `creator_user_id`.
**Архивирование:** история остаётся в той же таблице через `status='removed'` — специального удаления/архива нет.

---

## 7. ClickHouse (аналитика)

Все таблицы — `ReplacingMergeTree`, дедупликация по последней версии внутри ключа
`ORDER BY`. **Дедупликация происходит фоновым merge, не сразу** — читатели обязаны сами
схлопывать дубли на чтении (`argMax(...) GROUP BY <ключ>` или `FINAL`), это задокументированное
в `client/docs/ARCHITECTURE.md` правило, не баг.

### `parsed_content`

Ролики, собранные парсером (миграция `001`, доп. колонка `is_remix` — `002`, контракт v2.1).

| Колонка | Тип | Заметка |
|---|---|---|
| `user_blogger_id` | `UUID` | ключ workspace-scoped аналитики |
| `job_id` | `UUID` | для трассировки происхождения; **не входит в ключ дедупликации** — повторный сбор той же ссылки создаёт новую версию, не блокируется |
| `content_date` | `Date` | дата публикации |
| `article` | `String` | артикулы WB через запятую |
| `description` | `String` | default `''` |
| `views/likes/comments/shares` | `UInt64` | |
| `link` | `String` | |
| `is_remix` | `Nullable(UInt8)` | `1/0`; `NULL` = парсер не знает; читать через `argMaxIf` |
| `parsed_at` | `DateTime64(3, 'Europe/Moscow')` | версия строки для `ReplacingMergeTree` |

**ENGINE:** `ReplacingMergeTree(parsed_at)`.
**ORDER BY:** `(user_blogger_id, link)`.
**PARTITION BY:** `toYYYYMM(content_date)`.
**TTL:** `content_date + INTERVAL 2 YEAR`.
**Дедупликация:** по `(user_blogger_id, link)`, побеждает максимальный `parsed_at`.
**Объём:** (роликов на аккаунт) × (число повторных сборов той же ссылки, версионируется) × (все аккаунты всех воркспейсов) — самая крупная таблица системы.
**Частые запросы:** `GET /analytics/content`, `GET /creators/{id}/content` — с CTE, дедуплицирующим по `argMax(parsed_at)`.
**Ретеншн:** 2 года, TTL на уровне ClickHouse (физическое удаление старых партиций).

### `followers_daily`

Дневные снимки числа подписчиков аккаунта (история, F4.2/ADR-006).

| Колонка | Тип |
|---|---|
| `user_blogger_id` | `UUID` |
| `date` | `Date` (Europe/Moscow) |
| `followers` | `UInt64` |
| `updated_at` | `DateTime` |

**ENGINE:** `ReplacingMergeTree(updated_at)`. **ORDER BY:** `(user_blogger_id, date)`. **PARTITION BY:** `toYYYYMM(date)`. **TTL:** нет.
**Пишется:** на `parse.finished`, если `followers_count` не `NULL`.
**Дедупликация:** за день побеждает последний снимок (`updated_at`).
**Объём:** (число аккаунтов) × (дни с парсингом) — умеренный рост, 1 строка/аккаунт/день.
**Частые запросы:** `GET /creators/{id}/history` — сумма последних снимков по датам ≤ D.
**Ретеншн:** **нет TTL** — данные накапливаются вечно. Расхождение с `parsed_content`/`wb_sales_daily` (у обеих 2 года) не задокументировано явно; отмечено в ADR-017 как вопрос владельцу.

### `content_metrics_daily`

Дневные снимки метрик каждого сохранённого ролика.

| Колонка | Тип |
|---|---|
| `user_blogger_id` | `UUID` |
| `link` | `String` |
| `date` | `Date` (Europe/Moscow) |
| `views/likes/comments/shares` | `UInt64` |
| `updated_at` | `DateTime` |

**ENGINE:** `ReplacingMergeTree(updated_at)`. **ORDER BY:** `(user_blogger_id, link, date)`. **PARTITION BY:** `toYYYYMM(date)`. **TTL:** нет (см. ту же заметку выше).
**Пишется:** для каждого сохранённого ролика вместе с `parsed_content`, дата = сегодня (Europe/Moscow).
**Объём:** ≈ (роликов аккаунта, попавших в парсинг) × (дни с парсингом) — крупнее `followers_daily`, растёт с каждым днём сбора × числом отслеживаемых роликов.
**Частые запросы:** тот же `GET /creators/{id}/history` — сумма последних снимков по роликам за день.
**Ретеншн:** нет TTL — та же открытая заметка, что у `followers_daily`.

### `wb_sales_daily`

Воронка продаж Wildberries по дню и артикулу (ADR-014).

| Колонка | Тип |
|---|---|
| `workspace_id` | `UUID` — изоляция как у `parsed_content` |
| `nm_id` | `Int64` — настоящий артикул WB, не подменный |
| `date` | `Date` (Europe/Moscow) |
| `card_opens/carts/orders/buyouts` | `UInt64` |
| `order_sum/buyout_sum` | `Float64`, ₽ |
| `synced_at` | `DateTime` |

**ENGINE:** `ReplacingMergeTree(synced_at)`. **ORDER BY:** `(workspace_id, nm_id, date)`. **PARTITION BY:** `toYYYYMM(date)`. **TTL:** `date + INTERVAL 2 YEAR`.
**Дедупликация:** за `(nm_id, date)` побеждает последняя синхронизация.
**Объём:** (артикулов воркспейса) × (дни синхронизации) × (воркспейсов с подключённым WB) — умеренный, ограничен числом клиентов с ключом WB.
**Частые запросы:** rollup по списку `nm_ids` продукта за период (`rollup_by_nm_ids`), дневной ряд заказов/выкупов (`daily_orders_buyouts`) — оба в `app/db/clickhouse/crud/wb_sales.py`.
**Ретеншн:** 2 года TTL, как `parsed_content`.

---

## 8. Сверка моделей и Alembic-миграций

Все 8 миграций (`e645f3d6f26f` → `d8a1f5c7e930`, голова — `d8a1f5c7e930`) прочитаны и
построчно сверены с текущими моделями. Итог:

- **`DateTime`/`TIMESTAMP` без `timezone=True`** (известный прод-баг из задачи) —
  **не найдено ни в одной колонке** ни в моделях, ни в миграциях. Все временные колонки —
  `TIMESTAMP(timezone=True)` (базовый миксин) или явный `DateTime(timezone=True)`
  (доменные поля вроде `expires_at`, `lease_expires_at`, `next_run_at` и т.д.). Похоже,
  прод-инцидент про `WorkspaceWbCredential.last_sync_at` (сентябрь 2026) был устранён
  раньше и не оставил следов в текущей схеме. Вывод: пункт 2 задачи закрыт —
  расхождений не найдено, регресс не подтверждён.
- **CHECK-ограничения, индексы, дефолты, nullable** — совпадают между моделями и
  миграциями по всем 20 таблицам (сверка ручная, файл за файлом), кроме:
  - `users.is_active` — модель объявляет только Python-`default=True` без явного
    `server_default`, миграция создаёт колонку тоже без `server_default`. Расхождения с
    миграцией нет, но это единственный boolean без `server_default` на фоне остальных
    полей проекта — неконсистентность стиля, не баг (не проверено на живой БД — Docker не поднят).
  - Остальные модели воспроизводят миграции 1:1.
- **`tests/test_db/test_migrations.py`** покрывает: единственную голову миграций,
  импортируемость и апгрейд/даунгрейд F2/F25/F41/F43, и что модели `User`/`UserProfile`/
  `TeamInvite`/`BloggerParsingInfo`/`ParsingSchedule` совпадают с соответствующими
  миграциями. **Не покрыты выделенными `test_models_match_*`-тестами** миграции F7
  (продукты — только проверка revision/down_revision), F45 (план/KPI) и WB-credentials.
  Не критично (структура проста, различий не найдено вручную), но это пробел в
  регрессионной защите — см. ADR-017.
- **`\d` живой БД `smip_fresh`:** Docker не запущен в песочнице агента — **не сверено с
  живой БД**. Формально сверка «код ⇄ БД» не закрыта, закрыта только «модели ⇄ миграции».

## 9. View-model сайта — `src/data/types.ts`

| Тип | Что это | Откуда |
|---|---|---|
| `Creator` | человек с набором аккаунтов, теги, куратор, агрегаты (followers, views, videos, er) | `GET /creators`, `GET /creators/{id}` |
| `CreatorAccount` | один аккаунт на площадке: `platform`, `handle`, `url`, `bloggerId`, `parsingStatus`, `status`, `stats` | вложено в creator |
| `Video` | ролик: дата, ссылка, платформа, автор, просмотры/лайки/комментарии/репосты, ER | `GET /analytics/content`, `GET /creators/{id}/content` |
| `Platform` | `'TT' \| 'YT' \| 'IG' \| 'VK' \| 'TH' \| 'LK' \| 'DZ'` | константа (`PI`/Pinterest зарезервирован в `client`, на фронте не используется) |
| `Quota` | использовано / лимит кредитов | `GET /me/quota` |
| `Schedule` | расписание пространства (пока локальный дефолт) | `GET /workspace/schedule` (404) |
| `Product`, `ProductRollup` | продукт с артикулами, метрики контента и продаж | `src/api/products.ts` (бэкенда нет) |

Маппинг DTO → view-model живёт только в `src/api/client.ts` (`mapCreator`, `mapUser`,
`mapVideo`, …). Экраны с DTO не работают.

## Решения по модели (см. память проекта и ADR)

- Креатор = человек, у него много аккаунтов, в том числе два на одной площадке.
- Продажи WB реализованы на бэкенде (ADR-014), на фронте — за флагом `FEATURES.wb`
  (открытый вопрос В-2 в project-memory.md).
- Расписание — глобальное на пространство + переопределение на аккаунт (ADR-008).
- PIN-входа нет.

## 10. Принятая целевая модель ADR-018/019 — ещё не мигрирована

Этот раздел не описывает текущую БД. До реализации он является checklist для
аддитивных миграций и их contract/migration tests.

- `parsing_jobs`: counters, safe issues summary и truncation; параметры job
  хранят нормализованный input snapshot.
- Новый replay ledger с `UNIQUE(job_id, platform, external_content_id)` хранит
  outcome и charged units. Он, а не batch counter, является финансовым source
  of truth.
- Новый canary budget имеет `UNIQUE(provider, budget_date)` и атомарный
  conditional increment до внешнего HTTP request.
- `parsed_content`/история метрик получают `platform`,
  `external_content_id`, immutable discovery source и per-version collection
  source. Backfill сначала строит collision report; неразрешимые legacy rows
  не сливаются догадкой.
- `plan_categories` получает новые targets, reach range, progress metrics и
  валидируемый ordered `kpi_tiers` value object.
- `plan_assignments` получает snapshot `fixed_amount`, `video_plan`,
  `fix_requires_video_plan`; `user_profiles` — `work_started_on`.

Все изменения имеют совместимые defaults. Существующие views/videos plans и
legacy content читаются до окончания backfill. Destructive downgrade и удаление
неразрешимых данных запрещены.
