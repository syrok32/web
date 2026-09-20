# Матрица «MVP → SMIP» — инвентаризация переноса (SMI-22/A1)

Дата: 2026-09-20 · Автор: «Бэкенд SMIP» · Статус: разведка, только чтение кода

Часть A1 задачи SMI-22, контекст и инварианты — `docs/product/project-memory.md`. Основание для следующих
разделов части A — список переноса и приоритеты владелец утверждает по этой
матрице. **Ничего не перенесено** — только зафиксированы факты по коду. Колонка
«Приоритет» — предложение «Бэкенд SMIP», не решение.

## 0. Как читать

- Формат строки: `Возможность · Где в MVP · Есть ли в SMIP · Нужна ли нам · Приоритет · Оценка переноса`.
- Пути в MVP — от `/Users/step/PycharmProjects/parsersocialmedia-develop`. Пути в
  SMIP без указания репозитория — от `/Users/step/Documents/client`; путь внутри
  `parser` помечен явно словом «parser» перед путём.
- «Нужна ли нам: нет» + `P3` в приоритете означает «эквивалент уже есть или не
  нужен, действие не требуется» — не путать с «низкий приоритет, но нужно».
- Паритет парсеров восьми площадок разобран построчно **не здесь**, а в матрице
  `docs/superpowers/specs/2026-09-19-parsers-mvp-parity-matrix.md`
  и `docs/architecture/decisions/ADR-016-perenos-parserov-iz-mvp.md` — в
  разделе «Сбор данных» ниже только сводка и то, чего эти документы не покрывали
  (батч-слой, объём кода/тестов пересчитан заново).

---

## 1. Сбор данных

### 1.1 Сводка паритета парсеров (ссылка, не копия)

Полный разбор восьми площадок — в матрице SMI-13 и ADR-016. Коротко:

- Легаси сильнее по трём пунктам: батч-обновление по id (§1.2 ниже), Instagram —
  вторая проверка закреплённых постов (раздел «Дефекты»), Threads —
  browser-fallback на Playwright для лент >25 постов без курсора (В-9 памяти
  проекта, решение не принято).
- `parser` сильнее по трём пунктам: таксономия ошибок под RabbitMQ-контракт,
  ротация прокси при сетевом сбое (`app/messengers/services/rapid/rate_limit_pass_decorator.py`,
  легаси ротирует так только для Likee), устойчивость к пустому/битому телу
  ответа.
- ADR-016 (решение принято по факту, статус документа формально «предложено») —
  переносить только точечные недостающие методы, без переноса батч-слоя и без
  Playwright-фолбэка автоматически.
- Instagram-провайдер `social-api4.p.rapidapi.com`, от которого легаси отказался
  («закончилась подписка») — операционный вопрос, не код (В-10 памяти проекта).

### 1.2 Батч-слой сбора через ленту автора

| Возможность | Где в MVP | Есть ли в SMIP | Нужна ли нам | Приоритет | Оценка переноса |
| --- | --- | --- | --- | --- | --- |
| Пакетный сбор метрик через ленту автора одним проходом (`batch_by_creator_feed`, 84 строки) — используется TikTok, Instagram **и Likee** (проверено `grep -rl batch_by_creator_feed app/`, не только Instagram/TikTok, как в исходном брифе) | `app/messengers/services/feed_batch.py:19` | нет — `grep -rn "SUPPORTS_BATCH" app/` по `parser` не даёт совпадений (подтверждено ADR-016) | позже | P3 | L — не «перенос функции», а новая архитектура: нужна ручка `client` для точечного обновления списка id, которой сейчас нет ни в API, ни в RabbitMQ-контракте (ADR-016, «Последствия») |
| Извлечение id ролика из ленты автора для сверки с запрошенными (`content_id_of`) | `app/messengers/services/feed_batch.py:66` | нет (нет самого батч-слоя) | позже | P3 | L — то же ограничение |

### 1.3 Объём кода и тестов по площадкам — пересчитано заново

Исходные утверждения брифа («threads −35 %, likee −28 %, dzen −23 %», «48 тестов
против 23») — не документированы нигде в репозиториях, пересчитаны заново.

Команда подсчёта строк (без `__pycache__`):

```bash
for p in tiktok youtube instagram vk threads likee dzen; do
  find <repo>/app/messengers/$p -name "*.py" ! -path "*__pycache__*" | xargs wc -l | tail -1
done
```

| Площадка | MVP, строк | `parser`, строк | Δ |
| --- | --- | --- | --- |
| tiktok | 1178 | 1126 | −4.4 % |
| youtube | 1141 | 1080 | −5.3 % |
| instagram | 1016 | 936 | −7.9 % |
| vk | 906 | 826 | −8.8 % |
| threads | 1444 | 941 | −34.8 % |
| likee | 972 | 697 | −28.3 % |
| dzen | 717 | 553 | −22.9 % |

Три исходных числа (threads/likee/dzen) подтвердились с точностью до десятых
процента. Остальные четыре площадки в брифе не упоминались — досчитаны для
полноты.

`instagramGraph` (`app/messengers/instagramGraph/DESIGN.md`) — код отсутствует,
только проектный документ (статус «утверждён», не начат). В подсчёт строк не входит.

Тесты — команда и оговорка методологии:

```bash
find <repo>/tests -iregex '.*(tiktok|youtube|instagram|vk|threads|likee|dzen).*\.py$' \
  | grep -v __pycache__ \
  | xargs grep -cE '^\s*(async )?def test_'
```

Посчитаны только файлы, чьё имя содержит название площадки (платформенные
модули), без сквозных файлов вроде `tests/test_messangers/test_description.py`/
`tests/test_messangers/test_proxy_rotation.py` (только в `parser`, тестируют
межплощадочное поведение — ротацию прокси и разбор описания, а не саму площадку;
прямого аналога этих двух файлов в MVP нет).
Итог: **MVP — 155 тестов в 11 файлах**, **`parser` — 87 тестов в 10 файлах**
(включая `tests/test_messengers/` и `tests/test_messangers/` — в `parser` эта
директория продублирована под двумя написаниями, `test_messengers` и
`test_messangers`). Исходное «48 против 23» **не подтвердилось** — вероятно,
считало только один из подкаталогов или другой набор файлов.

---

## 2. Загрузки и импорт

| Возможность | Где в MVP | Есть ли в SMIP | Нужна ли нам | Приоритет | Оценка переноса |
| --- | --- | --- | --- | --- | --- |
| Разбор выгрузок TrueStats по `nm_id` (детальные daily-метрики продукта: себестоимость, opex, оборачиваемость) | `app/services/truestats/product_daily.py`, ручка `app/api/truestats/routes.py:16` | нет | да | P2 | M — формат TrueStats xlsx нужно разобрать заново, плюс миграция ClickHouse (аналог `app/db/clickhouse/migrations/016_create_ts_product_daily.sql`) и ручка загрузки в `client` |
| Остатки товаров по брендам (лист «Остатки», без истории — перезалив) | `app/services/stock_levels/parsing.py`, ручка `app/api/stock_levels/routes.py:21` | нет | позже | P3 | S — простой xlsx-парсер с готовым эталоном в MVP, но нет открытого запроса от владельца на этот экран |
| Себестоимость товаров из TrueStats (`product_cost_history`, версии по датам) | `app/services/cost_upload/parsing.py`, ручка `app/api/cost_upload/routes.py:15` | нет — наш F34 (см. `docs/development/roadmap.md`) | да | P2 | M — требует модели данных себестоимости и решения по доступу (деньги — чувствительные данные) |
| Массовая загрузка HR-листа креаторов (ФИО, оклад по месяцам, отправки образцов) в `creators`/`creator_payroll`/`creator_shipments` | `app/services/creators_upload/parsing.py`, ручка `app/api/creators_upload/routes.py:15` | нет — наш F35. **Не путать** с `POST /creators/import` (`app/api/creators/routes.py:113`, ADR-009) — та ручка импортирует лист «Блогеры» (аккаунты площадок), а не кадровые данные | позже | P3 | S — данные из одного Google-листа, но нет открытого запроса на HR-функциональность в SMIP |
| Приём распарсенных данных из Google Apps Script напрямую в ClickHouse (`blogger-articles`, `bloggers-parsing-info`, `collaboration-with-bloggers`) | `app/api/gs_upload_ch/routes.py:29`, `app/api/gs_upload_ch/routes.py:54`, `app/api/gs_upload_ch/routes.py:77` | частично — по смыслу ближе всего `POST /creators/import` (`app/api/creators/routes.py:117`, ADR-009, F4.5): тоже «занести лист „Блогеры“ в систему», но другой транспорт (CSV+dry-run вместо прямой записи из Apps Script) и SMIP не пишет в ClickHouse напрямую из внешнего скрипта | нет | P3 | — эквивалент по назначению уже есть, архитектурно иначе (RabbitMQ+Postgres вместо прямой записи в ClickHouse снаружи) |

---

## 3. Wildberries

| Возможность | Где в MVP | Есть ли в SMIP | Нужна ли нам | Приоритет | Оценка переноса |
| --- | --- | --- | --- | --- | --- |
| Клиент WB Analytics API — эндпоинт `/api/analytics/v3/sales-funnel/products` и `/products/history` на `seller-analytics-api.wildberries.ru`, заголовок `Authorization: <токен>`, батч по 900 `nmID` | `app/marketplaces/wb/api/product_anals.py:15`, `app/marketplaces/wb/api/product_anals.py:38`, `app/marketplaces/wb/api/core.py:16` | частично — `client` использует другой эндпоинт того же хоста: `/api/v2/nm-report/detail/history` (`app/services/wildberries/client.py:18`), выбранный по документации и сторонней реализации без живой проверки (ADR-014, раздел «Проверка») | да | P1 | S — не перенос кода, а сверка: MVP — единственный в проекте живой (по памяти проекта) вызов к этому API, и он бьёт в другой путь, чем выбрал ADR-014 |
| Токен передаётся на каждый вызов в теле запроса (`WBContentRequest.wb_token`), а не хранится | `app/api/marketplace/routes.py:29`, `app/api/marketplace/routes.py:33` | нет — `client` хранит ключ зашифрованным на воркспейс (`workspace_wb_credentials`, ADR-014) | нет | P3 | — решение ADR-014 (хранить ключ) сознательно отличается и лучше по безопасности, менять не нужно |
| Комментарий в коде: дневной history-эндпоинт «supports data for up to 1 year» | `app/marketplaces/wb/parser.py:29` | ADR-014 «Последствия»: выбранный `client` эндпоинт `detail/history` без подписки на расширенную аналитику отдаёт не больше недели за запрос | да | P1 | S — прямое противоречие между комментарием у живого MVP-эндпоинта и ограничением, которое ADR-014 закладывает для другого эндпоинта; нужно решить, который из двух путей API верный, до первого включения ключа в проде |
| Ручная загрузка воронки WB из xlsx-выгрузки (`wb_sales_funnel_metrics`, ~60 колонок: показы, CTR, корзина, заказы, выкупы, WB-клуб, отмены) как альтернатива живому API | `app/api/marketplace/routes.py:59`, `app/api/marketplace/routes.py:87`, `app/api/marketplace/routes.py:116` | нет — `client` только живой API (ADR-014, вариант A), без ручной загрузки как фолбэка | нет | P3 | — ADR-014 сознательно выбрала живой API вместо ручной выгрузки, дублировать путь не нужно |

---

## 4. API-домены — таблица соответствия

MVP: 14 доменов в `app/api/`. SMIP (`client`): 15 доменов в `app/api/`
(`admin`, `analytics`, `auth`, `bloggers`, `content_keys`, `creators`, `health`,
`me`, `parsing_jobs`, `plan`, `products`, `quota`, `schedules`, `team`, `wb`).

| MVP-домен | Что делает | Аналог в SMIP | Комментарий |
| --- | --- | --- | --- |
| `auth` (`app/api/auth/routers.py:16`) | `POST /login`, `POST /refresh` | `auth` (`app/api/auth/routers.py`) | Прямой аналог |
| `bloggers` (`app/api/bloggers/routes.py:19`) | `POST /bloggers/update` — callback приёма распарсенного контента блогеров | `bloggers` (`app/api/bloggers/routes.py:35`) | Имя совпадает, назначение разное: у MVP это приёмник колбэка от Celery-задачи, у SMIP — CRUD аккаунтов-блогеров + `/bloggers/{id}/schedule` |
| `cost_upload` (`app/api/cost_upload/routes.py:21`) | `POST /cost_upload/truestats` — загрузка себестоимости | нет аналога | Наш F34 |
| `creators_upload` (`app/api/creators_upload/routes.py:21`) | `POST /creators_upload/sheet` — HR-лист креаторов | нет аналога | Наш F35, не путать с `creators`/`/import` |
| `gs_upload_ch` (`app/api/gs_upload_ch/routes.py:29`) | Три ручки приёма данных из Google Apps Script | частично `creators` (`/creators/import`) | Разный транспорт, общее назначение |
| `health` (`app/api/health/routes.py:12`) | `GET /health` | `health` (`app/api/health/routes.py`) | Прямой аналог |
| `marketplace` (`app/api/marketplace/routes.py:23`) | Живой запрос + три ручных xlsx-загрузки WB | `wb` (`app/api/wb/routes.py:11`) | Тот же домен продукта, другая архитектура (см. раздел 3) |
| `register` (`app/api/register/routers.py:14`) | `POST /register` | часть `auth` (`registration_router`, `app/api/auth/routers.py`) | Слит в один домен с логином |
| `schedule` (`app/api/schedule/routes.py:21`) | Cron-расписание Celery-колбэков (`videos`/`bloggers`) | `schedules` (`app/api/schedules/routes.py:14`) | Прямой аналог по названию и смыслу, другая грануляция (ADR-008) |
| `sheets` (`app/api/sheets/routes.py:13`) | Создать/скопировать служебную Google-таблицу для нового клиента | нет аналога, и не нужен | SMIP заменяет таблицы продуктом целиком (ADR-003) |
| `stock_levels` (`app/api/stock_levels/routes.py:21`) | `POST /stock_levels/sheet` — остатки по брендам | нет аналога | См. раздел 2 |
| `truestats` (`app/api/truestats/routes.py:22`) | `POST /truestats/product-daily/upload` | нет аналога | Наш F33 |
| `user` (`app/api/user/routes.py:19`) | `POST /user/update` | `me` (`app/api/me/routes.py:28`, `PATCH /me`) | Прямой аналог, разный метод/имя |
| `videos` (`app/api/videos/routes.py:19`) | `POST /videos/update` — callback повторного обхода ленты по списку роликов из листа «Контент», использует батч-слой (§1.2) | нет прямого; ближе всего `parsing_jobs` (ручной перезапуск сбора) | У SMIP нет ручки «обновить именно эти материалы списком id» — см. находку §1.2 |

Домены SMIP без предшественника в MVP (для полноты, не требует действия):
`admin`, `analytics`, `content_keys`, `creators`, `parsing_jobs`, `plan`,
`products`, `quota`, `team` — выросли из требований SMIP (роли, порталы,
витрина продуктов, план/KPI), которых не было в архитектуре MVP.

---

## 5. Модель данных ClickHouse

MVP: 21 миграция (`app/db/clickhouse/migrations/001…021`). SMIP: 5 миграций
(`app/db/clickhouse/migrations/001…005`). Ниже — миграции 010–021 MVP (то, что
не разбиралось в паритете парсеров, который покрывает только `parsed_content`,
миграции 001-009).

| # · таблица | Что хранит | Есть ли в SMIP | Нужна ли нам | Приоритет | Оценка переноса |
| --- | --- | --- | --- | --- | --- |
| `app/db/clickhouse/migrations/010_create_collaboration_with_bloggers.sql` — `collaboration_with_bloggers` | Активен ли блогер у клиента, дата начала работы, TTL 2 года | нет — эквивалент в Postgres `client` (`user_bloggers.status`), не ClickHouse | нет | P3 | S — уже покрыто другой моделью |
| `app/db/clickhouse/migrations/011_create_bloggers_parsing_info.sql` — `bloggers_parsing_info` | Лог парсинга блогера: даты первого/последнего прохода, логи | частично — Postgres `client` таблица `blogger_parsing_info` (`app/db/postgres/models/blogger_parsing_info.py`) | нет | P3 | S — уже есть аналог, другая БД |
| `app/db/clickhouse/migrations/012_create_wb_sales_funnel_metrics.sql` — `wb_sales_funnel_metrics` | Полная воронка WB из xlsx: показы, CTR, корзина, заказы, выкупы, WB-клуб, отмены — десятки колонок | частично — `app/db/clickhouse/migrations/005_create_wb_sales_daily.sql` (`wb_sales_daily`: 6 полей воронки по ADR-014, вариант A) | позже | P3 | M — недостающие поля (показы/CTR/WB-клуб) выбранный SMIP эндпоинт `/api/v2/nm-report/` может не отдавать вовсе (см. раздел 3) |
| `app/db/clickhouse/migrations/013_create_product_articles.sql` — `product_articles` (ClickHouse) | Артикул + тип (`parent`/`substitution`) | да — `app/db/postgres/models/product.py` (`ProductArticle`, F7/ADR-011), но в Postgres | нет | P3 | S — перенесено, просто в другую БД |
| `app/db/clickhouse/migrations/014_add_client_to_parsed_content.sql` | Колонка `client` в `parsed_content` — мультитенантность одной ClickHouse на клиента-строку | нет — SMIP изолирует по `user_blogger_id UUID` (`app/db/clickhouse/migrations/001_create_parsed_content_table.sql`), FK-модель вместо плоской строки | нет | P3 | — другая, более строгая архитектура изоляции (ADR-011) |
| `app/db/clickhouse/migrations/015_content_dashboard_views.sql` — `content_creator_hierarchy` и другие VIEW | Иерархия креатор→товар→артикул для DataLens | частично — `GET /analytics/products` (`app/api/analytics/routes.py:277`) на уровне API, не ClickHouse VIEW | нет | P3 | S — своя реализация уже есть |
| `app/db/clickhouse/migrations/016_create_ts_product_daily.sql` — `ts_product_daily` | Daily-метрики продукта из TrueStats: себестоимость, opex, оборачиваемость, цена | нет | да | P2 | M — часть F33/F34 |
| `app/db/clickhouse/migrations/017_content_unified_marts.sql` — `content_fact_daily` и агрегаты | Атомарная витрина «креатор×артикул×ролик×день», замена 015 | частично — `GET /analytics/content-coverage` (`app/api/analytics/routes.py:361`), `GET /analytics/products/daily` (`app/api/analytics/routes.py:304`) на уровне API | нет | P3 | M — другая архитектура (агрегация в API, не предрасчитанный ClickHouse mart для внешнего BI) |
| `app/db/clickhouse/migrations/018_creator_finance.sql` — `creators`/`creator_payroll`/`creator_shipments`/`product_cost_history`/`products` | Финансовый блок FIN-OS: оклады, себестоимость, отправки образцов — см. раздел 5.1 | нет | да/позже — решение владельца, см. 5.1 | P2 | M |
| `app/db/clickhouse/migrations/019_opex_monthly.sql` — `opex_monthly` | Прочие расходы (месяц×статья×контрагент); у самого MVP ещё нет загрузчика этой таблицы | нет | позже | P3 | S — в MVP тоже не готово до конца |
| `app/db/clickhouse/migrations/020_pnl_views.sql` — P&L VIEW | Сгенерированный (`scripts/datalens/fin_os/creator_finance_sql.py`) P&L-отчёт для DataLens | нет | позже | P3 | L — зависит от 016/018, которых у SMIP нет |
| `app/db/clickhouse/migrations/021_create_stock_levels.sql` — `stock_levels` | Текущие остатки по SKU/бренду, без истории | нет | позже | P3 | S |

### 5.1 Пересмотр F45 — денежная ставка у креатора уже существует, но не там, где её искали

Спека F45 (`docs/superpowers/specs/2026-09-13-creator-plan-kpi-design.md`) делает
вывод «денежного поля нет нигде» по итогам grep в другом репозитории —
Telegram-боте `tgbot_smip` (см. там же, «Не в объёме сейчас» → вариант C). Этот
вывод не покрывает `parsersocialmedia-develop` — второй легаси-источник,
который тоже часть «MVP» (`docs/product/project-memory.md`, п.1). Там денежное поле есть
буквально:

```sql
CREATE TABLE IF NOT EXISTS creator_payroll
(
    creator_id   String                    COMMENT 'Ссылка на creators.creator_id',
    month        Date                      COMMENT 'Первое число месяца',
    amount       Float64                   COMMENT 'Оклад за месяц, руб. 0 — «нет», человек не входит в ФОТ',
    note         String                    COMMENT 'Пометка из скобок оклада на листе, напр. «не выплата»',
    source_sheet String                    COMMENT 'Название листа-источника. Полностью заменяется при каждой загрузке',
    loaded_at    DateTime('Europe/Moscow') COMMENT 'Время загрузки. Версия строки для ReplacingMergeTree'
)
```

(`app/db/clickhouse/migrations/018_creator_finance.sql:78`)

Это оклад по месяцам на человека — ровно то, что F45 назвал отсутствующим
(«ни ставки, ни оклада»). Источник данных — HR-лист Google Sheets
(`creators_upload`, раздел 2), а не WB. Прямая связь с вариантом B ADR-014
(там речь о категориях ключей WB «Продвижение»/«Финансы» — расходы на рекламу и
себестоимость товара) не подтверждается: `creator_payroll.amount` — совершенно
другой источник (кадровый лист, не WB API), включение варианта B ADR-014 эти
данные не даст. Вывод F45 «денежного поля нет» неверен для
`parsersocialmedia-develop`, но канал получения ставки — HR-загрузка (F35), а
не WB-интеграция. Решение по варианту C (F45) и по F35 — за владельцем; ADR не
заводится, это находка для решения, не архитектурный выбор агента.

---

## 6. Дефекты

Таблица ниже сохраняет состояние на момент обнаружения; текущий статус — под таблицей.

| Возможность (баг) | Где в MVP (эталон, исправлено) | Есть ли в SMIP (баг воспроизведён) | Нужна ли нам | Приоритет | Оценка переноса |
| --- | --- | --- | --- | --- | --- |
| Закреплённые Reels Instagram проверяются только по одному из двух полей → лента с закрепом отдаёт ноль найденных роликов | `app/messengers/instagram/service/instagram_service.py:305` — читает оба поля (`clips_tab_pinned_user_ids` и `timeline_pinned_user_ids`), с объяснением бага в докстроке (`app/messengers/instagram/service/instagram_service.py:296`) и тестом `tests/test_instagram_pinned_stop.py` | parser `app/messengers/instagram/service/instagram_service.py:147` — читает только `clips_tab_pinned_user_ids` | да (не чинить в этой задаче) | P1 | S — однострочный фикс, есть готовый эталон и тест на воспроизведение. Уже названо приоритетом №1 в ADR-016 («Самая приоритетная находка... идёт отдельной задачей вне зависимости от исхода этого ADR») — эта строка не открывает новый вопрос, а подтверждает решение, уже принятое |

**Решение владельца от 20.09.2026:** чинить сейчас, отдельной задачей,
параллельно документации — заведена SMI-25 для «Бэкенд SMIP».

**Обновление 20.09.2026:** исправлено в SMI-25, локальный коммит parser
`2ce34129ebe7ddc8c704a1101dd6ece191e0bf15`; независимая приёмка
[SMI-26](/SMI/issues/SMI-26) — **прошло**: 289 unit-тестов, Ruff,
96 дополнительных комбинаций. Читаются `clips_tab_pinned_user_ids` и
`timeline_pinned_user_ids` (имя второго поля сверено с кодом).
Живой Instagram и реальный сбор не проверены.

Других новых дефектов (кроме уже зафиксированных в project-memory В-9/В-10 —
Threads browser-fallback и Instagram-провайдер `social-api4`, оба вне кода) при
этой разведке не найдено.

---

## 7. Договорённости и каноны

| Возможность | Где в MVP | Есть ли в SMIP | Нужна ли нам | Приоритет | Оценка переноса |
| --- | --- | --- | --- | --- | --- |
| Канон регистра подменного артикула WB (`WW…`) | Верхний регистр: `app/services/articles.py:25` (`SUBSTITUTION_ARTICLE_PREFIX = "ww"`), приведение к верхнему в `app/services/articles.py:28` (`normalize_substitution_article`), фактическое приведение на `app/services/articles.py:39` | Канон есть, но противоположный — `app/db/postgres/queries/products.py:10` (`normalize_article`) приводит к нижнему регистру (`.casefold()`, `app/db/postgres/queries/products.py:12`); тип артикула по префиксу тоже проверяется через `.lower()` (`app/api/products/schemas.py:27`) | да — решить единый канон | P1 | S — не перенос кода, а решение: конфликт регистров помешает будущему переносу/сверке данных клиента между двумя системами (первоначальное предположение брифа «в SMIP канона нет» не подтвердилось — канон есть, только другой) |
| Извлечение «голого» хэндла из ссылки на профиль (в т.ч. когда менеджер вставил ссылку целиком, а не юзернейм) | `app/services/handle_extractor.py:37` (`extract_handle`) — 6 площадок: TikTok, YouTube, Instagram, Threads, VK, Likee (`app/services/handle_extractor.py:68`); Дзен не выделен, идёт через общий фолбэк (`app/services/handle_extractor.py:111`) | да, шире — `app/services/social_url.py:65` (`parse_profile_url`) явно обрабатывает 7 площадок включая Дзен с распознаванием безымянного канала по 24-символьному hex-id (`app/services/social_url.py:43`), плюс альтернативные домены (`vk.ru`, `l.likee.video`, `zen.yandex.ru`) | нет | P3 | — эквивалент уже есть и полнее покрывает площадки, переносить нечего |

**Решение владельца от 20.09.2026 по канону артикулов (В-11):** канон —
**верхний** регистр, как в MVP; подстраивается SMIP. Приведение
`app/db/postgres/queries/products.py:12` (`.casefold()`) и
`app/api/products/schemas.py:27` (`.lower()`) к верхнему регистру идёт
отдельной задачей — [SMI-27](/SMI/issues/SMI-27), создана 20.09.2026
по ответу владельца `article_task=now`; существующие данные требуют проверки
совместимости, миграции без согласования запрещены.

---

## Проверено: 2026-09-20

| Репозиторий | Ветка | Коммит |
| --- | --- | --- |
| `web` | `feat/release-v1` | `c05784f` |
| `client` | `feat/release-v1` | `c5166a3` |
| `parser` | `feat/release-v1` | `a54f654` |
| `parsersocialmedia-develop` (MVP, референс) | `feat/bloggers-followers-column` | `398f304` (+ незакоммиченный `app/db/clickhouse/migrations/017_content_unified_marts.sql`, чужая рабочая копия — не трогать) |

## Дополнение: решения владельца от 20.09.2026, 18:00 UTC

Источник — карточка SMI-22 `2c590419-a3cc-4428-8c89-2ccfd4668a71`.
В-12: выбран переход client на v3 sales-funnel, пересмотр ADR-014 —
[SMI-28](/SMI/issues/SMI-28). Это решение о направлении, не подтверждение
глубины истории или совместимости дневных метрик; живой вызов не выполнен.
Блок P2 (TrueStats, себестоимость, ts_product_daily, финансы креаторов)
принят целиком **после документации**: сначала ADR модели данных, затем
согласование миграций и ручек. Исторические формулировки выше о нерешённом
выборе заменены этими решениями; реализация пока не подтверждена.
