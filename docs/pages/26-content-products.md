# Контент × Продукты (`/app/analytics/products`)

> Витрина, отвечающая на вопрос заказчика «сколько роликов снято на продукт и
> что это дало в продажах»: блок покрытия контента справочником, воронка WB
> (если продажи подключены), инсайты на реальных данных, главная таблица по
> продуктам с сортировкой и CSV-выгрузкой. Источники — `/analytics/products` +
> `/analytics/content-coverage` через `src/api/products.ts`
> (`src/screens/ContentProducts.tsx:1-14`).
>
> Код: `src/screens/ContentProducts.tsx` (`export function AppContentProducts`).
> Маршрут — `src/routes.tsx:79`.
>
> Проверено: 25.09.2026 (прежняя сверка — 20.09.2026). Сверено по коду web 40fddfa, client 4969741.
> **Поправка 25.09.2026.** Экран фазами 0–10 по существу не менялся; факты ниже верны.
> Номера строк в ссылках могли сместиться: гард `/app/*` теперь `src/App.tsx:31-48`,
> `RequireRole` — `src/lib/auth.tsx:128`. Справочник: [06-sections, раздел 5](../handbook/06-sections.md).

## Назначение и доступ

Сверху вниз: блок «Покрытие контента» (сколько роликов вообще привязано к
справочнику продуктов, `CoverageBlock`, `ContentProducts.tsx:173-269`); блок
«Воронка Wildberries» (переходы → корзина → заказ → выкуп, только если продажи
подключены, `WbFunnelBlock`, строки 275-301); блок «Что видно в цифрах» —
инсайты, посчитанные из реальных заказов и роликов, без выдуманных
эвристик (`buildInsights`, строки 328-357, рендерится только если
`salesOn === true`); главная таблица «продукт × метрики» с сортировкой по 11
колонкам и итоговой строкой (строки 60-106, 682-830).

- Доступ — общий `guard()`/`RequireRole` (`src/App.tsx:41-46`). `rolesForPath`
  (`src/components/app-shell/nav.ts:90-94`) находит пункт `product-analytics`
  (`to: '/app/analytics/products'`, `nav.ts:57`) и возвращает `roles: LEADS`
  (`owner | manager`, ADR-004). В меню пункт «Контент × Продукты» виден только
  owner/manager (`navForUser`, `nav.ts:81-87`).
- Бэкенд: `GET /analytics/products` и `GET /analytics/content-coverage`
  требуют `StaffUserDep` (`app/api/analytics/routes.py:282,366` в `client` —
  `owner | manager | curator`) — **шире**, чем фронтовый гард (`LEADS`), как и
  у `/app/products`.
- `Shell active="product-analytics"` (`ContentProducts.tsx:521`).

## Источники данных

| Блок | Источник (файл:строка) | Примечание |
| --- | --- | --- |
| Главная таблица, воронка WB, инсайты | `getProductRollups({ from, to })` → `GET /analytics/products` (`app/api/analytics/routes.py:277-301`) | `src/api/products.ts:389-395`; тот же роут, что у `/app/products` и `/app/sales` |
| Блок покрытия контента | `getContentCoverage({ from, to })` → `GET /analytics/content-coverage` (`app/api/analytics/routes.py:361-378`) | `src/api/products.ts:420-428` |
| Признак подключённых продаж WB | `rollups.salesConnected` (`sales_connected`) | `is_sales_connected()` по факту успешной синхронизации ключа поставщика (ADR-014, `app/services/wildberries/sync.py:95-98`) — от него зависят и воронка WB, и инсайты (`salesOn` в `ContentProducts.tsx:413,451`) |
| Инсайты («лучший»/«худший» продукт по заказам на ролик, «продаётся без роликов») | Клиентский расчёт `buildInsights()` (`ContentProducts.tsx:328-357`) над данными `/analytics/products` | Не отдельный эндпоинт; считается только если есть хотя бы 2 продукта со съёмками и `totalOrders > 0` |
| Экспорт CSV | `exportCsv` (`src/lib/exportCsv.ts`), из уже загруженных строк | `content-products.csv` |

### Сверка с контрактом `docs/api/product-analytics-contract.md`

Контракт (датирован 2026-08-08, статус на момент написания — «к реализации»)
описывает архитектуру на витринах ClickHouse `product_dim` /
`content_product_mentions` / `product_sales_daily` с суррогатным
`product_id = MD5(user_name, brand, product_name)`. Фактическая реализация в
`client` (`app/api/analytics/product_service.py`, `app/api/products/`)
устроена иначе:

- продукты и артикулы хранятся в Postgres (`app/api/products/`), `product_id`
  — настоящий `UUID` записи, а не MD5-хеш ключа агрегации (§3.6 контракта);
- контент (ролики/упоминания/просмотры) по-прежнему считается в ClickHouse, но
  через `app/db/clickhouse/crud/product_analytics.py`, привязанный к артикулам
  продукта из Postgres, а не через отдельные view `content_product_mentions`;
- продажи считаются через `app/db/clickhouse/crud/wb_sales.py` по `nm_id`
  (ADR-014) и **включаются только после первой успешной синхронизации ключа
  поставщика** (`is_sales_connected`) — у контракта же `sales_connected`
  привязан к самому факту наличия витрины продаж, без понятия «синхронизация
  подтвердилась».

При этом **имена и формат полей ответа совпадают** с контрактом
(`ProductRollupResponse`/`ProductDailyResponse`/`ContentCoverageResponse` в
`app/api/analytics/product_schemas.py:13-71` — те же `product_id`, `card_opens`,
`order_sum`, `sales_connected` и т. д.), так что фронтовый маппинг в
`src/api/products.ts` рассчитан верно. Расхождение только в архитектуре
источника данных и в правиле, что именно включает `sales_connected` — сам
контракт-документ в этой части устарел и описывает более ранний план, а не
то, что развёрнуто сейчас.

## Состояния (ADR-002)

| Состояние | Поведение |
| --- | --- |
| Оба источника не отвечают (`rollups === null` и `coverage === null`) | `NotConnected` «Витрина не подключена», перечисляет оба роута (`ContentProducts.tsx:481-483,584-593`) |
| Загрузка главной таблицы | `RowsSkeleton` (`ContentProducts.tsx:683-684`) |
| Ошибка главной таблицы | `ErrorState` «Не получилось загрузить разрез по продуктам» (`ContentProducts.tsx:685-686`) |
| `/analytics/products` не подключён, покрытие — да | `NotConnected` только для главной таблицы, с перечнем `['/analytics/products']` (`ContentProducts.tsx:687-688`) |
| Таблица подключена, но пуста за период | `EmptyState` «Пока нет данных по продуктам» + кнопка «Справочник продуктов» (`ContentProducts.tsx:689-700`) |
| Загрузка блока покрытия | Скелетон-заготовка фиксированной высоты, чтобы таблица не «прыгала» (`ContentProducts.tsx:597-608`) |
| Ошибка блока покрытия | `ErrorState` «Покрытие не загрузилось» (`ContentProducts.tsx:609-616`) |
| `/analytics/content-coverage` не подключён, `/analytics/products` — да | Компактная строка «Блок покрытия не подключён: бэкенд пока не отдаёт `/analytics/content-coverage`» вместо всей карточки (`ContentProducts.tsx:617-631`) |
| Продажи WB не подключены (`salesOn === false`) | Воронка WB не рендерится вовсе (`{salesOn && rows.length > 0 && <WbFunnelBlock>}`, строка 637); инсайты не строятся (`salesOn` в зависимостях `useMemo`, строка 451); колонки продаж в таблице показывают «—» (`sales()`, строки 415,754-772,807-818) |
| Фильтр по бренду не даёт строк | «Под выбранный бренд ничего нет — сбросьте фильтр» (`ContentProducts.tsx:776-784`) |

## Что не сделано

- Контракт `docs/api/product-analytics-contract.md` описывает архитектуру
  источника данных (ClickHouse-витрины, MD5-идентификатор), которая **не
  совпадает** с фактической реализацией (Postgres-справочник продуктов +
  ClickHouse только для контента и продаж по `nm_id`, ADR-014) — см. раздел
  выше. Формат ответа (имена полей) при этом совпадает, экран работает
  корректно; расхождение — в самом тексте контракта, который стоит обновить
  или явно пометить как устаревший применительно к архитектуре.
- Инсайты (`buildInsights`) — эвристика на клиенте (медиана числа роликов,
  сравнение «лучший/худший» по заказам на ролик), не отдельный аналитический
  эндпоинт; при добавлении похожей логики на бэкенде для других экранов будет
  дублирование правил.
- Ни в roadmap, ни в functional-map нет отдельного F/Р-кода конкретно про
  этот экран сверх общего **F31** (`docs/development/roadmap.md:65`, ✅ —
  «Продукты», «Контент × Продукты», карточка продукта, живой бэкенд).

## Проверка

Проверено по коду, экран не открывался — Docker в песочнице не поднят. Живой
прогон — задача «QA SMIP» на поднятом стеке.
