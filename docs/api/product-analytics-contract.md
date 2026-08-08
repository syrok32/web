# Контракт «Контент × Продукты × Продажи» для clients-layer (`/api-v2`)

**Дата:** 2026-08-08
**Статус:** к реализации на бэкенде (фронт уже написан под этот контракт)
**Кому:** разработчику clients-layer
**Связанные документы:**
- дизайн фронта — `docs/superpowers/specs/2026-07-22-content-product-analytics-design.md`
- источник правды по данным — `parsersocialmedia-develop/docs/superpowers/specs/2026-07-06-content-product-dashboard-design.md`
- план витрин с готовым SQL — `parsersocialmedia-develop/docs/superpowers/plans/2026-07-14-content-product-dashboard.md`
- предыдущие расхождения фронт↔бэк — `docs/api/frontend-backend-gaps-2026-07-10.md`

---

## 1. Зачем это нужно

Сайт сегодня отвечает только на вопрос «как работают креаторы»: просмотры, ER, сколько
роликов сняли. Данных, ради которых заказчик всё это затевал, в UI нет вообще —
**какие продукты продаются и почему**. Каноничный пример из спеки: креатор снял
300 роликов с инозитолом → 280 заказов; про коллаген сняли 5 роликов → 3 заказа.
Без витрины это читается как «коллаген плохо продаётся», а на самом деле про него
просто почти не снимают — вывод меняется на противоположный. В ClickHouse эти
цифры уже есть (4 витрины), в UI фронт уже написан (раздел «Продукты», карточка
продукта, экран «Контент × Продукты», реальный экран «Продажи WB»). Не хватает
**девяти роутов-проекций в clients-layer**, которые отдадут витрины наружу. Пока их
нет, все эти экраны честно показывают баннер «витрина не подключена» и ни одной
цифры (см. §7).

---

## 2. Контур

```
браузер (SPA)  →  clients-layer  /api-v2  (JWT bearer)  →  ClickHouse (views)
```

Сайт **не** ходит в парсер напрямую — иначе появляется второй контур авторизации и
CORS. Фронт зовёт роуты ниже через тот же `http()`, что и остальной API
(`src/api/products.ts`, Bearer + автоматический refresh на 401 + `ApiError`).

---

## 3. Откуда брать данные — витрины ClickHouse

Витрины создаются миграциями `013_create_product_articles.sql` (таблица) и
`014_create_content_product_views.sql` (4 view) в `parsersocialmedia-develop`.
Clients-layer **только читает** их, ничего не пересчитывает по-своему.

### 3.1 `product_articles` — физическая таблица-справочник (пишем сюда)

Одна строка = один артикул. Продукт с 4 артикулами → 4 строки.
Engine `ReplacingMergeTree ORDER BY (user_name, product_name, article)`.

| Колонка | Тип | Смысл |
| --- | --- | --- |
| `user_name` | `LowCardinality(String)` | клиент (воркспейс) — **ключ изоляции** |
| `product_name` | `String` | название продукта («Инозитол») |
| `parent_article` | `String` | обычный/родительский артикул (главная карточка WB), продублирован во все строки продукта; `''` если у продукта только подмены |
| `article` | `String` | артикул этой строки, **нормализованный** (`lower(trim)`) — ключ JOIN с роликами и продажами |
| `article_type` | `Enum8('parent'=1,'substitution'=2)` | обычный / подменный |
| `created_at` | `DateTime('Europe/Moscow')` | |

### 3.2 `product_dim` — справочник + бренд (VIEW)

`product_articles` + бренд, подтянутый по `parent_article` из `products_stats`
(`argMax(brand_name, date)`) с фоллбэком на `wb_product_detailed_metrics`.

Колонки: `user_name`, `brand`, `product_name`, `parent_article`, `article`, `article_type`.

Если `parent_article` пуст или ещё не встречался в wb-таблицах → `brand = ''`.
Это **не ошибка**, а индикатор: UI показывает «бренд не определён».

### 3.3 `content_videos` — 1 строка = 1 ролик (VIEW)

Дедуп `parsed_content` по `link` через `argMax(..., created_at)`.

Колонки: `link`, `content_date`, `month`, `week`, `creator_fullname`,
`creator_username`, `platform`, `views`, `likes`, `comments`, `shares`,
`has_substitution` (`UInt8` — есть ли среди токенов артикул на `ww`).

Здесь лежат **все** ролики, в том числе без артикулов и с артикулами, которых нет
в справочнике. Именно поэтому «всего роликов» считается отсюда, а не из mentions.

### 3.4 `content_product_mentions` — 1 строка = ролик × продукт (VIEW)

Дедуп роликов → `arrayJoin` токенов артикула → `INNER JOIN product_dim ON token = article`
→ `GROUP BY link, brand, product_name` (несколько артикулов одного продукта в одном
ролике схлопываются в одну строку).

Колонки: `link`, `content_date`, `month`, `week`, `creator_username`,
`creator_fullname`, `platform`, `brand`, `product_name`, `parent_article`,
`views`, `likes`, `comments`, `shares`.

### 3.5 `product_sales_daily` — продажи по продукту за день (VIEW)

Дедуп `products_stats` по `(nm_id, date)`; ключи строки —
`[lower(trim(vendor_code)), toString(nm_id)]` (покрывает и подменный, и обычный
артикул) → `INNER JOIN product_dim` → `GROUP BY brand, product_name, record_date`.

Колонки: `record_date`, `brand`, `product_name`, `orders` (`order_count`),
`order_sum`, `buyouts` (`buyout_count`), `buyout_sum`, `carts` (`cart_count`),
`card_opens` (`open_count`).

### 3.6 `product_id` — как получить идентификатор, которого нет в витринах

В витринах нет суррогатного `id`, но фронту он нужен для `/products/{id}` и
`/analytics/products/{id}/videos`. Берём **детерминированный** id от ключа
агрегации — считается и в SELECT, и в WHERE, лишних таблиц не заводим:

```sql
lower(hex(MD5(concat(user_name, '\x1f', brand, '\x1f', product_name)))) AS product_id
```

Обратное разрешение `id → (brand, product_name)`:

```sql
SELECT brand, product_name, parent_article
FROM product_dim
WHERE user_name = {user_name:String}
  AND lower(hex(MD5(concat(user_name, '\x1f', brand, '\x1f', product_name)))) = {id:String}
LIMIT 1
```

Требования:
- **один и тот же `product_id` во всех роутах** (`/products`, `/analytics/products`,
  `/analytics/products/daily`) — фронт джойнит списки по нему;
- `id` артикула (`articles[].id`) — можно отдавать сам нормализованный артикул:
  внутри клиента он уникален, фронт использует его только как React-ключ;
- **побочный эффект:** при переименовании продукта `product_id` меняется. Это
  допустимо — после `PATCH` фронт перезагружает список. Если нужен неизменяемый id,
  добавьте физическую колонку `product_id UUID` в `product_articles` и скажите
  фронту (в контракте изменится только источник поля, форматы не поедут).

### 3.7 Изоляция по воркспейсу — обязательно проверить перед реализацией

`product_dim` содержит `user_name` (клиент), а `content_videos` — **нет**: в
`parsed_content` поле `user_name` означает username креатора и в витрине
переименовано в `creator_username`. Отсюда:

- `content_product_mentions` и `product_sales_daily` получаются через
  `INNER JOIN product_dim`, поэтому их **можно** ограничить клиентом — но только
  если пробросить `d.user_name` в SELECT витрины (сейчас его там нет →
  **нужна правка миграции 014**, добавить `any(d.user_name) AS user_name` в mentions
  и `user_name` в `product_sales_daily`);
- `content_videos` (нужна для §5.9 «покрытие») клиента не знает вообще →
  ограничивать списком `creator_username` воркспейса либо добавить в витрину
  `client` из `parsed_content`.

**Без этого любой роут ниже утечёт данные чужого клиента.** Это блокер №1;
если правка витрин невозможна — согласуйте с фронтом, как ограничивать выборку.

Маппинг «воркспейс → `user_name`» уже используется другими `/analytics/*` роутами —
переиспользуйте его, новый не заводите.

---

## 4. Общие правила

| Правило | Значение |
| --- | --- |
| База | `/api-v2` (тот же хост и префикс, что у `/creators`, `/analytics/summary`) |
| Авторизация | `Authorization: Bearer <access_token>`, как везде |
| Регистр полей | **snake_case** — как в остальном clients-layer |
| Даты в запросе | `from`, `to` — ISO `yyyy-mm-dd`, **обе границы включительно** |
| Даты в ответе | ISO `yyyy-mm-dd` (без времени и таймзоны) |
| Пустой результат | `200` + `[]` / `{"total":0,"items":[]}` — **никогда не 404** |
| Роут не реализован | `501` (см. §7 — фронт покажет баннер) |
| Ошибки | форма FastAPI: `{"detail":"текст"}` или `{"detail":[{loc,msg,type}]}` для 422 |
| Числа | счётчики — целые; `order_sum` / `buyout_sum` — рубли, `float` (как в `products_stats`) |
| `platform` | код из `TT \| YT \| IG \| VK \| TH \| PI` (см. §8, п. 2) |

Фронт шлёт **`from` / `to`** (не `date_from` / `date_to`, как в старых
`/analytics/content`). Если для единообразия хочется старые имена — принимайте оба,
но `from`/`to` обязаны работать.

---

## 5. Эндпоинты

### 5.1 `GET /products` — список продуктов воркспейса

| Параметр | Тип | По умолчанию | Смысл |
| --- | --- | --- | --- |
| `q` | `string?` | — | поиск по названию/артикулу (необязателен для MVP) |
| `limit` | `int` | 200 | справочник ручной и маленький |
| `offset` | `int` | 0 | |

```json
{
  "total": 2,
  "items": [
    {
      "id": "8f1c0b0f4a9d4e2fa3b7c1d0e5f60912",
      "brand": "Optimum System",
      "product_name": "Инозитол",
      "parent_article": "12345678",
      "articles": [
        { "id": "12345678", "art": "12345678", "article_type": "parent" },
        { "id": "ww30001",  "art": "ww30001",  "article_type": "substitution" },
        { "id": "ww30002",  "art": "ww30002",  "article_type": "substitution" }
      ]
    },
    {
      "id": "b21d77aa0c3f4b8e9a15d2c48e770f31",
      "brand": "",
      "product_name": "Коллаген",
      "parent_article": "",
      "articles": [
        { "id": "ww40001", "art": "ww40001", "article_type": "substitution" }
      ]
    }
  ]
}
```

```sql
SELECT
    lower(hex(MD5(concat(user_name, '\x1f', brand, '\x1f', product_name)))) AS id,
    brand, product_name, any(parent_article) AS parent_article,
    groupArray(article)      AS articles,
    groupArray(article_type) AS article_types
FROM product_dim
WHERE user_name = {user_name:String}
GROUP BY user_name, brand, product_name
ORDER BY brand, product_name
```

Ошибки: `401` · `500` · `501` (пока витрин нет).

### 5.2 `POST /products` — создать продукт

```json
{
  "product_name": "Инозитол",
  "articles": [
    { "art": "12345678", "article_type": "parent" },
    { "art": " WW30001 ", "article_type": "substitution" }
  ]
}
```

Обработка на сервере (клиенту не доверяем):
1. `product_name` — `trim`, 1–500 символов, не пустой;
2. каждый `art` — `lower(trim)`, пустые отбрасываем, **1–4 артикула** после чистки;
3. `article_type` **вычисляется сервером** по префиксу `ww` и перезаписывает
   присланное клиентом значение (фронт присылает подсказку, источник правды — сервер);
4. `parent_article` = первый артикул с типом `parent`, иначе `''`;
5. запись идемпотентна по продукту:
   `ALTER TABLE product_articles DELETE WHERE user_name = %(u)s AND product_name = %(p)s`,
   затем `INSERT` (как у `blogger_articles`);
6. `brand` не принимаем и не пишем — он подтягивается витриной автоматически.

`201` + объект `Product` (та же форма, что в `items[]` выше). Сразу после создания
`brand` часто `""` (wb-снапшот по этому `parent_article` ещё не приезжал) — так и
отдавайте, UI покажет «бренд не определён».

> **Важно:** ответ собирайте из нормализованного payload, **не** читайте обратно из
> ClickHouse сразу после записи — мутация `DELETE` асинхронная, а `ReplacingMergeTree`
> схлопывается не мгновенно; чтение вернёт устаревшие строки.

Ошибки:

| Код | Когда |
| --- | --- |
| `409` | продукт с таким `product_name` у клиента уже есть |
| `409` | один из артикулов уже привязан к другому продукту (иначе ролик уедет в два продукта и удвоит упоминания) |
| `422` | пустое название, 0 или >4 артикулов, дубли артикулов внутри запроса |
| `401` / `500` / `501` | стандартно |

### 5.3 `GET /products/{id}` — карточка продукта

Ответ — один объект `Product` (форма из §5.1).
Ошибки: `404` (нет такого продукта у клиента) · `401` · `403` · `500` · `501`.

> Фронт трактует `404` так же, как «витрина не подключена» (баннер) — это осознанный
> компромисс модуля `products.ts`. Поэтому `404` возвращаем **только** на реально
> отсутствующий продукт, а «данных за период нет» — это всегда `200` + пустой массив.

### 5.4 `PATCH /products/{id}` — переименовать / переписать артикулы

```json
{ "product_name": "Инозитол 500", "articles": [{ "art": "12345678" }, { "art": "ww30003" }] }
```

- поля необязательные, но пустое тело → `422`;
- `articles` — **полная замена** списка (не merge): удаляем все строки продукта и
  вставляем новые, правила нормализации те же, что в §5.2;
- при смене названия удалять надо по **старому** `product_name` (резолвится из `id`).

`204 No Content` (фронт после успеха перезагружает список — `product_id` мог
измениться, см. §3.6).
Ошибки: `404` · `409` (новое имя занято / артикул у другого продукта) · `422`.

### 5.5 `DELETE /products/{id}`

`ALTER TABLE product_articles DELETE WHERE user_name = %(u)s AND product_name = %(p)s`.
`204 No Content`, тела нет.
Ошибки: `404` · `401` · `403` · `500` · `501`.

### 5.6 `GET /analytics/products` — сводка по продуктам (главная витрина)

| Параметр | Тип | Обяз. | Смысл |
| --- | --- | --- | --- |
| `from` | `date` | да | начало периода, включительно |
| `to` | `date` | да | конец периода, включительно |
| `brand` | `string?` | нет | точное совпадение; **пустая строка** (`?brand=`) = «бренд не определён»; отсутствие параметра = без фильтра |

```json
[
  {
    "product_id": "8f1c0b0f4a9d4e2fa3b7c1d0e5f60912",
    "brand": "Optimum System",
    "product_name": "Инозитол",
    "videos": 300,
    "mentions": 300,
    "views": 4820000,
    "card_opens": 51200,
    "carts": 9800,
    "orders": 280,
    "buyouts": 214,
    "order_sum": 1204000.0,
    "buyout_sum": 903100.0
  },
  {
    "product_id": "b21d77aa0c3f4b8e9a15d2c48e770f31",
    "brand": "",
    "product_name": "Коллаген",
    "videos": 5,
    "mentions": 5,
    "views": 41200,
    "card_opens": 820,
    "carts": 140,
    "orders": 3,
    "buyouts": 2,
    "order_sum": 8900.0,
    "buyout_sum": 5600.0
  }
]
```

Продукт, у которого в периоде есть продажи, но нет роликов (или наоборот),
**обязан присутствовать** с нулями во второй части — это и есть ответ на вопрос
заказчика. Поэтому `FULL OUTER JOIN`, не `INNER`:

```sql
WITH
  m AS (
    SELECT brand, product_name,
           countDistinct(link) AS videos,
           count()             AS mentions,
           sum(views)          AS views
    FROM content_product_mentions
    WHERE user_name = {user_name:String}
      AND content_date BETWEEN {from:Date} AND {to:Date}
    GROUP BY brand, product_name
  ),
  s AS (
    SELECT brand, product_name,
           sum(card_opens) AS card_opens, sum(carts)      AS carts,
           sum(orders)     AS orders,     sum(buyouts)    AS buyouts,
           sum(order_sum)  AS order_sum,  sum(buyout_sum) AS buyout_sum
    FROM product_sales_daily
    WHERE user_name = {user_name:String}
      AND record_date BETWEEN {from:Date} AND {to:Date}
    GROUP BY brand, product_name
  )
SELECT ... FROM m FULL OUTER JOIN s USING (brand, product_name)
ORDER BY orders DESC, videos DESC
```

Сортировка по умолчанию — `orders DESC, videos DESC` (фронт всё равно умеет
сортировать сам, но детерминированный порядок нужен для стабильного рендера).

Ошибки: `422` (нет `from`/`to`, `from > to`, кривой формат даты) · `401` · `500` · `501`.

### 5.7 `GET /analytics/products/daily` — дневная динамика продукта

| Параметр | Тип | Обяз. | Смысл |
| --- | --- | --- | --- |
| `product_id` | `string` | да | id из §3.6 |
| `from` / `to` | `date` | да | период, включительно |

```json
[
  { "date": "2026-06-22", "product_id": "8f1c…0912", "videos": 12, "mentions": 12, "orders": 9,  "buyouts": 6 },
  { "date": "2026-06-23", "product_id": "8f1c…0912", "videos": 0,  "mentions": 0,  "orders": 4,  "buyouts": 3 },
  { "date": "2026-06-24", "product_id": "8f1c…0912", "videos": 7,  "mentions": 7,  "orders": 11, "buyouts": 8 }
]
```

- **дни без данных отдаём нулями, а не пропускаем** — иначе график «ролики vs заказы»
  врёт по оси X. В ClickHouse проще всего
  `ORDER BY date WITH FILL FROM {from:Date} TO {to:Date} + 1 STEP 1`;
- `videos`/`mentions` — из `content_product_mentions` по `content_date`;
  `orders`/`buyouts` — из `product_sales_daily` по `record_date`; склейка по дате
  `FULL OUTER JOIN`;
- порядок — по дате возрастанию.

Ошибки: `422` (нет `product_id`/дат) · `404` (продукта нет) · `401` · `500` · `501`.

### 5.8 `GET /analytics/products/{id}/videos` — ролики с упоминанием продукта

| Параметр | Тип | По умолчанию | |
| --- | --- | --- | --- |
| `from` / `to` | `date` | обязательны | период, включительно |
| `limit` | `int` | 100 | максимум 500 |
| `offset` | `int` | 0 | |

```json
[
  {
    "link": "https://www.tiktok.com/@dimaloseff/video/7412345678901234567",
    "date": "2026-06-22",
    "creator": "Дима Лосев",
    "creator_username": "dimaloseff",
    "platform": "TT",
    "views": 128400,
    "likes": 9100,
    "comments": 310,
    "shares": 220
  }
]
```

- `creator` = `creator_fullname`, а если пусто — `creator_username` (фронт показывает
  одну колонку «автор» и сам подставлять фоллбэк не должен);
- источник — `content_product_mentions` с фильтром по `(brand, product_name)`,
  разрешённым из `{id}`; порядок `content_date DESC, views DESC`.

Ошибки: `404` (продукта нет) · `422` · `401` · `500` · `501`.

### 5.9 `GET /analytics/content-coverage` — покрытие контента справочником

| Параметр | Тип | Обяз. |
| --- | --- | --- |
| `from` / `to` | `date` | да |

```json
{ "total_videos": 1840, "with_articles": 1512, "with_substitution": 640 }
```

```sql
SELECT
  (SELECT count()            FROM content_videos
    WHERE content_date BETWEEN {from:Date} AND {to:Date} /* + фильтр клиента, §3.7 */)         AS total_videos,
  (SELECT countDistinct(link) FROM content_product_mentions
    WHERE user_name = {user_name:String} AND content_date BETWEEN {from:Date} AND {to:Date})   AS with_articles,
  (SELECT countIf(has_substitution) FROM content_videos
    WHERE content_date BETWEEN {from:Date} AND {to:Date} /* + фильтр клиента */)               AS with_substitution
```

- `total_videos` — из `content_videos` (там уже 1 строка = 1 ролик, `count()` достаточно);
- `with_articles` — **`countDistinct(link)`**, а не `count()`: ролик с тремя
  продуктами даёт три строки в mentions, но это один ролик;
- непокрытые ролики фронт считает сам: `total_videos − with_articles`;
- `with_substitution` — сколько роликов вообще содержат подменный артикул
  (независимо от того, заведён он в справочнике или нет).

Ошибки: `422` · `401` · `500` · `501`.

---

## 6. Правила подсчёта (соблюдать дословно)

1. **Ролики ≠ упоминания.** «Ролики» = `COUNT(DISTINCT link)`, один ролик = 1, даже
   если в нём три продукта. «Упоминания» = `count()` в `content_product_mentions`:
   ролик с тремя продуктами даёт +1 каждому. В UI эти метрики стоят рядом и
   подписаны — если бэкенд посчитает иначе, расхождение увидит заказчик.
2. **В строке продукта `videos == mentions`** — по построению витрины
   (`GROUP BY link, brand, product_name` схлопывает несколько артикулов одного
   продукта). Расходятся они **только в итоге по всем продуктам**: `sum(mentions)`
   больше честного `countDistinct(link)`. Поэтому «всего роликов» в шапке экрана
   берётся из `/analytics/content-coverage.with_articles`, а не суммированием
   колонки — оба поля всё равно отдаём, чтобы фронт не считал сам.
3. **Ключ агрегации — пара `(brand, product_name)`.** Продукты с одинаковым названием
   у разных брендов **не складываются**. Группировка только по названию — ошибка.
4. **Нормализация артикула — `lower(trim)`** при загрузке (Python) и в SQL
   (`lower(trimBoth(...))`) для чужих таблиц. Связь ролика с продуктом — только по
   точному нормализованному артикулу.
5. **Подменный артикул — тот, что начинается на `ww`** (после `lower()`), остальные —
   `parent`. Тип определяет сервер, не клиент.
6. **Пустой бренд — валидное состояние**, не ошибка: `parent_article` пуст или ещё не
   встречался в wb-таблицах. Отдаём `""`, UI пишет «бренд не определён». Не
   подставляйте заглушки вроде `"unknown"` — фронт различает именно пустую строку.
7. **Артикул, которого нет в справочнике,** в mentions не попадает; ролик остаётся в
   `content_videos` — разница видна в блоке покрытия. Ничего не «дозаводим» на лету.
8. **Деления на ноль в конверсиях не делает бэкенд** — конверсии считает фронт и при
   нулевом знаменателе рисует «—». Не присылайте `NaN`, `Infinity` или `null` вместо
   числа: счётчики всегда числа, ноль — это `0`.
9. **Периоды включительны с обеих сторон** (`BETWEEN from AND to`). Если фронт
   прислал `from = to`, это один день, а не пустая выборка.

---

## 7. Что фронт делает, пока эндпоинтов нет

Модуль `src/api/products.ts` устроен так, что **отсутствие роута — легальное
состояние**, а не падение:

| Ответ бэкенда | Что вернёт геттер | Что увидит пользователь |
| --- | --- | --- |
| `501` / `404` / `405` на самом роуте | `null` | баннер **«витрина не подключена»**, ни одной цифры |
| `200` + `[]` / `{"items":[]}` | `[]` | обычное пустое состояние: «Данных за период нет» / CTA «создать продукт» |
| `200` + данные | данные | нормальный экран |
| `401` | — | тихий `refresh`, при неудаче — разлогин (общий механизм `http()`) |
| `403` / `409` / `422` / `500` | `ApiError` | `ErrorState` с текстом из `detail` и кнопкой «Повторить» |

Из этого следуют два жёстких требования к бэкенду:

- **никогда не отдавайте `404` вместо пустого результата.** «Продуктов ещё не
  завели» и «за период нет роликов» — это `200` + `[]`. `404` фронт покажет как
  «витрина не подключена», и пользователь решит, что сломан бэкенд;
- **пока роут не реализован — отдавайте `501 Not Implemented`**, а не заглушку с
  нулями. Правило проекта: реальные данные или честный ноль, никаких выдуманных
  чисел (то же, что записано в `frontend-backend-gaps-2026-07-10.md`).

---

## 8. Что надо согласовать до реализации

1. **Изоляция по клиенту (§3.7)** — блокер. `content_videos` не знает клиента, в
   `content_product_mentions` / `product_sales_daily` нет `user_name` в SELECT.
   Нужна правка миграции 014 либо согласованный обходной фильтр.
2. **Значения `platform`.** В ClickHouse лежат `TIK_TOK`, `YOUTUBE`, `INSTAGRAM`,
   `THREADS`, `VK`, а также `LIKEE`, `DZEN`, `TELEGRAM`, `YAPPY` и пустая строка
   (`app/config/constants.py::PlatformsEnum`). Фронт знает коды
   `TT | YT | IG | VK | TH | PI`. Маппинг на бэкенде:
   `TIK_TOK→TT`, `YOUTUBE→YT`, `INSTAGRAM→IG`, `THREADS→TH`, `VK→VK`.
   Для остальных **не подменяйте платформу** «похожей» — предлагаем отдавать `""`
   и согласовать с фронтом нейтральный чип; иначе ролики из Дзена станут тиктоками.
3. **Бренд как фильтр верхнего уровня.** `brand` в `/analytics/products` сейчас
   один строкой. Если нужен мультивыбор — договоритесь о повторяющемся параметре
   (`?brand=A&brand=B`), фронт правится одной строкой.
4. **Стабильность `product_id` при переименовании** (§3.6) — оставляем хеш или
   заводим физический `UUID`.
5. **Кто наполняет `product_articles`** для клиентов, которые ведут справочник в
   Google-листе: POST-роут из этого контракта и загрузчик листа пишут в одну таблицу
   с одинаковой идемпотентностью по `user_name`. Нужно решить, кто «главный»,
   иначе следующая выгрузка листа затрёт продукты, созданные через UI.

---

## 9. Чеклист приёмки (проверить курлом после реализации)

```bash
BASE=https://<host>/api-v2
TOKEN=<access_token>
H="Authorization: Bearer $TOKEN"
```

- [ ] **Пустой справочник → 200, не 404**
      `curl -s -o /dev/null -w '%{http_code}\n' -H "$H" "$BASE/products"` → `200`,
      тело `{"total":0,"items":[]}`.
- [ ] **Создание продукта нормализует артикулы и тип**
      `curl -s -X POST -H "$H" -H 'Content-Type: application/json' \
        -d '{"product_name":"Инозитол","articles":[{"art":" 12345678 "},{"art":"WW30001"}]}' \
        "$BASE/products"` → `201`, в ответе `art` = `12345678` / `ww30001`,
      `article_type` = `parent` / `substitution`, `parent_article` = `12345678`.
- [ ] **Продукт только с подменными артикулами** → `parent_article: ""` и `brand: ""`
      (а не ошибка и не «unknown»).
- [ ] **Дубль артикула у другого продукта** → `409`, а не молчаливая запись.
- [ ] **>4 артикулов / пустое название** → `422` с `detail[]`.
- [ ] **`id` совпадает между роутами**
      `curl -s -H "$H" "$BASE/products" | jq -r '.items[0].id'` и
      `curl -s -H "$H" "$BASE/analytics/products?from=2026-06-22&to=2026-07-22" | jq -r '.[0].product_id'`
      → для одного и того же продукта строки равны.
- [ ] **Ролики vs упоминания**: возьмите ролик с тремя продуктами из справочника.
      В `/analytics/products` он даёт по `+1` `videos` каждому из трёх продуктов,
      а в `/analytics/content-coverage` увеличивает `with_articles` ровно на `1`.
      `sum(videos)` по массиву **больше** `with_articles` — так и должно быть.
- [ ] **Два бренда с одинаковым названием продукта не слиплись**: в
      `/analytics/products` две строки с разным `brand` и разным `product_id`.
- [ ] **Продажи без роликов видны**: продукт, у которого в периоде `videos = 0`,
      но `orders > 0`, присутствует в ответе (проверка `FULL OUTER JOIN`).
- [ ] **Границы периода включительны**
      `curl -s -H "$H" "$BASE/analytics/products/daily?product_id=<ID>&from=2026-06-22&to=2026-06-22" | jq length`
      → `1`, и это день `2026-06-22`.
- [ ] **Дни без данных заполнены нулями**: длина ответа `daily` = число дней в
      периоде, пропусков в датах нет.
- [ ] **`from > to`** → `422`, а не пустой массив и не 500.
- [ ] **Период без данных** → `200` + `[]` (для `daily` — нули), **никогда** `404`.
- [ ] **Чужой воркспейс**: под токеном клиента B не видно продуктов и роликов
      клиента A — ни в `/products`, ни в `/analytics/*`, ни в `content-coverage`
      (§3.7).
- [ ] **Платформы**: в `/analytics/products/{id}/videos` встречаются только коды
      `TT|YT|IG|VK|TH|PI` (или согласованное значение для неизвестных) — сырых
      `TIK_TOK` / `YOUTUBE` в ответе быть не должно.
- [ ] **Нереализованный роут** (если выкатываете частями) отвечает `501`, а не
      `200` с нулями.
- [ ] **Удаление**: `DELETE /products/{id}` → `204`; повторный
      `GET /products/{id}` → `404`; в `/products` продукта нет.
