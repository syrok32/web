# 06. Разделы кабинета

Что есть в каждом разделе кабинета сотрудника: зачем он нужен, что на экране, какие ручки `client` за ним стоят, какие роли его видят и что пока не подключено. Подробнее всего описан KPI креатора, потому что в нём деньги.

Проверено: 25.09.2026 по коду web 40fddfa, client 4969741, parser 2ab86e5.

Как читать:

- Маршруты берутся из `web:src/routes.tsx`, меню и роли — из `web:src/components/app-shell/nav.ts:41-95`.
- «Кто видит» — это два уровня. **Меню/гард** — что пускает web (`rolesForPath`, `web:src/components/app-shell/nav.ts:90-95`). **Сервер** — зависимость FastAPI в ручке (`StaffUserDep` = owner/manager/curator, `OwnerOrManagerUserDep`, `OwnerUserDep`, `CreatorUserDep`, `SuperuserDep`). Решает сервер. Web может быть строже, но не мягче.
- **Scope** (область видимости) — креаторы, которых роль видит по `visible_creator_ids()` (`client:app/services/access_scope.py`). Объект вне scope отдаётся как 404, так же как чужой (см. `client:docs/ROLE_MATRIX.md`).
- Роли: owner (владелец), manager (менеджер), curator (куратор), creator (креатор, у него только портал `/portal`), плюс флаг `is_superuser` у админа платформы (ADR-004). Как устроены сессия и роли — в [02-auth-and-roles](02-auth-and-roles.md), путь задачи парсинга — в [04-parsing-flow](04-parsing-flow.md).

| Раздел | Маршрут | Меню (web) | Страница |
| --- | --- | --- | --- |
| Креаторы | `/app/creators` | owner, manager, curator | [02-creators](../pages/02-creators.md) |
| Добавление креатора | `/app/creators/add`, `/add/parsing` | owner, manager | [01-add-creator](../pages/01-add-creator.md), [20-add-parsing](../pages/20-add-parsing.md) |
| Доступ креатора | `/app/creators/access` | owner, manager, curator (пункта в меню нет) | [21-creator-access](../pages/21-creator-access.md) |
| Страница креатора | `/app/profile/:id` | owner, manager, curator | [03-creator-card](../pages/03-creator-card.md) |
| Лента роликов | `/app/videos` | owner, manager, curator | [04-videos](../pages/04-videos.md) |
| Аналитика по креаторам | `/app/analytics/creators` | owner, manager, curator | [06-creator-analytics](../pages/06-creator-analytics.md) |
| Аналитика по кураторам | `/app/analytics/curators` | owner, manager | [24-curator-analytics](../pages/24-curator-analytics.md) |
| Продукты | `/app/products`, `/app/products/:id` | owner, manager | [25-products](../pages/25-products.md) |
| Контент × Продукты | `/app/analytics/products` | owner, manager | [26-content-products](../pages/26-content-products.md) |
| Продажи WB | `/app/sales` (только при `FEATURES.wb`) | owner, manager | [22-sales](../pages/22-sales.md) |
| DataLens | `/app/datalens`, `/datalens/states`, `/app/states` | owner, manager | [18-datalens](../pages/18-datalens.md), [19-datalens-states](../pages/19-datalens-states.md), [23-states](../pages/23-states.md) |
| Команда | `/app/team` | owner, manager | [28-team](../pages/28-team.md) |
| Оплата и тарифы | `/app/billing`, `/app/billing/pay*`, `/trial-ending` | только owner | [29-billing](../pages/29-billing.md), [31](../pages/31-pay-select.md)–[33](../pages/33-pay-success.md), [35](../pages/35-pay-error.md), [36](../pages/36-trial-ending.md) |
| Настройки | `/app/settings` | owner, manager, curator | [30-settings](../pages/30-settings.md) |
| Админ-консоль | `/app/admin` | только `is_superuser` | [34-admin](../pages/34-admin.md) |

---

## 1. Креаторы (`/app/creators`)

**Зачем.** Главный список людей, которых ведёт команда. Креатор — это человек. У него может быть несколько аккаунтов на площадках, в API они называются `bloggers`.

**Что на экране** (`web:src/screens/Creators.tsx:222`). Таблица `DataTable` с колонками: креатор, куратор, теги, площадки, метрики, ER, статус обновления. Фильтры (поиск, площадка, куратор, статус, тег) и переключатель «Архив» хранятся в URL (`?q=`, `?archived=yes`, `Creators.tsx:231-243`). Можно выгрузить CSV. Куратора меняют прямо в строке, выпадающим списком (`CuratorCell`, `Creators.tsx:25-34`). В меню строки есть пункты «Открыть», «Редактировать» (`EditCreatorModal`), «Запустить парсинг» (все аккаунты креатора, только owner/manager) и «Архивировать» (`Creators.tsx:100-173`).

**Архив.** Удаление мягкое: `DELETE /creators/{id}` снимает `is_active`, возврат — `PATCH /creators/{id} {is_active:true}` (`web:src/api/client.ts:675-677`). Архивация останавливает сбор, и проверка для этого одна — ворота `collectible_account_filters()` (ADR-010). Отдельный аккаунт архивируют через `DELETE /bloggers/{id}` и возвращают через `PATCH /bloggers/{id} {is_active:true}` (`web:src/api/client.ts:908-915`).

**Эндпоинты client.** `GET/POST /creators`, `GET/PATCH/DELETE /creators/{id}`, `GET/POST /creators/{id}/accounts` (`client:app/api/creators/routes.py:55-373`). Импорт из таблицы — `POST /creators/import` (`routes.py:113`, кнопка «Импортировать» в Настройках и на онбординге). Для списка кураторов — `GET /team/members`.

**Кто видит.** В меню — owner, manager, curator. Сервер пускает `StaffUserDep` и фильтрует по scope. Кнопку «Добавить креатора» и запуск парсинга web показывает только owner и manager (`canStartParsing`, `web:src/lib/auth.tsx:12`). Сервер тоже разрешает `POST /parsing-jobs` только им (`client:app/api/parsing_jobs/routes.py:32`), а `POST /creators` пускает и куратора.

**Не подключено.** Состояние аккаунта «забанен» бэкенд не отдаёт отдельным полем, web выводит его сам из статуса.

### 1.1 Добавление креатора (`/app/creators/add`, `/app/creators/add/parsing`)

**Что происходит** (`web:src/api/client.ts:745-826`, `createCreatorFromDraft`):

1. `POST /creators {display_name, tags}` — у креатора нет email и пароля. Если имя не ввели, берётся `@handle` из первой ссылки.
2. По каждой ссылке (не больше 20, дубли убираются) — `POST /creators/{id}/accounts {url, is_search_articles, article_search_mode}`.
3. Если задана дата начала сбора — `PATCH /bloggers/{id}/parsing {first_parsing_date}`. Дата сдвигает только нижнюю границу: профиль за один запуск всё равно читается не глубже 30 материалов (`profile_limit ≤ 30`, `client:app/api/parsing_jobs/schemas.py:10`). Подробности — в [04-parsing-flow](04-parsing-flow.md).
4. По каждому аккаунту — `POST /parsing-jobs {user_blogger_id, target_urls: []}` с заголовком `Idempotency-Key`. Сама привязка аккаунта задачу не создаёт.
5. На экране `/add/parsing` web раз в 5 с опрашивает `GET /parsing-jobs/{id}` и `GET /creators/{id}`. Итог задачи показывает `ParsingJobStatus`: новые, обновлённые, пропущенные, ошибки, списано кредитов, `truncated`. Там же есть «Повторить» (`web:src/screens/AddFlow.tsx:536-691`).

Ошибка `402` (не хватает кредитов) не срывает создание: креатор остаётся, пользователь видит тост «Площадки привязаны, но часть задач не запущена» (`AddFlow.tsx:209-221`).

**Не подключено.** Секция «WB-аналитика» на шаге 2 видна при любом значении `FEATURES.wb`. При этом введённые там артикулы сохраняются только в локальном сторе (`store.setArticles`, `AddFlow.tsx:206`), а ключевые слова — только в черновике. На сервер уходит лишь режим `article_search_mode`. Секции «Команда» (куратор, инвайт) в мастере нет: куратора назначают потом в карточке или в строке списка.

### 1.2 Доступ креатора (`/app/creators/access`)

**Что.** Выдаёт инвайт существующему креатору: `POST /creators/{id}/invite` (`client:app/api/creators/routes.py:376`, `web:src/api/client.ts:1233-1250`). Ссылка показывается один раз (инвариант 7). Когда креатор принимает инвайт (`POST /team/invites/accept`), к нему привязываются email и пароль.

**Не подключено.** На экран по-прежнему никто не ссылается, открыть его можно только по прямому URL (`web:src/routes.tsx:70`). Кнопка «Отправить доступ» в блоке «Доступ и канал» карточки теперь выключена и подписана «Отправка доступа пока недоступна» (`web:src/components/Mvp.tsx:86-90`). Раньше вместо неё был ложный тост.

---

## 2. Страница креатора (`/app/profile/:id`)

**Зачем.** Всё про одного креатора: аккаунты, запуски сбора, KPI, контент.

**Что на экране** (`web:src/screens/Profile.tsx:517`, сверху вниз):

- шапка, аккаунты по площадкам, для каждого аккаунта — меню. В меню: глубина сбора (`AccountDepthModal` → `GET/PATCH /bloggers/{id}/parsing`), расписание аккаунта (`AccountScheduleModal` → `GET/PUT/DELETE /bloggers/{id}/schedule`, правят только owner и manager), архив и возврат;
- «Задачи парсинга» — история запусков по всем аккаунтам: `GET /parsing-jobs?user_blogger_id=…&limit=100` для каждого аккаунта, активные опрашиваются через `GET /parsing-jobs/{id}` (`Profile.tsx:538-590, 931-946`). Запуск со списком ссылок — `StartParsingModal`, до 20 URL (`client:app/api/parsing_jobs/schemas.py:11`);
- «Доступ и канал» (Telegram — заглушка, см. 1.2), график по `GET /creators/{id}/history`;
- «Архив площадок»;
- **KPI** — `PlanSection` → `CreatorKpiPanel` (раздел 2.2);
- WB-блок `WbSection`, если `FEATURES.wb` (сейчас скрыт, `Profile.tsx:1235`);
- **контент** — `CreatorContentPanel` (раздел 2.1);
- «История обновлений»: последний парсинг каждой площадки, потому что журнала событий у бэкенда нет.

**Кто видит.** owner, manager, curator в пределах scope. Запускать сбор могут owner и manager, деньги в KPI видят owner и manager.

### 2.1 Контент с пагинацией и provenance

**Что.** Постраничный список публикаций креатора: `GET /creators/{id}/content?limit=12&offset=N` (`web:src/api/client.ts:970-990`). Сервер отдаёт не больше 500 за запрос (`client:app/api/creators/routes.py:253`). Прежнего жёсткого лимита в 500 штук больше нет.

**Provenance** (происхождение записи) — два поля каждого ролика:

- `discovery_source` — как ролик впервые нашли: `profile` (в ленте профиля) или `url_fallback` (добрали по прямой ссылке). Поле неизменяемое;
- `collection_source` — откуда пришёл последний снимок метрик.

Web пишет их текстом («Найдено в профиле», «Собрано по прямой ссылке», `web:src/components/CreatorContentPanel.tsx:18-22`). Своих догадок web не добавляет: если значение неизвестно, так и пишет. В карточке публикации показаны канонический id (`external_content_id`), тип (`content_kind`: видео, пост, статья, неизвестно) и текущий снимок метрик. `views=null` выводится как «—», а не 0 (так бывает, например, у Threads).

**Обновить одну публикацию.** Это платный запуск `POST /parsing-jobs` с `target_urls=[link]`. Перед запуском web спрашивает подтверждение (`CreatorContentPanel.tsx:47-58`).

**Не подключено.** Сервер уже отдаёт историю всех снимков метрик одной публикации: `GET /creators/{id}/content-history?user_blogger_id&platform&external_content_id` (`client:app/api/creators/routes.py:277-306`). Web эту ручку не вызывает и в карточке пишет «История метрик недоступна: API пока отдаёт только текущий снимок» (`CreatorContentPanel.tsx:187-190`). Это расходится с итоговым отчётом релиза, где написано «видна история всех замеров».

### 2.2 KPI креатора

**Что.** Месячный KPI креатора по формулам Telegram-бота (коммит бота `d2136a3`): прогресс к плану, темп, WB-воронка, фикс, прогрессивный бонус, история за 12 месяцев. Решение описано в ADR-019.

**Зачем.** Команда платит креаторам по этим числам. Раньше их считали в боте. Теперь считает `client`, а бот остаётся только эталоном для «золотых» тестов.

**Как устроено.**

```mermaid
flowchart LR
  W[web CreatorKpiPanel] -- "GET /creators/{id}/kpi?month=YYYY-MM-01 x12" --> S[plan/service.get_creator_kpi_status]
  S --> CH[(ClickHouse client: ролики и публикации)]
  S --> PG[(PostgreSQL: план, назначение, атрибуция)]
  S --> R[CreatorCommerceMetricsRepository]
  R -- read-only DSN KPI_CLICKHOUSE_* --> B[(ClickHouse аналитики бота)]
  S --> F[services/creator_kpi.py: чистые формулы]
```

- Формулы собраны в чистом модуле без ввода-вывода: `client:app/services/creator_kpi.py`.
- Сборка ответа, атрибуция и отсечение денег — `client:app/api/plan/service.py:505-682` (`get_creator_kpi_status`).
- Источник WB-метрик — `client:app/repositories/creator_commerce.py`. Если переменные `KPI_CLICKHOUSE_*` не заданы (`client:app/config/settings.py:152-189`), подставляется заглушка, которая всегда возвращает `unavailable` с причиной `kpi_source_not_configured` (`creator_commerce.py:54-61, 276-280`).

**Ручки.**

| Ручка | Кто | Что |
| --- | --- | --- |
| `GET /creators/{id}/kpi?month=` | staff в scope (`client:app/api/plan/routes.py:133`) | KPI за месяц |
| `GET /creator/kpi?month=` | сам креатор (`routes.py:159`) | свой KPI, без денег |
| `GET /workspace/creator-kpi?month=` | owner, manager (`routes.py:184`) | KPI всех назначенных креаторов из scope; web не вызывает |
| `PATCH /creators/{id}/plan` | owner, manager (`routes.py:97`) | категория, `fixed_amount`, `video_plan`, `fix_requires_video_plan` |
| `GET/POST/PATCH /workspace/plan-categories` | чтение — staff, запись — owner и manager | категории, цели, `kpi_tiers` |
| `GET/POST /creators/{id}/commerce-attributions` | owner, manager (`routes.py:221-253`) | привязка ФИО и артикулов к креатору; **в web нет UI** |

Истории за 12 месяцев в виде отдельной ручки нет. ADR-019 обещал `/plan/history?months=12`, но в коде её не сделали. Web отправляет 12 параллельных запросов `GET /creators/{id}/kpi?month=…` по месяцам назад от текущего (`web:src/api/plan.ts:334-346`). Серверная функция `rolling_12_plan_months` (`creator_kpi.py:174`) объявлена, но нигде в `app/` не вызывается.

**Формулы** (все даты берутся по Москве, деньги — `Decimal`):

| Что | Правило | Код |
| --- | --- | --- |
| Прогресс | `actual / plan * 100`. Если `actual` или `plan` равен `null`, или `plan <= 0` → `null`. На экране — `floor(x + 0.5)` | `creator_kpi.py:73-76`, `CreatorKpiPanel.tsx:49` |
| Охват (reach) | при заданном диапазоне: `clamp((views − min)/(max − min), 0..100 %)`; если задан только `min`: `min(views/min*100, 100)` | `service.py:613-627` |
| Ожидаемый темп | `plan_day / days_in_month * 100`, где `plan_day` — день закрытой даты | `service.py:534-536` |
| Зона | `green`, если прогресс ≥ темпа; `yellow`, если ≥ темп − 15 п.п.; иначе `red`; прогресс `null` → `no_data` | `creator_kpi.py:13, 83-90` |
| Выбор метрики | `sales` считается как `buyouts` (`fallback_reason=sales_is_buyouts`). Нет цели по `buyouts` или `reach`, но есть по `clicks` → берутся клики (`requested_plan_missing_fallback_to_clicks`). Ответ содержит и запрошенную, и фактически использованную метрику | `creator_kpi.py:139-150` |
| Прогрессивный бонус | выкупы округляются вниз, потом складываются маржинальные ступени: 0–73 × 0 ₽, 74–249 × 100 ₽, 250–349 × 125 ₽, 350+ × 150 ₽. Ступени по умолчанию, категория может задать свои `kpi_tiers` | `creator_kpi.py:32-37, 100-118` |
| Фикс пропорционально | `ROUND_HALF_UP(fixed * worked_days / дней_в_месяце)`. Период — от `max(1-е число, work_started_on)` до закрытой даты | `creator_kpi.py:190-217` |
| Рабочий день | московский день, в который есть **не меньше 3 разных канонических публикаций**, то есть разных пар `(platform, external_content_id)` любого `content_kind`. Повторный сбор того же ролика день не добавляет | `creator_kpi.py:203-211` |
| Удержание фикса | если `fix_requires_video_plan`, `video_plan > 0` и видео меньше плана, фикс = 0. «Видео» — публикации с `content_kind == "video"` | `creator_kpi.py:120-127`, `service.py:557` |
| Итого | `total = фикс (после удержания) + бонус` | `creator_kpi.py:128-136` |
| Закрытая дата | до 13:00 МСК → D−2, с 13:00 → D−1 (`latest_complete_data_date`). Прошлый месяц закрыт его последним днём, у будущего месяца факта нет (`future_period`) | `creator_kpi.py:153-171` |
| 12 месяцев | текущий месяц и 11 предыдущих; web показывает не больше 12 строк | `plan.ts:334-341`, `CreatorKpiPanel.tsx:181-197` |

Пример. План — 300 выкупов, фикс — 30 000 ₽, в сентябре 30 дней, 20 рабочих дней, 260 выкупов:

```
бонус = (73−0+1)×0 + (249−74+1)×100 + (260−250+1)×125 = 0 + 17 600 + 1 375 = 18 975 ₽
фикс  = ROUND_HALF_UP(30 000 × 20 / 30) = 20 000 ₽
итого = 38 975 ₽ (если фикс не удержан по плану роликов)
```

**Атрибуция: ФИО и артикул.** WB-метрики бота привязаны не к id креатора, а к паре «нормализованное ФИО + артикул». Поэтому связь нужно доказать явно.

- Owner или manager создаёт строку `creator_commerce_attributions` (`client:app/db/postgres/models/creator_commerce_attribution.py`). В ней есть `source_tenant`, `normalized_fio`, `parent_article`, `substitution_article`, `valid_from`/`valid_to` и `source_status`.
- Сервис проверяет по порядку и при первой неудаче возвращает `unavailable` с причиной (`service.py:563-585`):
  - строк нет → `attribution_missing`;
  - у какой-то строки `source_status != available` → `attribution_source_unavailable`;
  - строки не покрывают месяц целиком → `attribution_partial_period`;
  - у другого креатора того же воркспейса совпадают tenant, ФИО и хотя бы один артикул, а периоды пересекаются → `attribution_ambiguous`. Эвристикой такие данные не делятся.
- Tenant должен совпасть с разрешённым для воркспейса в `KPI_CLICKHOUSE_WORKSPACE_TENANTS`. Сравнение идёт через `compare_digest`, иначе → `kpi_workspace_tenant_not_allowed` (`creator_commerce.py:175-182`).
- ФИО нормализуется так: пробелы схлопываются, регистр снимается через `casefold` (`client:app/services/creator_attribution.py:10-11`).

Функция `resolve_attribution` (`creator_attribution.py:33-60`) с исходами attributed/unattributed/ambiguous есть в коде, но в `app/` не используется.

**source_status** — насколько можно доверять WB-части ответа:

| Значение | Когда | Что видит пользователь |
| --- | --- | --- |
| `available` | источник ответил, контрольная дата (watermark) не раньше закрытой даты | воронка и деньги |
| `stale` | watermark отстаёт от закрытой даты (`kpi_source_stale`) | «Данные источника KPI устарели», числа — `null` |
| `unavailable` | не настроено, нет атрибуции, упал запрос (`kpi_source_query_failed`), нет watermark, есть заказы без выкупов (`kpi_buyouts_nonpositive_with_orders`) | текст причины, числа — `null`, не 0 |

При любом статусе, кроме `available`, клики, корзины, заказы и выкупы равны `null`. Деньги в этом случае не считаются вообще, потому что compensation требует `buyouts != null` (`service.py:633`). Просмотры и ролики берутся из собственного ClickHouse кабинета и от источника бота не зависят.

**Кому видны деньги.** Поля `fixed_amount`, `bonus_amount`, `total_amount`, `fix_withheld_by_video_plan`, `assignment_settings` и `kpi_tiers` категории сервер заполняет только для owner и manager (`include_money`, `service.py:631, 660, 681`; для категорий — `routes.py:49`). Куратор и креатор не получают их даже в JSON, а при `response_model_exclude_none=True` этих ключей просто нет. Web дополнительно прячет блок: `showMoney` в карточке — только owner и manager (`web:src/screens/Profile.tsx:38, 105`), в портале — всегда `false` (`web:src/screens/Portal.tsx:154`). Блок «Вознаграждение» рисуется, только если ключ есть в ответе (`CreatorKpiPanel.tsx:117-124`).

**Экран.** `CreatorKpiPanel` (`web:src/components/CreatorKpiPanel.tsx:138-201`) показывает:

- `PlanStatusCard`: прогресс, зона и метка ожидаемого темпа;
- строку «запрошено / используется»;
- состояние источника (watermark, закрытый период, подтверждённая дата);
- воронку «клики → корзины → заказы → выкупы»;
- охват и контент;
- вознаграждение;
- динамику за 12 месяцев.

Под панелью:

- `CreatorKpiControls` (`:203-279`) — назначение категории, фикса, плана роликов, удержания и даты начала работы. Дата уходит в `PATCH /creators/{id} {work_started_on}`. Редактировать могут только owner и manager.
- `PlanCategoryEditor` — категории и ступени бонуса, owner и manager. У него есть пресет «коммерческой» категории со ступенями по умолчанию.
- `PlanCategoryReadOnlyList` — список категорий для куратора.

**Риски.**

- Без `KPI_CLICKHOUSE_*` и хотя бы одной строки атрибуции воронка и деньги всегда «нет данных». Создать атрибуцию из web нельзя, только через API.
- `wb_sales_daily` не подставляется вместо источника бота: эквивалентность не доказана (ADR-019).
- Артикулы в SQL источника сравниваются через `lowerUTF8` (`creator_commerce.py:67-75`), а канон SMIP по В-11 — верхний регистр. Сравнение без учёта регистра это переживёт, но нормализацию при хранении это не отменяет.

**Как проверить.**

- `client`: `python -m pytest tests/test_services/test_creator_kpi.py tests/test_plan/test_phase7_kpi.py`, там «золотые» фикстуры бота.
- `web`: `npx vitest run src/components/CreatorKpiPanel.test.tsx src/api/plan.phase7.test.ts`.
- Вручную: войти куратором, открыть `GET /api-v2/creators/{id}/kpi` — в ответе не должно быть ключей `fixed_amount`/`bonus_amount`/`total_amount`.

---

## 3. Лента роликов (`/app/videos`)

**Зачем.** Все ролики воркспейса одной таблицей: найти, отфильтровать, выгрузить.

**Что на экране** (`web:src/screens/Videos.tsx`). `DataTable` с колонками: дата, ролик (с раскрываемым описанием), креатор, аккаунт, площадка, артикул, продукт, куратор, метрики, ER, ссылка на оригинал. Фильтры: период (по умолчанию 30 дней), площадка, креатор, куратор, статус, тег. Есть выгрузка CSV. Колонка «AI» появится только при `FEATURES.ai` (сейчас `false`).

**Эндпоинты.** `GET /analytics/content?limit=500&offset=…`. Web листает страницы, пока не соберёт `total`, но не больше 40 страниц, то есть 20 000 роликов (`web:src/api/client.ts:1018-1031`). Ещё два запроса: `GET /bloggers` (справочник аккаунтов) и `GET /products`.

**Кто видит.** owner, manager, curator; сервер — `StaffUserDep` в пределах scope.

**Не подключено.** Период фильтруется на клиенте: загружается вся лента, а не окно по дате. AI-разбор выключен.

---

## 4. Аналитика по креаторам и кураторам

### 4.1 По креаторам (`/app/analytics/creators`)

Таблица «топ по просмотрам». Клик по строке открывает боковую панель (drill-down, ADR-015) и не уводит со страницы. В панели: KPI креатора из списка, доли площадок, дневная динамика. Состояние хранится в `?creator=<id>` (`web:src/screens/CreatorAnalytics.tsx:221`). Данные: `GET /creators`, `GET /analytics/summary`, в панели — `GET /creators/{id}` и `GET /creators/{id}/history`. Бэкенд ради drill-down не менялся. Видят owner, manager, curator. Живой прогон в браузере не делали, это отмечено в ADR-015.

### 4.2 По кураторам (`/app/analytics/curators`)

Свод по кураторам: число креаторов, ролики, просмотры, ER. Источник — `GET /analytics/curators` (`client:app/api/analytics/routes.py:132`, `OwnerOrManagerUserDep`). Manager видит себя и своих кураторов. В меню пункт есть только у owner и manager.

---

## 5. Продукты и Контент × Продукты

**Зачем.** Витрина товаров Wildberries: какой ролик продвигает какой товар и сколько тот продал (ADR-011).

- **Продукты** (`/app/products`, карточка `/app/products/:id`). CRUD `GET/POST/PATCH/DELETE /products` (`client:app/api/products/routes.py:20-77`). Свод за период — `GET /analytics/products?from&to` с воронкой «открытия → корзина → заказ → выкуп» и флагом `sales_connected`. Дневная динамика — `/analytics/products/daily`, ролики товара — `/analytics/products/{id}/videos`.
- **Контент × Продукты** (`/app/analytics/products`). Тот же свод плюс покрытие контентом `GET /analytics/content-coverage`.
- **Кто видит.** В меню — owner и manager. Сервер пускает `StaffUserDep`, куратор может вызвать API напрямую.
- **Не подключено и открыто.**
  - Если WB не синхронизирован, `sales_connected=false` и продажи показываются прочерком, а не нулём (`client:app/services/wildberries/sync.py:95-98`).
  - F01: продажи в `/analytics/products*` считаются по всему воркспейсу, а не по scope роли.
  - В-14: `PATCH`/`DELETE /products` при назначениях, скрытых от non-owner, должен отвечать общим 409. Решение принято, код не написан.
  - `GET/PUT /products/{id}/assignments` есть на сервере, web их не вызывает.
  - В-11: артикулы в `client` приводятся к нижнему регистру (`casefold`, `client:app/db/postgres/queries/products.py:12`), а канон — верхний.

## 6. Продажи WB (`/app/sales`)

**Зачем.** Воронка продаж по продуктам за период на отдельном экране.

**Состояние.** Маршрут и пункт меню существуют, только если `FEATURES.wb = true` (`web:src/lib/flags.ts:3-8`, `web:src/routes.tsx:72`, `nav.ts:58-60`). Сейчас флаг `false`, экран недоступен, а в меню висит «Wildberries · Скоро». Бэкенд готов (ADR-014):

- ключ поставщика: `GET/PUT/DELETE /workspace/wb-credential`, ручная синхронизация `POST /workspace/wb-credential/sync`. Менять может owner или manager, читать статус — staff;
- ключ хранится зашифрованным Fernet (инвариант 6);
- синхронизация раз в час.

Экран читает `GET /analytics/products` и `/analytics/products/daily`. Тот же флаг прячет WB-блок в карточке креатора. Ключ WB настраивается в Настройках и от флага не зависит.

**Открыто.**

- **В-2** — включать ли флаг, кому показывать экран, что показывать без ключа.
- **В-12** — какой эндпоинт WB верный. Владелец 20.09 выбрал `/api/analytics/v3/sales-funnel/products`, а код до сих пор ходит в `/api/v2/nm-report/detail/history` (`client:app/services/wildberries/client.py:17-18`). Живой вызов WB не проверялся.

## 7. DataLens (`/app/datalens`)

**Что.** Собственный экран SMIP: KPI-ряд, график просмотров, доли площадок, топ креаторов и PDF-выгрузка. Источник — `GET /analytics/summary` (`web:src/screens/DataLens.tsx:21`). Это **не** встроенный Яндекс DataLens: ни iframe, ни интеграции нет. `/app/datalens/states` и `/app/states` — витрины состояний экрана (загрузка, ошибка, пусто). Видят owner и manager.

**Открыто.** **В-3**: в тарифах раздел продаётся отдельной опцией «+ DataLens 6 900 ₽/мес» (`DATALENS_PRICE`), хотя это обычный экран кабинета.

## 8. Команда (`/app/team`)

**Что.** Участники воркспейса и приглашения. Ручки: `GET /team/members` (owner, manager), `PATCH /team/members/{id} {manager_user_id}` (закрепить куратора за менеджером, только owner), `DELETE /team/members/{id}` (только owner, себя удалить нельзя). Приглашения: `GET/POST/DELETE /team/invites`, приём — `POST /team/invites/accept` (`client:app/api/team/routes.py:25-190`).

**Роли инвайта.** Пригласить можно manager, curator или creator (`InviteRole`, `client:app/api/team/schemas.py:11`). Owner приглашает кого угодно из этих ролей, manager — curator и creator, curator — только creator. Инвайт привязан к email. Токен показывается один раз, а при повторе с тем же `Idempotency-Key` его получает только автор (F03).

**Кто видит.** В меню — owner и manager.

**Не подключено.** Колонка «Креаторы» и счётчик «присоединилось» всегда равны 0: бэкенд этих чисел не отдаёт (`web:src/api/client.ts:1213, 1286`). Лимита мест в тарифе нет.

## 9. Оплата, тарифы, ЮKassa

**Что реально работает.** Только квота: `GET /me/quota`, owner (`client:app/api/me/routes.py:55`). Экран `/app/billing` показывает использованные кредиты, пул (месячный лимит плюс купленные) и остаток (`web:src/screens/Account.tsx:507-640`). Пополнить квоту может админ платформы (`POST /admin/workspaces/{id}/quota/refill`) или сервис с `X-Admin-Key` (`POST /internal/workspaces/{id}/quota/refill`). Правила расхода — в `client:docs/token-balance-policy.md`.

**Что заглушка.**

- Тариф, опция DataLens и способ оплаты берутся из локального стора, стартовое значение — `tier: 'pro', dataLens: true` (`web:src/data/store.ts:125-132`). Список тарифов — константа `TIERS`. На экране при этом «Тариф Pro · Активен · + DataLens» с ценой. Подпись «Оплата на сайте подключится позже — тариф пока назначает менеджер» есть, но сама плашка «Активен» с сервером не сверена.
- «Сменить тариф», «Управлять подпиской», «Изменить» (способ оплаты) выключены (`Account.tsx:586-609`).
- Все `/app/billing/pay*` и `/app/billing/trial-ending` теперь ведут на одну модалку «Онлайн-оплата пока недоступна… этот экран не выполняет списаний и не меняет подписку» (`web:src/screens/Pay.tsx:4-43`). Карточки тарифов и «Подключить DataLens» по-прежнему ведут на `/app/billing/pay` (`web:src/components/Tiers.tsx:12-15, 160-162`) и попадают в эту модалку.
- Платёжных ручек в `client` нет ни одной (ADR-002, **В-4**, F39).

**Кто видит.** Только owner (`nav.ts:68, 93`).

## 10. Настройки (`/app/settings`)

**Что на экране** (`web:src/screens/Account.tsx:1066-1163`):

- «Пространство»: название и домен отчётов. Хранится только в `localStorage`, хотя `PATCH /me {workspace_name}` для owner на сервере есть.
- «Автосбор»: `GET/PUT /workspace/schedule`, правят owner и manager (`WorkspaceScheduleCard`, `:903`).
- «Wildberries»: ключ и синхронизация (`WildberriesCard`, `:786`).
- «Уведомления»: три тумблера выключены и подписаны «Серверная доставка уведомлений пока не подключена» (`UnavailableNotifications`, `:764-782`). Раньше они были локальными и выглядели рабочими.
- Справочный список площадок, импорт из таблицы (`POST /creators/import`), «Удалить пространство» — тост «обратитесь в поддержку».

**Кто видит.** owner, manager, curator.

**Открыто.**

- **В-5 / F38** — уведомления. Нарушения ADR-002 больше нет, но самой функции нет.
- F41 — удаление пространства.
- `/workspace/keywords` на сервере есть, в UI не используется.

## 11. Админ-консоль (`/app/admin`)

**Что.** Три вкладки (`web:src/screens/Admin.tsx:208-219`):

- «Воркспейсы»: `GET /admin/workspaces`, блокировка `PATCH /admin/workspaces/{id} {is_active}`, пополнение `POST /admin/workspaces/{id}/quota/refill`;
- «Пользователи»: `GET /admin/users`, `PATCH /admin/users/{id} {is_active, is_superuser}`;
- «Задачи парсинга»: `GET /admin/parsing-jobs?status`.

Ручки — `client:app/api/admin/routes.py:32-120`.

**Кто видит.** Только `is_superuser`. В web — `RequireSuperuser` (`web:src/App.tsx:34-40`, `web:src/lib/auth.tsx:145`), на сервере — `SuperuserDep`, иначе 403. Флаг выдаётся только из консоли сервера: `python -m app.cli.make_superuser <email>`. Пункта в боковом меню нет.

---

## Ключевые файлы

- web: `src/routes.tsx:62-93`, `src/components/app-shell/nav.ts:38-95`, `src/lib/flags.ts:3-8`
- web: `src/screens/Creators.tsx`, `AddFlow.tsx`, `CreatorAccess.tsx`, `Profile.tsx`, `Videos.tsx`, `CreatorAnalytics.tsx`, `CuratorAnalytics.tsx`, `Products.tsx`, `ProductDetail.tsx`, `ContentProducts.tsx`, `Sales.tsx`, `DataLens.tsx`, `Account.tsx`, `Pay.tsx`, `Admin.tsx`
- web: `src/components/CreatorKpiPanel.tsx`, `CreatorContentPanel.tsx`, `PlanCard.tsx`, `PlanCategoryEditor.tsx`, `ParsingJobStatus.tsx`, `StartParsingModal.tsx`; `src/api/client.ts`, `src/api/plan.ts`, `src/api/products.ts`, `src/api/wb.ts`, `src/api/admin.ts`
- client: `app/services/creator_kpi.py`, `app/services/creator_attribution.py`, `app/api/plan/service.py:505-682`, `app/api/plan/routes.py`, `app/repositories/creator_commerce.py`, `app/db/postgres/models/creator_commerce_attribution.py`
- client: `app/api/creators/routes.py`, `app/api/parsing_jobs/routes.py`, `app/api/team/routes.py`, `app/api/products/routes.py`, `app/api/analytics/routes.py`, `app/api/wb/routes.py`, `app/api/admin/routes.py`, `docs/ROLE_MATRIX.md`
- Решения: [ADR-002](../architecture/decisions/ADR-002-no-mock-mode.md), [ADR-004](../architecture/decisions/ADR-004-role-hierarchy.md), [ADR-010](../architecture/decisions/ADR-010-arhivaciya-ostanavlivaet-sbor.md), [ADR-014](../architecture/decisions/ADR-014-wildberries-integration.md), [ADR-015](../architecture/decisions/ADR-015-drilldown-po-kreatoru.md), [ADR-018](../architecture/decisions/ADR-018-stable-profile-first-parsing-v2.md), [ADR-019](../architecture/decisions/ADR-019-creator-kpi-bot-parity.md); открытые вопросы — [project-memory §7](../product/project-memory.md)
