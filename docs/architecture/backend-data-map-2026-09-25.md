# Backend и данные: client ↔ parser

Срез на 25.09.2026: `web` `40fddfa`, `client` `d392279`, `parser` `d7d865f`.
Это карта **существующего кода и локально запущенных БД**, а не команда создать новую
БД. Подробный, но более старый каталог колонок находится в [data-model.md](data-model.md).
Ниже «схема кода» и «локально развёрнуто» намеренно разделены.

## 1. Где что живёт

```mermaid
flowchart LR
  W[web SPA] -->|REST /api-v2 + JWT| C[client API]
  C -->|пользователи, креаторы, аккаунты, задачи, справочники| PG[(client PostgreSQL)]
  C -->|снимки роликов, история, дневные метрики| CH[(client ClickHouse)]
  PG -->|outbox worker: parse_requested| MQ[(RabbitMQ)]
  MQ -->|задание| P[parser worker]
  P -->|lease, батчи, решения, ID аккаунтов, canary-квоты| PPG[(parser PostgreSQL)]
  P -->|API / страницы площадок| SOCIAL[7 соцплатформ]
  P -->|content_parsed / parse_finished / parse_failed| MQ
  MQ -->|parser events worker| C
  C -.->|опционально: read-only KPI по tenant| KPI[(внешний ClickHouse бота)]
  C -->|синхронизация воронки| WB[Wildberries API]
```

`web` не имеет своей БД и не вызывает `parser` напрямую. `client` владеет
долговременной бизнес-моделью и результатом парсинга; `parser` — получением
данных и техническим состоянием задания. Между их PostgreSQL, ClickHouse и
RabbitMQ **нет общих транзакций или физических внешних ключей**. Сквозные ключи:
`job_id`, `user_blogger_id`, `(platform, external_content_id)`.

Источники: `web/src/api/client.ts`, `client/app/services/parser_tasks.py`,
`client/app/workers/{outbox_worker,parser_events_worker}.py`,
`parser/app/workers/{parse_worker,content_parser}.py`,
`parser/docs/RABBITMQ_CONTRACT.md`.

## 2. Три разных сущности: человек, аккаунт, публикация

```mermaid
erDiagram
  WORKSPACES ||--o{ USERS : workspace_id
  USERS ||--o{ USER_BLOGGERS : creator_user_id
  WORKSPACES ||--o{ USER_BLOGGERS : workspace_id
  BLOGGERS ||--o{ USER_BLOGGERS : blogger_id
  USER_BLOGGERS ||--o{ PARSING_JOBS : user_blogger_id
  PARSING_JOBS ||--o{ PARSING_JOB_ITEMS : job_id
  USER_BLOGGERS ||--o{ PARSED_CONTENT : logical_user_blogger_id
  PARSING_JOBS ||--o{ PARSED_CONTENT_VERSIONS : logical_job_id
  WORKSPACES {
    uuid id PK
    uuid owner_user_id FK
    boolean is_active
  }
  USERS {
    uuid id PK
    uuid workspace_id FK
    string role
    string email
    boolean is_active
  }
  BLOGGERS {
    uuid id PK
    string platform
    string username
    string external_id
    int followers_count
  }
  USER_BLOGGERS {
    uuid id PK
    uuid workspace_id FK
    uuid blogger_id FK
    uuid creator_user_id FK
    boolean is_active
  }
  PARSING_JOBS {
    uuid id PK
    uuid workspace_id FK
    uuid user_blogger_id FK
    string status
  }
  PARSING_JOB_ITEMS {
    uuid id PK
    uuid job_id FK
    string external_content_id
  }
  PARSED_CONTENT {
    uuid user_blogger_id
    uuid job_id
    string platform
    string external_content_id
    string link
  }
  PARSED_CONTENT_VERSIONS {
    uuid user_blogger_id
    uuid job_id
    string platform
    string external_content_id
  }
```

- **Креатор** — строка `users` с `role='creator'`; его профиль/куратор/менеджер
  находятся в `user_profiles`. Один креатор может иметь несколько площадок.
- **`bloggers`** — глобальный справочник социальных аккаунтов, уникальность
  `(platform, username)`. `external_id` — идентификатор аккаунта у провайдера,
  если известен; `followers_count` — последнее известное число подписчиков.
- **`user_bloggers`** — связь одного такого аккаунта с конкретным workspace и,
  возможно, креатором. Именно его `id` маркирует весь контент и метрики в CH.
  Один аккаунт может быть привязан к разным workspace разными строками;
  внутри workspace разрешена одна активная привязка аккаунта.
- **Публикация/ролик** не является строкой в клиентском PostgreSQL. Её
  логическая идентичность для аналитики — `(user_blogger_id, platform,
  external_content_id)` в ClickHouse. `link` — URL, а не надёжный первичный ключ:
  у одной публикации могут быть разные ссылки. `parsing_job_items` — журнал
  принятых/оплаченных единиц задания, не каталог роликов.

Линии к ClickHouse на ERD **логические**, не SQL `FOREIGN KEY`. Если удалить или
деактивировать связь в PostgreSQL, CH-строки автоматически не удалятся. API
сначала определяет видимые `user_bloggers.id` по workspace и роли в PG и только
затем передаёт этот список в CH. В таблицах контента CH `workspace_id` нет.

Источники: `client/app/db/postgres/models/{user,blogger,user_blogger,parsing_job,parsing_job_item}.py`,
`client/app/db/postgres/queries/analytics.py`,
`client/app/db/clickhouse/crud/analytics.py`.

## 3. Вся PostgreSQL-схема `client` по назначению (22 доменные таблицы)

Общие UUID PK, `created_at`/`updated_at` у большинства моделей; исключения
описаны в моделях. `alembic_version` — служебная таблица миграций, не доменная.

| Область | Таблица | Главные связи и смысл |
|---|---|---|
| Идентичность | `workspaces` | Пространство/tenant; `owner_user_id → users.id`, `is_active` блокирует обычных пользователей. |
| | `users` | `workspace_id → workspaces.id`; роли `owner`, `manager`, `curator`, `creator`, отдельно `is_superuser`; email/хэш пароля могут отсутствовать у ещё не вошедшего креатора. |
| | `user_profiles` | PK и FK `user_id → users.id`; `curator_user_id`, `manager_user_id`, имя и JSON-теги. |
| | `refresh_sessions` | Сеансы refresh-токена пользователя: только хэш токена, family/rotation, expiry/revocation, user agent/IP. |
| | `team_invites` | Приглашения workspace: приглашающий, роль/адресат/куратор, hash и зашифрованный токен, срок, идемпотентность. |
| | `user_api_tokens` | Баланс владельца: monthly/purchased remaining + reserved, allowance, spent_total. Отдельной таблицы платежей нет. |
| Аккаунты | `bloggers` | Глобальная идентичность соцаккаунта: платформа, username, external_id, подписчики. |
| | `user_bloggers` | Аккаунт в workspace, привязка к креатору, активность, сотрудничество, статус сбора. |
| | `blogger_parsing_info` | 1:1 с `user_bloggers`: режим поиска артикулов `OFF/FILTER/TAG`, окно обновления 0–90 дней, даты и лог последнего сбора. |
| | `content_keys` | Ключевые слова/артикулы WB для workspace или креатора (`wb_keyword`/`wb_article`); используются при формировании задания. |
| | `parsing_schedules` | Общее расписание workspace или override для одного `user_blogger`; daily/weekly/manual, время МСК, дни JSON. |
| Задания | `parsing_jobs` | FK к workspace/account/requester/billing user; снимок параметров JSON, idempotency key, статус/счётчики/ошибки/lease/reconciliation/резерв. |
| | `outbox_events` | 1:1 с job; исходящий `parse_requested`, payload и состояние повторной публикации. |
| | `parsing_job_batches` | Принятые порции job: sequence/batch_id, решения `continue/stop`, принятые items JSON, резерв и подтверждения записи/публикации. |
| | `parsing_job_items` | Уникально `(job_id, platform, external_content_id)`; URL/источник, `charged_at`. Нужна для идемпотентности и расчёта оплаты. |
| Товары | `products` | Товар workspace, название/бренд, soft archive. |
| | `product_articles` | Артикулы товара; `(workspace_id, article)` уникален, может быть признаком подменного артикула. |
| | `product_assignments` | Связь артикула с `user_blogger` и необязательным сценаристом; не отдельный пользователь/роль. |
| | `workspace_wb_credentials` | 1:1 с workspace: **зашифрованный** WB API key и состояние синхронизации. |
| План/KPI | `plan_categories` | Набор месячных целей, пороги и настройки метрик (JSON `kpi_tiers`). |
| | `plan_assignments` | План для **креатора целиком** на месяц, не на аккаунт; активное назначение одно, есть снимок компенсации. |
| | `creator_commerce_attributions` | Доказуемая связь внешних commerce-строк с workspace/креатором: tenant, нормализованное ФИО, основной/подменный артикул, период, evidence/status/watermark. |

Остальные FK-связи схемы, сгруппированные, чтобы ERD оставались читаемыми:

```mermaid
erDiagram
  WORKSPACES ||--o{ USERS : workspace_id
  WORKSPACES ||--o{ TEAM_INVITES : workspace_id
  USERS ||--o| USER_PROFILES : user_id
  USERS ||--o| USER_API_TOKENS : user_id
  USERS ||--o{ REFRESH_SESSIONS : user_id
  USERS ||--o{ TEAM_INVITES : invited_by_user_id
  USERS ||--o{ USER_PROFILES : curator_or_manager_user_id
```

```mermaid
erDiagram
  WORKSPACES ||--o{ USER_BLOGGERS : workspace_id
  BLOGGERS ||--o{ USER_BLOGGERS : blogger_id
  USERS ||--o{ USER_BLOGGERS : creator_user_id
  USER_BLOGGERS ||--o| BLOGGER_PARSING_INFO : user_blogger_id
  WORKSPACES ||--o{ CONTENT_KEYS : workspace_id
  USERS ||--o{ CONTENT_KEYS : creator_user_id
  WORKSPACES ||--o{ PARSING_SCHEDULES : workspace_id
  USER_BLOGGERS ||--o| PARSING_SCHEDULES : user_blogger_id
  USER_BLOGGERS ||--o{ PARSING_JOBS : user_blogger_id
  PARSING_JOBS ||--o| OUTBOX_EVENTS : job_id
  PARSING_JOBS ||--o{ PARSING_JOB_BATCHES : job_id
  PARSING_JOBS ||--o{ PARSING_JOB_ITEMS : job_id
```

```mermaid
erDiagram
  WORKSPACES ||--o{ PRODUCTS : workspace_id
  PRODUCTS ||--o{ PRODUCT_ARTICLES : product_id
  PRODUCT_ARTICLES ||--o{ PRODUCT_ASSIGNMENTS : product_article_id
  USER_BLOGGERS ||--o{ PRODUCT_ASSIGNMENTS : user_blogger_id
  WORKSPACES ||--o| WORKSPACE_WB_CREDENTIALS : workspace_id
  WORKSPACES ||--o{ PLAN_CATEGORIES : workspace_id
  PLAN_CATEGORIES ||--o{ PLAN_ASSIGNMENTS : category_id
  USERS ||--o{ PLAN_ASSIGNMENTS : creator_user_id
  WORKSPACES ||--o{ CREATOR_COMMERCE_ATTRIBUTIONS : workspace_id
  USERS ||--o{ CREATOR_COMMERCE_ATTRIBUTIONS : creator_user_id
```

`o|` обозначает не более одной строки на связь; nullable FK могут означать,
что связи нет. На диаграммах опущены повторные FK `created_by_user_id`,
`billing_user_id`, `assigned_by_user_id` и т. п., но они перечислены в моделях.

Важные ограничения: реальные FK связывают ID строк, но не всегда доказывают, что
связанные `creator`, `user_blogger`, продукт и workspace принадлежат **одному**
workspace. Эту согласованность и видимость по ролям проверяет сервисный слой.
`workspaces.owner_user_id` и `users.workspace_id` образуют циклическую связь;
архивирование использует `is_active`, а не удаление. Поля паролей/ключей/токенов
не следует путать с открытыми секретами: пароль/refresh/token hash или
зашифрованный WB credential.

Источники: `client/app/db/postgres/models/__init__.py` и перечисленные модели;
ролевой scope — `client/app/services/access_scope.py`; резерв/settlement —
`client/app/db/postgres/crud/user_api_tokens.py`.

## 4. ClickHouse `client`: сами публикации, версии и временные ряды

Все связи с PG здесь по значениям UUID, без DB-enforced FK. `ReplacingMergeTree`
удаляет физические дубли **асинхронно** при слиянии частей; `count()` сырых строк
не равен числу уникальных роликов. Чтения используют `FINAL` или явную агрегацию.

| Таблица | Что хранит | Ключ `ORDER BY` / срок |
|---|---|---|
| `parsed_content` | Текущий снимок публикации: `user_blogger_id`, `job_id`, `platform`, `external_content_id`, дата, URL, WB-артикулы строкой, описание, `content_kind`, views/likes/comments/shares, remix, источник первого обнаружения/сбора, `parsed_at`. `views=NULL` означает «источник не отдал», не 0. | `(user_blogger_id, link)`; месячные партиции по дате публикации; TTL 2 года. |
| `parsed_content_versions` | История снимков тех же полей по заданиям, `inserted_at`; повтор в одном job сворачивается, новый job даёт новую версию. | `(user_blogger_id, platform, external_content_id, job_id)`; месячные партиции; TTL 2 года. |
| `content_metrics_daily` | Дневной снимок метрик публикации по дате обновления, canonical ID и provenance; для графика просмотров/реакций. | `(user_blogger_id, link, date)` физически, чтение группирует по canonical ID; месячные партиции. |
| `followers_daily` | `user_blogger_id`, день МСК, число подписчиков, `updated_at`; история роста аккаунта. | `(user_blogger_id, date)`; месячные партиции. |
| `parsing_accepted_items` | Receipt `(job_id, platform, external_content_id)` с временем принятия/вставки для сверки PG↔CH. | `(job_id, platform, external_content_id)`; партиций/TTL в миграции нет. |
| `wb_sales_daily` | Дневная воронка WB по `(workspace_id, nm_id, date)`: открытия карточки, корзины, заказы/сумма, выкупы/сумма, `synced_at`. | `(workspace_id, nm_id, date)`; месячные партиции; TTL 2 года. |

`schema_versions` — служебный реестр 11 ClickHouse-миграций. У
`parsed_content` физический ключ по URL остался историческим, но API теперь
сводит публикации по `(user_blogger_id, platform, external_content_id)`; поэтому
разные ссылки одной публикации не обязаны означать разные ролики. Миграция 011
переносила в историю только **последний сохранившийся** старый снимок: версии,
уже схлопнутые до этой миграции, восстановить нельзя. В этих таблицах **нет
видеофайлов, кадров/thumbnail или транскриптов** — только метаданные, ссылки и
числовые измерения. `article` — перечисление распознанных артикулов в тексте;
связь с `product_articles` ищется приложением по точному нормализованному
значению, не FK.

Источники: `client/app/db/clickhouse/migrations/001..011`,
`client/app/db/clickhouse/crud/{analytics,history,product_analytics}.py`,
`client/app/services/wildberries/sync.py`.

## 5. PostgreSQL `parser`: техническое состояние (4 таблицы по коду)

```mermaid
erDiagram
  PARSER_JOBS ||--o{ PARSER_BATCHES : job_id
  PARSER_JOBS {
    uuid job_id PK
    uuid user_blogger_id
    string status
    uuid owner_id
    datetime lease_expires_at
    jsonb terminal_event
    string request_fingerprint
  }
  PARSER_BATCHES {
    uuid job_id PK,FK
    int sequence PK
    uuid batch_id
    jsonb payload
    jsonb decision
    datetime decision_received_at
  }
  PARSER_PLATFORM_ACCOUNTS {
    uuid user_blogger_id PK
    string platform PK
    string account_id
  }
  EXTERNAL_API_QUOTAS {
    string provider PK
    date quota_date PK
    int attempts
  }
```

`parser_jobs.job_id` и `user_blogger_id` соответствуют ID клиента **логически**;
FK в parser БД нет. `parser_batches.payload` содержит полное событие порции для
повтора, а `decision` — ответ клиента. Это временное состояние доставки, не
основное хранилище роликов. `parser_platform_accounts` кеширует внутренний ID
аккаунта площадки по привязке/платформе. `external_api_quotas` атомарно считает
разрешённые обращения к provider за день МСК для canary (по умолчанию лимит 10);
фактические платные обращения без явного разрешения и ключей мы не выполняли.
Завершённые задания удаляются после срока хранения (по умолчанию 168 часов)
лениво при следующем `claim`, вместе с батчами. Отдельных таблиц креаторов,
публикаций и parser-side outbox нет.

Источники: `parser/app/db/postgres/alembic/versions/20260726_0001..20260924_0004`,
`parser/app/db/postgres/models/job_state.py`, `parser/app/rabbitmq/job_state.py`,
`parser/app/services/external_api_policy.py`.

## 6. Жизнь одного ролика — от запроса до графика

1. Пользователь создаёт/импортирует креатора и аккаунт. `client` пишет
   `users`/`user_profiles`, глобальный `bloggers` и workspace-связь
   `user_bloggers`. Настройки сбора живут в `blogger_parsing_info`/`content_keys`.
2. Ручной запуск или `parsing_schedules` создаёт `parsing_jobs`; в его
   `parameters` фиксируются аккаунт/период/режим поиска/лимиты. Токены
   резервируются у billing user, обычно владельца workspace. `outbox_events`
   сохраняется в той же PG-транзакции; отдельный worker отправляет
   `parse_requested` в RabbitMQ.
3. `parser` захватывает `parser_jobs` lease, проверяет fingerprint запроса,
   выбирает адаптер TT/YT/IG/TH/LK/VK/DZ. Сначала читает профиль; при
   необходимости запрашивает до 20 конкретных URL, проверяя автора и
   допустимый host. Период фильтруется при чтении ленты профиля; для явно
   заданных URL такого ограничения в этой ветке нет. Затем он удаляет дубли
   по платформе/ID и URL и формирует порции до 25 items.
4. Каждая порция сначала сохраняется как JSONB `parser_batches.payload`, затем
   посылается `content_parsed`. Поля одного item: URL, ID публикации у
   провайдера, дата публикации по Москве, найденные артикулы, описание,
   views (может быть `NULL`), likes/comments/shares, remix, вид
   `video/post/article/unknown`, `collection_source` (`profile`/`url_fallback`).
5. `client` валидирует job и account, дедуплицирует ID, отбрасывает недопустимые
   items, фиксирует принятые item/batch в PG, пишет текущий снимок, версию,
   дневные метрики и CH receipt. Затем сверяет/списывает резерв и публикует
   `parse_batch_decision` (`continue`/`stop`). Парсер хранит решение в JSONB и
   продолжает или завершает; `parse_finished` несёт, в частности, подписчиков.
6. API читает PG для авторизации и списка разрешённых аккаунтов, CH для
   текущих публикаций/истории/графиков. Товарная аналитика сопоставляет
   распознанные артикулы с PG `product_articles`; WB-синхронизация отдельно
   наполняет `wb_sales_daily` для числовых `nm_id`.

Повторы сообщений ожидаемы: `batch_id`, sequence, внешние ID и receipts
обеспечивают идемпотентность обработки. Но это **не единая транзакция** PG+CH+MQ;
есть восстановление и reconciliation. Парсер сохраняет terminal event до
публикации и может повторно послать его на дублирующий запрос, но не имеет
transactional outbox: автоматическая eventual delivery после любой ошибки
публикации не гарантирована.

Источники: `client/app/services/parser_tasks.py`,
`client/app/workers/parser_events_worker.py`,
`parser/app/rabbitmq/schemas.py`, `parser/app/workers/{parse_worker,content_parser}.py`.

## 7. Отдельный источник KPI, не путать с `wb_sales_daily`

`client` умеет читать **внешний** ClickHouse с таблицами `blogger_articles`,
`product_ads_metrics`, `wb_sales_funnel_metrics`. Доступ включается только при
`KPI_CLICKHOUSE_*` и доверенной настройке `workspace_id → tenant`. Источник
сопоставляет ФИО и основной/подменный артикул через
`creator_commerce_attributions`; возвращает клики, корзины, заказы, расчётные
выкупы и watermark. Отсутствующие/устаревшие данные остаются недоступными,
а не заменяются нулём или локальным `wb_sales_daily`. Это **не** таблицы,
создаваемые миграциями клиентского ClickHouse; полного DDL внешнего источника
в этих репозиториях нет, поэтому его типы/индексы здесь не выдумываются.

Источник: `client/app/repositories/creator_commerce.py`,
`client/app/config/settings.py`, `client/app/db/postgres/models/creator_commerce_attribution.py`.

## 8. Что реально развёрнуто локально сейчас

Проверено только чтением через `information_schema`, `alembic_version` и
ClickHouse `system.tables`/агрегаты. Локальные контейнеры **не являются**
доказательством состояния staging/production.

| Хранилище | Состояние на 25.09.2026 | Разница с кодом |
|---|---|---|
| PG `smip_fresh` | Alembic `d8a1f5c7e930`, 20 доменных таблиц. | Код client ждёт head `a91d6e4c2f83`, 22 таблицы. Нет `parsing_job_items`, `creator_commerce_attributions` и новых колонок/индексов jobs/batches. Миграции после `d8a1f5c7e930` здесь не запускались. |
| CH `smip_fresh` | Все 11 миграций; `parsed_content` 732 сырые строки, 657 разных `(user_blogger_id,platform,external_content_id)` на 16 привязках; `parsed_content_versions` 732, `content_metrics_daily` 865, `followers_daily` 44, `parsing_accepted_items` и `wb_sales_daily` пусты. | Сырые строки нельзя трактовать как число роликов; наличие схемы не означает проверку полного E2E. |
| PG `parser_state` | Alembic `20260726_0002`, 3 доменные таблицы. | Код parser ждёт `20260924_0004`; нет `external_api_quotas` и `request_fingerprint`. |
| Запущенный `parser_worker` | Настроен на `parser_soc_db`/`postgres-parser`, а не `parser_state`; `postgres-parser` не запущен. | Не следует считать `parser_state` доказанным active store этого worker. Образ worker старше текущего кода. |
| Внешний KPI CH | Трёх KPI-таблиц в локальном CH нет; `KPI_CLICKHOUSE_*` у запущенного client не заданы. | Live KPI по этому окружению проверить нельзя. |

Есть и старый PG `parser_soc_db` с клиентоподобной схемой; его не следует
смешивать с текущей четырёхтабличной схемой состояния parser. Для E2E нужны
совместимые immutable-образы `web/client/parser`, согласованный staging env,
миграции обеих PG и CH, рабочий RabbitMQ и отдельные разрешённые provider
credentials. Ничего из этого чтением локальных БД не изменялось.

## 9. Ориентиры для проверок и частые ошибки чтения схемы

- `creator_user_id` (человек) ≠ `blogger_id` (глобальный аккаунт) ≠
  `user_blogger_id` (аккаунт внутри workspace).
- `external_id` в `bloggers` — ID **аккаунта**; `external_content_id` в CH — ID
  **публикации**. Для YouTube регистр обоих ID важен; не приводить к lower-case.
- `parsed_content` — текущий снимок, `parsed_content_versions` — история по job,
  `content_metrics_daily` — снимки **по дням**, `parsing_job_items` — учёт
  принятия/оплаты. Это четыре разных вопроса, хотя ключ публикации общий.
- `followers_count` в PG — последнее значение; `followers_daily` в CH —
  временной ряд.
- `wb_sales_daily` — локальная воронка по товару/артикулу, не внешний KPI бота
  и не финансовый ledger.
- Для изоляции контента CH нужен предварительный workspace/role scope из PG;
  фильтровать только по `platform` или `link` недостаточно.
- `NULL` просмотров и отсутствие внешнего KPI означают «неизвестно/нет данных»,
  не нулевой результат.
