# 04. Общий поток парсинга

О чём: как один запуск сбора проходит путь от кнопки в web до роликов в ClickHouse и
списанных кредитов — запуск, резерв, outbox, RabbitMQ, parser, приём результатов, статусы.
Детали отдельных площадок — в [05-platforms/](05-platforms/).

Проверено: 25.09.2026 по коду web 40fddfa, client d392279, parser d7d865f.

> Примечание: к моменту проверки worktree `client` и `parser` ушли на один коммит вперёд
> (d392279 и d7d865f). Эти коммиты меняют только YouTube-адаптер, `sheet_import.py` и
> тесты к ним; файлы, на которые ссылается этот раздел, в них не менялись.

## Коротко

1. Owner или manager нажимает «Запустить» (или срабатывает расписание) — web шлёт
   `POST /api-v2/parsing-jobs`.
2. `client` проверяет права, лимиты и баланс, **резервирует** кредиты под весь запуск
   и одной транзакцией пишет задачу (`parsing_jobs`) и команду в `outbox_events`.
3. `outbox_worker` публикует `parse.requested` в RabbitMQ.
4. `parser` берёт задачу под **lease** (аренду), сначала листает профиль (не больше 30
   материалов, пачками по 25), затем добирает по прямым ссылкам только то, чего в профиле
   не было, и шлёт `content.parsed` → ждёт решения по каждой пачке → `parse.finished`.
5. `parser_events_worker` в `client` принимает пачку, пишет её в ClickHouse, **списывает**
   по кредиту за каждую принятую версию и отвечает `parse.batch_decision`.
6. По завершении остаток резерва возвращается, статус задачи — `completed` или `partial`
   (или `failed`), а сверка PostgreSQL ↔ ClickHouse ставит `reconciliation_status`.

Термины:
- **Job (задача парсинга)** — строка `parsing_jobs`: один запуск сбора одного аккаунта площадки.
- **Аккаунт (`user_blogger`)** — привязка аккаунта площадки к воркспейсу. `user_blogger_id` —
  его id; в web он же `SocialAccount.id`.
- **Кредит = токен** — единица оплаты: одна сохранённая версия метрик ролика = 1 кредит.

## Сквозная диаграмма

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner/Manager
    participant W as web
    participant API as client API
    participant PG as PostgreSQL (client)
    participant OW as outbox_worker
    participant MQ as RabbitMQ
    participant P as parser worker
    participant PPG as PostgreSQL (parser)
    participant EW as parser_events_worker
    participant CH as ClickHouse

    U->>W: «Запустить» (+ до 20 ссылок)
    W->>API: POST /parsing-jobs, Idempotency-Key
    API->>PG: lock воркспейса, лимиты, резерв кредитов
    API->>PG: INSERT parsing_jobs(status=queued) + outbox_events (одна транзакция)
    API-->>W: 202 {job_id, status}
    OW->>PG: SELECT outbox ... FOR UPDATE SKIP LOCKED
    OW->>PG: job queued → pending, lease 900 c
    OW->>MQ: parser.commands / parse.requested
    MQ->>P: parser.parse_requests
    P->>PPG: claim(job_id) + fingerprint
    P->>MQ: parse.heartbeat (сразу и каждые 30 c)
    MQ->>EW: heartbeat → job running
    loop profile pass, затем url_fallback
        P->>PPG: сохранить пачку (job_id, sequence)
        P->>MQ: content.parsed (до 25 материалов)
        MQ->>EW: пачка
        EW->>PG: дедуп, выделить резерв, parsing_job_batches/items
        EW->>CH: parsed_content, parsed_content_versions, parsing_accepted_items, content_metrics_daily
        EW->>PG: списание (settle), счётчики
        EW->>MQ: parser.commands / parse.batch_decision (continue|stop)
        MQ->>P: решение → PPG
    end
    P->>PPG: finish (только владелец lease)
    P->>MQ: parse.finished (счётчики, issues, truncated)
    MQ->>EW: finished → job finishing
    EW->>PG: все пачки 1..last_sequence учтены → completed|partial, возврат остатка резерва
    EW->>CH: сверка: uniqExact(receipts) == tokens_spent ?
    W->>API: GET /parsing-jobs/{id} каждые 5 c
    API-->>W: статус, new/updated/skipped/failed, tokens_spent
```

## 1. Точки запуска

### 1.1. Кнопка в web

**Что.** Три места создают задачу; все идут через одну функцию `startParsing`
(`web:src/api/client.ts:1468`).

| Где | Что происходит | Код |
| --- | --- | --- |
| Мастер «Добавить креатора» | После привязки аккаунтов — задача на каждый аккаунт, **после** установки даты начала сбора | `web:src/api/client.ts:800-821`, `web:src/screens/AddFlow.tsx:201-224` |
| Карточка креатора, модалка «Запустить парсинг» | Одна задача на аккаунт, можно указать ссылки | `web:src/screens/Profile.tsx:651`, `web:src/screens/Profile.tsx:757` |
| Список креаторов / карточка — «по креатору» | Задача на каждый аккаунт креатора, без ссылок | `web:src/screens/Creators.tsx:135`, `web:src/screens/Profile.tsx:671` |
| Кнопка «Повторить» в статусе задачи | Новая задача только по ссылкам с повторяемой ошибкой | `web:src/components/ParsingJobStatus.tsx:28-54`, `web:src/screens/AddFlow.tsx:672-680` |

- Кнопки видны только owner и manager: `canStartParsing` (`web:src/lib/auth.tsx:12`).
  Сервер проверяет то же самое сам (раздел 1.2).
- `StartParsingModal` принимает до 20 ссылок, по одной в строке, и до отправки проверяет
  их `validateTargetUrls` (`web:src/components/StartParsingModal.tsx:22-41`,
  `web:src/lib/parsing-workflow.ts:141-169`): только `http/https`, без логина/пароля
  и порта, хост строго из списка площадки (`web:src/lib/parsing-workflow.ts:6-14`),
  площадка ссылки = площадке аккаунта, дубли убираются.
- `startParsing` сортирует ссылки, генерирует **новый** `Idempotency-Key` на каждый вызов
  (`web:src/api/client.ts:1480`) и не даёт отправить второй такой же запрос, пока первый
  в полёте (`web:src/api/client.ts:1475-1477`). То есть от двойного клика защищает web,
  а серверная идемпотентность защищает только повтор того же HTTP-запроса с тем же ключом.

**Риск.** Текст модалки «Без ссылок будет собран профиль целиком»
(`web:src/components/StartParsingModal.tsx:59`) неточен: профиль собирается не целиком,
а максимум 30 последних материалов (раздел 4.2).

### 1.2. `POST /parsing-jobs`

Роут: `client:app/api/parsing_jobs/routes.py:22-51`. Ответ `202 Accepted` с `{job_id, status}`.

```http
POST /api-v2/parsing-jobs
Idempotency-Key: 0b8c7c0e-3f0a-4c7e-9d7e-2f4b1a9c5e11
Content-Type: application/json

{
  "user_blogger_id": "6fa686a4-6d3c-4a91-af6d-1cc76b0f341b",
  "profile_limit": 30,
  "target_urls": ["https://www.youtube.com/watch?v=abc123DEF45"]
}
```

| Поле | Правило | Код |
| --- | --- | --- |
| `user_blogger_id` | обязательно; аккаунт вне скоупа роли → 404 | `client:app/api/parsing_jobs/service.py:38` |
| `after_date` | необязательная дата; если нет — берётся из настроек аккаунта | `client:app/api/parsing_jobs/schemas.py:9`, `client:app/services/parser_tasks.py:261-267` |
| `profile_limit` | 1..30, по умолчанию 30 | `client:app/api/parsing_jobs/schemas.py:10` |
| `target_urls` | до 20; дубли убираются; хост из allowlist площадки аккаунта, без userinfo и порта | `client:app/api/parsing_jobs/schemas.py:11-23`, `client:app/services/parser_tasks.py:102-122` |
| `Idempotency-Key` | заголовок, обязателен, 1..255 символов | `client:app/api/parsing_jobs/routes.py:33` |

Web сейчас `profile_limit` и `after_date` не передаёт — только `user_blogger_id` и
`target_urls` (`web:src/api/client.ts:1481`).

**Идемпотентность** (повтор запроса не создаёт второй запуск):
- ключ уникален в пределах воркспейса: `UNIQUE(workspace_id, idempotency_key)`
  (`client:app/db/postgres/models/parsing_job.py:14`);
- вместе с ключом хранится **fingerprint** (SHA-хэш параметров запроса: аккаунт, `after_date`,
  `profile_limit`, нормализованные ссылки) — `client:app/services/parser_tasks.py:136-147`;
- тот же ключ и тот же fingerprint → возвращается исходная задача; другой fingerprint → `409`;
  если исходная задача закончилась `insufficient_credits` → снова `402`
  (`client:app/services/parser_tasks.py:180-196`);
- гонка двух одинаковых вставок ловится по `IntegrityError` (`client:app/services/parser_tasks.py:293-302`).

**Порядок проверок** в `create_parse_task` (`client:app/services/parser_tasks.py:154-340`):

| # | Проверка | Ответ при отказе | Код |
| --- | --- | --- | --- |
| 0 | Rate limit: 20 запросов в окне 60 c на IP и роут (в памяти процесса) | 429 | `client:app/api/parsing_jobs/routes.py:26`, `client:app/config/settings.py:284` |
| 1 | Роль owner или manager | 403 | `client:app/api/parsing_jobs/routes.py:32`, `client:app/services/parser_tasks.py:171-175` |
| 2 | `PARSING_JOB_ADMISSIONS_ENABLED=true` | 503 | `client:app/services/parser_tasks.py:164-165` |
| 3 | Ссылки валидны, ёмкость резерва 1..50 | 422 | `client:app/services/parser_tasks.py:176-177` |
| 4 | Идемпотентность (см. выше) | 409 / 402 | `client:app/services/parser_tasks.py:180-196` |
| 5 | Advisory-lock воркспейса: все решения о допуске в воркспейсе идут строго по очереди | — | `client:app/services/parser_tasks.py:187`, `client:app/db/postgres/crud/parsing_jobs.py:101-107` |
| 6 | У аккаунта нет активной задачи (`queued/pending/running/finishing`) | 429 | `client:app/services/parser_tasks.py:197-198`, `client:app/db/postgres/crud/parsing_jobs.py:9` |
| 7 | Активных задач: ≤ 2 на инициатора, ≤ 10 на воркспейс (или своя квота воркспейса) | 429 | `client:app/services/parser_tasks.py:199-208`, `client:app/config/settings.py:239-240` |
| 8 | Дневной бюджет (московские сутки): ≤ 100 кредитов резерва на инициатора, ≤ 500 на воркспейс | 429 | `client:app/services/parser_tasks.py:209-234`, `client:app/config/settings.py:241-242` |
| 9 | Баланс Owner ≥ размер резерва | 402 | `client:app/services/parser_tasks.py:241-255`, `client:app/services/parser_tasks.py:303-322` |

*Advisory-lock* — блокировка PostgreSQL по произвольному ключу, живёт до конца транзакции.
Здесь она не даёт двум параллельным запросам одновременно пройти проверки лимитов.

Детали лимитов:
- Дневной бюджет считается по полю `admission_reserved_tokens` — это **исходный** размер
  резерва, он не уменьшается после возврата остатка
  (`client:app/db/postgres/models/parsing_job.py:38-39`,
  `client:app/db/postgres/crud/parsing_jobs.py:151-173`). То есть бюджет ограничивает
  число «заявок», а не фактическое списание.
- Переопределения на воркспейс: `workspaces.parsing_active_jobs_quota`,
  `parsing_daily_tokens_per_actor_quota`, `parsing_daily_tokens_quota`
  (`client:app/db/postgres/crud/parsing_jobs.py:131-148`).
- **402 при нехватке кредитов** создаёт терминальную задачу `insufficient_credits`
  (команда парсеру не уходит) и отвечает 402 (`client:app/services/parser_tasks.py:303-309`).
  Чтобы 402 не засоряли таблицу: одинаковый повтор в окне 60 c и больше 5 разных
  402 за 60 c на инициатора отвечают 402 **без** новой строки
  (`client:app/services/parser_tasks.py:244-255`, `client:app/config/settings.py:233-238`).

Коды ошибок API: `client:app/api/parsing_jobs/exceptions.py:12-45`. Web переводит их
в текст по статусу (`web:src/lib/safe-errors.ts:34-47`): 402 «Недостаточно кредитов…»,
429 «Слишком много запросов…», 503 — «Ошибка сервера…».

### 1.3. `PARSING_JOB_ADMISSIONS_ENABLED`

**Что.** Выключатель приёма новых запусков (`client:app/config/settings.py:226`).
**По умолчанию `false`** — «fail closed»: окружение, где переменную забыли выставить,
не принимает запуски вовсе.

**Зачем.** Выкатка parsing v2 делается только с полной остановкой (раздел 8).

**Как.** При `false` ручной запуск получает 503 (`client:app/services/parser_tasks.py:164-165`),
а планировщик не забирает и не сдвигает созревшие расписания
(`client:app/workers/scheduler_worker.py:154-156`). Уже идущие задачи доезжают.

**Как проверить.** В тестах переменная включена через `pyproject.toml` (`env = [..., "PARSING_JOB_ADMISSIONS_ENABLED=true"]`);
вручную — `POST /parsing-jobs` при `false` должен вернуть 503.

### 1.4. Расписания

**Что.** Правило автозапуска `parsing_schedules` (ADR-008): одно общее на воркспейс
(`user_blogger_id IS NULL`) и не больше одного своего на аккаунт
(`client:app/db/postgres/models/parsing_schedule.py:12-70`). `frequency`: `daily`,
`weekly`, `manual`; время — московское время суток (`run_at_time`, по умолчанию 06:00).

API (`client:app/api/schedules/routes.py:14-65`):

| Метод | Путь | Кто |
| --- | --- | --- |
| GET | `/workspace/schedule` | owner, manager, curator |
| PUT | `/workspace/schedule` | owner, manager |
| GET | `/bloggers/{id}/schedule` | staff в пределах скоупа; без своего правила отдаёт общее с `inherited=true` |
| PUT / DELETE | `/bloggers/{id}/schedule` | owner, manager |

**Как работает `scheduler_worker`** (`client:app/workers/scheduler_worker.py`), проход раз
в 60 c (`SCHEDULER_POLL_SECONDS`):
1. Фаза 1 — короткая транзакция: взять созревшие правила `FOR UPDATE SKIP LOCKED` и **сразу**
   сдвинуть `next_run_at`, ещё до постановки задач (`:79-112`). Зависшая постановка не
   зациклит правило.
2. Цели: для правила аккаунта — сам аккаунт; для общего — активные «собираемые» аккаунты
   (без архивных креаторов, ADR-010) до `limit_per_day` / 500, **кроме** аккаунтов со
   своим правилом (`:41-62`).
3. Фаза 2 — по транзакции на аккаунт вызывается тот же `create_parse_task`, что и у кнопки
   (`:115-149`). Инициатор — **Owner** воркспейса (`:65-76`), поэтому задачи тратят
   дневной бюджет Owner. Ключ идемпотентности детерминирован:
   `uuid5(schedule_id:planned_at:user_blogger_id)` (`:32-38`) — повтор того же срабатывания
   не создаст дубль.
4. 402 останавливает запуск всего правила на этом проходе (`:142-145`); другие ошибки
   (активная задача, 429 по бюджету) логируются, и цикл идёт к следующему аккаунту (`:146-148`).

**Повторное одобрение после миграции `a91d6e4c2f83`.** Миграция
(`client:app/db/postgres/alembic/versions/2026-09-24_a91d6e4c2f83_daily_parsing_admission_budget.py`)
добавляет дневные бюджеты и выключает **все** включённые расписания аккаунтов
(`:56-63`): раньше их мог менять куратор, а теперь это платное действие только owner/manager
(`client:app/api/schedules/service.py:86-87`). После выкатки owner или manager должен
пройти по аккаунтам и включить нужные правила заново. Общее правило воркспейса миграция не трогает.

## 2. Биллинг: резерв → списание → возврат → сверка

### 2.1. Модель

| Понятие | Где хранится | Смысл |
| --- | --- | --- |
| Баланс Owner | `user_api_tokens`: `monthly_remaining`, `purchased_remaining`, `monthly_reserved`, `purchased_reserved`, `spent_total` | Доступно = остатки − резервы (`client:app/db/postgres/crud/user_api_tokens.py:51-57`) |
| **Reservation (резерв) job** | `parsing_jobs.reserved_monthly_tokens`, `reserved_purchased_tokens` | Нераспределённая часть резерва задачи |
| Резерв пачки | `parsing_job_batches.reserved_*` | Часть резерва, выделенная под принятую пачку |
| **Ledger (журнал списаний)** | `parsing_job_items`, `UNIQUE(job_id, platform, external_content_id)` | По строке на каждый принятый материал задачи; `charged_at` после списания (`client:app/db/postgres/models/parsing_job_item.py:10-25`) |
| Квитанции ClickHouse | `parsing_accepted_items` | Те же ключи со стороны ClickHouse, для сверки (`client:app/db/clickhouse/migrations/007_create_parsing_accepted_items.sql`) |

Кредиты всегда сначала берутся из месячного пакета, потом из купленных
(`client:app/db/postgres/crud/user_api_tokens.py:74-78`). Списываются с Owner, даже если
запуск сделал manager; Owner фиксируется в `billing_user_id` при создании задачи
(`client:app/services/parser_tasks.py:277`), поэтому смена владельца посреди запуска не
переносит списание (`client:app/services/parsing_billing.py:7-14`).

### 2.2. Резерв (`job_reservation_v1`)

- Размер: `profile_limit + число уникальных нормализованных target_urls`, от 1 до 50
  (`client:app/services/parser_tasks.py:125-133`; `MAX_PARSING_RESERVATION = 30 + 20`,
  `:25-28`). В БД — `CHECK admission_reserved_tokens BETWEEN 0 AND 50` (миграция `a91d6e4c2f83`, `:34-38`).
- Режим записывается в `parameters.billing_mode = "job_reservation_v1"` — все новые задачи
  создаются только так (`client:app/services/parser_tasks.py:28`, `:242`, `:288`).
- Резерв ставится **до** записи в outbox, в той же транзакции
  (`client:app/services/parser_tasks.py:310-339`). Резерв — не оплата: `spent_total` не растёт.
- Старый режим `legacy_per_batch` (резерв на каждую пачку) остался только для задач,
  созданных до миграции (`client:app/workers/parser_events_worker.py:248-266`).

### 2.3. Списание (settlement)

**Settlement** — перевод выделенного резерва в фактическое списание после успешной записи
в ClickHouse. По шагам для одной пачки (`client:app/workers/parser_events_worker.py:356-473`):
1. Из пачки убираются дубли по идентичности, материалы старше 2 лет (ClickHouse их всё
   равно удалит по TTL) и ссылки длиннее 2048 символов (`:387-409`).
2. Убираются материалы, уже принятые **в этой задаче** (`list_accepted_item_identities`, `:421-422`).
3. Принимается столько, сколько осталось резерва задачи (`:424-427`); если не хватило —
   решение `stop` с причиной `tokens_exhausted` (`:435`, `:449`).
4. В одной транзакции PostgreSQL: строка пачки `parsing_job_batches` + строки журнала
   `parsing_job_items` (`:436-462`).
5. Запись в ClickHouse (`:184-224`): `parsed_content`, `parsed_content_versions`,
   `parsing_accepted_items`, `content_metrics_daily`.
6. `_settle_batch`: резерв пачки → списание у Owner (`settle_reserved_tokens`),
   `saved_items_count` и `tokens_spent` растут, `charged_at` проставляется (`:287-315`,
   `client:app/db/postgres/crud/user_api_tokens.py:83-107`).
7. Публикация `parse.batch_decision` (`:318-323`).

Если ClickHouse упал между шагами 4 и 6, пачка остаётся «неоплаченной» и её дописывает
фоновый `recover_unfinished_batches` каждые 5 c (`:571-594`) — в том числе после
`parse.failed`, чтобы записанный материал не остался бесплатным.

Правило оплаты (ADR-018): **каждая новая версия метрик платная**, даже если ролик уже был
в кабинете (повторный сбор = обновление). Не платятся: повторная доставка той же пачки
(`:376-385`), дубль внутри задачи и совпадение profile/url_fallback одного материала.

### 2.4. Возврат остатка

На любом терминальном пути — `completed/partial` (`:344`), `parse.failed` (`:543`), истёк
lease (`:607`), outbox не смог отправить (`client:app/workers/outbox_worker.py:29`) —
вызывается `release_job_reservation`: нераспределённый остаток резерва задачи
возвращается Owner ровно один раз (`client:app/services/parsing_billing.py:17-30`).

### 2.5. Сверка (reconciliation)

**Reconciliation** — проверка, что PostgreSQL списал ровно столько, сколько ClickHouse принял.
`tokens_spent` задачи сравнивается с `uniqExact(platform, external_content_id)` по
`parsing_accepted_items` для этого `job_id` (`client:app/services/parsing_reconciliation.py:35-70`,
`client:app/db/clickhouse/crud/parsing_receipts.py:16-23`).

| `reconciliation_status` | Когда |
| --- | --- |
| `pending` | по умолчанию, сверки ещё не было |
| `reconciling` | watchdog забрал задачу на сверку (`client:app/db/postgres/crud/parsing_jobs.py:220-243`) |
| `consistent` | дельта 0 |
| `mismatch` | дельта ≠ 0; лог `event=parsing_reconciliation_mismatch`, повтор через 300 c |
| `unavailable` | ClickHouse недоступен; лог `event=parsing_reconciliation_unavailable`, повтор через 300 c (`client:app/services/parsing_reconciliation.py:73-101`) |
| `not_applicable` | `reconciliation_version < 1` (старые задачи) |

Сверка идёт после коммита settlement и не откатывает его. Повторы делает watchdog
`parser_events_worker` раз в 30 c (`client:app/workers/parser_events_worker.py:624-663`).
Статус и дельта видны в ответе `GET /parsing-jobs/{id}`
(`client:app/api/parsing_jobs/schemas.py:52-58`), но web их не показывает.

### 2.6. Пример расчёта

Синтетические данные. У Owner: `monthly_remaining=40`, `purchased_remaining=500`, резервов нет.
Manager запускает YouTube-аккаунт: `profile_limit=30` и 3 ссылки.

| Шаг | Что происходит | Баланс Owner (monthly_rem / monthly_res / purchased_rem / spent_total) | Резерв job |
| --- | --- | --- | --- |
| Создание | Резерв 30 + 3 = 33, всё из месячного пакета (доступно 40) | 40 / 33 / 500 / 0 | 33 |
| Пачка 1 (25 материалов профиля, все новые) | 25 выделено пачке → ClickHouse → списано | 15 / 8 / 500 / 25 | 8 |
| Повторная доставка пачки 1 | Решение отдаётся повторно, без списания | без изменений | 8 |
| Пачка 2 (5 материалов, достигнут `profile_limit=30`) | списано 5 | 10 / 3 / 500 / 30 | 3 |
| url_fallback | 1 ссылка уже была в профиле — parser её не шлёт; 1 успешна; 1 — ошибка площадки | — | — |
| Пачка 3 (1 материал `url_fallback`) | списано 1 | 9 / 2 / 500 / 31 | 2 |
| `parse.finished` | Остаток 2 возвращён; статус `partial` (есть issue и `truncated`) | 9 / 0 / 500 / 31 | 0 |
| Сверка | `tokens_spent=31`, квитанций в ClickHouse 31 → `consistent` | — | — |

В дневной бюджет manager и воркспейса эта задача засчитывается как **33**
(`admission_reserved_tokens`), хотя списано 31.

## 3. Outbox → RabbitMQ

### 3.1. Outbox

**Что.** **Outbox (исходящий журнал)** — таблица `outbox_events`: команда парсеру
сначала пишется в БД в одной транзакции с задачей, а отдельный воркер потом публикует её
в RabbitMQ. Так команда не теряется, если брокер недоступен в момент запроса, и не уходит,
если транзакция откатилась.

Таблица: `client:app/db/postgres/models/outbox_event.py:11-23` — `job_id` (UNIQUE: одна
команда на задачу), `payload` (JSON команды), `attempts`, `last_error`, `next_attempt_at`,
`dead_at`, `published_at`.

**`outbox_worker`** (`client:app/workers/outbox_worker.py`), опрос раз в 1 c:
- берёт самое старое неопубликованное событие `FOR UPDATE SKIP LOCKED`, **но только если у
  этого же аккаунта нет более ранней активной задачи** — команды одного аккаунта уходят строго
  по очереди (`client:app/db/postgres/crud/outbox_events.py:18-50`);
- задача перестала быть активной → событие помечается `dead_at` (отменено) (`outbox_worker.py:46-49`);
- `queued → pending` и ставится lease `PARSING_JOB_LEASE_SECONDS` (900 c) (`:50-54`);
- невалидный payload → сразу `dead_at`, задача `failed` с `outbox_publish_failed`, резерв возвращён (`:55-73`, `:20-38`);
- ошибка публикации → повтор с задержкой `5 · 2^(attempts−1)` c, после 5 попыток `dead_at` и
  задача `failed` (`client:app/db/postgres/crud/outbox_events.py:69-93`,
  `client:app/config/settings.py:211-212`). В `last_error` пишется только тип исключения, без
  текста — он может содержать пароль брокера или payload (`outbox_events.py:80-83`).

### 3.2. Команда `parse.requested` (контракт v2)

Схема client: `client:app/rabbitmq/schemas.py:16-45`; схема parser:
`parser:app/rabbitmq/schemas.py:32-95`. Канонический контракт —
`parser/docs/RABBITMQ_CONTRACT.md`.

```json
{
  "event_type": "parse_requested",
  "event_version": 2,
  "contract_version": 2,
  "job_id": "0d4a06d5-29c1-4e92-a137-6a584859ad94",
  "user_blogger_id": "6fa686a4-6d3c-4a91-af6d-1cc76b0f341b",
  "platform": "YT",
  "account": "UCxxxxxxxxxxxxxxxxxxxxxx",
  "after_date": 1758661200,
  "key_words": [],
  "article_search": {"mode": "OFF", "terms": []},
  "refresh_days": 7,
  "max_items": 30,
  "profile_limit": 30,
  "target_urls": ["https://www.youtube.com/watch?v=abc123DEF45"]
}
```

| Поле | Смысл |
| --- | --- |
| `platform` | `TT`, `YT`, `IG`, `TH`, `VK`, `LK`, `DZ` |
| `account` | `external_id` аккаунта, а если его нет — `username` (`client:app/services/parser_tasks.py:329`) |
| `after_date` | Unix-время нижней границы публикации; 0 — без границы |
| `article_search` | режим поиска артикулов WB `OFF/FILTER/TAG` и термины; с `key_words` одновременно нельзя |
| `refresh_days` | окно перечитывания метрик, 0..90 (раздел 6.1) |
| `max_items` | старое имя `profile_limit`, client шлёт оба с одинаковым значением |
| `profile_limit` | 1..30 |
| `target_urls` | до 20 |

Parser принимает только `event_version: 2` (`parser:app/rabbitmq/schemas.py:34`), явно
отклоняет поля протокола v1 (`:53-59`) и игнорирует неизвестные поля (`:51`) — так
аддитивные поля client не ломают разбор.

### 3.3. Топология

**Exchange** — «почтовое отделение» RabbitMQ, раскладывает сообщения по очередям по
**routing key** (метке маршрута). Оба exchange — `topic`, durable.

| Exchange | Routing key | Очередь | Кто объявляет | Кто читает |
| --- | --- | --- | --- | --- |
| `parser.commands` | `parse.requested` | `parser.parse_requests` | parser | parser |
| `parser.commands` | `parse.batch_decision` | `parser.parse_batch_decisions` | parser | parser |
| `parser.events` | `content.parsed`, `parse.heartbeat`, `parse.finished`, `parse.failed` | `clients_layer.parser_events` | client | client |

Код: `client:app/rabbitmq/topology.py:14-67`, `parser:app/rabbitmq/topology.py:26-82`.
Все сообщения: JSON, persistent, `content_type=application/json`, `correlation_id = job_id`
(`client:app/rabbitmq/publisher.py:15-23`).

**DLQ (dead letter queue)** — очередь «тупик» для сообщений, которые нельзя обработать.

| Сторона | Retry | DLQ |
| --- | --- | --- |
| client, события парсера | `clients_layer.parser_events.retry`: TTL 30 c, затем обратно в `parser.events` (`client:app/rabbitmq/topology.py:55-67`). До 5 повторов, счётчик в заголовке `x-retry-count` (`client:app/rabbitmq/consumer.py:73-93`) | fanout `parser.events.dlx` → `clients_layer.parser_events.dlq`. Туда же сразу — невалидный JSON и payload, не прошедший схему или не совпавший с задачей (`client:app/workers/parser_events_worker.py:666-704`) |
| parser, команды запуска | — | `parser.parse_requests.dlq`: команда без валидных `job_id`/`user_blogger_id`, mismatch аккаунта или fingerprint (`parser:app/workers/parse_worker.py:142-149`, `:201-207`) |
| parser, решения по пачкам | `parser.parse_batch_decisions.retry`: решение пришло раньше, чем пачка сохранена; TTL 1 c, до 3 раз (`parser:app/workers/parse_worker.py:265-293`) | `parser.parse_batch_decisions.dlq` |

Если публикация в retry/DLQ сама упала — `nack(requeue=True)`, сообщение не теряется
(`client:app/rabbitmq/consumer.py:61-70`).

## 4. Parser

### 4.1. Потребитель, lease, fencing, fingerprint

`parser:app/workers/parse_worker.py:123-244`, состояние — в собственном PostgreSQL парсера
(`parser_jobs`, `parser_batches`, `parser_platform_accounts`), код `parser:app/rabbitmq/job_state.py`.

- `prefetch_count=1`: воркер держит одну неподтверждённую команду (`parse_worker.py:40`, `:346-347`).
- **Lease (аренда)** — право одного процесса обрабатывать задачу до `lease_expires_at`;
  его надо продлевать. `claim` (`job_state.py:45-82`) отвечает:
  `claimed` (взял), `owned` (уже мой — ack), `busy` (lease у другого — вернуть в очередь через 1 c),
  `mismatch` (другой аккаунт — в DLQ), `terminal` (задача уже закончена — переотправить
  сохранённый итог, парсинг не повторяется).
- **Fencing** — защита от «зомби»: каждое продление, запись итога и публикация пачки
  проверяют `owner_id` **и** непросроченный lease одним `UPDATE … WHERE`
  (`job_state.py:84-98`, `:207-226`). Процесс, потерявший lease, не может записать итог
  или опубликовать пачку (`LeaseLost`, `parser:app/workers/content_parser.py:158-159`).
- **Fingerprint запроса** — SHA-256 канонического JSON команды; первая валидная команда
  «привязывается», повтор с тем же `job_id`, но другими параметрами отклоняется
  (`parse_worker.py:74-76`, `:146-149`; `job_state.py:100-112`).
- Lease parser — `PARSER_ACTIVE_JOB_TIMEOUT_SECONDS=300` (`parser:app/config/settings.py:137`);
  heartbeat — сразу после claim и каждые `min(30, lease/3)` c (`parse_worker.py:97-120`, `:169-170`).
- После перехвата (takeover) воркер восстанавливает `sequence` и уже отправленные
  идентичности из сохранённых пачек и переотправляет неподтверждённую пачку без изменений
  (`content_parser.py:279-316`).

### 4.2. Profile pass

`parse_blogger_content` (`parser:app/workers/content_parser.py:230-447`):
1. Узнать внутренний id аккаунта (для TT/YT/IG/TH/LK), с кэшем в `parser_platform_accounts`
   (`:193-205`).
2. Читать ленту **потоком** (streaming: каждую страницу провайдера обрабатывать сразу, а не
   ждать всю ленту) через `parser.get_all_info` (`:322-327`).
3. Для каждого материала: подтверждение автора (`author_id` + `author_verification`, иначе
   issue `author_unverified`; чужой автор — `author_mismatch`) (`:333-344`), дедуп по
   `(platform, external_content_id)` (`:345-349`).
4. Пачка уходит при 25 материалах (`BATCH_SIZE`, `:30`) или при достижении лимита
   `profile_limit` (`:352-359`). По лимиту — `reason=max_items_reached`, чтение ленты прекращается.
5. Ошибка профиля не убивает задачу, если есть ссылки для добора или уже что-то собрано;
   `ProviderTruncated` (площадка не даёт безопасно листать дальше) — тоже (`:360-366`).

Отправка пачки и ожидание решения (`:148-190`): `batch_id = uuid5(job_id, "batch:N")` —
детерминированный, повтор даёт тот же id. Parser ждёт решение до 30 c, публикует пачку
до 3 раз; нет решения — `parse.failed` с `batch_decision_timeout`. Следующая пачка не
начинается без решения по текущей; при `stop` сбор прекращается.

### 4.3. url_fallback

Только если не было `stop` (`:368-422`): для каждой из `target_urls` вычисляется
идентичность; ссылки, чей материал уже пришёл из профиля, пропускаются; автор из URL
сверяется с аккаунтом; затем прямой запрос `get_content_info`, повторная проверка автора
и отправка с `collection_source=url_fallback`. Ошибка одной ссылки — issue с `source=url_fallback`,
остальное не страдает. Добор идёт и после `max_items_reached` — ёмкость под ссылки
зарезервирована отдельно.

### 4.4. Итог: `parse.finished` и `parse.failed`

`parse.finished` (`content_parser.py:430-447`, схема `client:app/rabbitmq/schemas.py:133-147`):

| Поле | Смысл |
| --- | --- |
| `last_sequence` | номер последней пачки; client закрывает задачу только когда учтены пачки 1..N |
| `emitted_items_count` | сколько материалов отправлено (справочно) |
| `discovered_items_count` | уникальные отправленные ссылки |
| `failed_items_count` | число issues |
| `skipped_items_count` | parser всегда 0; client считает пропуски сам |
| `followers_count` | подписчики, один запрос после сбора, таймаут 60 c, `null` при сбое (`:208-227`) |
| `reason` (= `finish_reason` в client) | `null`, `max_items_reached`, `tokens_exhausted` (из решения client), `partial_failure` (есть issues) |
| `truncated` | `true`, если `max_items_reached` или issue с кодом `provider_*` (кроме `provider_unavailable`) |
| `issues[]` | до 100 × `{source, code, target_url, message}` |

`parse.failed` (`parse_worker.py:79-90`, `:201-225`) — если профиль упал и ничего не
собрано, либо ошибка команды. Коды: `account_not_found`, `account_private`,
`account_banned`, `rate_limited`, `platform_unavailable`, `provider_unavailable`,
`invalid_request`, `batch_decision_timeout`, `parser_error` (`parser:app/workers/errors.py:9-18`).

### 4.5. Сеть наружу: `EXTERNAL_API_MODE` и canary

`parser:app/services/external_api_policy.py`, вызывается перед **каждой** попыткой HTTP к
провайдеру (напр. `parser:app/messengers/youtube/api/core.py:38`).

| Режим | Поведение |
| --- | --- |
| `disabled` (по умолчанию) | любой внешний запрос → `ExternalAPIBlocked` |
| `fixture` | только в тестах с подставленным транспортом |
| `canary` | не больше `EXTERNAL_API_CANARY_DAILY_LIMIT` (по умолчанию и максимум 10) попыток на провайдера за московские сутки; каждый retry — отдельная попытка |
| `production` | штатный трафик |

Код: `external_api_policy.py:67-80`, настройки `parser:app/config/settings.py:165-168`.
**Canary** — пробный живой прогон с жёсткой квотой. Квота атомарна: один
`INSERT … ON CONFLICT DO UPDATE … WHERE attempts < limit` в PostgreSQL (`:27-48`), поэтому
параллельные воркеры не превысят 10.

### 4.6. Секреты в логах

`log_safe_exception` пишет только тип исключения и безопасный код, без трассировки и
текста провайдера; `redact_log_value` вырезает URL (включая query) и присваивания вида
`key=…` для ключей из списка секретов (`parser:app/logger/safe.py:162-184`). Аккаунт
в логе завершения тоже проходит через `redact_log_value` (`parser:app/workers/parse_worker.py:198`).

## 5. Client: приём событий

`parser_events_worker` (`client:app/workers/parser_events_worker.py`) слушает
`clients_layer.parser_events` и параллельно крутит два фоновых цикла: восстановление
пачек (5 c) и watchdog (30 c: истёкшие lease + сверка).

**Валидация.** Каждое событие проходит pydantic-схему (`client:app/rabbitmq/schemas.py`);
`job_id` + `user_blogger_id` должны совпадать с задачей (`:358`, `:476-480`). Ошибка
схемы или несовпадение → DLQ, ошибка БД/ClickHouse → retry (`:666-704`).

**Проверка автора.** В client её нет: автор подтверждается в parser (раздел 4.2–4.3). Client
проверяет только, что пачка принадлежит своей задаче и аккаунту.

**Что пишется в ClickHouse** (`:184-224`):

| Таблица | Что | Ключ/движок |
| --- | --- | --- |
| `parsed_content` | последняя версия материала | ReplacingMergeTree, `ORDER BY (user_blogger_id, link)`, TTL 2 года (`client:app/db/clickhouse/migrations/001_create_parsed_content_table.sql`) |
| `parsed_content_versions` | каждая версия метрик, по строке на `(аккаунт, platform, external_content_id, job_id)` | ReplacingMergeTree, TTL 2 года (`…/011_create_parsed_content_versions.sql`) |
| `parsing_accepted_items` | квитанции для сверки | `ORDER BY (job_id, platform, external_content_id)` (`…/007_…`) |
| `content_metrics_daily` | дневной снимок метрик (за день побеждает последний) | `ORDER BY (user_blogger_id, link, date)` (`…/004_…`, `…/008_…`) |
| `followers_daily` | подписчики, если пришли в `parse.finished` | (`:273-277`) |

Запись идемпотентна (ReplacingMergeTree схлопывает дубли), поэтому повтор после сбоя безопасен.

**Счётчики задачи** (`client:app/db/postgres/models/parsing_job.py:34-46`):

| Счётчик | Откуда |
| --- | --- |
| `discovered_items_count` | из `parse.finished` (`discovered` или `emitted`) (`:513`) |
| `new_items_count` | принятые, которых раньше не было у аккаунта в ClickHouse (`:428-431`) |
| `updated_items_count` | принятые, уже известные (новая версия метрик) (`:432`) |
| `skipped_items_count` | в пачке, но не принятые: дубли, старше 2 лет, длинная ссылка, уже принятые в задаче, не хватило резерва (`:433-434`) + то, что прислал parser (`:515`) |
| `failed_items_count` | из `parse.finished` (`:514`) |
| `saved_items_count`, `tokens_spent` («charged» в web) | растут при settlement (`:304-305`) |

**Статусы задачи.** В БД больше значений, чем видит пользователь; web сворачивает их
(`web:src/api/client.ts:1403-1412`).

| В БД | Кто ставит | В web |
| --- | --- | --- |
| `queued` | создание задачи | «В очереди» |
| `pending` | outbox отправил команду (`outbox_worker.py:50-54`) | «В очереди» |
| `running` | первый heartbeat или пачка (`parser_events_worker.py:371-374`, `:490-496`) | «Сбор идёт» |
| `finishing` | пришёл `parse.finished`, ждём все пачки (`:509`) | «Сбор идёт» |
| `completed` | все пачки учтены, ни issues, ни truncated, ни failed (`:338-340`) | «Завершён» |
| `partial` | то же, но есть `failed_items_count`, `truncated` или `issues` | «Частично завершён» |
| `failed` | `parse.failed`, истёк lease (`parser_lease_expired`, `:597-621`), outbox не отправил (`outbox_publish_failed`) | «Ошибка» |
| `insufficient_credits` | 402 при создании | «Недостаточно кредитов» |
| `cancelled` | в списках статусов есть (`client:app/db/postgres/crud/parsing_jobs.py:429`), но **кодом не ставится** | «Отменён» |
| `finished` | legacy-значение старых задач | «Завершён» |

Параллельно меняется статус аккаунта `user_bloggers.parsing_status`: `pending` при создании
задачи → `parsing` → `done` или `error` (или снова `pending`, если в очереди ещё задача).
Его web показывает на экране мастера и в карточке креатора.

```mermaid
stateDiagram-v2
    [*] --> insufficient_credits: 402 при создании
    [*] --> queued: POST /parsing-jobs, резерв
    queued --> pending: outbox опубликовал, lease 900 c
    queued --> failed: outbox dead (outbox_publish_failed)
    pending --> running: heartbeat / content.parsed
    pending --> failed: parse.failed / lease истёк
    running --> finishing: parse.finished
    running --> failed: parse.failed / lease истёк
    finishing --> completed: пачки 1..N учтены, без issues
    finishing --> partial: пачки 1..N учтены, есть issues / truncated / failed
    finishing --> failed: lease истёк
    completed --> [*]
    partial --> [*]
    failed --> [*]
    insufficient_credits --> [*]
```

**Что видит пользователь** (`web:src/components/ParsingJobStatus.tsx`): метка статуса
(`:5-13`), прогресс = (new + updated + skipped) / discovered, для `completed` — 100%
(`web:src/lib/parsing-workflow.ts:204-209`), строка «Сохранено · Пропущено · Ошибок»
(`web:src/components/ParsingJobStatus.tsx:72`), пометка «Выдача ограничена площадкой или
лимитом задачи» при `truncated` (`web:src/components/ParsingJobStatus.tsx:74`),
список проблем текстом по коду (`web:src/lib/safe-errors.ts:1-28`) и кнопка «Повторить»
только для ссылок с повторяемыми кодами (`rate_limited`, `platform_unavailable`,
`provider_timeout`, `provider_error`; `web:src/api/client.ts:1378`) — с подтверждением,
что это снова спишет кредиты (`web:src/components/ParsingJobStatus.tsx:43`). Опрос `GET /parsing-jobs/{id}` раз в 5 c, пока
задача не терминальная (`web:src/screens/AddFlow.tsx:574-595`). `tokens_spent` приходит
в web (`charged`), но в этом компоненте не выводится.

## 6. Обновление метрик и идентичность

### 6.1. Refresh (ADR-007)

**Что.** Повторный запуск перечитывает метрики уже известных роликов в той же задаче,
одним проходом ленты, без отдельной команды.

**Как.** `refresh_days` из `blogger_parsing_info` (по умолчанию 7,
`client:app/db/postgres/models/blogger_parsing_info.py:34`). Parser опускает нижнюю
границу чтения до полуночи МСК «сегодня − N», если `after_date` позже этой точки
(`parser:app/workers/content_parser.py:46-67`). Материалы окна приходят обычными
`content.parsed`; client пишет их новой версией и **списывает** кредит (счётчик `updated`).

**Нюанс по коду.** `after_date` по умолчанию = `min(last_parsing_date, first_parsing_date)`
(`client:app/services/parser_tasks.py:261-267`), а `first_parsing_date` проставляется
днём первого завершённого сбора (`client:app/workers/parser_events_worker.py:334-335`).
Поэтому после первого сбора граница не сдвигается вперёд, и каждый повторный запуск читает
до `profile_limit` (30) последних материалов и оплачивает каждую новую версию. Фактический
потолок стоимости одного запуска — резерв (≤ 50). Это вывод из кода, вживую не проверено.

**Риски.** Расписание daily по всем аккаунтам = до 30 кредитов на аккаунт в день, даже без
новых роликов. Дневной бюджет (500 на воркспейс) ограничит число таких запусков.

### 6.2. Каноническая идентичность

Материал = `(platform, external_content_id)` — стабильный id площадки, регистрозависимый; URL
в идентичность не входит (две ссылки на один ролик — одна запись). Parser вычисляет id через
`link_parser` адаптера (`parser:app/workers/content_parser.py:90-96`). Для старых
producer без id client использует `legacy:` + SHA-256 ссылки
(`client:app/workers/parser_events_worker.py:97-101`,
`client:app/db/clickhouse/migrations/006_add_parsing_identity_and_provenance.sql:6-8`).
Чтение аналитики группирует версии по `(user_blogger_id, platform, external_content_id)`
и берёт последнюю (`client:app/db/clickhouse/crud/analytics.py:70-94`).

### 6.3. Provenance: откуда материал

**Provenance** — происхождение записи.
- `collection_source` — как получена **эта** версия: `profile` или `url_fallback`.
- `discovery_source` — как материал был найден **впервые**; не меняется: client берёт
  самое раннее значение из ClickHouse (`argMin(discovery_source, parsed_at)`,
  `client:app/db/clickhouse/crud/parsed_content.py:81-101`) и пишет его в каждую новую
  версию (`client:app/workers/parser_events_worker.py:198-210`).

По итоговому отчёту релиза web показывает источник в контенте креатора; в этом разделе экран не проверялся.

### 6.4. `content_kind`

Тип публикации: `video`, `post`, `article`, `unknown` (`client:app/config/constants.py:34-40`).
Parser ставит его только по надёжному признаку ответа площадки, по умолчанию `unknown`
(`parser:app/messengers/interfaces/iByUsername.py:13-46`). В ClickHouse `NULL` означает
«строка записана до появления поля» (`client:app/db/clickhouse/migrations/010_add_parsed_content_kind.sql`);
на чтении берётся последнее не-NULL значение (`client:app/db/clickhouse/crud/analytics.py:89`).

## 7. Где что лежит

| Компонент | Файлы |
| --- | --- |
| web: запуск и статус | `src/components/StartParsingModal.tsx`, `src/components/ParsingJobStatus.tsx`, `src/lib/parsing-workflow.ts`, `src/api/client.ts:1364-1516`, `src/screens/AddFlow.tsx:536-699` |
| client: API | `app/api/parsing_jobs/*`, `app/api/schedules/*` |
| client: допуск и резерв | `app/services/parser_tasks.py`, `app/services/parsing_billing.py`, `app/db/postgres/crud/parsing_jobs.py`, `app/db/postgres/crud/user_api_tokens.py` |
| client: воркеры | `app/workers/outbox_worker.py`, `app/workers/parser_events_worker.py`, `app/workers/scheduler_worker.py` |
| client: RabbitMQ | `app/rabbitmq/{schemas,topology,publisher,consumer}.py` |
| client: сверка | `app/services/parsing_reconciliation.py`, `app/db/clickhouse/crud/parsing_receipts.py` |
| parser | `app/workers/parse_worker.py`, `app/workers/content_parser.py`, `app/workers/errors.py`, `app/rabbitmq/{job_state,schemas,topology}.py`, `app/services/external_api_policy.py`, `app/logger/safe.py` |
| Контракт | `parser/docs/RABBITMQ_CONTRACT.md`, `client/docs/RABBITMQ_CONTRACTS.md`, `client/docs/token-balance-policy.md` |

## 8. Риски

| Риск | Суть | Что делать |
| --- | --- | --- |
| Stop-the-world выкатка | Parsing v2 несовместим со старым потребителем «на ходу»: старый списывал за пачку, новый резервирует весь запуск. Смешивать нельзя | Процедура `client/docs/runbooks/parsing-v2-stop-the-world.md`: `PARSING_JOB_ADMISSIONS_ENABLED=false` → остановить планировщики → дождаться пустых активных задач, outbox, очереди событий и retry → бэкапы → client → parser → повторно одобрить расписания аккаунтов → открыть приём |
| Несовместимость v1 | Parser отклоняет v1-команды явно (`parser:app/rabbitmq/schemas.py:53-59`); старый client с новым parser работать не будет | Выкатывать оба сервиса в одном окне |
| Расписания выключены | Миграция `a91d6e4c2f83` гасит все расписания аккаунтов | Owner/manager включают заново |
| Платный refresh | Каждый повторный сбор оплачивает до 30 версий (раздел 6.1; вывод из кода, не проверено вживую) | Учитывать в тарифах; ADR-007 «что может потребовать пересмотра» |
| Lease рассинхрон | client ждёт 900 c, parser держит lease 300 c с heartbeat 30 c; если parser завис без heartbeat, задача и аккаунт заблокированы до 15 минут | Настраивать `PARSING_JOB_LEASE_SECONDS` согласованно |
| Сверка «на глаз» | `mismatch`/`unavailable` только в логах и в API, web их не показывает | Алерт по `event=parsing_reconciliation_*` |
| Rate limit в памяти | лимит 20/60 c на процесс; при N воркерах uvicorn — до N× | Известное ограничение (`client:app/config/settings.py:271-275`) |
| Живой трафик | Ни одна площадка не проверена вживую, canary не запускался | Разрешение владельца на canary (≤ 10 попыток/площадка/сутки) |

## 9. Как проверить

Локально, без сети и без платных API.

1. **Unit-тесты client** (без внешних сервисов):
   `poetry run pytest tests/test_parsing_jobs tests/test_workers tests/test_rabbitmq tests/test_contracts`.
   Ключевые: `tests/test_workers/test_parser_events_worker.py`, `test_outbox_worker.py`,
   `test_retry_dlq.py`, `test_scheduler_worker.py`, `tests/test_parsing_jobs/test_service.py`.
2. **Integration client** — на disposable PostgreSQL, ClickHouse и RabbitMQ:
   `RUN_INTEGRATION=1 poetry run pytest -q tests/integration` (`client/docs/RELEASE_RUNBOOK.md`).
   `tests/integration/test_parsing_lifecycle.py` — версии, повтор, возврат резерва, partial
   и сверка; `test_migrations_and_broker_contract.py` — миграции на head, фикстуры parser через
   RabbitMQ, ack/retry/DLQ.
3. **Unit parser**: `poetry run pytest -m 'not integration'` (с `EXTERNAL_API_MODE=disabled`).
4. **Integration parser** — lease/fencing/fingerprint/повтор итога и атомарная canary-квота
   на disposable PostgreSQL (имя базы обязано кончаться на `_test`):
   `PARSER_INTEGRATION_DATABASE_DSN=… poetry run pytest -m integration --no-cov`
   (`parser/docs/OPERATIONS.md`, раздел «Локальная проверка»; файлы
   `tests/integration/test_postgres_state.py`, `test_rabbitmq_round_trip.py`).
5. **Контрактные фикстуры.** `parse_finished.v2.json`, `content_parsed.v2.json`,
   `platform_target_hosts.v2.json` лежат в `client/tests/fixtures/parser_b80dafc/` и
   `parser/tests/fixtures/contracts/` и должны совпадать побайтно. Проверено 25.09.2026
   `cmp` — совпадают. Client проверяет их в `tests/test_contracts/test_parser_b80dafc_contract.py`.
6. **Вручную на стенде.** Создать задачу через `POST /parsing-jobs`, затем:
   ```sql
   SELECT status, saved_items_count, tokens_spent, admission_reserved_tokens,
          reserved_monthly_tokens + reserved_purchased_tokens AS reserve_left,
          reconciliation_status, reconciliation_delta
   FROM parsing_jobs WHERE id = '<job_id>';
   ```
   После завершения `reserve_left = 0`, а `reconciliation_status = 'consistent'`.

Статус проверки этого раздела: тесты при написании **не запускались** (правило брифа —
только чтение); утверждения сверены с кодом по строкам.

## Расхождения, найденные при сверке

- `project-memory.md` (инвариант 9) и ADR-018: «явная дата снимает предел 30». В коде
  `profile_limit` всегда 1..30 и передаётся парсеру независимо от даты
  (`client:app/services/parser_tasks.py:270`, `:334`); функция `first_run_item_limit`
  (`:92-94`) нигде не вызывается. Верно по коду: предел 30 действует всегда.
- ADR-018: fingerprint включает «отсортированный набор canonical target IDs». В коде —
  нормализованные URL в порядке запроса (`client:app/services/parser_tasks.py:136-147`).
  Web сортирует ссылки сам, поэтому на практике порядок стабилен.
- Статус `cancelled` описан в контракте и web, но client его не ставит.
- Коды ошибок parser (`account_private`, `account_not_found`, `author_mismatch`,
  `author_unverified`, `provider_repeated_token`…) не совпадают со словарём web
  (`private_content`, `not_found`…), поэтому пользователь видит общий текст
  «Не удалось обработать часть данных площадки».
- `parser/docs/RABBITMQ_CONTRACT.md` в таблице кодов ошибок не упоминает `provider_unavailable`,
  хотя parser его отправляет (`parser:app/workers/errors.py:17`).
- Достижение `profile_limit` даёт `reason=max_items_reached` и `truncated=true`
  (`parser:app/workers/content_parser.py:357-359`, `:442-445`), а client считает любой
  `truncated` частичным результатом (`client:app/workers/parser_events_worker.py:338-340`).
  Итог: первый сбор аккаунта с историей длиннее 30 материалов показывается как
  «Частично завершён», хотя ошибок нет.
- `client/docs/token-balance-policy.md` перечисляет статусы сверки без промежуточного
  `reconciling`, который ставит watchdog (`client:app/db/postgres/crud/parsing_jobs.py:240`).
