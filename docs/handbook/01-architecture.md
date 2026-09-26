# 01. Архитектура

О чём: из каких сервисов состоит SMIP, как они общаются, где какие данные хранятся и
какой путь проходит ссылка на профиль, прежде чем стать точкой на графике.

Проверено: 25.09.2026 по коду web 40fddfa, client d392279, parser d7d865f.

Основа — [`../architecture/overview.md`](../architecture/overview.md), сверенный с кодом.
Отличия overview от кода перечислены в конце раздела и в [09-discrepancies.md](09-discrepancies.md).

## 1. Сервисы

| Сервис | Что делает | Технологии | Где |
| --- | --- | --- | --- |
| **web** | SPA кабинета: экраны, меню по ролям, вызовы API | React 19 + TypeScript + Vite, react-router, store на `useSyncExternalStore` | этот репозиторий |
| **client** | REST-бэкенд кабинета: пользователи, роли, креаторы, аккаунты, биллинг кредитов, аналитика, KPI, оркестрация парсинга | FastAPI (префикс `PATH_PREFIX=/api-v2`, `client:app/config/settings.py:33`), PostgreSQL, ClickHouse, RabbitMQ | `.context/worktrees/client` |
| **parser** | Сбор данных с 7 площадок по командам из очереди; публикует результаты обратно | Python, asyncio-воркер, своя PostgreSQL для состояния задач | `.context/worktrees/parser` |
| **Telegram-бот** (внешний) | Эталон формул KPI и источник коммерческих данных (WB-воронка) для KPI креатора | не наш runtime: client читает его аналитику read-only по `KPI_CLICKHOUSE_*` (`client:app/repositories/creator_commerce.py:276-288`) | вне репозиториев |

Главные правила связи:

- web ходит **только** в client (ADR-001). База API в web — `VITE_API_BASE`, по умолчанию
  `/api-v2` (`web:src/api/client.ts:52`); в dev Vite проксирует `/api-v2` на
  `http://localhost:8000` (`web:vite.config.ts:14-25`).
- client и parser общаются **только через RabbitMQ**: команды — exchange `parser.commands`,
  события — `parser.events` (`client:app/rabbitmq/topology.py:6-37`). Общей базы у них нет.
- Бот — «золотой эталон» формул (golden reference), а не зависимость рантайма: без его
  аналитики KPI честно отдаёт `source_status=unavailable`, а не нули (ADR-019).

### Процессы client

`docker-compose.local.yml` / `docker-compose.prod.yml` поднимают отдельные процессы
(`client:docker-compose.prod.yml:65-146`):

| Процесс | Файл | Зачем |
| --- | --- | --- |
| `application` | FastAPI | HTTP API `/api-v2` |
| `outbox-worker` | `client:app/workers/outbox_worker.py` | читает `outbox_events` и публикует команды в RabbitMQ (паттерн outbox: команда записывается в ту же транзакцию, что и задача, поэтому не теряется и не уходит «призраком») |
| `parser-events-worker` | `client:app/workers/parser_events_worker.py` | принимает `content.parsed` / `parse.heartbeat` / `parse.finished` / `parse.failed`, пишет в ClickHouse, списывает кредиты, отвечает `parse.batch_decision` |
| `scheduler-worker` | `client:app/workers/scheduler_worker.py` | запуски по расписанию (ADR-008), синхронизация Wildberries раз в `SCHEDULER_WB_SYNC_INTERVAL_SECONDS` (по умолчанию 3600 с, `client:app/config/settings.py:258`), чистка старых refresh-сессий |
| `migrate`, `migrate-clickhouse` | Alembic и раннер SQL-миграций ClickHouse | одноразовые, завершаются с кодом 0 |

### Процессы parser

Один воркер (`parser:app/workers/parse_worker.py`) слушает очередь команд, ведёт задачу под
арендой (lease), собирает ленту через адаптер площадки (`parser:app/messengers/*`) и
публикует события. Подробно — [04-parsing-flow.md](04-parsing-flow.md), раздел 4.

## 2. Схема компонентов

```mermaid
flowchart LR
  B[Браузер<br/>web SPA]
  subgraph client
    API[client API<br/>FastAPI /api-v2]
    OW[outbox_worker]
    EW[parser_events_worker]
    SW[scheduler_worker]
    PG[(PostgreSQL client)]
    CH[(ClickHouse client)]
  end
  MQ{{RabbitMQ<br/>parser.commands / parser.events}}
  subgraph parser
    PW[parse_worker]
    PPG[(PostgreSQL parser)]
  end
  PROV[Провайдеры площадок<br/>RapidAPI, YouTube Data API,<br/>VK API, веб-API Likee и Дзена]
  WB[WB API<br/>seller-analytics-api]
  BOT[(ClickHouse аналитики<br/>Telegram-бота, read-only)]

  B -- "HTTPS /api-v2, Bearer + refresh-cookie" --> API
  API --> PG
  API --> CH
  API -. "KPI_CLICKHOUSE_*" .-> BOT
  API -- "задача + outbox в одной транзакции" --> PG
  OW -- "читает outbox" --> PG
  OW -- "parse.requested" --> MQ
  SW -- "создаёт задачи по расписанию" --> PG
  SW -- "синхронизация продаж" --> WB
  SW --> CH
  MQ -- "parse.requested, batch_decision" --> PW
  PW --> PPG
  PW -- "HTTP через EXTERNAL_API_MODE" --> PROV
  PW -- "content.parsed, heartbeat,<br/>finished, failed" --> MQ
  MQ --> EW
  EW --> PG
  EW --> CH
  EW -- "parse.batch_decision" --> MQ
```

## 3. Где какие данные хранятся

### 3.1. PostgreSQL client — сущности, права, деньги

Модели — `client:app/db/postgres/models/*.py`, миграции —
`client:app/db/postgres/alembic/versions/` (15 ревизий, последняя по дате —
`2026-09-24_*`; голова цепочки для выкатки — `a91d6e4c2f83`, см. раздел 5 в
[07-operations.md](07-operations.md)).

| Группа | Таблицы | Что хранят |
| --- | --- | --- |
| Люди и доступ | `users`, `user_profiles`, `workspaces`, `team_invites`, `refresh_sessions` | учётные записи, роль и иерархия (ADR-004), воркспейс и его квоты парсинга, приглашения, семейства refresh-сессий (ADR-020) |
| Креаторы и аккаунты | `bloggers`, `user_bloggers`, `blogger_parsing_info`, `content_keys` | аккаунт площадки (`bloggers`), привязка к воркспейсу и креатору (`user_bloggers`, его id — `user_blogger_id`), даты сбора, ключи поиска артикулов |
| Парсинг и биллинг | `parsing_jobs`, `parsing_job_batches`, `parsing_job_items`, `outbox_events`, `parsing_schedules`, `user_api_tokens` | задачи и их счётчики, пачки, журнал списаний `UNIQUE(job_id, platform, external_content_id)`, исходящие команды, расписания, баланс кредитов |
| Продукты и план | `products`, `product_articles`, `product_assignments`, `plan_categories`, `plan_assignments` | витрина продуктов (ADR-011), категории плана и назначения креаторам (KPI) |
| Коммерция | `workspace_wb_credentials`, `creator_commerce_attributions` | зашифрованный ключ поставщика WB (ADR-014), явная связь креатора с артикулами для KPI (ADR-019) |

### 3.2. ClickHouse client — метрики и история

Миграции — `client:app/db/clickhouse/migrations/001…011`. Все таблицы на движке
`ReplacingMergeTree` (дубли при повторной записи схлопываются, поэтому повтор после сбоя безопасен).

| Таблица | Миграция | Что хранит | Кто пишет / читает |
| --- | --- | --- | --- |
| `parsed_content` | 001, 002, 006, 008, 010 | последняя версия каждого материала: метрики, `content_kind`, provenance | пишет `parser_events_worker`; читает вся аналитика через `latest_content_cte` (`client:app/db/clickhouse/crud/analytics.py:40-110`) |
| `parsed_content_versions` | 011 | каждая версия метрик по задаче — история замеров | пишет `parser_events_worker`; читает `GET /creators/{id}/content-history` (web её пока не вызывает) |
| `parsing_accepted_items` | 007, 009 | квитанции принятых материалов для сверки с журналом списаний | пишет `parser_events_worker`; читает сверка (`client:app/services/parsing_reconciliation.py`) |
| `content_metrics_daily` | 004, 008 | дневной снимок метрик ролика | `client:app/db/clickhouse/crud/history.py` |
| `followers_daily` | 003 | подписчики по дням | `client:app/db/clickhouse/crud/history.py` |
| `wb_sales_daily` | 005 | продажи WB по артикулу и дню | пишет синхронизация WB в `scheduler-worker`; читает `client:app/db/clickhouse/crud/wb_sales.py`. В KPI не подставляется (`client:app/db/postgres/models/plan.py:16`) |

### 3.3. PostgreSQL parser — состояние задач

Модели — `parser:app/db/postgres/models/`, миграции — `parser:app/db/postgres/alembic/versions/` (4 ревизии).

| Таблица | Что хранит |
| --- | --- |
| `parser_jobs` | задача parser: владелец lease, fingerprint параметров, итог (`parser:app/db/postgres/models/job_state.py:13`) |
| `parser_batches` | отправленные пачки и решения client по ним (`job_state.py:31`) |
| `parser_platform_accounts` | кеш канонического id аккаунта (`secUid`, `pk`, `channel_id`, `uid`) (`job_state.py:46`) |
| `external_api_quotas` | атомарный счётчик попыток canary по площадке и московской дате (`parser:app/db/postgres/models/external_api_quota.py:10`) |

ClickHouse у parser нет: вся история роликов живёт у client.

## 4. Путь данных «ссылка → график»

```mermaid
sequenceDiagram
  autonumber
  actor U as Owner/Manager
  participant W as web
  participant API as client API
  participant PG as PostgreSQL client
  participant MQ as RabbitMQ
  participant P as parser
  participant CH as ClickHouse client

  U->>W: вставляет ссылку на профиль в мастер добавления
  W->>API: POST /creators, POST /creators/{id}/accounts {url}
  API->>API: social_url: ссылка → (платформа, username)
  API->>PG: bloggers + user_bloggers
  W->>API: POST /parsing-jobs {user_blogger_id} + Idempotency-Key
  API->>PG: резерв кредитов, parsing_jobs + outbox_events
  PG-->>MQ: outbox_worker → parse.requested
  MQ->>P: команда
  P->>P: username → канонический id, лента профиля ≤ 30, пачки по 25
  P->>MQ: content.parsed
  MQ->>API: parser_events_worker
  API->>CH: parsed_content, parsed_content_versions, content_metrics_daily
  API->>PG: списание кредитов, счётчики задачи
  W->>API: GET /analytics/summary?granularity=day
  API->>CH: latest_content_cte: одна строка на материал
  API-->>W: series по дням, views_complete
  W->>U: график «Рост просмотров» (дни без данных дорисованы нулём)
```

| Шаг | Где в коде | Подробно |
| --- | --- | --- |
| Мастер добавления | `web:src/api/client.ts:745-826` (`createCreatorFromDraft`) | [06-sections.md](06-sections.md), 1.1 |
| Разбор ссылки | `client:app/services/social_url.py` | раздел 3 каждого файла [05-platforms/](05-platforms/) |
| Запуск и резерв | `client:app/services/parser_tasks.py` | [04-parsing-flow.md](04-parsing-flow.md), 1–2 |
| Outbox → RabbitMQ | `client:app/workers/outbox_worker.py` | [04-parsing-flow.md](04-parsing-flow.md), 3 |
| Сбор | `parser:app/workers/content_parser.py` | [04-parsing-flow.md](04-parsing-flow.md), 4 |
| Приём и запись | `client:app/workers/parser_events_worker.py` | [04-parsing-flow.md](04-parsing-flow.md), 5 |
| Аналитика | `client:app/api/analytics/service.py`, `client:app/db/clickhouse/crud/analytics.py:40-110` | [03-home.md](03-home.md), 3.1 |
| График | `web:src/screens/Dashboard.tsx` (`denseDays`) | [03-home.md](03-home.md), 3.5–3.6 |

**Риски на этом пути.** Профиль за запуск читается не глубже 30 материалов при любой дате
начала; дашборд не читает `views_complete` и рисует неизвестные просмотры нулём; период
дашборда не уходит в API. Всё это — в [09-discrepancies.md](09-discrepancies.md).

**Как проверить.** Сквозной сценарий — `web:e2e/` (офлайн-стенд) и раздел 4 в
[`../development/setup.md`](../development/setup.md) на поднятом стеке: после запуска очередь
`parser.parse_requests` уходит в 0, а `GET /api-v2/creators/{id}/content` возвращает `total > 0`.

## 5. Ключевые ADR

| ADR | О чём | Где в справочнике |
| --- | --- | --- |
| [ADR-001](../architecture/decisions/ADR-001-site-talks-to-client-layer.md) | web говорит только с client | этот файл, раздел 1 |
| [ADR-002](../architecture/decisions/ADR-002-no-mock-mode.md) | никакого mock-режима, «нет данных» вместо выдуманных чисел | [03-home.md](03-home.md), [09-discrepancies.md](09-discrepancies.md) |
| [ADR-004](../architecture/decisions/ADR-004-role-hierarchy.md) | роли owner → manager → curator → creator | [02-auth-and-roles.md](02-auth-and-roles.md), 3 |
| [ADR-007](../architecture/decisions/ADR-007-refresh-recent-metrics-single-pass.md) | обновление метрик известных роликов в том же проходе | [04-parsing-flow.md](04-parsing-flow.md), 6.1 |
| [ADR-008](../architecture/decisions/ADR-008-raspisanie-sbora.md) | расписание сбора | [04-parsing-flow.md](04-parsing-flow.md), 1.4 |
| [ADR-014](../architecture/decisions/ADR-014-wildberries-integration.md) | интеграция Wildberries | [06-sections.md](06-sections.md), 6 |
| [ADR-016](../architecture/decisions/ADR-016-perenos-parserov-iz-mvp.md) | перенос адаптеров площадок из MVP | [05-platforms/](05-platforms/) |
| [ADR-018](../architecture/decisions/ADR-018-stable-profile-first-parsing-v2.md) | parsing v2: профиль первым, добор по ссылкам, резерв и списание | [04-parsing-flow.md](04-parsing-flow.md) |
| [ADR-019](../architecture/decisions/ADR-019-creator-kpi-bot-parity.md) | KPI креатора по формулам бота | [06-sections.md](06-sections.md), 2.2 |
| [ADR-020](../architecture/decisions/ADR-020-memory-only-web-session.md) | сессия только в памяти вкладки | [02-auth-and-roles.md](02-auth-and-roles.md), 2 |

## 6. Где overview.md отстал от кода

- Пишет, что JWT лежит в `localStorage` и memory-only сессия — «целевое состояние»; по коду
  ADR-020 уже реализован: токен только в памяти (`web:src/lib/session.ts:11`).
- Раздел «Целевой контур 23.09.2026 — ещё не реализован»: ADR-018/019/020 реализованы в
  фазах 0–10 (см. [`../development/release-report-2026-09-25.md`](../development/release-report-2026-09-25.md)),
  с оговорками из [09-discrepancies.md](09-discrepancies.md).
- Префикс `/api-v2` задаётся настройкой `PATH_PREFIX` (`client:app/config/settings.py:33`), а не
  строкой в `app/__main__.py:73`.
- «Rolling deploy» не применим к parsing v2: выкатка только stop-the-world
  ([07-operations.md](07-operations.md), раздел 3).
- Стек web — React 19 (`web:package.json:30-31`), а не React 18, как в `CLAUDE.md`.
