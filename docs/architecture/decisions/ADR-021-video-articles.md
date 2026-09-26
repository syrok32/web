# ADR-021 — Артикулы роликов: одна строка на пару «ролик × артикул»

Дата: 2026-09-26 · Статус: **принято владельцем продукта 26.09.2026** (вариант B, условие — «чтобы работало быстро», см. раздел «Производительность»)

Основание: [final-gap-analysis-2026-09-26.md](../../development/final-gap-analysis-2026-09-26.md) §1.

## Контекст

В одном ролике креатор упоминает 5–6 товаров WB. Сейчас `parser` находит артикулы теми же
регулярками, что и MVP (`parser/app/messengers/services/articles_services.py:34-36`:
`\b\d{6,}\b`, `WW…`, `YM…`) и присылает их одной строкой через запятую. `client` кладёт эту
строку в ClickHouse `parsed_content.article String` (`client/app/db/clickhouse/migrations/001_create_parsed_content_table.sql:6`).
Аналитика продуктов на каждом запросе разворачивает её через `splitByChar(',')` + `arrayJoin`
(`client/app/db/clickhouse/crud/product_analytics.py:19,30-61`).

Справочник продуктов и артикулов лежит в Postgres (`products`, `product_articles` с UNIQUE
`(workspace_id, article)`). Метрики роликов живут в ClickHouse.

## Проблема

При хранении строкой нельзя:
- поправить артикулы конкретного ролика вручную: повторный парсинг перезапишет правку, как в MVP
  (`MVP/app/.../videos/service.py:557`);
- отметить, откуда взят артикул (ссылка, хэштег `WW`, словарь, «голые» цифры) и насколько
  ему можно верить. Сейчас телефон или дата `20250101` становятся «артикулом»;
- проверить существование товара и хранить результат проверки;
- гарантировать уникальность пары на уровне схемы и дёшево искать «все ролики с артикулом X».

## Варианты

### Вариант A — Postgres `content_articles` как источник истины + зеркало в ClickHouse

```
content_articles (Postgres)
  id                 uuid PK
  workspace_id       uuid FK → workspaces         NOT NULL
  user_blogger_id    uuid FK → user_bloggers      NOT NULL
  content_link       text                         NOT NULL   -- ключ ролика, как в CH
  article            varchar(32)                  NOT NULL   -- ВЕРХНИЙ регистр (В-11)
  product_article_id uuid FK → product_articles   NULL
  source             enum(link, prefixed, dictionary, digits, manual) NOT NULL
  status             enum(active, removed)        NOT NULL
  verification       enum(unverified, valid, invalid) NOT NULL DEFAULT 'unverified'
  edited_by          uuid FK → users NULL
  first_seen_at, last_seen_at timestamptz
  UNIQUE (user_blogger_id, content_link, article)
  INDEX (workspace_id, article)
```

Изменения зеркалируются в ClickHouse через outbox, чтобы аналитика делала JOIN локально.

### Вариант B — ClickHouse `content_articles`, одна строка на пару (**рекомендуется**)

```sql
CREATE TABLE content_articles
(
    workspace_id    UUID,
    user_blogger_id UUID,
    link            String,                    -- ключ ролика, как в parsed_content
    article         LowCardinality(String),    -- ВЕРХНИЙ регистр
    source          Enum8('link'=1,'prefixed'=2,'dictionary'=3,'digits'=4,'manual'=5),
    status          Enum8('active'=1,'removed'=2),
    verification    Enum8('unverified'=0,'valid'=1,'invalid'=2),
    edited_by       Nullable(UUID),
    version         UInt64,                    -- приоритет правки, см. ниже
    updated_at      DateTime64(3, 'Europe/Moscow'),
    PROJECTION p_by_article (SELECT * ORDER BY workspace_id, article, user_blogger_id, link)
)
ENGINE = ReplacingMergeTree(version)
ORDER BY (user_blogger_id, link, article);
```

- Уникальность пары обеспечивает ключ `ORDER BY` и `ReplacingMergeTree`: при чтении используется `FINAL`
  или `argMax`, как уже сделано для `parsed_content`.
- **Ручная правка всегда важнее парсера:** `version = updated_at_ms + (source='manual' ? 2^62 : 0)`.
  Парсер никогда не перебьёт строку с `source='manual'`.
- При повторном парсинге ролика воркер пишет `active` для найденных артикулов и `removed` для
  прежних автоматических, которых больше нет. Ручные строки он не трогает.
- Колонка `parsed_content.article` остаётся сырым ответом парсера на переходный период,
  аналитика переключается на `content_articles`.

## Сравнение

| Критерий | A: Postgres + зеркало | B: ClickHouse |
| --- | --- | --- |
| Сложность разработки | выше: таблица, outbox-событие, зеркало, согласованность двух копий | ниже: одна таблица рядом с `parsed_content`, воркер уже пишет в CH |
| Стоимость поддержки | две копии, риск рассинхрона | одна копия |
| Масштабируемость | ~1–5 млн строк Postgres выдержит, но JOIN с метриками — только через зеркало | CH рассчитан на такие объёмы, JOIN с метриками локальный |
| Безопасность и целостность | настоящие FK и UNIQUE, транзакции | FK нет, уникальность «в конечном счёте» (после слияния частей); workspace проверяется в коде |
| Скорость MVP | медленнее | быстрее |
| Риски | рассинхрон зеркала = неверные продажи по продукту | нужно помнить про `FINAL`/`argMax`; ручные правки без транзакций |

## Решение (предлагаемое)

Вариант **B**. Извлечение улучшаем в `parser` (этап A1 плана), таблица и запись — в `client` (A2),
аналитика и ручная правка — A3, UI — A4, проверка через WB — A5.

Правила извлечения v2 (A1):
1. **Ссылки:** `wildberries.ru|wb.ru/catalog/(\d{6,10})`, `ozon.ru/product/[^/\s]*-(\d{6,12})` → `source=link`.
2. **Префиксы:** `#?WW\d{6,}`, `#?YM\d{6,}` → `source=prefixed`.
3. **Словарь** `content_keys` (`wb_article`) → `source=dictionary`.
4. **Голые цифры:** `\b\d{6,10}\b` → `source=digits`, кроме стоп-списка:
   даты `(19|20)\d{6}`, телефоны `(7|8)9\d{9}` и соседство со словами «тел», «ИНН», «промокод».
5. Текст собирается как `title + "\n" + description`. Закреплённый комментарий — отдельная задача
   по площадкам, где он доступен.
6. Дедупликация внутри ролика по нормализованному (ВЕРХНЕМУ) значению. Если артикул найден
   несколькими способами, побеждает самый надёжный источник: `link > prefixed > dictionary > digits`.

Пример для ролика с 6 артикулами — описание:
`Всё с WB: wildberries.ru/catalog/123456789/detail.aspx #WW1234567 234567890, 345678901 · 456789012 и 567890123. Тел 89161234567`
→ 6 строк: `123456789 (link)`, `WW1234567 (prefixed)`, `234567890`, `345678901`, `456789012`, `567890123 (digits)`.
Телефон отсекается стоп-списком.

## Производительность (условие владельца «чтобы работало быстро»)

Цели: p95 < 300 мс для карточки продукта и строки ролика при ~3 млн строк `content_articles`,
запись пар не замедляет обработку `content.parsed`.

| Запрос | Как сделать быстрым |
| --- | --- |
| Артикулы ролика / страницы ленты | префикс первичного ключа `(user_blogger_id, link)` — точечное чтение; для страницы из 50 роликов — один запрос `WHERE (user_blogger_id, link) IN (...)` |
| Ролики продукта / по артикулу | `PROJECTION p_by_article (SELECT * ORDER BY workspace_id, article, user_blogger_id, link)` — ClickHouse сам читает проекцию при фильтре по `workspace_id, article`; bloom-индекс больше не нужен |
| Актуальное состояние без `FINAL` на больших диапазонах | `argMax(status, version)` + `GROUP BY (user_blogger_id, link, article)` поверх уже отфильтрованного по ключу набора; `FINAL` только в точечных чтениях |
| Суммы метрик по продукту | сначала отобрать пары из проекции (обычно сотни–тысячи роликов), затем `JOIN` с `parsed_content` по `(user_blogger_id, link)` — ключ сортировки обеих таблиц совпадает |
| Запись | воркер пишет пары пачкой (один `INSERT` на сообщение `content.parsed`, до 6 строк на ролик), без чтения перед записью, кроме выборки прежних автоматических артикулов ролика по первичному ключу |
| Слияния | партиционирование не нужно (объём мал); `OPTIMIZE ... FINAL` не запускаем по расписанию |

Проверка: нагрузочный тест в A2 — сгенерировать 3 млн пар, замерить три запроса выше
(`system.query_log.query_duration_ms`), порог 300 мс записать в тест.

## Почему выбрано это решение

- Метрики роликов, история и аналитика продуктов уже живут в ClickHouse. Связь «ролик × артикул»
  нужна почти только аналитике, поэтому держим её рядом с данными.
- Приоритет ручной правки через `version` решает главную беду MVP (правка затирается) без транзакций.
- Меньше движущихся частей, чем в варианте A, при том же качестве для пользователя.

## Последствия и компромиссы

- Нужен backfill: разложить существующие `parsed_content.article` в пары с `source='digits'`
  (или `prefixed`) и `verification='unverified'`.
- Все запросы к `content_articles` должны использовать `FINAL`/`argMax` и фильтр по `workspace_id`.
  Добавить это в чек-лист ревью.
- Удаление креатора или аккаунта: строки удаляются тем же механизмом, что и `parsed_content`
  (TTL 2 года плюс удаление по `user_blogger_id`).
- Объём: 159 аккаунтов × ~1–3 тыс. роликов × 1–6 артикулов ≈ 0,5–3 млн строк. Для CH это мало.
- Частые запросы: артикулы ролика (по ключу), ролики продукта (через проекцию `p_by_article`), сумма метрик по продукту (JOIN с `parsed_content` / `content_metrics_daily`).

## Что может потребовать пересмотра позднее

- Если ручные правки станут юридически значимыми (выплаты креаторам по артикулам) и
  понадобятся транзакции и строгий аудит — переносим ручной слой в Postgres (вариант A для `source=manual`).
- Если WB-проверка (A5) будет давать много `invalid` на `digits` — отключаем источник `digits`
  по умолчанию и оставляем его как режим (аналог MVP-флага `searchArticuls`).
- Когда появится В-12 (выбор эндпоинта WB), статус `verification` будет заполняться автоматически.
