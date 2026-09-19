# Drill-down по одному креатору — инвентаризация (SMI-8)

Дата: 2026-09-18. Разведка для спеки/ADR, код не менялся. Все ссылки на файлы —
относительно `/Users/step/Documents/client`, если не указано иное.

## 1. Что уже отдаёт `/api-v2`

Пути `/api-v2/analytics/creators` (буквально) нет — `grep -rn "analytics/creators" app`
и `docs/openapi_v2.yaml` дают пусто. Список креаторов для экрана `/app/analytics/creators`
кормит `GET /api-v2/creators` (`app/api/creators/routes.py:54-83`), без параметров периода —
`CreatorResponse.stats` — агрегат «за всё время» (`app/api/analytics/service.py:405-457`).

Точечные ручки по одному креатору, которые уже есть и подходят для drill-down:

| Ручка | Файл:строка | Что отдаёт |
|---|---|---|
| `GET /creators/{creator_id}` | `app/api/creators/routes.py:139-159` | карточка + список аккаунтов (`CreatorDetailResponse`) |
| `GET /creators/{creator_id}/accounts` | `routes.py:211-233` | аккаунты со статистикой каждого |
| `GET /creators/{creator_id}/content` | `routes.py:236-273` | лента контента (ClickHouse `parsed_content`): `platform`, `date_from/to`, `sort_by`, `limit/offset`, `is_remix` |
| `GET /creators/{creator_id}/history` | `routes.py:276-301` | дневная динамика followers/views/likes/comments/shares за период |

Чего нет: сводки уровня креатора «период + дни + площадки + top-video» в одном ответе,
по аналогии с `GET /analytics/blogger/{blogger_id}/summary` (`app/api/analytics/routes.py:156-179`),
но для `creator_id` (агрегация по всем его аккаунтам/площадкам сразу). Сервисный слой это
частично умеет — `analytics_service.get_summary(..., creator_user_id=...)` уже существует и
используется в портале самого креатора (`creator_router`, `analytics/routes.py:220-271`,
роуты `/creator/results/summary`, `/creator/results/history`), но эти роуты защищены
`CreatorUserDep` — доступны только самому креатору, не staff (owner/manager/curator) для
произвольного `creator_id`. HTTP-обёртки для staff-версии этого же сервисного вызова нет.

`docs/openapi_v2.yaml` в `client` (версия 1.1.1, шапка от 2026-07-05) отстал от кода:
не документирует `GET /creators/{creator_id}/history` и `GET /analytics/curators`, хотя оба
уже есть в коде. Ориентир — код, не спека (это совпадает с описанием в `CLAUDE.md` про
расхождение `openapi.yaml` фронта; здесь то же самое расхождение, но в спеке `client`).

## 2. Источники данных и готовые агрегаты

**Postgres → ClickHouse, ключ связи — `UserBlogger.id` (не `blogger_id` и не `creator_id`).**
Модель `app/db/postgres/models/user_blogger.py:11-55`: `id, workspace_id, blogger_id,
creator_user_id, status, is_active, parsing_status`. У одного креатора может быть несколько
`user_blogger_id` (несколько аккаунтов/площадок). Резолвинг `creator_id → [user_blogger_id]` —
`resolve_workspace_user_blogger_ids()` (`app/api/analytics/service.py:76-114`), под капотом
`workspace_scoped.list_analytics_user_blogger_ids` (`app/db/postgres/crud/workspace_scoped.py:343-366`).

ClickHouse-таблицы и что в них уже посчитано (`app/db/clickhouse/crud/analytics.py`,
`.../history.py`, `.../wb_sales.py`):

- `parsed_content` — `latest_content_cte()` (analytics.py:39-87, дедуп по `argMax(parsed_at)`),
  на нём построены `count_content/list_content` (лента), `sum_views/aggregate_metrics`
  (суммы), `series_by_period` (динамика day/week/month), `top_video`,
  `weekly_trend_by_user_blogger` (тренд за 12 недель).
- `followers_daily`, `content_metrics_daily` — `history.py:42-107`, снимок «база до
  date_from» UNION ALL снимки внутри периода → в дневной ряд собирает
  `build_daily_history` (`app/api/analytics/service.py:539-588`).
- `wb_sales_daily` — `rollup_by_nm_ids()` (`wb_sales.py:34+`), сумма card_opens/carts/
  orders/order_sum/buyouts/buyout_sum по `nm_id`.
- **Доли по площадкам считаются не в ClickHouse.** Платформы (`Blogger.platform`) — это
  Postgres-поле; ClickHouse-таблицы `platform` не хранят. Сервис джойнит в Python:
  `views_by_user_blogger` (ClickHouse) + `list_platforms_by_user_blogger_ids` (Postgres) →
  `share_pct` (`app/api/analytics/service.py:216-240`).

## 3. Чего не хватает и цена

DDL (`app/db/clickhouse/migrations/001-005*.sql`):

| Таблица | ORDER BY | PARTITION BY | Годится под фильтр по креатору? |
|---|---|---|---|
| `parsed_content` | `(user_blogger_id, link)` | `toYYYYMM(content_date)` | да, `user_blogger_id` — префикс ключа сортировки; фильтр по датам внутри партии не индексирован, но для 1 креатора (1-5 `user_blogger_id`) не критично |
| `followers_daily` | `(user_blogger_id, date)` | `toYYYYMM(date)` | да, оба фильтра (id + дата) в ключе сортировки — оптимальный случай |
| `content_metrics_daily` | `(user_blogger_id, link, date)` | `toYYYYMM(date)` | да, аналогично |
| `wb_sales_daily` | `(workspace_id, nm_id, date)` | `toYYYYMM(date)` | **нет `user_blogger_id`/`creator_id` вообще** — связь только через `content_keys`/`parsed_content.article ↔ nm_id`, не префиксный фильтр по креатору |

Вывод по стоимости: «объём + дни + площадки» по ОДНОМУ креатору — дёшево, все нужные
ClickHouse-таблицы кроме `wb_sales_daily` имеют `user_blogger_id` в ключе сортировки, а
список `user_blogger_id` одного креатора — единицы значений (точечная выборка, не full
scan). Единственное узкое место — если drill-down должен включать продажи WB: там ключ
`nm_id`, придётся сканировать по вычисленному списку артикулов без опоры на ключ сортировки
(нормально при малом числе артикулов у креатора, но не масштабируется как остальные метрики).
Площадки — не ClickHouse-агрегат, а джойн в Python с Postgres; для drill-down это тот же
паттерн, просто на уже отфильтрованный список `user_blogger_id`.

## 4. Граница воркспейса/ролей (ADR-004)

Реализация — `app/api/dependencies.py`: `current_workspace_id` (95-102, обязательный
параметр во всех analytics/creators роутах), `require_roles(*roles)` →
`StaffUserDep = require_roles(OWNER, MANAGER, CURATOR)` (140-144), `CreatorUserDep` (146) —
доступ только себе через портал.

Видимость конкретных креаторов *внутри* воркспейса (не просто «свой/чужой воркспейс», а
owner/manager/curator-скоуп) — `app/services/access_scope.py:46-70`, `visible_creator_ids()`:
owner видит всех, manager — креаторов своих кураторов + себя, curator — своих, creator —
только себя. Используется в `resolve_workspace_user_blogger_ids`
(`app/api/analytics/service.py:86`) и в `require_creator_for_analytics`
(`service.py:366-382`) — запрос на `creator_id` вне скоупа → `WorkspaceEntityNotFoundError` →
404 (`app/api/analytics/exceptions.py:4-9`, глобальный хендлер `app/__main__.py:64-70`).

Для нового drill-down-эндпоинта — повторить готовый паттерн: `StaffUserDep` +
`WorkspaceIdDep` + `require_creator_for_analytics(...)`, как уже сделано в
`GET /creators/{creator_id}/content` и `/history` (`app/api/creators/routes.py:256, 291`).

## 5. Два варианта архитектуры

### Вариант А — расширить `/creators/{creator_id}` детализацией

Добавить `GET /creators/{creator_id}/summary?date_from&date_to` в
`app/api/creators/routes.py`, который дёргает уже существующий
`analytics_service.get_summary(..., creator_user_id=creator_id, ...)` — тот же сервисный
вызов, что использует портал креатора (`creator_router`, `/creator/results/summary`), просто
под staff-доступом (`StaffUserDep` вместо `CreatorUserDep`).

- Миграции: не нужны — сервисный слой и ClickHouse-запросы уже существуют.
- Контракт существующих ответов: не меняется, только новый эндпоинт + обновление
  `docs/openapi_v2.yaml` (добавить отсутствующие `/history`, новый `/summary`).
- Тесты: 1 новый тест на happy path (сравнить со сборкой `/creator/results/summary` для
  того же креатора под его же ролью), + обязательный тест изоляции (чужой куратор/manager
  не видит `creator_id` вне своего скоупа → 404, портал креатора получает 403 на staff-роут).
- Плюсы: минимум нового кода — HTTP-обёртка над готовым сервисом; следует уже принятому в
  проекте паттерну (`/content`, `/history` рядом); фронту не нужен отдельный неймспейс.
- Минусы: ответ смешивает «карточка креатора» и «аналитическая сводка» в одном роутере
  (`creators/*`), тогда как остальная аналитика живёт в `analytics/*` — логическая
  неоднородность API-поверхности.
- Оценка: 0.5-1 день (роут + Pydantic-схема ответа + тесты + правка openapi).

### Вариант Б — отдельная агрегирующая ручка `/analytics/creators/{creator_id}`

Новый роут в `app/api/analytics/routes.py`, который собирает summary + history + top-video +
platform-share в одном ответе специально под карточку drill-down (а не универсальный
`get_summary`, который используется в нескольких местах).

- Миграции: не нужны — источники данных те же (ClickHouse + Postgres), но потребуется новая
  Pydantic-схема ответа (`CreatorDrilldownResponse`) и, вероятно, новая сервисная функция,
  которая комбинирует `get_summary` + `build_daily_history` + `top_video` за один вызов
  (сейчас это два раздельных сервисных пути с похожей, но не общей логикой резолва
  `user_blogger_id`).
- Контракт существующих ответов: не меняется — чисто аддитивно.
- Тесты: больше, чем в варианте А — новая сервисная функция требует собственных юнит-тестов
  на агрегацию (не переиспользует уже покрытый `get_summary`), плюс те же тесты изоляции
  воркспейса/роли.
- Плюсы: чистое разделение неймспейсов (`analytics/*` — для аналитики, `creators/*` — для
  CRUD карточки); ответ можно сразу спроектировать под конкретный UI drill-down (без
  лишних полей `CreatorResponse`, без нескольких round-trip'ов с фронта).
- Минусы: больше нового кода и тестов; риск задублировать логику резолва
  `creator_id → user_blogger_id`, если не выделить общий хелпер; лишний эндпоинт, если
  UI drill-down в итоге устроит композиция уже существующих `/history` + `/content` +
  `/summary` без сервера, склеивающего их в одну структуру.
- Оценка: 1.5-2.5 дня (сервисная функция + роут + схема + тесты + openapi).

### Рекомендация

Если фронту для карточки drill-down достаточно вызвать 2-3 уже существующих ручки
(`/creators/{creator_id}`, `/creators/{creator_id}/history`, `/creators/{creator_id}/content`)
и самостоятельно собрать вид — вариант А (staff `/summary` рядом с ними) закрывает
единственный пробел (сводка по всем аккаунтам сразу с growth/top-video) минимальным кодом.
Вариант Б стоит выбирать, только если владелец продукта хочет один round-trip под конкретный
макет карточки и готов к бо́льшему объёму нового кода/тестов. Финальное решение — за
владельцем продукта и ceo smip (по правилам CLAUDE.md — крупная функция идёт через спеку и ADR).

## 6. Проверено вживую

`curl -s http://localhost:8000/api-v2/health` → `{"status":"ok"}`, стек поднят
(`clients_layer_app`, `clickhouse-server`, `postgres`, `rabbitmq`, `parser_worker` — все `Up`).
Живые вызовы к `/creators/*`/`/analytics/*` с данными не делались — задача разведочная,
код и БД не менялись.
