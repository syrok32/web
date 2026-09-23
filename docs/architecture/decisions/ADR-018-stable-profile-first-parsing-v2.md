# ADR-018 — Устойчивый profile-first parsing v2, URL-fallback и платный refresh

Дата: 2026-09-23 · Статус: **принято владельцем продукта**

## Контекст

Текущий контур уже запускает сбор одного аккаунта через `POST /parsing-jobs`,
outbox и RabbitMQ `event_version: 2`. Парсер отдаёт результаты пакетами по 25,
а первый сбор ограничен 30 материалами. При этом direct URL adapters семи
площадок не достижимы из job; пять profile adapters полностью буферизуют ленту;
API не объясняет partial-success и происхождение материала. Фактический срез —
в [baseline 23.09.2026](../creator-parsing-baseline-2026-09-23.md).

ADR-007 требует оплачивать каждую сохранённую версию метрик. Код `client`,
ADR-012 и текущий RabbitMQ-контракт считают обновление известной ссылки
бесплатным. Это противоречие должно быть снято до изменения кода.

## Проблема

Нужен один предсказуемый запуск, который сначала собирает профиль, затем
точечно добирает явно указанные материалы, не делает лишних платных запросов,
не теряет уже полученную часть при сбое и даёт UI проверяемый итог. Повторная
доставка событий не должна приводить к повторному сохранению или списанию.

## Варианты

1. Оставить только profile parsing и просить пользователя менять дату начала.
2. Делать отдельный parsing job на каждый URL после profile job.
3. Передавать список target URL в тот же job: profile pass первым, затем fallback
   только по отсутствующим canonical IDs.

## Решение

Выбран вариант 3. Он сохраняет один объект прогресса, единый резерв кредитов и
одну область идемпотентности. Вариант 1 не гарантирует наличие конкретного
материала в provider feed. Вариант 2 создаёт гонку между двумя job, дробит
результат и допускает двойную оплату одного материала.

### Вход HTTP

`POST /parsing-jobs` сохраняет прежнее обязательное поле
`user_blogger_id` и получает необязательное `target_urls`:

```json
{
  "user_blogger_id": "6fa686a4-6d3c-4a91-af6d-1cc76b0f341b",
  "target_urls": ["https://platform.example/content/123"]
}
```

- Допускается 0–20 URL. После нормализации дубли удаляются.
- Только `https`/`http`, hostname из allowlist семи поддерживаемых площадок;
  substring-проверка запрещена. Redirect также обязан остаться в allowlist.
- Все URL должны относиться к площадке выбранного аккаунта. Несовпадение всего
  запроса — `422`; несовпадение автора, обнаруженное провайдером, — issue
  конкретной цели без привязки данных.
- Идемпотентный fingerprint включает `user_blogger_id` и отсортированный набор
  canonical target IDs. Тот же `Idempotency-Key` с другим набором — `409`.
- Действует hard limit 50 уникальных принятых версий на job. Первый проход без
  явной даты по-прежнему ограничен 30 profile items; оставшаяся ёмкость доступна
  fallback. Явная дата меняет глубину чтения, но не отменяет hard limit 50.

### Порядок выполнения

1. Profile adapter отдаёт page/item stream, а orchestration формирует transport
   batches по 25. Следующая provider page не запрашивается после stop-decision
   или исчерпания лимита.
2. Parser запоминает canonical IDs, уже встреченные в profile pass.
3. После normal, truncated, partial или failed profile terminal state direct
   adapter вызывается только для target IDs, которых profile не вернул.
4. Ошибка одного target URL не прерывает остальные. Успешные данные сохраняются;
   исходная profile error не маскируется успешным fallback.
5. Threads использует provider API и direct URL adapter. Browser automation,
   cookies и логин/пароль аккаунта не добавляются; provider truncation явно
   возвращается пользователю.

### Состояния и счётчики job

Терминальные состояния: `completed`, `partial`, `failed`, `cancelled`,
`insufficient_credits`. `partial` означает, что хотя бы одна версия сохранена,
но присутствует error или truncation. `failed` — ничего сохранить не удалось.

Ответы `POST/GET /parsing-jobs` аддитивно получают:

| Поле | Источник и смысл |
| --- | --- |
| `discovered` | уникальные canonical IDs, увиденные parser |
| `new` | первые версии материала, сохранённые `client` |
| `updated` | новая принятая версия уже известного материала, даже без изменения чисел |
| `skipped` | дубль внутри job, invalid/mismatched item или элемент сверх лимита |
| `failed` | число profile/target операций, завершившихся ошибкой |
| `charged` | `new + updated`; источник истины — ledger `client` |
| `finish_reason` | стабильный машинный код нормальной остановки |
| `truncated` | профиль или provider остановлен не из-за конца выдачи |
| `issues[]` | безопасные `scope`, `target`, `code`, `message`, `retryable`; без raw provider data |

Нулевое значение — измеренный ноль; недоступное значение — `null` плюс issue.
Raw response, stack trace, токен и provider query string наружу не возвращаются.

### RabbitMQ v2 и provenance

`event_version: 2` сохраняется: текущие consumers уже игнорируют неизвестные
поля, а изменение аддитивное. Обновляются обе канонические копии контракта.

- `parse.requested`: `target_urls` как нормализованные `{url, canonical_id}`.
- `content.parsed.items[]`: обязательные для нового producer
  `external_content_id`, `content_kind`, `collection_source` (`profile` или
  `url_fallback`) и author/account identity, достаточный для проверки владельца.
- `parse.finished`: `discovered_items_count`, parser-level failures,
  truncation и причины. `new/updated/charged` parser не вычисляет.
- Повтор v2-сообщения без новых полей читается по старым правилам; новые поля
  имеют безопасные defaults только на период rolling deploy.

Каноническая идентичность — `(platform, external_content_id)`. У материала
неизменно хранится первое `discovery_source`; каждая версия метрик отдельно
хранит `collection_source`. URL остаётся атрибутом и может меняться.

### Биллинг и идемпотентность

- Каждая принятая версия метрик платная: и новая, и refresh известного материала.
- Внутри одного job ключ `(job_id, platform, external_content_id)` допускает
  ровно одно сохранение и одно списание. Profile/fallback collision и повтор
  RabbitMQ delivery возвращают прежнее решение без второго списания.
- Следующий job создаёт новую платную версию, даже если метрики не изменились:
  стоимость относится к получению свежего снимка, а не к изменению числа.
- При старте резервируется максимум 50 кредитов. Без полного резерва job не
  публикуется и получает `insufficient_credits`; неиспользованный резерв
  возвращается на любом terminal path.
- `accepted_items_count` в `parse.batch_decision` означает число принятого
  префикса batch. Все принятые элементы уже покрыты резервом и оплачиваются;
  число не используется как самостоятельный финансовый ledger.

### Режимы внешней сети

Parser получает обязательный `EXTERNAL_API_MODE`:

- `disabled` — любые provider HTTP calls запрещены;
- `fixture` — только записанные ответы, без DNS/HTTP;
- `canary` — ручной allowlist и максимум 10 HTTP-попыток на provider за
  московские сутки, включая retry;
- `production` — штатный продуктовый трафик, не тестовый canary.

Canary budget хранится concurrency-safe и атомарно резервируется **до** запроса.
CI всегда использует `disabled`/`fixture` и не читает рабочий `.env`.

## Модель данных

Изменения аддитивные:

- `parsing_jobs`: счётчики, `truncated`, безопасный summary/issues и terminal
  reason; `parameters` продолжает хранить нормализованный input snapshot.
- `parsing_job_items` или эквивалентный ledger: уникальный
  `(job_id, platform, external_content_id)`, outcome и charged units. Это
  единственный источник replay-safe settlement.
- `provider_canary_budgets`: provider + московская дата, использованные attempts,
  `UNIQUE(provider, budget_date)` и атомарный conditional increment.
- ClickHouse: `platform`, `external_content_id`, `discovery_source`,
  `collection_source`; новые ключи вводятся совместимой миграцией и
  backfill-стратегией для старых строк по canonical URL parser.

До миграции обязан быть проверен отчёт коллизий backfill. Строки, для которых
canonical ID получить нельзя, сохраняют legacy identity и не сливаются догадкой.

## Последствия и компромиссы

- Решение намеренно делает refresh платным и тем самым заменяет бесплатную
  семантику ADR-012/current code; ADR-007 остаётся исходным правилом оплаты.
- Hard limit 50 ограничивает стоимость и latency, но большой backfill требует
  нескольких job.
- Provider failure может дать полезный partial result через direct URLs, но UI
  обязан показать обе стороны результата.
- Новые поля требуют rolling deploy: сначала tolerant consumer/migrations,
  затем producer, затем web.

## Проверка решения

- Contract tests v1/v2 rolling compatibility и deterministic batch replay.
- Integration: profile hit не вызывает direct API; miss вызывает один fallback;
  profile failure + успешный fallback даёт `partial`.
- Billing: new, refresh, batch replay, profile/fallback collision, refund и
  insufficient reserve.
- Platform fixtures для семи площадок доказывают early stop, pagination,
  retry, private/deleted/truncated и author mismatch.
- Canary test атомарно разрешает десять попыток и запрещает одиннадцатую.

## Что может потребовать пересмотра позднее

- Максимумы 20/50 после фактических cost/latency измерений.
- Отдельный точечный refresh job, если появится самостоятельный пользовательский
  сценарий вне profile-first запуска.
- Threads browser-fallback — только новым ADR по секретам и рискам; текущим
  решением он явно исключён.
