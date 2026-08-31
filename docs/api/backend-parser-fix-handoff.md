# Хендофф бэкенду: почему парсинг не доходит до данных (2 фикса)

> Контекст для разработчика бэка. Фронт уже полностью подключён к реальному API
> (`/api-v2`), кредиты тест-воркспейсу выданы, `POST /creators/{id}/accounts`
> возвращает **202** и создаёт `user_blogger` со `parsing_status="parsing"`.
> Но `parsing_status` **навсегда остаётся `parsing`**, `content=0`,
> `/analytics/summary` = нули. Ниже — почему и что чинить.

## Симптом
После добавления аккаунта (charlidamelio, TikTok) статус висел `parsing` >150 сек,
`stats` пустые, в ClickHouse ничего не приехало.

## Что реально происходит (собранные факты)

Запущенные контейнеры: `clients_layer_app`, `clients_layer_parser_events_worker`,
`rabbitmq` (порт 5673→5672), `parser-rabbitmq` (порт 5672→5672), `postgres`,
`clickhouse-server`. Миграции `clients_layer_migrate*` = `Exited (0)` — это норма.
**Отдельного контейнера самого парсера/скрапера в стеке нет.**

Очереди (`docker exec rabbitmq rabbitmqctl list_queues name messages`):

| Брокер | Очередь | messages |
|---|---|---|
| `rabbitmq` | `parser.parse_requests` | **1** ← запрос висит, никто не читает |
| `rabbitmq` | `clients_layer.parser_events` | 0 |
| `rabbitmq` | `clients_layer.parser_events.retry` / `.dlq` | 0 |
| `parser-rabbitmq` | `parser.parse_requests` | 0 |

И `clients_layer_app`, и `clients_layer_parser_events_worker` смотрят в **один**
брокер: `RABBITMQ_HOST=rabbitmq`, `RABBITMQ_PORT=5672`.

Лог `clients_layer_parser_events_worker`:
```
aiormq.exceptions.AMQPConnectionError: [Errno 111] Connect call failed ('172.20.0.4', 5672)
WARNING aiormq.connection: Server connection amqp://guest@rabbitmq:5672 was stuck.
        No frames were received in 183 seconds.
INFO   aio_pika.robust_connection: Connection ... closed. Reconnecting after 5 seconds.
```

**Вывод:** clients_layer публикует `parser.parse_requests` в брокер `rabbitmq`, но
**консьюмера этой очереди нет** (парсер не запущен, либо подписан на другой брокер
`parser-rabbitmq`). Поэтому цикл `add → parse → events → ClickHouse` рвётся на
первом шаге. Плюс сам events-worker не может держать соединение с `rabbitmq`.

---

## Фикс 1 — довести `parser.parse_requests` до консьюмера (главный)

Нужно, чтобы запрос на парсинг кто-то читал, и продюсер и консьюмер были на **одном**
брокере. Выбрать одно из:

- **(a)** Запустить сервис-парсер (консьюмер `parser.parse_requests`, продюсер
  `parser.events`) и подписать его на тот же брокер, куда пишет clients_layer
  (`rabbitmq`).
- **(b)** Если парсер штатно живёт на `parser-rabbitmq` — переключить clients_layer
  публиковать туда: `RABBITMQ_HOST=parser-rabbitmq` (и для app, и для worker,
  согласованно), либо развести хосты «команды/события» vs «запросы парсинга».
- **(c)** Оставить два брокера, но настроить **shovel/federation**
  `rabbitmq` ↔ `parser-rabbitmq` для `parser.parse_requests` и `parser.events`.

Решить, какой брокер канонический для парсер-подсистемы, и поставить туда И
продюсера (clients_layer), И консьюмера (парсер). Сейчас они на разных → сообщение
висит.

**Проверка:** после фикса очередь `parser.parse_requests` должна опустошаться
(messages→0), а в `clients_layer.parser_events` должны появляться события от парсера.

## Фикс 2 — залипшее AMQP-соединение events-worker'а

`clients_layer_parser_events_worker` реконнектится по кругу («stuck, no frames in
183s»). Даже когда парсер начнёт слать `parser.events`, worker их не заберёт и не
переведёт `parsing_status` в `done` / не зальёт в ClickHouse.

- Выставить **heartbeat** на AMQP-соединении (aio-pika `connect_robust(..., heartbeat=30)`)
  и таймауты, чтобы «stuck»-соединение падало и пересоздавалось быстрее.
- Проверить сетевую доступность `rabbitmq:5672` из контейнера worker'а
  (`172.20.0.4` в логе — верный ли это IP брокера в docker-сети?).
- После Фикса 1 — перезапустить: `docker restart clients_layer_parser_events_worker`.

**Проверка:** в логе worker'а пропадают AMQPConnectionError; после парсинга
`GET /api-v2/creators/{id}` → `accounts[0].parsing_status="done"`, `stats` заполнены;
`GET /api-v2/creators/{id}/content` → `total>0`; `GET /api-v2/analytics/summary` > 0.

---

## Смежное (не «фикс», но на заметку)
**Кредиты.** Квота лежит в `user_api_tokens` (`monthly_allowance` / `monthly_remaining`
/ `purchased_remaining`, дефолт 0). Пользовательского эндпоинта пополнения нет —
у свежего воркспейса 0 → `POST /creators/{id}/accounts` даёт **402 "Not enough credits"**.
Для теста выдано вручную:
```sql
UPDATE user_api_tokens SET monthly_allowance=5000, monthly_remaining=5000
WHERE user_id = '<owner user id>';
```
Долгосрочно нужен admin/billing-путь начисления кредитов (или дефолтный trial-грант
при регистрации воркспейса).

## Как воспроизвести весь цикл (после фиксов)
```
# 1) грант кредитов тест-юзеру (см. выше)
# 2) добавить аккаунт (или через UI):
curl -XPOST /api-v2/creators/{id}/accounts -H 'Authorization: Bearer <t>' \
     -d '{"url":"https://www.tiktok.com/@charlidamelio"}'   # -> 202
# 3) очередь parser.parse_requests должна уйти в 0, worker обработать событие
# 4) GET /api-v2/creators/{id}/content -> total>0  ; /analytics/summary -> >0
```

---

# 🔴 БЛОКЕР 0 — регистрация падает с 500 (обнаружено 2026-08-31)

**Симптом:** `POST /api-v2/auth/register` → `500 Internal Server Error` на любом теле.
Новый клиент физически не может завести аккаунт: продукт закрыт на входе.

**Причина — рассинхрон ORM и схемы БД.** Модель `user_api_tokens` содержит колонки
`monthly_reserved` и `purchased_reserved`, которых нет в таблице. Трейс:

```
sqlalchemy.exc.ProgrammingError: asyncpg.exceptions.UndefinedColumnError:
column "monthly_reserved" of relation "user_api_tokens" does not exist
[SQL: INSERT INTO user_api_tokens (user_id, monthly_remaining, purchased_remaining,
      monthly_reserved, purchased_reserved, monthly_allowance, spent_total, refilled_at) ...]
```

Фактические колонки в БД (`parser_soc_db`):
`id, user_id, monthly_remaining, purchased_remaining, monthly_allowance, spent_total,
refilled_at, created_at, updated_at` — двух `*_reserved` нет.

`alembic_version` = `e645f3d6f26f`, и это единственная миграция в
`app/db/postgres/alembic/versions/` — то есть колонки добавили в модель,
**а миграцию не написали**.

**Правильное исправление** — новая alembic-ревизия:

```python
def upgrade() -> None:
    op.add_column("user_api_tokens", sa.Column(
        "monthly_reserved", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("user_api_tokens", sa.Column(
        "purchased_reserved", sa.Integer(), nullable=False, server_default="0"))

def downgrade() -> None:
    op.drop_column("user_api_tokens", "purchased_reserved")
    op.drop_column("user_api_tokens", "monthly_reserved")
```

**Разблокировать локально прямо сейчас** (обходной путь, миграцию всё равно нужно написать):

```sql
ALTER TABLE user_api_tokens
  ADD COLUMN IF NOT EXISTS monthly_reserved  integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS purchased_reserved integer NOT NULL DEFAULT 0;
```

**Проверка:** `POST /api-v2/auth/register` → 200 и в ответе `access_token`.

**Заодно про кредиты.** В аудите 2026-07-22 сказано «эндпоинта пополнения нет нигде» —
это больше не так: в API появился `POST /api-v2/internal/workspaces/{workspace_id}/quota/refill`
(`QuotaRefillRequest`). Это снимает прежний блокер «фронт не может пополнить квоту»:
нужен только внешний (не `internal`) маршрут либо доступ к нему из кабинета.

**Расписания воркспейса в API нет.** Таблица `workspace_schedules` в БД есть, но среди
36 маршрутов `/api-v2` нет ни `GET`, ни `PUT /workspace/schedule` — фронтовые
`getSchedule()`/`saveSchedule()` бьют в несуществующий адрес (404). Пока эндпоинта нет,
экран «Настройки → Синхронизация» на сайте честно помечен как неподключённый.
Настройки уровня аккаунта при этом реальны: `PATCH /bloggers/{id}/parsing`
(`is_search_articles`, `first_parsing_date`) и `POST /parsing-jobs` (`user_blogger_id`, `after_date`).
