# 07. Эксплуатация: запуск, тесты, выкатка, флаги

О чём: как поднять SMIP локально, какими командами проверять три репозитория, как
выкатывать parsing v2 и откатываться, какие переменные окружения меняют поведение.

Проверено: 25.09.2026 по коду web 40fddfa, client d392279, parser d7d865f.

Полный runbook с портами, частыми проблемами и картой экранов —
[`../development/setup.md`](../development/setup.md). Здесь — выжимка и ловушки, которых
там нет или которые там описаны неверно.

## 1. Как поднять локально

**Что.** Три процесса-группы: стек client (PostgreSQL, ClickHouse, RabbitMQ, API и три
воркера), воркер parser со своей PostgreSQL и Vite dev-сервер web.

**Порядок.** client первым: parser подключается к его сети и контейнеру `rabbitmq`
([`../development/setup.md`](../development/setup.md), раздел 0.2).

```bash
# 1. client: API + outbox/parser_events/scheduler + базы + брокер
cd <client>
docker-compose -f docker-compose.local.yml -f <web>/docs/development/docker-compose.override.local.yml up -d --build

# 2. parser: своя PostgreSQL, миграции, воркер
cd <parser>
docker-compose -f docker-compose.local.yml up -d --build

# 3. web
cd <web>
npm install && npm run dev        # http://localhost:5173
```

Override-файл нужен потому, что `client/.env` указывает хосты `localhost`, а внутри
контейнера это сам контейнер (setup.md, раздел 0.3).

**Как web попадает в API.** Vite проксирует `/api-v2` на `http://localhost:8000`
(`web:vite.config.ts:14-25`). В `npm run preview` прокси нет — нужна сборка с `VITE_API_BASE`
(`web:src/api/client.ts:52`).

### Ловушка: `AUTH_TRUSTED_ORIGINS` и порт 5173

**Что.** Вход проходит, но после перезагрузки страницы или через 15 минут сессия теряется,
`POST /api-v2/auth/refresh` отвечает 403.

**Почему.** client принимает `/auth/refresh` и `/auth/logout` только с `Origin` из
`AUTH_TRUSTED_ORIGINS` (защита от CSRF — подделки запроса с чужого сайта). Если переменная
пустая, берётся `CORS_ALLOW_ORIGINS` (`client:app/config/settings.py:65-68`), а по умолчанию
это `http://localhost:3000` (`client:app/config/settings.py:35`, `client:.env.example:10-13`).
Прокси Vite с `changeOrigin` меняет заголовок `Host`, но не `Origin` — браузер присылает
`http://localhost:5173`.

**Как исправить.** Добавить `http://localhost:5173` в `AUTH_TRUSTED_ORIGINS` (и в
`CORS_ALLOW_ORIGINS`, если web обращается к API не через прокси). setup.md, раздел 0.5,
утверждает, что из-за прокси это «не мешает», — для refresh это неверно
([09-discrepancies.md](09-discrepancies.md), B11). Подробно — [02-auth-and-roles.md](02-auth-and-roles.md), 2.7.

**Как проверить.** Войти, перезагрузить вкладку: пользователь остаётся в кабинете, в
DevTools `POST /api-v2/auth/refresh` → 200. Вживую эта ловушка не воспроизводилась, вывод
сделан по коду.

### Другие ловушки запуска

- **Приём запусков выключен по умолчанию.** Пока `PARSING_JOB_ADMISSIONS_ENABLED` не
  включён, `POST /parsing-jobs` отвечает 503, планировщик не создаёт задачи
  (`client:app/config/settings.py:226`). Для локального сквозного прогона его надо включить.
- **Сеть parser выключена по умолчанию.** `EXTERNAL_API_MODE=disabled`
  (`parser:app/config/settings.py:165-166`): любой запрос к площадке запрещён. Для живого сбора
  нужен `canary` (≤ 10 попыток на площадку в сутки) или `production` — это платные запросы,
  только с разрешения владельца.
- **Нет кредитов → 402.** Новый воркспейс без кредитов не запустит сбор (setup.md, раздел 7а).
- **Схема БД.** После обновления кода с миграциями сначала `alembic upgrade head`
  (client и parser) и миграции ClickHouse, потом рестарт воркеров.
- **`docker compose` vs `docker-compose`.** На машине разработчика работает только отдельный
  бинарь `docker-compose` (setup.md, раздел 0.1); в runbook client написано `docker compose`.

## 2. Команды тестов

### web

| Команда | Что проверяет |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | типы + прод-сборка Vite |
| `npm run test:coverage` | Vitest + покрытие; порог 80 % по statements/branches/functions/lines на перечне ключевых файлов (`web:vite.config.ts:26-52`) |
| `npm run test:e2e` | Playwright; сам поднимает `npm run dev` |
| `npm run test:e2e:offline` | Playwright с перехватом всех `/api-v2/**` — обязательный PR-гейт |
| `npm run test:e2e:full-stack` | opt-in против поднятых web + client + parser; требует `FULL_STACK_ENABLED=1` и отдельные staging-учётки, может тратить квоту провайдеров |

Скрипты — `web:package.json:10-22`.

### client

```bash
poetry run ruff check app tests
poetry run pytest                      # unit; порог покрытия 80 % (client:pyproject.toml:49), исходящие сокеты запрещены
poetry run pip-audit --strict
```

Integration на одноразовых PostgreSQL / ClickHouse / RabbitMQ из
`client:docker-compose.integration.yml` (порты на хосте 55432, 58123/59000, 55672):

```bash
docker compose --env-file .env.integration.example -f docker-compose.integration.yml up -d --wait
# up --wait возвращается раньше, чем порт проброшен на хост, — ждать явно
until nc -z 127.0.0.1 55432; do sleep 1; done
set -a; source .env.integration.example; set +a     # плюс сгенерировать пару JWT-ключей
poetry run alembic -c app/db/postgres/alembic.ini upgrade head
poetry run python -m app.db.clickhouse.run_migrations
RUN_INTEGRATION=1 poetry run pytest -q --no-cov tests/integration
docker compose --env-file .env.integration.example -f docker-compose.integration.yml down -v
```

Без `RUN_INTEGRATION=1` integration-тесты пропускаются (`client:tests/conftest.py:31-33`).
Без явного ожидания порта первый тест падает с ложным `ConnectionRefusedError`.

### parser

```bash
poetry run ruff check app tests
poetry run pip-audit --progress-spinner off
poetry run pytest -m 'not integration'          # unit, порог покрытия 80 % (parser:pyproject.toml:40)
```

Integration (lease, fencing, fingerprint, атомарная квота canary) — только на одноразовой
PostgreSQL, имя базы обязано оканчиваться на `_test`
(`parser:tests/integration/conftest.py:14-26`):

```bash
docker run -d --rm --name parser-it -p 55433:5432 -e POSTGRES_USER=... -e POSTGRES_PASSWORD=... -e POSTGRES_DB=parser_integration_test postgres:16-alpine
export DATABASE_HOST=localhost DATABASE_PORT=55433 DATABASE_NAME=parser_integration_test   # + DATABASE_USERNAME/PASSWORD
export PARSER_INTEGRATION_DATABASE_DSN='postgresql+asyncpg://<user>:<password>@localhost:55433/parser_integration_test'
export EXTERNAL_API_MODE=disabled
poetry run alembic -c app/db/postgres/alembic.ini upgrade head
poetry run pytest -q -m integration --no-cov
```

Порядок и смысл — `parser/docs/OPERATIONS.md`, раздел «Локальная проверка». Раздел 6
«Парсер» в setup.md (testcontainers, порог покрытия 1 %) устарел
([09-discrepancies.md](09-discrepancies.md), B26).

### Общие фикстуры контрактов

`parse_finished.v2.json` и `platform_target_hosts.v2.json` лежат в обоих репозиториях и должны
совпадать побайтно ([04-parsing-flow.md](04-parsing-flow.md), раздел 9).

## 3. Выкатка: stop-the-world

**Что.** Parsing v2 выкатывается только с полной остановкой приёма запусков.

**Зачем.** Старый потребитель списывал кредиты за каждую пачку, новый резервирует весь запуск
заранее (`job_reservation_v1`). Если в очереди окажутся задачи обеих схем, биллинг разойдётся.
Переключателем окружения это не лечится.

**Как** (источники — `client/docs/RELEASE_RUNBOOK.md` и
`client/docs/runbooks/parsing-v2-stop-the-world.md`):

1. `PARSING_JOB_ADMISSIONS_ENABLED=false`, закрыть приём HTTP-запусков, остановить `scheduler-worker`.
2. Дождаться пустых: активных задач, `outbox_events`, очереди событий parser, retry-очереди.
   Доказательства пустоты — в тикет изменения. Остановить старых потребителей.
3. Бэкап PostgreSQL и ClickHouse. Preflight `schema_versions` ClickHouse: версии 003/004 на старых
   установках могут иметь «столкнувшиеся» MD5; ремонт — только по runbook и только отдельным оператором.
4. `alembic upgrade head` (голова — `a91d6e4c2f83`) и цепочка ClickHouse `001`–`011`.
5. Сначала новые потребители client, затем parser (producer с nullable `views`).
6. Миграция `a91d6e4c2f83` **выключает все расписания конкретных аккаунтов**: owner/manager должны
   заново их одобрить.
7. Проверить, что у сверки нет устойчивого хвоста `mismatch`/`unavailable`.
8. Запустить планировщики, `PARSING_JOB_ADMISSIONS_ENABLED=true`, открыть HTTP-приём.
9. Smoke: `GET /api-v2/health`, `GET /api-v2/health/ready`; на стейджинге один платный сбор до
   `reconciliation_status=consistent` и ожидаемого изменения баланса; KPI-источник отдаёт
   `data_through` или честное `unavailable`.

**Риски.** Пока приём закрыт, пользователи не могут запускать сбор. Ремонт ClickHouse-журнала
миграций — операция с удалением строк `schema_versions`; неизвестные хэши не чинить.
`clickhouse-migrations 0.9.1` CLI не запускается на Python 3.14 — раннер переведён на
библиотечный API, в штатном контейнере стейджинга не проверен.

**Как проверить.** Health-пробы выше, пустые DLQ/retry, метрики сверки и квот допуска.

## 4. Откат

1. `PARSING_JOB_ADMISSIONS_ENABLED=false`, остановить планировщики, дождаться, пока не останется
   ни одной задачи `job_reservation_v1`, outbox-события, события parser и retry-сообщения.
   Старого потребителя до этого не запускать.
2. Остановить `parser-events-worker`.
3. Вернуть предыдущий образ приложения.
4. Добавленные колонки ClickHouse (идентичность, nullable `views`) и данные **не удалять**;
   разрушающие обратные миграции не запускать (downgrade PostgreSQL намеренно защищён).
5. Запустить приложение, затем воркер, проверить retry и DLQ RabbitMQ, только потом открыть приём.

## 5. Флаги и переменные окружения

Только имена; значения — в `.env.example` соответствующего репозитория и в секрет-хранилище.

### client

| Переменная | По умолчанию | Что меняет |
| --- | --- | --- |
| `PARSING_JOB_ADMISSIONS_ENABLED` | `false` (`client:app/config/settings.py:226`) | выключатель приёма запусков («fail closed»): выключен — ручной запуск 503, планировщик стоит |
| `PARSING_JOB_LEASE_SECONDS` | 900 (`settings.py:223`) | сколько client ждёт heartbeat от parser до признания задачи зависшей |
| `CORS_ALLOW_ORIGINS` | `http://localhost:3000` (`settings.py:35`) | CORS; в проде — явные HTTPS-origin (`settings.py:375`) |
| `AUTH_TRUSTED_ORIGINS` | пусто → берётся CORS (`settings.py:36`, `:65-68`) | с каких Origin принимаются refresh и logout |
| `KPI_CLICKHOUSE_HOST`, `_HTTP_PORT`, `_USER`, `_PASSWORD`, `_DB`, `_SECURE`, `_WORKSPACE_TENANTS` | пусто (`settings.py:152-158`) | read-only доступ к аналитике бота для WB-части и денег KPI; не задан — KPI отдаёт `unavailable` |
| `SCHEDULER_POLL_SECONDS`, `SCHEDULER_BATCH_SIZE`, `SCHEDULER_MAX_ACCOUNTS_PER_RUN`, `SCHEDULER_WB_SYNC_INTERVAL_SECONDS` | 60 / 20 / 500 / 3600 (`settings.py:253-258`) | частота планировщика и синхронизации WB |
| `OUTBOX_MAX_ATTEMPTS`, `OUTBOX_RETRY_BASE_SECONDS` | 5 / 5 (`settings.py:211-212`) | повторы публикации outbox |
| `PATH_PREFIX` | `/api-v2` (`settings.py:33`) | префикс API |

Квоты парсинга на воркспейс (`parsing_active_jobs_quota`, `parsing_daily_tokens_quota`,
`parsing_daily_tokens_per_actor_quota`) — не переменные окружения, а колонки `workspaces`
(миграции `f26a9d4c1b70`, `a91d6e4c2f83`).

### parser

| Переменная | По умолчанию | Что меняет |
| --- | --- | --- |
| `EXTERNAL_API_MODE` | `disabled` (`parser:app/config/settings.py:165-166`) | `disabled` — сеть запрещена; `fixture` — только подменённый транспорт; `canary` — квота; `production` — без ограничений |
| `EXTERNAL_API_CANARY_DAILY_LIMIT` | 10, допустимо 1–10 (`settings.py:168`) | попыток на площадку в московские сутки в режиме `canary` |
| `TIKTOK_API_KEY`, `INSTAGRAM_API_KEY`, `THREADS_API_KEY` | пусто | ключи RapidAPI |
| `YOUTUBE_API_KEYS` | пусто | ключи Google через запятую, ротация по кругу |
| `VK_API_KEY` | пусто | токен VK API |
| `PROXIES` | пусто | общий пул прокси через запятую |
| `THREADS_USERNAME`, `THREADS_PASSWORD` | — | объявлены, **не используются** (ADR-018 запрещает логин) |

### web

| Флаг | Где | Что меняет |
| --- | --- | --- |
| `VITE_API_BASE` | переменная сборки, по умолчанию `/api-v2` (`web:src/api/client.ts:52`) | база API |
| `FEATURES.wb` | константа в коде, `false` (`web:src/lib/flags.ts:3-8`) | экран «Продажи WB» и WB-блок карточки креатора; меняется правкой кода и пересборкой, не окружением |
| `FEATURES.ai` | то же, `false` | AI-разбор ролика |
