# ADR-019 — Creator KPI: аддитивный паритет с ботом без runtime-связи с ним

Дата: 2026-09-23 · Статус: **принято владельцем продукта**

## Контекст

Текущий F45 реализует месячный план креатора только по views/videos. В
Telegram-боте на `develop` `d2136a36813c301eeacdcf13014ce48e417a2094`
уже работают creator-level WB funnel, выбор progress metric, progressive
bonus, fixed amount, video-plan, рабочие дни, закрытая дата и история. Бот
также содержит leadership KPI и push-сценарии, но они не относятся к кабинету
креатора.

Некоторые edge cases бота некорректны: один путь игнорирует дату начала работы,
ошибки источника могут превращаться в ноль, а fallback metric скрывается. Эти
ошибки не являются частью требуемого паритета.

## Проблема

Нужно перенести проверенные формулы в `client`, сохранив текущие views/videos,
не связать доступность сайта с процессом Telegram-бота и не открыть финансовые
или workspace-wide WB данные куратору/креатору. Атрибуция бота по ФИО должна
работать, но не может заменить workspace/RBAC boundary.

## Варианты

1. Вызывать Telegram-бот как runtime-сервис и показывать его готовый ответ.
2. Скопировать формулы и SQL прямо в API handlers `client`.
3. Выделить чистый KPI domain service в `client`, а источник commerce-метрик
   закрыть repository interface; бот использовать только как golden reference.

## Решение

Выбран вариант 3. Вариант 1 создаёт недокументированный межсервисный API и
единую точку отказа. Вариант 2 смешивает доступ, атрибуцию, SQL и математику,
поэтому формулы нельзя независимо проверить.

### Объём

Аддитивно сохраняются текущие `views` и `videos`; добавляются `reach`,
`clicks`, `carts`, `orders`, `buyouts` и `sales`. В объём входят fixed +
progressive bonus, video-plan, pace, workday proration, closed-day cutoff и
12-месячная история. Leadership KPI, Telegram notifications и push scheduler
не переносятся.

### Источник данных и границы

- `client` владеет `CreatorCommerceMetricsRepository` и KPI domain service.
- Production adapter читает эталонные analytics-таблицы бота/витрины через
  отдельный read-only ClickHouse DSN из окружения. Бот не вызывается по HTTP
  и не участвует в доступности кабинета.
- Текущая `wb_sales_daily` может заменить этот adapter только после golden
  сверки формулы и гранулярности; одинаковые названия колонок не считаются
  доказательством эквивалентности.
- Ошибка/недоступность source возвращает `source_unavailable`, `actual=null`
  и не превращается в ноль. Server logs содержат техническую причину после
  redaction; UI получает стабильный безопасный код.

### Атрибуция

Сначала применяется security boundary: `workspace_id` и
`visible_creator_ids(actor)`. Только внутри него выполняется совместимая с
ботом нормализация ФИО и сопоставление точного нормализованного article/nmID.

- Кандидатный набор ФИО строится из `user_profiles.display_name` и явно
  сохранённых legacy aliases; свободный поиск по всем воркспейсам запрещён.
- Набор артикулов строится из видимых creator/account assignments и
  name-keyed legacy attribution rows.
- Один доказанный кандидат → `attributed`; ноль → `unattributed`; больше одного
  → `ambiguous`. Последние два состояния не распределяются эвристически.
- Owner/manager видят `attribution_evidence` (источник alias/article и причину),
  curator/creator — только итоговые не денежные значения своего scope.

### Формулы

Все расчёты используют Europe/Moscow и Decimal, денежное округление —
`ROUND_HALF_UP` до целого рубля.

1. `progress_pct = actual / plan * 100`; при `actual=null`, `plan=null` или
   `plan <= 0` результат `null`. Display percent — `floor(progress_pct + 0.5)`.
2. Ожидаемый темп = `closed_plan_day / days_in_month * 100`. Зона:
   `green`, если progress ≥ expected; `yellow`, если ≥ expected − 15 п.п.;
   иначе `red`; при missing — `no_data`.
3. Reach с диапазоном: `clamp((views - reach_min) / (reach_max - reach_min), 0, 1)
   * 100`; только `reach_min` — `views / reach_min * 100`.
4. Значение buyouts округляется вниз для tier calculation. Progressive bonus —
   сумма маржинальных диапазонов: 0–73 × 0 ₽, 74–249 × 100 ₽,
   250–349 × 125 ₽, 350+ × 150 ₽. Границы хранятся в конфигурации категории,
   эти значения — default preset и golden fixture.
5. Fixed compensation хранится в KPI assignment, отдельно от HR/F35 payroll.
   `total = eligible_fixed + progressive_bonus`.
6. Если `fix_requires_video_plan=true`, `video_plan > 0` и факт video меньше
   плана либо недоступен, `eligible_fixed=0`; причина возвращается явно.
7. Workday — московский календарный день с минимум тремя разными canonical
   публикациями. Повторные снимки одной публикации день не увеличивают.
   `prorated_fixed = ROUND_HALF_UP(monthly_fixed * worked_days / calendar_days)`;
   дни простоя отдельно не вычитаются.
8. `work_started_on` ограничивает период во всех API paths и истории.
9. Закрытая дата: до 13:00 МСК — D−2, с 13:00 — D−1; прошлый месяц — его
   последний день, будущий месяц — факта нет. История не включает будущие
   месяцы и ограничена последними 12.
10. Совместимые fallback бота допускаются, но не скрываются: ответ содержит
    `requested_metric`, `effective_metric`, `fallback_reason`. Цепочки:
    `sales → buyouts`; отсутствующий target `buyouts → clicks`; отсутствующий
    target `reach → clicks`. Ошибка source не активирует fallback.

Golden fixture обязана фиксировать исходную bot-формулу buyouts на `d2136a3`:
агрегацию WB buyout percent и минимального order count по nmID/date/source/
campaign. Если orders > 0, а вычисленный buyouts ≤ 0, значение считается
недоступным (`null`), а не нулём.

### Модель данных

Изменения аддитивны:

- `plan_categories`: nullable targets для новых метрик, `reach_min`,
  `reach_max`, расширенный `progress_metric`, `kpi_tiers JSONB`. Tiers —
  упорядоченный небольшой value object, обновляемый целиком; API валидирует
  непрерывные возрастающие диапазоны, неотрицательные ставки и отсутствие
  пересечений.
- `plan_assignments`: `fixed_amount NUMERIC(14,2)`, `video_plan INTEGER`,
  `fix_requires_video_plan BOOLEAN`; значения копируются в assignment snapshot,
  чтобы изменение категории не переписало историю месяца.
- `user_profiles`: nullable `work_started_on DATE`.
- Миграция не меняет существующие категории: старые views/videos records
  остаются валидными, новые поля `null`/false.

### API и RBAC

Существующие category/assignment endpoints расширяются аддитивно. Ответ плана
получает funnel, source state, requested/effective metric, progress, pace,
video-plan, attribution state и compensation breakdown.

- `GET /creators/{id}/plan/history?months=12` — staff в своём creator scope.
- `GET /creator/plan/history?months=12` — только сам creator.
- Owner и manager получают денежные поля для доступных им creator records.
  Дополнительно оба видят обезличенный workspace-wide WB aggregate. Для manager
  это явное узкое исключение ADR-004: aggregate не содержит creator rows,
  attribution evidence или drill-down за пределами его обычного scope.
- Curator и creator не получают money fields вообще: поля исключаются
  serializer/schema, а не скрываются CSS. Workspace-wide aggregate им недоступен.
- Изменять категории, tiers и денежные параметры могут только owner. Manager
  может назначать готовую категорию и неденежные цели в своём scope; curator
  только читает планы своих креаторов.

### V-14

Если `PATCH /products/{id}` или `DELETE /products/{id}` затронет assignments за
пределами видимости non-owner, операция отвечает общим `409 conflict` без IDs,
количества и признаков скрытых назначений. Owner сохраняет полную операцию.

## Последствия и компромиссы

- Появляется второй read-only ClickHouse connection и операционная зависимость
  от качества analytics tables, но не от процесса бота.
- FIO matching нужен для совместимости, однако ambiguous/unattributed данные
  потребуют ручного исправления aliases/assignments.
- Деньги в assignment не синхронизируются автоматически с будущим HR/F35; если
  HR станет источником, понадобится новый ADR о приоритете и истории изменений.
- В-9 закрывается ADR-018, В-13 и В-14 — этим решением.

## Проверка решения

- Golden tests на границы tiers, half-up, pace ±15 п.п., reach range,
  video-plan gate, start date, closed-day до/после 13:00 и 12 месяцев.
- Snapshot сверки результатов domain service с bot `d2136a3` на обезличенной
  fixture; расхождение блокирует rollout.
- Integration tests repository adapter: source error остаётся `null`, fallback
  обозначен, ambiguous attribution не распределяется.
- RBAC/serialization tests для owner, manager, curator, creator и двух
  воркспейсов, включая отсутствие money keys в JSON.

## Что может потребовать пересмотра позднее

- HR/F35 как master source фиксированной ставки.
- Замена read-only analytics adapter на собственную витрину `client` после
  доказанной эквивалентности.
- Leadership KPI и уведомления — отдельный продуктовый контур.
