# SMIP — RUNBOOK

Главный документ «что где и как запустить». Написан по фактам из кода трёх
репозиториев (проверено чтением файлов, не по памяти). Если факт не подтверждён
кодом — он помечен явно.

Проверенные источники:

- фронтенд — `/Users/step/Downloads/smip/web`
- clients-layer — `/Users/step/Documents/client` (исходники есть локально, ветка `feat/release-v1`)
- парсер — `/Users/step/Documents/parser/parser` (ветка `feat/release-v1`)
- контракт clients-layer — `docs/api/openapi.yaml`, `frontend-backend-gaps-2026-07-10.md`, `backend-parser-fix-handoff.md`
- старый продукт на Google-таблицах — `/Users/step/PycharmProjects/parsersocialmedia-develop`,
  **только для чтения бизнес-логики**, не запускается

---

## 0. Поднять среду (короткий путь)

Раздел проверен 2026-09-18. Ниже разделено на «проверено командой» и «не проверено» —
не считайте непроверенное работающим.

### 0.1 Три репозитория

| Репо | Путь | Remote | Ветка |
|---|---|---|---|
| `web` | `/Users/step/Downloads/smip/web` | github.com/syrok32/web | `feat/release-v1` ✅ |
| `client` | `/Users/step/Documents/client` | gitlab.com/parserteam/multi-monolit/clients-layer | `feat/release-v1` ✅ |
| `parser` | `/Users/step/Documents/parser/parser` | gitlab.com/parserteam/multi-monolit/parser | `feat/release-v1` ✅ |

Инструменты на машине: Node 25.9.0, npm 11.12.1, Python 3.14.3, Poetry 2.4.1,
Docker Compose v5.0.2. Обе Python-версии попадают в `>=3.12,<3.15` из `pyproject.toml`.

⚠️ `docker compose` как подкоманда в этой установке **не работает** (`unknown shorthand
flag: 'f'`). Работает отдельный бинарь **`docker-compose`** — во всех командах ниже
используйте его.

### 0.2 Порядок запуска

`client` поднимается первым: парсер подключается к его сети `client_default` и
контейнеру `rabbitmq`.

```bash
# ── 1. clients-layer: Postgres + ClickHouse + RabbitMQ + API + 3 воркера ────
cd /Users/step/Documents/client
export DATABASE_HOST=postgres CLICKHOUSE_HOST=clickhouse RABBITMQ_HOST=rabbitmq \
       DATABASE_NAME=smip_fresh CLICKHOUSE_DB=smip_fresh
docker-compose -f docker-compose.local.yml \
  -f /Users/step/Downloads/smip/web/docs/development/docker-compose.override.local.yml \
  up -d --build

# ── 2. Парсер: своя Postgres на 5433 + миграции + воркер ────────────────────
cd /Users/step/Documents/parser/parser
docker-compose -f docker-compose.local.yml up -d --build

# ── 3. Фронтенд ─────────────────────────────────────────────────────────────
cd /Users/step/Downloads/smip/web
npm install && npm run dev            # → http://localhost:5173
```

Проверка живости:

```bash
docker ps --format '{{.Names}}\t{{.Status}}'
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8000/api-v2/docs   # ждём 200
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:5173/              # ждём 200
docker exec rabbitmq rabbitmqctl list_queues name consumers \
  | grep -E 'parse_requests|parser_events'                                   # по 1 консьюмеру
```

Ожидаемые контейнеры `client`: `postgres`, `clickhouse-server`, `rabbitmq`,
`clients_layer_app`, `clients_layer_parser_events_worker`,
`clients_layer_outbox_worker`, `clients_layer_scheduler_worker`,
`clients_layer_migrate` и `clients_layer_migrate_clickhouse` (оба Exited 0 — это норма).
Контейнеры `parser`: `postgres-parser`, `parser_migrate` (Exited 0), `parser_worker`.

⚠️ Имена воркеров — с префиксом `clients_layer_`. Коротких `outbox_worker` /
`scheduler_worker` / `parser_events_worker` в стеке нет, `docker logs outbox_worker`
не найдёт контейнер.

### 0.3 Почему нужен override-файл

В `client/.env` заданы `DATABASE_HOST=localhost`, `CLICKHOUSE_HOST=localhost`,
`RABBITMQ_HOST=localhost` — это конфигурация под запуск процессов на хосте. Все
сервисы compose читают тот же `.env` через `env_file`, а внутри контейнера
`localhost` — это сам контейнер. Без override `clients_layer_migrate` не найдёт
Postgres, а `application` зависит от `migrate: service_completed_successfully` и
не стартует вообще.

Проверено `docker-compose config`: с override все шесть сервисов (`migrate`,
`migrate-clickhouse`, `application`, `parser-events-worker`, `outbox-worker`,
`scheduler-worker`) получают `postgres` / `clickhouse` / `rabbitmq`, а команда
`migrate-clickhouse` — `--db-host clickhouse`. Отдельный `export` обязателен:
compose интерполирует `${CLICKHOUSE_HOST}` внутри `command:` раньше, чем читает
`environment:`.

Правильное лечение — перенести эти overrides в `client/docker-compose.local.yml`
(в `parser/docker-compose.local.yml` это уже сделано: `DATABASE_HOST: postgres-parser`,
`RABBITMQ_HOST: rabbitmq`). Тогда внешний файл не нужен.

### 0.4 Что проверено, а что нет

Проверено командами 2026-09-18:

- ✅ все три репозитория на ветке `feat/release-v1`, remote'ы совпадают с задачей;
- ✅ `npm run typecheck` в `web` — без ошибок;
- ✅ фронтенд отвечает `200` на `http://localhost:5173`;
- ✅ прокси `/api-v2` объявлен на `http://localhost:8000` (`vite.config.ts`) и
  отдаёт `500`, когда бэкенда нет — то есть проксирование включено, а бэкенд не поднят;
- ✅ `docker-compose config` для `client` и `parser` — валиден, переменные раскрываются;
- ✅ override-файл даёт корректные хосты всем шести сервисам.

> Устарело: 18.09.2026 04:45 — стек подняли вручную, контейнеры `client`, Postgres,
> ClickHouse и RabbitMQ работали, базовый прогон тестов прошёл (SMI-9: pytest client 575,
> parser 284, e2e 54/55). На 19.09.2026 Docker Desktop снова не запущен и из агентской
> песочницы не стартует (`open -a Docker` не поднимает демон) — перед живой проверкой
> его нужно запустить руками. Список ниже оставлен как исторический.

**Не проверено** (в агентской среде не стартует docker-демон: `/var/run/docker.sock`
отсутствует, Docker Desktop из CLI не поднимается — нужен ручной запуск):

- ❌ `docker-compose up -d --build` фактически не запускался;
- ❌ контейнеры `clients_layer_app` и три воркера не наблюдались живыми;
- ❌ доступность Postgres, ClickHouse, RabbitMQ не проверена;
- ❌ миграции Alembic и `clickhouse-migrations` не накатывались;
- ❌ `/api-v2/docs` не отвечал (порт 8000 свободен, бэкенда нет);
- ❌ сквозной прогон `scripts/e2e_parse.py` не запускался.

### 0.5 Расхождения в конфигурации, найденные при проверке

| Что | Факт | Почему важно |
|---|---|---|
| `DATABASE_NAME` в `client/.env` | `parser_soc_db`, а не `smip_fresh` | В release-v1 миграции накатывались на `smip_fresh` (см. `release-v1-plan.md`). Без override сервисы пойдут в старую базу с несовместимым `alembic_version`. |
| `ENV` в `client/.env` | `development1` | Похоже на опечатку. От `ENV` зависят флаг `Secure` на refresh-cookie и выключение Swagger; `development1` не равен ни одному ожидаемому значению. |
| `client/.env` vs `.env.example` | в `.env` нет ~30 ключей из примера | Все проверенные (`CORS_ALLOW_ORIGINS`, `FRONTEND_BASE_URL`, `INVITE_TOKEN_ENCRYPTION_KEY`, `RATE_LIMIT_*`, `OUTBOX_*`) имеют дефолты в `app/config/settings.py` → старт не ломают. Но `CORS_ALLOW_ORIGINS` по умолчанию `http://localhost:3000`, а фронт на `5173`: пока запросы идут через прокси Vite, это не мешает. |
| Секреты в открытом виде | `parser/local-broker.env` и `client/.env` содержат пароли RabbitMQ и ClickHouse текстом | Файлы в `.gitignore`, но в логи/скриншоты попадать не должны. `docker-compose config` печатает их в открытом виде — не выкладывайте его вывод. |

---

## 1. Что это за система

Три отдельных сервиса. Ни один не живёт в одном репозитории с другим.

| # | Сервис | Что делает | Где код |
|---|---|---|---|
| 1 | **web (SPA)** | Кабинет на React 18 + TypeScript + Vite. Только UI, своей БД нет. | `/Users/step/Downloads/smip/web` |
| 2 | **clients-layer** | Публичный API `/api-v2` для SPA: авторизация, креаторы, аккаунты, контент, аналитика, квота, расписание. Владеет Postgres (пользователи/креаторы) и читает ClickHouse (аналитика). Ставит задачи парсеру через RabbitMQ и слушает его события. | Исходников локально нет — сервис запускается контейнерами (см. §5) |
| 3 | **parsersocialmedia** (парсер) | FastAPI + Celery. Ходит в API соцсетей (VK, TikTok, YouTube, Instagram, Threads, Likee), в Google Sheets и в Wildberries-выгрузки; складывает ролики и метрики в ClickHouse. Отдельный собственный API с префиксом `PATH_PREFIX` (по умолчанию `/api`). | `/Users/step/PycharmProjects/parsersocialmedia-develop` |

Ключевое архитектурное правило (из `docs/superpowers/specs/2026-07-22-content-product-analytics-design.md`):
**сайт ходит только в clients-layer**. Напрямую в парсер сайт не ходит никогда —
иначе появляется второй контур авторизации и CORS.

### Схема

```
                       браузер
                          │
                          │  http://localhost:5173
                          ▼
        ┌──────────────────────────────────────────┐
        │  web — Vite dev server (React 18 SPA)    │
        │  vite.config.ts: proxy /api-v2 → :8000   │
        └───────────────────┬──────────────────────┘
                            │  fetch('/api-v2/...')
                            │  Authorization: Bearer <JWT, TTL 15 мин>
                            │  Cookie: refresh_token (httpOnly, ротируется)
                            ▼
        ┌──────────────────────────────────────────┐
        │  clients-layer  (Docker, :8000, /api-v2) │
        │   • clients_layer_app          — REST    │
        │   • clients_layer_parser_events_worker   │
        │   • clients_layer_migrate*     — Exited(0)│
        └───┬───────────────┬──────────────────┬───┘
            │               │                  │
      Postgres        ClickHouse           RabbitMQ
   (users, creators,  (parsed_content,   ┌───────────────────────────┐
    accounts, quota   витрины дашборда)  │ publish: parser.parse_    │
    в user_api_tokens)                   │          requests         │
                                         │ consume: clients_layer.   │
                                         │          parser_events    │
                                         └──────────┬────────────────┘
                                                    │
                                                    ▼
        ┌──────────────────────────────────────────────────────────┐
        │  parsersocialmedia (FastAPI :APP_PORT + Celery + beat)   │
        │   consume: parser.parse_requests → парсинг соцсетей       │
        │   publish: parser.events → clients-layer                  │
        │   пишет в ClickHouse: parsed_content, product_articles,   │
        │   wb_*; читает Google Sheets                              │
        └──────────────────────────────────────────────────────────┘
```

> ⚠️ На 2026-07-12 контур **разорван**: очередь `parser.parse_requests` никем не
> читается, отдельного контейнера парсера в стеке нет. Подробности и лечение — §7,
> проблема (б).

> Примечание по брокерам: **сам парсер в его текущем коде RabbitMQ не использует** —
> в `pyproject.toml` и `app/celery_app.py` брокер Celery это **Redis**
> (`settings.redis.redis_url`), очередей AMQP в коде парсера нет. RabbitMQ-контур
> (`parser.parse_requests` / `parser.events`) описан со стороны clients-layer в
> `docs/api/backend-parser-fix-handoff.md`. То есть консьюмера этих очередей в
> `parsersocialmedia-develop` пока не существует — это и есть суть Фикса 1.

---

## 2. Быстрый старт (с нуля, локально)

Предпосылки: Node 18+, npm, Docker + Docker Compose, Python 3.12+, Poetry.

```bash
# ── 0. Фронтенд: только он нужен, чтобы увидеть UI ──────────────────────────
cd /Users/step/Downloads/smip/web
npm install
npm run dev                      # → http://localhost:5173
# Без бэкенда экраны отрисуются, но все запросы /api-v2 упадут (502 от прокси).
```

```bash
# ── 1. clients-layer: поднять его стек (исходники вне этого репо) ───────────
# Ожидаемые контейнеры после старта:
#   clients_layer_app, clients_layer_parser_events_worker,
#   clients_layer_outbox_worker, clients_layer_scheduler_worker,
#   clients_layer_migrate* (Exited 0 — норма), postgres,
#   clickhouse-server, rabbitmq, parser-rabbitmq
docker ps --format '{{.Names}}\t{{.Status}}\t{{.Ports}}'
curl -s http://localhost:8000/api-v2/openapi.json | head -c 200   # проверка живости
```

Как это реально поднималось 2026-09-11 (исходники: `/Users/step/Documents/client`).
Три грабли, без которых `docker compose -f docker-compose.local.yml up -d` не стартует:

1. **Хосты.** В `.env` клиента `DATABASE_HOST`, `CLICKHOUSE_HOST`, `RABBITMQ_HOST` = `localhost`
   (под запуск процессов на хосте). Внутри compose-сети нужны имена сервисов. Держим
   override-файл вне репо и передаём переменные ещё и в окружение (compose интерполирует
   `${CLICKHOUSE_HOST}` в `command:` до чтения `environment:`):

   ```yaml
   # docker-compose.override.local.yml
   x-hosts: &hosts
     DATABASE_HOST: postgres
     CLICKHOUSE_HOST: clickhouse
     RABBITMQ_HOST: rabbitmq
     DATABASE_NAME: smip_fresh      # см. п. 3
     CLICKHOUSE_DB: smip_fresh
   services:
     migrate:               { environment: *hosts }
     migrate-clickhouse:    { environment: *hosts }
     application:           { environment: *hosts }
     parser-events-worker:  { environment: *hosts }
     outbox-worker:         { environment: *hosts }
     scheduler-worker:      { environment: *hosts }   # F4.3 — иначе не видит базу
   ```

   Сервис в списке должен быть КАЖДЫЙ: пропущенный сервис поднимется с хостами из
   `.env` (то есть с `localhost`) и будет падать на подключении к Postgres. Ровно так
   и вышло 2026-09-12 с новым `scheduler-worker`.

   ```bash
   cd /Users/step/Documents/client
   export CLICKHOUSE_HOST=clickhouse DATABASE_HOST=postgres RABBITMQ_HOST=rabbitmq \
          DATABASE_NAME=smip_fresh CLICKHOUSE_DB=smip_fresh
   docker compose -f docker-compose.local.yml -f /path/to/docker-compose.override.local.yml up -d --force-recreate
   ```

2. **Образы.** Старые образы `client-application` / `client-migrate` (двухмесячные) не содержали
   `authlib` → `ImportError: No JWT backend found`. Лечится `docker compose … build` перед `up`.

3. **Базы.** Локальные тома `client_pgdata` / `clickhouse-data` накатаны прежней версией
   init-миграции (`alembic_version` есть, таблицы `outbox_events` нет; ClickHouse —
   «Migrations md5 is not equal»). Тома не трогали: создали пустую БД
   `docker exec postgres psql -U $POSTGRES_USER -d postgres -c 'CREATE DATABASE smip_fresh'`
   и направили сервисы на неё через `DATABASE_NAME` / `CLICKHOUSE_DB`. ClickHouse создаёт базу сам.

После этого `/api-v2/docs` отвечает 200 через ~6 с. Регистрация не принимает домены вида
`*.local` (pydantic `email-validator`) — для тестов брать обычный домен.

```bash
# ── 2. Парсер: локальный стек ───────────────────────────────────────────────
# Настоящий парсер — здесь. Каталоги PycharmProjects/parsersocialmedia* — это СТАРЫЙ
# продукт на Google-таблицах: источник бизнес-логики, только для чтения.
cd /Users/step/Documents/parser/parser
poetry install                                  # зависимости (Python >=3.12,<3.15)
cp <откуда-то> .env                             # см. §4.3 — обязательные переменные
docker compose -f docker-compose.local.yml up -d --build
# поднимет: postgres, migrate, migrate-clickhouse, application, redis,
#           celery, celery-beat, clickhouse
docker logs -f parser_app
```

### Прод-контур: что отличается от локального

- Образы клиентского слоя и парсера запускаются не от root (uid 10001). Если монтируете
  в контейнер каталог с хоста, он должен быть доступен этому пользователю на запись,
  иначе процесс не сможет писать туда, куда писал раньше.
- В `docker-compose.prod.yml` порты Postgres и ClickHouse наружу не публикуются.
  Доступ — по имени сервиса внутри сети compose; для разовых работ `docker exec`
  или SSH-туннель, а не открытый порт.

```bash
# ── 3. Миграции (внутри compose выполняются сами, вручную — так) ────────────
# Postgres (clients-layer и parser — путь одинаковый, проверено 2026-09-18):
alembic -c app/db/postgres/alembic.ini upgrade head
# ClickHouse:
clickhouse-migrations \
  --db-host "$CLICKHOUSE_HOST" --db-port "$CLICKHOUSE_TCP_PORT" \
  --db-user "$CLICKHOUSE_USER" --db-password "$CLICKHOUSE_PASSWORD" \
  --db-name "$CLICKHOUSE_DB" \
  --migrations-dir app/db/clickhouse/migrations
```

```bash
# ── 4. Проверка сквозного цикла ─────────────────────────────────────────────
# 4.1 выдать кредиты тест-воркспейсу (иначе 402, см. §7а)
# 4.2 зарегистрироваться в UI → /signup
# 4.3 /app/creators/add → вставить ссылку на профиль → ожидаем 202
# 4.4 очередь parser.parse_requests должна уйти в 0
# 4.5 GET /api-v2/creators/{id}/content → total > 0
```

### Запуск парсера без Docker (для отладки)

```bash
cd /Users/step/PycharmProjects/parsersocialmedia-develop
poetry install
poetry run python -m app.__main__        # uvicorn с reload=True, host/port из .env
poetry run celery -A app.celery_app worker --pool=solo --loglevel=debug
poetry run celery -A app.celery_app beat --loglevel=info
```

`app/__main__.py` при импорте создаёт `Config()` из `app/config/settings.py`,
который инстанцирует **все** секции сразу. Отсутствие любой переменной без
`default` → приложение не импортируется (см. §7г).

---

## 3. Порты и адреса

| Что | Адрес | Откуда факт |
|---|---|---|
| SPA (dev) | `http://localhost:5173` | `vite.config.ts` → `server.port: 5173` |
| SPA → API (dev-прокси) | `/api-v2` → `http://localhost:8000` | `vite.config.ts` → `server.proxy['/api-v2']`, `changeOrigin: true` |
| clients-layer API | `http://localhost:8000/api-v2` | цель прокси + `API_BASE` в `src/api/client.ts` |
| Контракт clients-layer (по OpenAPI) | prod `https://api.smip.ru/v1`, dev `http://localhost:8000/v1` | `docs/api/openapi.yaml` → `servers` (расходится с фактическим `/api-v2` — фронт использует `/api-v2`) |
| Парсер API | `http://localhost:${APP_PORT}${PATH_PREFIX}` (дефолт `:8000/api`) | `app/config/settings.py` → `ApplicationConfig` |
| Парсер Swagger / ReDoc / схема | `${PATH_PREFIX}/docs`, `${PATH_PREFIX}/redoc`, `${PATH_PREFIX}/openapi.json` | `app/__main__.py` → `create_app()` |
| Парсер health | `GET ${PATH_PREFIX}/health` | `app/api/health/routes.py` |
| Postgres (парсер) | `localhost:${DATABASE_PORT}` (дефолт 5432) | `docker-compose*.yml` |
| Redis (парсер, брокер Celery) | `localhost:${REDIS_PORT}` (дефолт 6379) | `docker-compose.local.yml`, `RedisConfig` |
| ClickHouse HTTP | `localhost:${CLICKHOUSE_HTTP_PORT}` (compose дефолт 8123; **settings дефолт 8124**) | `docker-compose.local.yml` vs `ClickHouseConfig.port` |
| ClickHouse native TCP | `localhost:${CLICKHOUSE_TCP_PORT}` (дефолт 9000) | `docker-compose.local.yml` |
| ClickHouse interserver | `9009` (захардкожен) | `docker-compose.local.yml` |
| RabbitMQ (clients-layer) | контейнер `rabbitmq` — `5673→5672`; контейнер `parser-rabbitmq` — `5672→5672` | `docs/api/backend-parser-fix-handoff.md` |
| Playwright e2e baseURL | `http://localhost:5173` | `playwright.config.ts` |

⚠️ **Конфликт портов**: парсер по умолчанию тоже слушает `APP_PORT=8000`, а
clients-layer занят на `:8000`. Локально поднимать их одновременно — только разведя
`APP_PORT` парсера (например `8001`).

⚠️ **Расхождение портов ClickHouse**: `ClickHouseConfig.port` читает
`CLICKHOUSE_HTTP_PORT` с дефолтом **8124**, а compose пробрасывает `8123`. В `.env`
задавайте `CLICKHOUSE_HTTP_PORT` явно.

---

## 4. Переменные окружения

### 4.1 Фронтенд (`web`)

| Переменная | Обязательна | Значение по умолчанию | Назначение |
|---|---|---|---|
| `VITE_API_BASE` | нет | `/api-v2` | База URL API. `src/api/client.ts:51` — `import.meta.env.VITE_API_BASE ?? '/api-v2'`. Оставляйте пустой в dev, чтобы работал прокси Vite; задавайте абсолютный URL только если API на другом хосте. |
| `CI` | нет | — | Читается `playwright.config.ts`: включает `forbidOnly` и 1 retry. |

Других `import.meta.env.*` в коде нет. Файла `.env` во фронтенде нет и он не нужен.

Access-token, пользователь и роль хранятся только в памяти вкладки
(`src/lib/session.ts`, ADR-020). После reload `AuthProvider` восстанавливает
сессию через HttpOnly refresh-cookie и заново получает профиль через `/me`;
`localStorage` и `sessionStorage` не являются источником auth-состояния.

### 4.2 clients-layer

Источник истины — `/Users/step/Documents/client/app/config/settings.py` и
`/Users/step/Documents/client/.env.example` (проверено 2026-09-18; раньше здесь
было написано, что исходников локально нет — это устарело). Расхождения фактического
`.env` с примером разобраны в §0.5.

Из `docs/api/backend-parser-fix-handoff.md`:

| Переменная | Назначение | Факт |
|---|---|---|
| `RABBITMQ_HOST` | хост брокера для `clients_layer_app` и `..._parser_events_worker` | сейчас у обоих `rabbitmq` |
| `RABBITMQ_PORT` | порт брокера | `5672` |

Плюс подразумеваются подключения к Postgres и ClickHouse (см. `openapi.yaml`,
раздел «Базы данных»). Уточнять по compose-файлу самого clients-layer.

### 4.3 Парсер (`parsersocialmedia-develop`)

Источник истины — `app/config/settings.py` (pydantic-settings, читает `.env` в корне,
`extra="ignore"`, `env_ignore_empty=True`). «Обязательна» = у поля **нет** `default`,
поэтому её отсутствие роняет импорт приложения.

| Переменная | Обяз. | Дефолт | Назначение |
|---|---|---|---|
| `ENV` | нет | `tests` | Имя окружения (`BaseConfig.environment`). |
| `APP_SERVICE_NAME` | нет | `app` | Имя сервиса (логи). |
| `APP_HOST` | нет | `0.0.0.0` | Хост uvicorn. |
| `APP_PORT` | нет | `8000` | Порт uvicorn; в compose ещё и проброс порта. |
| `PATH_PREFIX` | нет | `/api` | Префикс всех роутов + `/docs`, `/redoc`, `/openapi.json`. |
| `DATABASE_USERNAME` | нет | `test_user` | Postgres user; в compose передаётся в `POSTGRES_USER`. |
| `DATABASE_PASSWORD` | нет | `test_password` | Postgres password. |
| `DATABASE_NAME` | нет | `test_db` | Имя БД. |
| `DATABASE_HOST` | нет | `localhost` | Хост Postgres (в Docker — `postgres`). |
| `DATABASE_PORT` | нет | `5432` | Порт Postgres. |
| `DATABASE_SSL_CERT` | нет | `""` | Путь к SSL-сертификату (managed-БД). |
| `API_ADMIN_KEY` | **да** | — | Значение заголовка `X-Admin-Key`; защищает `POST {prefix}/register` (`app/api/dependencies.py: verify_admin_key`). |
| `API_SECRET_KEY` | **да** | — | Секрет подписи JWT (`JwtAccessBearer(secret_key=...)`). |
| `VK_API_KEY` | **да** | — | Ключ парсинга VK. |
| `TIKTOK_API_KEY` | **да** | — | Ключ парсинга TikTok. |
| `INSTAGRAM_API_KEY` | **да** | — | Ключ парсинга Instagram. |
| `YOUTUBE_API_KEYS` | **да** | — | Список ключей YouTube через запятую; пустой список → `ValueError("YOUTUBE_API_KEYS is empty")`. Ротация ключей — `rotate_key()`. |
| `THREADS_API_KEY` | нет | `""` | Ключ Threads. Пустой допустим (CI), но вызовы упадут на запросе. |
| `THREADS_USERNAME` | нет | `""` | Логин Threads (браузерный фолбэк). |
| `THREADS_PASSWORD` | нет | `""` | Пароль Threads. |
| `GOOGLE_CREDENTIALS` | **да** | — | JSON сервис-аккаунта Google для gspread/aiogoogle. |
| `GOOGLE_SHEETS_FOLDER_ID` | нет | `15MYmspvvl9ISJobWmzYWRTIDeSP1z2KA` | Папка Google Drive с рабочими листами. |
| `PROXIES` | нет | `""` | Список прокси через запятую: `https://user:pass@host:port,...`. |
| `REDIS_HOST` | нет | `localhost` | Хост Redis (брокер и backend Celery). |
| `REDIS_PORT` | нет | `6379` | Порт Redis. |
| `REDIS_PASSWORD` | нет | `""` | Пароль Redis (в compose уходит в `--requirepass`). |
| `REDIS_DB` | нет | `0` | Номер БД Redis. |
| `CLICKHOUSE_HOST` | нет | `localhost` | Хост ClickHouse. |
| `CLICKHOUSE_HTTP_PORT` | нет | `8124` | HTTP-порт, который реально использует `ClickHousePool`. |
| `CLICKHOUSE_TCP_PORT` | нет (для compose — да) | `9000` в compose | Native-порт; используется только в compose и в команде `clickhouse-migrations`. |
| `CLICKHOUSE_USER` | нет | `default` | Пользователь ClickHouse. |
| `CLICKHOUSE_PASSWORD` | нет | `""` | Пароль ClickHouse. |
| `CLICKHOUSE_DB` | нет | `default` | Имя базы ClickHouse. |
| `YC_AUTHORIZED_KEY` | **да** | — | Авторизованный ключ Yandex Cloud для отправки логов. |
| `YC_LOG_GROUP_ID` | **да** | — | ID лог-группы Yandex Cloud. |
| `CONTAINER_IMAGE` | только для `docker-compose.yml` | — | Образ сервиса `application` (в CI = `$CI_REGISTRY_IMAGE:$CI_COMMIT_SHA`). |
| `PROD_IMAGE` | только для `docker-compose.prod.yml` | — | Прод-образ для `application`, `celery`, `celery-beat`. |
| `TEST` | ставит pytest | `true` | Задаётся автоматически (`[tool.pytest.ini_options].env`). |

Минимальный рабочий `.env` = все «да» + `DATABASE_*` + `CLICKHOUSE_*` + `REDIS_*` +
`APP_PORT`/`PATH_PREFIX`. Точный набор ключей, которыми пользуется CI, — в
`.gitlab-ci.yml` (`before_script` собирает `.env` из GitLab-переменных).

---

## 5. Сервисы Docker Compose (парсер)

Три файла, разные назначения.

| Файл | Сервисы | Когда использовать |
|---|---|---|
| `docker-compose.yml` | `postgres`, `migrate`, `application` | Минимальный стек. `application` берёт **готовый** образ `$CONTAINER_IMAGE` — сам ничего не собирает. Ни Redis, ни Celery, ни ClickHouse здесь нет. |
| `docker-compose.local.yml` | `postgres`, `migrate`, `migrate-clickhouse`, `application`, `redis`, `celery`, `celery-beat`, `clickhouse` | **Локальная разработка.** Всё собирается из `docker/Dockerfile`, код монтируется `.:/app`. |
| `docker-compose.prod.yml` | то же + `clickhouse`, `migrate-clickhouse`, образ `${PROD_IMAGE}` | Деплой из `.gitlab-ci.yml`, стадия `deploy` (только ветка `main`). |

Что важно про порядок:

- `migrate` ждёт `postgres` healthy (`pg_isready`) и выполняет
  `alembic -c app/db/alembic.ini upgrade head`, затем `restart: "no"`.
- `application` стартует только после `migrate: service_completed_successfully`.
- `migrate-clickhouse` ждёт `clickhouse` healthy и гоняет `clickhouse-migrations`
  по `app/db/clickhouse/migrations`.
- `celery` / `celery-beat` ждут `redis` healthy.
- Образы: `postgres:16-alpine`, `redis:7-alpine`, `clickhouse/clickhouse-server:26.2-alpine`.

Команды сервисов (дословно):

```
application  : python -m app.__main__
celery       : celery -A app.celery_app worker --pool=solo --loglevel=debug
celery-beat  : celery -A app.celery_app beat --loglevel=info
migrate      : alembic -c app/db/alembic.ini upgrade head
```

Расписание beat (`app/celery_app.py`, TZ `Europe/Moscow`, `enable_utc=True`):

| Задача | Cron |
|---|---|
| `tasks.dispatch_scheduled_parsing` | каждую минуту |
| `tasks.cleanup_clickhouse_replacingmergetree_tables` | ежедневно в 01:00 |

Лимиты задач: `task_time_limit=3600`, `task_soft_time_limit=3300`,
`worker_prefetch_multiplier=1`.

---

## 6. Сборка, тесты, CI

### Фронтенд

| Команда | Что делает |
|---|---|
| `npm run dev` | Vite dev-сервер на 5173 с прокси `/api-v2`. |
| `npm run build` | `tsc --noEmit && vite build` → `dist/`. Сборка падает на любой ошибке типов. |
| `npm run preview` | Предпросмотр прод-сборки. **Прокси `/api-v2` в preview не работает** — он объявлен только в `server`, для preview нужен `VITE_API_BASE=http://localhost:8000/api-v2` при сборке. |
| `npm run typecheck` | Только `tsc --noEmit`. |
| `npm run test:e2e` | Playwright (`e2e/clickthrough.spec.ts`, `live.spec.ts`, `smoke.spec.ts`), проект `chromium`, viewport 1440×900. `webServer` сам поднимет `npm run dev` и переиспользует уже запущенный. |
| `npm run test:e2e:offline` | Hermetic Playwright: все `/api-v2/**` перехвачены, живой backend/provider не используется. Это обязательный PR-гейт. |
| `npm run test:e2e:full-stack` | Opt-in Playwright против уже поднятого согласованного web + client + parser; API не перехватывается. Требует `FULL_STACK_ENABLED=1` и отдельные staging credentials. |
| `npm run test:e2e:ui` | То же в UI-режиме. |

`tsconfig.json`: `strict: true`, `noUnusedLocals: false`, `noUnusedParameters: false`,
`noFallthroughCasesInSwitch: true`, алиас `@/* → src/*` (продублирован в
`vite.config.ts` через `resolve.alias`).

Зависимости — три рантайм-пакета: `react`, `react-dom`, `react-router-dom`.
UI-библиотек нет принципиально; новые npm-зависимости в проект не добавляются.

### Opt-in full-stack Playwright

Основной CI остаётся hermetic. Сквозной прогон включается только вручную и должен
работать на изолированных данных: он создаёт креатора и запускает настоящий parser job,
поэтому может расходовать provider quota. `playwright.full-stack.config.ts` намеренно не
подключает `page.route` и не содержит credentials.

Для уже поднятого стенда:

```bash
FULL_STACK_ENABLED=1 \
FULL_STACK_BASE_URL=https://smip-e2e.example.test \
FULL_STACK_OWNER_EMAIL="$STAGING_OWNER_EMAIL" \
FULL_STACK_OWNER_PASSWORD="$STAGING_OWNER_PASSWORD" \
FULL_STACK_CREATOR_PROFILE_URL="$STAGING_PROFILE_URL" \
npm run test:e2e:full-stack
```

Для image-based orchestration используйте `scripts/run-full-stack-e2e.sh`. Обязательны
`WEB_IMAGE`, `CLIENT_IMAGE`, `PARSER_IMAGE`, `CLIENT_ENV_FILE`, `PARSER_ENV_FILE` и
переменные Playwright выше. Env-файлы должны поступать из secret store и не коммититься.
Образы client/parser обязаны включать нужные миграции, workers и доступ к изолированным
Postgres/ClickHouse/RabbitMQ; `docker-compose.full-stack.yml` является переносимым hook,
а не хранилищем инфраструктурных паролей.

Перед запуском `scripts/validate-full-stack-env.mjs` проверяет оба env-файла без вывода
их значений. `ENV`, имена PostgreSQL/ClickHouse и RabbitMQ vhost должны явно указывать
на изолированный test/e2e-контур; `prod`, `production`, `default` и общий vhost `/`
отклоняются. Parser допускается только в `EXTERNAL_API_MODE=fixture` без provider
credentials либо в `canary` с явным `EXTERNAL_API_CANARY_DAILY_LIMIT=1..10` — это
пер-провайдерный лимит на московские сутки. Unrestricted production mode запрещён.
`FULL_STACK_BASE_URL` также fail-closed: только HTTP(S) origin без credentials/path,
на loopback либо hostname с явной меткой `e2e`/`test`/`fixture`/`canary`/`ci`.

GitHub workflow `Full-stack E2E (opt-in)` запускается только через `workflow_dispatch` в
защищённом environment `full-stack-e2e`. Имена образов берутся из protected variables
`FULL_STACK_WEB_IMAGE`, `FULL_STACK_CLIENT_IMAGE`, `FULL_STACK_PARSER_IMAGE` и URL из
`FULL_STACK_BASE_URL`; каждый
образ обязан быть immutable digest из namespace `FULL_STACK_IMAGE_PREFIX`. Workflow ожидает secrets `FULL_STACK_OWNER_EMAIL`,
`FULL_STACK_OWNER_PASSWORD`, `FULL_STACK_CREATOR_PROFILE_URL`,
`FULL_STACK_CLIENT_ENV_B64`, `FULL_STACK_PARSER_ENV_B64` и, для private registry,
`CONTAINER_REGISTRY_*`.

Authenticated full-stack run отключает trace, video и screenshots. Storage state,
распакованные env-файлы и временный Docker config удаляются до любых artifact actions;
при падении публикуется только summary с run id, commit SHA и итоговым статусом.

Локально в рамках Phase 10 этот сквозной тест не запускался: coordinated stack и
provider credentials не предоставлены. Его PASS должен быть зафиксирован отдельным
staging run, а не имитироваться offline-перехватами.

### Парсер

```bash
poetry run pytest                      # весь набор
poetry run pytest tests/test_handlers  # ровно это гоняет CI
poetry run ruff check .                # линт (line-length 120, select E,F,W,I)
```

Из `pyproject.toml`, `[tool.pytest.ini_options]`:

- `testpaths = ["tests"]`, `python_files = "test_*.py"`, классы `*Test`/`Test*`
- `asyncio_mode = "auto"` — async-тесты без декораторов
- `addopts = "--cov=app --cov-report html:pytest-cov-report --cov-fail-under=1"` —
  HTML-отчёт покрытия падает в `pytest-cov-report/`, порог покрытия символический (1%)
- `env = ["TEST=true"]`

`tests/conftest.py` поднимает **`PostgresContainer("postgres:16-alpine")` через
testcontainers** и прогоняет alembic на нём → **для тестов нужен работающий Docker**.

### CI (`.gitlab-ci.yml`)

Стадии `build → test → deploy`:

1. `before_script` собирает `.env` из GitLab-переменных (полный список ключей там же).
2. `build`: `docker build -f docker/Dockerfile -t $CONTAINER_IMAGE .` (push закомментирован).
3. `lint`: `docker run --rm $CONTAINER_IMAGE ruff check .`
4. `tests`: `docker run --rm $CONTAINER_IMAGE pytest tests/test_handlers`
5. `deploy` (только `main`): пересобирает образ как `${CI_REGISTRY_IMAGE}:prod`,
   `sed`-ом подменяет прод-значения в `.env`, `docker compose -f docker-compose.prod.yml up -d`.

---

## 7. Частые проблемы

### (а) 402 «Not enough credits» при привязке аккаунта

**Симптом.** Креатор создаётся, а `POST /api-v2/creators/{id}/accounts` возвращает
`402 {"detail":"Not enough credits"}`. Фронт показывает ошибку тостом; все метрики
остаются нулями.

**Причина.** Квота живёт в таблице `user_api_tokens`
(`monthly_allowance` / `monthly_remaining` / `purchased_remaining`), дефолт — **0**.
Пользовательского эндпоинта пополнения нет, при регистрации воркспейса грант не
выдаётся.

**Лечение (ручной грант в БД).**

```sql
UPDATE user_api_tokens
SET monthly_allowance = 5000, monthly_remaining = 5000
WHERE user_id = '<owner user id>';
```

**Долгосрочно.** Нужен admin/billing-путь начисления или trial-грант при
регистрации воркспейса. Источник: `docs/api/backend-parser-fix-handoff.md`,
`docs/api/frontend-backend-gaps-2026-07-10.md` §0.

### (б) Парсер не читает `parser.parse_requests` — задачи висят вечно

**Симптом.** `POST /creators/{id}/accounts` → 202, `user_blogger` создан со
`parsing_status="parsing"`, но статус **никогда** не меняется; `content = 0`,
`/analytics/summary` = нули.

**Диагностика.**

```bash
docker exec rabbitmq rabbitmqctl list_queues name messages
docker exec parser-rabbitmq rabbitmqctl list_queues name messages
docker logs clients_layer_parser_events_worker --tail 100
```

Зафиксированная картина: в брокере `rabbitmq` очередь `parser.parse_requests`
содержит сообщения и **никем не читается**; в `parser-rabbitmq` она пуста;
отдельного контейнера самого парсера в стеке **нет**. И `clients_layer_app`, и
`clients_layer_parser_events_worker` смотрят в один брокер (`RABBITMQ_HOST=rabbitmq`,
`RABBITMQ_PORT=5672`).

**Лечение — свести продюсера и консьюмера в один брокер, вариант на выбор:**

- **(a)** запустить сервис-парсер (консьюмер `parser.parse_requests`, продюсер
  `parser.events`) и подписать его на тот брокер, куда пишет clients-layer (`rabbitmq`);
- **(b)** если парсер штатно живёт на `parser-rabbitmq` — переключить clients-layer:
  `RABBITMQ_HOST=parser-rabbitmq` **согласованно** для `app` и для worker;
- **(c)** оставить два брокера и настроить shovel/federation `rabbitmq ↔ parser-rabbitmq`
  для `parser.parse_requests` и `parser.events`.

**Смежный дефект — залипшее AMQP-соединение worker'а.** В логе
`clients_layer_parser_events_worker`:
`AMQPConnectionError: [Errno 111] Connect call failed ('172.20.0.4', 5672)` и
`Server connection amqp://guest@rabbitmq:5672 was stuck. No frames were received in 183 seconds.`
Лечится heartbeat'ом на соединении (`aio_pika.connect_robust(..., heartbeat=30)`) и
таймаутами, чтобы «залипшее» соединение падало быстрее; затем
`docker restart clients_layer_parser_events_worker`.

**Проверка после фикса.** Очередь `parser.parse_requests` → 0;
`GET /api-v2/creators/{id}` → `accounts[0].parsing_status == "done"` и заполненные
`stats`; `GET /api-v2/creators/{id}/content` → `total > 0`;
`GET /api-v2/analytics/summary` > 0.

### (в) Разлогинивает каждые 15 минут / 401 в середине работы

**Факт.** Access-token — JWT с **TTL 15 минут** (`openapi.yaml`, схема `AuthResponse`:
«JWT, TTL 15 мин»). Refresh-token в теле ответа не возвращается: он кладётся в
`httpOnly` cookie (`refresh_token=...; HttpOnly; Secure; SameSite=Lax; Path=/auth;
Max-Age=3196800`) и **ротируется при каждом** `POST /auth/refresh`: старая сессия
помечается `rotated_at`, создаётся новая с тем же `family_id`. Повторное
использование уже ротированного токена бэкенд обязан трактовать как кражу.

**Как это отрабатывает фронт** (`src/api/client.ts`, `authedFetch`): на `401` при
наличии токена делается **одна** тихая попытка `POST /api-v2/auth/refresh`
(`credentials: 'include'`); успех → запрос повторяется, провал → `clearSession()` и
редирект на `/login`.

**Что ломается на практике:**

- Cookie объявлена с `Path=/auth` — если реальный префикс `/api-v2/auth`, браузер
  просто не пошлёт её на `/api-v2/auth/refresh`, и каждые 15 минут будет вылет на `/login`.
- `Secure` на cookie: по `http://localhost` она не установится в части браузеров.
- Любой запрос обязан идти с `credentials: 'include'` — во фронте это уже так
  (и в `http()`, и в `tryRefresh()`).

Проверка: в DevTools → Application → Cookies должен быть `refresh_token` с
`Path`, покрывающим фактический путь refresh-эндпоинта.

### (г) Парсер не стартует: `ValidationError` при импорте

`app/config/settings.py` создаёт `Config()` на уровне модуля — все секции
инстанцируются при импорте `app.__main__` / `app.celery_app`. Отсутствие любой
переменной без дефолта (`API_ADMIN_KEY`, `API_SECRET_KEY`, `VK_API_KEY`,
`TIKTOK_API_KEY`, `INSTAGRAM_API_KEY`, `GOOGLE_CREDENTIALS`, `YOUTUBE_API_KEYS`,
`YC_AUTHORIZED_KEY`, `YC_LOG_GROUP_ID`) → падение ещё до старта uvicorn.
Отдельно: пустой `YOUTUBE_API_KEYS` даёт `ValueError: YOUTUBE_API_KEYS is empty`.

### (д) `docker compose up` не собирает парсер / не находит `.env`

- `docker-compose.yml` объявляет `application` как `image: $CONTAINER_IMAGE` — без
  собранного образа сервис не поднимется. Локально используйте
  `docker-compose.local.yml` (там `build:`).
- `docker/Dockerfile.migrate` делает `COPY ../.env ./` — файл `.env` **обязан**
  существовать в корне на момент сборки.
- В `parsersocialmedia-develop` `.env` — это **симлинк** на `../parsersocialmedia/.env`.
  Симлинк, указывающий за пределы build-контекста, Docker скопировать не может:
  положите рядом реальный файл, если сборка падает на этом шаге.

### (е) Порт 8000 занят

clients-layer и парсер по умолчанию оба хотят `:8000`. Разведите `APP_PORT` парсера
(и проброс в compose) либо не поднимайте их одновременно. Прокси Vite жёстко
указывает на `http://localhost:8000` — если clients-layer переехал, правьте
`vite.config.ts` или задавайте `VITE_API_BASE`.

### (ж) Цифры на дашбордах нулевые, хотя парсинг прошёл

Часть полей просто **отсутствует в DTO бэкенда** — это не баг фронта. Полный
перечень с рекомендациями: `docs/api/frontend-backend-gaps-2026-07-10.md`.
Кратко: `/analytics/summary` не отдаёт likes/comments/shares/followers и
пометрические ряды; `CreatorResponse` не содержит агрегатов (список креаторов и
все лидерборды показывают 0); `ParsedContent` не содержит `platform` и автора
(в таблицах платформа по умолчанию рисуется как `TT`); эндпоинта аналитики
кураторов нет вовсе. Правило проекта: **реальные данные или честный ноль**,
демо-числа не выдумываем.

---

## 8. Карта экранов сайта

Источник: `src/routes.tsx` (единый реестр, из него `App.tsx` строит `<Route>`, а
`/screens` рисует карту). Все маршруты `/app/*` и `/portal` обёрнуты в
`<RequireAuth>` (`src/App.tsx`). Экраны грузятся лениво (`React.lazy` + `Suspense`).

| Путь | Назначение | Файл (экспорт) | Откуда данные |
|---|---|---|---|
| `/design-kit` | Дизайн-кит: атомы, токены, состояния | `DesignKit.tsx` (`DesignKit`) | статика |
| `/` | Лендинг | `Landing.tsx` (`Landing`) | статика |
| `/login` | Вход | `Auth.tsx` (`AppLogin`) | `apiLogin` → `POST /auth/login` |
| `/signup` | Регистрация воркспейса | `Auth.tsx` (`AppSignup`) | `apiSignup` → `POST /auth/register` |
| `/verify-email` | Подтверждение email | `Auth.tsx` (`AppVerifyEmail`) | локальное состояние |
| `/onboarding` | Онбординг после регистрации | `Auth.tsx` (`AppOnboarding`) | `store` |
| `/creator-login` | Вход креатора | `Auth.tsx` (`AppCreatorLogin`) | `apiCreatorLoginByToken` → `POST /portal/token-login` |
| `/join` | Присоединение менеджера по инвайту | `Auth.tsx` (`AppManagerJoin`) | `apiManagerJoin` → `POST /team/join` |
| `/app/welcome` | Пустой кабинет, первые шаги | `Welcome.tsx` (`AppWelcome`) | `store.getCreators()` (гидрируется `SessionBootstrap`) |
| `/app/dashboard` | Главный дашборд | `Dashboard.tsx` (`AppDashboard`) | `useApi(getAnalyticsSummary)` → `/analytics/summary`; `useApi(getVideos)` → `/analytics/content`; `store` |
| `/app/creators` | Список креаторов | `Creators.tsx` (`AppCreators`) | `useApi(getCreators)` → `/creators`; `getCreator`, `reparseBlogger` → `POST /bloggers/{id}/reparse` |
| `/app/profile` и `/app/profile/:handle` | Карточка креатора | `Profile.tsx` (`AppProfile`) | `getCreator` → `/creators/{id}`; `getCreatorContent` → `/creators/{id}/content`; `getCreatorArticles` → `/creators/{id}/articles`; `getCreatorKeywords` → `/creators/{id}/keywords`; `getSchedule` → `/workspace/schedule` |
| `/app/videos` | Лента роликов | `Videos.tsx` (`AppVideos`) | `useApi(getVideos)` → `/analytics/content`; `useApi(getCreators)` |
| `/app/creators/add` | Добавление креатора (шаг 1) | `AddFlow.tsx` (`AppAddName`) | `store` (черновик) |
| `/app/creators/add/parsing` | Парсинг запущен | `AddFlow.tsx` (`AppAddParsing`) | `createCreatorFromDraft` → `POST /creators` + `POST /creators/{id}/accounts` на каждую ссылку |
| `/app/creators/access` | Выдача доступа креатору | `CreatorAccess.tsx` (`AppCreatorAccess`) | `store` (инвайт-ссылка) |
| `/app/sales` | Продажи WB (**скрыт**: `FEATURES.wb = false`) | `Sales.tsx` (`AppSales`) | `getProductRollups`, `getProductDaily` из `@/api/products` → `/analytics/products*` |
| `/app/products` | Справочник продуктов: бренд · артикулы · ролики · упоминания · заказы | `Products.tsx` (`AppProducts`) | `getProducts` → `/products`; `getProductRollups` → `/analytics/products` |
| `/app/products/:id` | Карточка продукта: воронка, «ролики vs заказы», топ креаторов | `ProductDetail.tsx` (`AppProductDetail`) | `getProduct`, `getProductDaily`, `getProductVideos` |
| `/app/analytics/products` | Витрина «Контент × Продукты» + блок покрытия | `ContentProducts.tsx` (`AppContentProducts`) | `getProductRollups`, `getContentCoverage` → `/analytics/content-coverage` |
| `/app/datalens` | Витрина DataLens | `DataLens.tsx` (`AppDataLens`) | `useApi(getAnalyticsSummary)`, `useApi(getCreators)` |
| `/app/datalens/states` | Состояния витрины | `DataLens.tsx` (`AppDataLensStates`) | те же |
| `/app/states` | Каталог состояний UI | `DataLens.tsx` (`AppStates`) | статика |
| `/app/analytics/creators` | Аналитика по креаторам | `CreatorAnalytics.tsx` (`AppCreatorAnalytics`) | `useApi(getCreators)` → `/creators` |
| `/app/analytics/curators` | Аналитика по кураторам | `CuratorAnalytics.tsx` (`AppCuratorAnalytics`) | `store.getCreators()` — **выделенного эндпоинта нет** (gaps §4) |
| `/portal` | Кабинет креатора | `Portal.tsx` (`CreatorPortal`) | `apiCreatorLoginByToken`, `getCreator`, `getCreatorContent`, `addCreatorAccount` |
| `/app/team` | Команда и инвайты | `Account.tsx` (`AppTeam`) | `useApi(getTeam)` → `/team/members`; `useApi(getInvites)` → `/team/invites`; `createInvite`, `revokeInvite` |
| `/app/billing` | Оплата и счета | `Account.tsx` (`AppBilling`) | `store.getBilling()`, `getQuota` → `/me/quota`; счета — мок `INVOICES` |
| `/app/settings` | Настройки воркспейса | `Account.tsx` (`AppSettings`) | `store`, `getSchedule`/`saveSchedule` → `/workspace/schedule` |
| `/app/billing/pay` | Выбор тарифа | `Pay.tsx` (`AppPaySelect`) | `store.getTiers()` — локальный прайс |
| `/app/billing/pay/checkout` | Оплата ЮKassa | `Pay.tsx` (`AppPayCheckout`) | `store` (черновик оплаты) |
| `/app/billing/pay/success` | Успешная оплата | `Pay.tsx` (`AppPaySuccess`) | `store` |
| `/app/billing/pay/error` | Ошибка оплаты | `Pay.tsx` (`AppPayError`) | `store` |
| `/app/billing/trial-ending` | Trial заканчивается | `Pay.tsx` (`AppTrialEnding`) | `store` |
| `/screens` | Карта всех экранов | `ScreensIndex.tsx` | `ROUTES` |
| `/app` | Редирект → `/app/dashboard` | — | — |
| `*` | 404 «Экран не найден» | `App.tsx` | — |

Фича-флаги — `src/lib/flags.ts`: `FEATURES.wb = false` (экран «Продажи WB» и
редактор подменных артикулов скрыты), `FEATURES.ai = false` (AI-разбор ролика).
Маршрут `/app/sales` физически отсутствует в роутере, пока `wb = false`.

Сайдбар (`src/components/Shell.tsx`, массив `NAV` + карта `NAV_ROUTES`) в секции
«Аналитика» содержит пункты `products` → `/app/products` и `product-analytics` →
`/app/analytics/products`. `Shell active="products"` подсвечивает и список, и
карточку продукта.

**Раздел «Продукты»** реализован по
`docs/superpowers/specs/2026-07-22-content-product-analytics-design.md` поверх модуля
`src/api/products.ts` (тот же `http()`, что и `client.ts`: Bearer, refresh, `ApiError`).
Правило контракта: каждый геттер возвращает **`null`**, если эндпоинта ещё нет на
бэкенде (404/501/405) → экран рисует баннер «витрина не подключена»; **`[]`** →
обычное пустое состояние. Нули и выдуманные числа не показываются никогда.
Требуемые эндпоинты clients-layer: `GET|POST /products`,
`GET|PATCH|DELETE /products/{id}`, `GET /analytics/products`,
`GET /analytics/products/daily`, `GET /analytics/products/{id}/videos`,
`GET /analytics/content-coverage`. Контракт для бэкендера —
`docs/api/product-analytics-contract.md`.

⚠️ **Известный незакрытый шаг:** маршрут `/app/products/:id` объявлен как
`PRODUCT_ELEMENT` в `src/routes.tsx`, но **не зарегистрирован в `src/App.tsx`** —
пока там нет строки
`<Route path="/app/products/:id" element={<RequireAuth>{PRODUCT_ELEMENT}</RequireAuth>} />`
(по образцу `PROFILE_ELEMENT`), переход в карточку продукта отдаёт 404, при этом
список `/app/products` работает.

---

## 9. Куда смотреть в коде

### web — `/Users/step/Downloads/smip/web`

```
index.html               точка входа, шрифты Geist/Geist Mono/Instrument Serif
vite.config.ts           порт 5173, alias @ → ./src, proxy /api-v2 → :8000
playwright.config.ts     e2e, baseURL 5173, webServer = npm run dev
src/
  main.tsx               BrowserRouter + импорт CSS
  App.tsx                роутер, провайдеры, RequireAuth, 404
  routes.tsx             РЕЕСТР ЭКРАНОВ — единственный источник истины по путям
  api/client.ts          ВЕСЬ бэкенд-сём: http(), ApiError, refresh, DTO→view-model
  api/products.ts        продукты и витрины: getProducts/getProductRollups/
                         getProductDaily/getProductVideos/getContentCoverage,
                         articleType() (префикс 'ww' → substitution); null = «нет эндпоинта»
  data/types.ts          доменные типы (Creator, SocialAccount, Video, Platform…)
  data/store.ts          реактивный in-memory store + parseLinks/detectPlatform
  data/mock.ts           оставшиеся фикстуры (WB_SALES, TIERS, INVOICES, TEAM, WORKERS)
  lib/useApi.ts          useApi(fn, deps) → { data, loading, error, reload }
  lib/session.ts         in-memory access token + подписка на очистку сессии
  lib/auth.tsx           refresh bootstrap, AuthProvider и route guards
  lib/bootstrap.tsx      после логина тянет quota/creators/schedule в store
  lib/format.ts          fmt / fmtFull / fmtR / plural
  lib/flags.ts           FEATURES.wb, FEATURES.ai
  components/Shell.tsx   каркас кабинета: сайдбар + Topstrip
  components/ui/         Ic, Av, Plat, Stat, Spark, AreaChart, DonutGauge, ParseStatus
  components/States.tsx  EmptyState / ErrorState / RowsSkeleton
  components/Filters.tsx DateRangePill, FilterDrop, PlatformPill, TagsPill
  screens/*.tsx          экраны (именованные экспорты, см. §8)
  styles/                dark.css, dark2.css, dark-cabinet.css, refine.css, base.css, accents.css
  screens/Products.tsx       список продуктов + модалка создания/редактирования
  screens/ProductDetail.tsx  карточка продукта (воронка, ролики vs заказы)
  screens/ContentProducts.tsx витрина «Контент × Продукты» + покрытие
docs/
  RUNBOOK.md                              этот файл
  api/openapi.yaml                        контракт clients-layer (SMIP API v1.1.0)
  api/product-analytics-contract.md       контракт эндпоинтов продуктов для бэкенда
  api/frontend-backend-gaps-2026-07-10.md чего не хватает в DTO
  api/backend-parser-fix-handoff.md       разбор поломанного контура парсинга
  superpowers/specs/                      дизайн-спеки по фичам
e2e/                     clickthrough.spec.ts, live.spec.ts, smoke.spec.ts
```

### clients-layer

Исходников на этой машине нет. Ориентиры: контейнеры `clients_layer_app`,
`clients_layer_parser_events_worker`, `clients_layer_migrate*`; контракт —
`web/docs/api/openapi.yaml`; фактические вызовы фронта — `web/src/api/client.ts`.

Эндпоинты, которые фронт реально дёргает: `/auth/{register,login,logout,refresh}`,
`/portal/token-login`, `/me/quota`, `/creators`, `/creators/{id}`,
`/creators/{id}/{accounts,content,keywords,articles}`, `/analytics/{content,summary}`,
`/workspace/{schedule,keywords}`, `/team/{members,invites,join}`,
`/bloggers/{id}/reparse`.

### parsersocialmedia — `/Users/step/PycharmProjects/parsersocialmedia-develop`

```
pyproject.toml            зависимости (poetry), pytest, ruff
docker-compose.yml        минимальный стек (готовый образ)
docker-compose.local.yml  ЛОКАЛЬНЫЙ полный стек (сборка + redis + celery + clickhouse)
docker-compose.prod.yml   прод-стек для .gitlab-ci.yml
docker/Dockerfile         образ приложения (python:3.12-slim + poetry)
docker/Dockerfile.migrate образ миграций (alembic + clickhouse-migrations)
.gitlab-ci.yml            build → lint(ruff) → tests(pytest tests/test_handlers) → deploy
app/
  __main__.py             create_app(): FastAPI, CORS allow_origins=["*"],
                          docs/redoc/openapi под PATH_PREFIX, lifespan → ClickHousePool
  celery_app.py           Celery(broker=redis), beat_schedule, пул ClickHouse на воркер
  config/settings.py      ВСЕ переменные окружения (pydantic-settings)
  config/constants.py     PlatformsEnum, ArticleSearchMode, раскладки Google-листов
  api/__init__.py         список роутеров
  api/dependencies.py     verify_admin_key (X-Admin-Key), auth_user (JWT), SessionDep, CHClientDep
  api/jwt.py              выпуск токенов: access 30 дней, refresh 37 дней
  api/background_tasks.py celery-задачи парсинга + колбэки
  api/health|auth|register|user|sheets|bloggers|videos|marketplace|gs_upload_ch|schedule
  db/alembic.ini          конфиг миграций Postgres (script_location = %(here)s/alembic)
  db/alembic/versions/    5 миграций (init … add_task_schedules_table)
  db/models/              Postgres-модели: user, platform, task_schedule
  db/clickhouse/client.py ClickHousePool (синглтон, очередь клиентов, acquire_timeout)
  db/clickhouse/migrations/ 001…015 (product_articles — 013, витрины дашборда — 015)
  db/clickhouse/crud/     parsed_content, product, product_ads_metrics, wb_*
  messengers/             интеграции: vk, tiktok, youtube, instagram, instagramGraph, threads, likee
  marketplaces/wb/        Wildberries
  googlSheets/            работа с Google Sheets
  logger/                 логирование в Yandex Cloud (yc_logger)
  services/               jwt, password (argon2), platforms, handle_extractor, date_service
tests/                    pytest, conftest поднимает PostgresContainer (нужен Docker)
docs/superpowers/         спека и план витрин «ролики × продукты»
```

Префиксы роутов парсера (все под `PATH_PREFIX`): `/health`, `/auth` (+`/refresh`),
`/register` (требует `X-Admin-Key`), `/user/update`, `/sheets` (+`/copy`),
`/bloggers/update`, `/videos/update`, `/schedule/videos/update`,
`/schedule/bloggers/update`, `/marketplace/wb` (+`/wb/upload`,
`/wb/detailed-metrics/upload`, `/wb/sales-funnel/upload`),
`/gs-upload-ch/{blogger-articles,bloggers-parsing-info,collaboration-with-bloggers}/upload`.

⚠️ Авторизация у парсера **своя и другая**: `fastapi-jwt` с секретом
`API_SECRET_KEY`, access-token живёт **30 дней**, refresh — 37 (`app/api/jwt.py`).
Это не тот JWT, который использует SPA (там 15 минут, выдаёт clients-layer).

### Витрины ClickHouse

`app/db/clickhouse/migrations/015_content_dashboard_views.sql` создаёт
`content_creator_hierarchy`, `content_dashboard`, `content_product_mentions`,
`content_creator_summary`. Справочник продуктов — таблица `product_articles`
(миграция `013`, `ReplacingMergeTree`, ключ `(user_name, product_name, article)`).

Правила подсчёта, которые обязаны соблюдать и SQL, и UI:

- **ролики** — `COUNT(DISTINCT link)`: один ролик = 1, даже если в нём 3 продукта;
- **упоминания** — `COUNT(*)` по mentions: ролик с N продуктами даёт +1 каждому;
- ключ агрегации — пара **(бренд, продукт)**; одинаковые названия у разных брендов
  не складываются;
- связь ролика с продуктом — по нормализованному артикулу (`lower(trim)`);
  подменный артикул начинается на `ww`;
- деление на ноль в конверсиях → `—`, никогда не `NaN%` / `Infinity`.

Спеки: `parsersocialmedia-develop/docs/superpowers/specs/2026-07-06-content-product-dashboard-design.md`
(источник правды по витринам) и `web/docs/superpowers/specs/2026-07-22-content-product-analytics-design.md`
(как это выглядит на сайте).

## 2.2 Парсер рядом с client (проверено 2026-09-11)

Сервис-парсер — `/Users/step/Documents/parser/parser`. Он читает команды из брокера `client` и
публикует туда события, поэтому `client` должен быть поднят первым (§2.1): сеть `client_default`
и контейнер `rabbitmq` должны существовать.

1. Отдельный пользователь брокера для парсера (один раз; пароль генерируется и не печатается):
   ```bash
   cd /Users/step/Documents/parser/parser
   PW=$(python3 -c 'import secrets;print(secrets.token_urlsafe(24))')
   printf 'RABBITMQ_USER=parser\nRABBITMQ_PASSWORD=%s\nRABBITMQ_PORT=5672\nRABBITMQ_VHOST=/\n' "$PW" > local-broker.env
   chmod 600 local-broker.env
   docker exec rabbitmq rabbitmqctl add_user parser "$PW"
   docker exec rabbitmq rabbitmqctl set_permissions -p / parser '.*' '.*' '.*'
   unset PW
   ```
   `local-broker.env` в `.gitignore`. Ключи площадок (`VK_API_KEY`, `TIKTOK_API_KEY`, …) — в `.env` парсера.
2. Поднять парсер (своя Postgres на хост-порту 5433, миграции, воркер):
   ```bash
   docker compose -f docker-compose.local.yml up -d --build
   docker logs --tail 5 parser_worker   # «RabbitMQ parse worker started …»
   ```
3. Проверка связки: очереди `parser.parse_requests` и `clients_layer.parser_events` должны иметь по
   одному консьюмеру:
   ```bash
   docker exec rabbitmq rabbitmqctl list_queues name consumers | grep -E 'parse_requests|parser_events'
   ```
4. Сквозной прогон (регистрирует тестового владельца, заводит креатора через инвайт, парсит аккаунт).
   Скрипт лежит во **фронтенд**-репозитории, а не в парсере (проверено 2026-09-18):
   ```bash
   cd /Users/step/Downloads/smip/web
   python3 scripts/e2e_parse.py "https://www.youtube.com/@MrBeast" 2026-09-01 600
   ```
   Ожидаемо: `status=finished`, `analytics/content … total= N>0`, `parsing_status: done`.
