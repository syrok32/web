# Аудит изоляции клиентов, ролей и секретов SMIP — A4

Дата сверки: 21.09.2026. Задача: [SMI-30](/SMI/issues/SMI-30), родитель [SMI-22](/SMI/issues/SMI-22).
Исполнитель: «Бэкенд SMIP — Codex», резерв команды. Статус: аудит подготовлен; локальный docs-коммит заблокирован правами среды, штатный QA ещё не запущен.
Архитектурные решения не принимались; код, миграции, API-контракты и данные не изменялись.

## Итог для владельца продукта

В обследованных путях чтения ClickHouse прямого получения данных другого workspace через API не найдено.
Это **не гарантия отсутствия всех уязвимостей**: результат ограничен указанным срезом кода и методом проверки.
Контент и история не имеют колонки `workspace_id`: границу обеспечивает список UUID привязок
`user_bloggers`, предварительно отобранный в Postgres по workspace и роли. Продажи WB имеют явный
workspace-фильтр. Административный доступ и воркеры работают через отдельную доверенную границу.

Изоляция ролей внутри workspace неполна. Подтверждены обходы при чтении продаж WB (F01),
чтении/замене назначений продуктов (F02), повторном получении чужого приглашения (F03),
предпросмотре импорта (F05). Кроме того, ошибки внешнего WB передаются без удаления возможных
секретов (F04): перенос произвольного текста подтверждён, реальная выдача ключа Wildberries — **не проверена вживую**.
Отсутствие явного workspace-фильтра отдельно зарегистрировано для каждой соответствующей точки CH
как I01–I19. Это архитектурная зависимость от косвенной защиты, сама по себе не доказанная утечка.

Приоритет: сначала F03 и F02, затем F01/F04/F05. Исправления требуют отдельных назначенных задач;
этот аудит не даёт разрешения менять код. Для WB нужен продуктовый ответ, допустимы ли общие продажи
для ограниченных ролей: ADR-014 не задаёт атрибуцию продаж креаторам, а ADR-004 требует scope для аналитики.

## 1. Срез и метод

Все три репозитория на `feat/release-v1`. Начальный `git status --short`:

| Репозиторий и корень | HEAD | Чужие изменения до аудита |
| --- | --- | --- |
| web — `/Users/step/Downloads/smip/web` | `4e7de4883ff79f41b8ae8089203b8cba75274c63` | ` M .claude/settings.local.json`; ` M docs/product/project-memory.md` |
| client — `/Users/step/Documents/client` | `c5166a3d0a0225b942bbe8272742a2d4f83357ff` | `?? docker-compose.hosts.local.yml` |
| parser — `/Users/step/Documents/parser/parser` | `2ce34129ebe7ddc8c704a1101dd6ece191e0bf15` | чисто |

Обозначения `client:путь:строка`, `parser:путь:строка`, `web:путь:строка` ниже разрешаются от этих корней.
Строка — якорь функции или места выполнения, а не диапазон всего доказательства.
Исходные документы: `CLAUDE.md`, `docs/product/project-memory.md`, функциональная карта от 18.09,
roadmap, ADR-001…015, `security.md`, `data-model.md`, матрица MVP→SMIP от 20.09.
Состояние в старых документах не подменяет факты кода: OpenAPI не использован как реестр маршрутов.
Сохранённый [план](/SMI/issues/SMI-30#document-plan) задаёт обход: инвентаризация → callers и роли →
секреты → воспроизведения → проверка ссылок → docs-коммит → штатный review QA.

**Уровни доказательства:** «код» — прочитанная цепочка реализации; «локальный сценарий» — выполнение
извлечённой AST-функции с синтетическими объектами и фейками; «вживую» — реальный API/БД/провайдер.
Последний уровень в этом аудите не выполнялся. SQL-фейки проверяют построение запросов, но не семантику
исполнения ClickHouse. HTTP 403/404 ниже — вывод из зависимостей и классов ошибок, не HTTP-прогон.
Ни приложение, ни воркеры не запускались; ключи, `.env`, production-данные не читались.

## 2. Цепочки допуска к данным

### C1. Пользователь → workspace → список аккаунтов

`client:app/api/dependencies.py:67` (`current_user`) проверяет access JWT, загружает актуального User по
`user_id`, проверяет `is_active` и доступность workspace. `client:app/services/current_user.py:30`
(`get_current_workspace_id`) возвращает workspace из записи User, а не параметра клиента.
`WorkspaceIdDep` не является переключателем workspace. Подмена query/header/body `workspace_id`
не меняет эту зависимость; неизвестные поля могут быть проигнорированы, но не дают выбрать чужое пространство.
Пользователь без workspace получает 403 на workspace-маршрутах; неактивный — 401;
неподходящая роль — 403. `is_superuser` не отменяет `require_roles`.

`client:app/services/access_scope.py:46` (`visible_creator_ids`): owner → `None` (все **внешнего workspace**),
manager → свои напрямую + креаторы своих кураторов, curator → свои, creator → свой id;
неизвестная роль или отсутствие workspace → пустой SELECT, с оговоркой: owner возвращает `None`
раньше проверки workspace, поэтому обязательна внешняя WorkspaceIdDep.
Все подзапросы ролей ограничены workspace и ролью creator; `correlate(None)` сохраняет независимость
подзапроса. `None` и пустой SELECT имеют разный смысл и не смешиваются.

`client:app/api/analytics/service.py:76` (`resolve_workspace_user_blogger_ids`) передаёт scope в
`client:app/db/postgres/crud/workspace_scoped.py:343` (`list_analytics_user_blogger_ids`):
`UserBlogger.workspace_id == workspace_id`, `creator_user_id IN visible_creator_ids` при ограниченной роли,
активность аккаунта, опционально конкретный creator и площадка. Переданные API `blogger_ids`
обязаны быть подмножеством разрешённых UUID, иначе AnalyticsBloggerNotFoundError (404).
Пустая строка фильтра API означает отсутствие пользовательского фильтра, но **scope сохраняется**.
Пустой scope приводит к пустому результату; список чужих UUID не превращается в «все».

`client:app/db/clickhouse/crud/analytics.py:39` (`latest_content_cte`) всегда добавляет
`pc.user_blogger_id IN {blogger_ids:Array(UUID)}` до GROUP BY и argMax. Все вложенные агрегаты
работают поверх этого CTE. `get_content` возвращает пустой список до CH при пустом scope;
`get_summary` возвращает пустую сводку. История и контент продукта также проверяют пустые списки.
Даже прямой вызов CTE с `[]` сохраняет IN по пустому массиву, не снимает фильтр.

### C2. Карточки, списки и косвенные вспомогательные функции

`client:app/api/creators/service.py:39` (`_require_creator`) →
`client:app/db/postgres/crud/workspace_scoped.py:168` (`get_creator_by_id`): workspace + роль creator + scope.
`client:app/api/bloggers/service.py:54` (`_require_account_with_blogger`) →
`client:app/db/postgres/queries/blogger_accounts.py:125` (`get_account_with_blogger`): workspace + id + scope.
Чужой id и id другого куратора дают одинаковый 404. Списки идут через `list_creators`/`list_bloggers`
со scope; роллапы получают только уже разрешённые строки страницы.

`client:app/api/bloggers/service.py:99` (`collect_blogger_views`) → `get_blogger_stats_bulk`;
`client:app/api/creators/service.py:162` (`collect_creator_views`) → `get_creator_rollups` →
`client:app/db/postgres/queries/creators.py:242` (`list_creator_account_rollup_rows`) с workspace и
проверенными creator ids. Сам `get_blogger_stats_bulk` **не авторизует** UUID: это внутренняя функция,
публичного маршрута с произвольным списком к ней не найдено. `get_blogger_stats` — обёртка без найденного
внешнего caller в `app`; регистрируется как неэкспонированная, а не как дополнительная SQL-точка.

`GET /creators/{id}/content` и `/history` сначала вызывают `require_creator_for_analytics`, затем C1.
Портал берёт id из `current_user.id`, не из запроса. План команды проверяет creator через тот же guard;
портальный план вызывает `get_plan_status` с текущим id. Внутренний `get_active_assignment`
ищет по creator+month без workspace, но caller уже проверил creator; категорию затем ищут с workspace.
При пустом списке аккаунтов `_creator_actuals` не вызывает CH.

### C3. Витрина продуктов

`client:app/api/analytics/product_service.py:59` (`_scope`) использует C1.
`_product_articles` проверяет product по id+workspace и активность; `list_articles_map` ограничивает
`ProductArticle.workspace_id`, затем JOIN к активному продукту. Массивы article→product в CH
происходят только из этого справочника. `_mentions_cte` → `latest_content_cte` →
`arrayJoin/transform` → GROUP BY product_id/link: фильтр привязки остаётся внутри самого глубокого SELECT.
`coverage` также строится поверх CTE. Прямых JOIN с чужой CH-таблицей здесь нет.

Продажи: `_real_nm_ids_by_product` читает артикулы по UUID предварительно разрешённых продуктов;
`rollup_by_nm_ids`/`daily_orders_buyouts` ставят workspace-фильтр **внутри** дедуплицирующего SELECT.
Между workspace это защищает одинаковые nmID, но роль креатора к продажам не применяется (F01).
Справочник продуктов workspace-wide; назначения привязок требуют отдельной проверки scope (F02).

### C4. Запись результатов, очередь и восстановление

`client:app/api/parsing_jobs/service.py:19` (`create_parsing_job`) сначала проверяет аккаунт через C2.
`client:app/services/parser_tasks.py:80` (`create_parse_task`) повторно загружает аккаунт, проверяет workspace
и staff-роль запросившего; берёт workspace **из UserBlogger**, создаёт ParsingJob и outbox одной транзакцией.
Низкоуровневая функция проверяет workspace и роль, но **не** visible_creator_ids: ручной API защищён caller,
планировщик действует как owner. Idempotency по workspace+key и fingerprint включает user_blogger_id.

`client:app/workers/scheduler_worker.py:39` (`_targets`) выбирает аккаунты workspace с воротами ADR-010;
при индивидуальном расписании берёт его user_blogger_id. `_owner_id` выводит owner из workspace аккаунта.
`client:app/workers/outbox_worker.py:68` публикует сохранённую команду; там нет запроса CH.
`parser:app/workers/parse_worker.py:132` валидирует ParseRequested и сохраняет пару job/account;
`parser:app/rabbitmq/job_state.py:40` (`claim`) отвергает повтор job с другим user_blogger_id.
`parser:app/workers/content_parser.py:86` переносит эти id в результат; **workspace в сообщении нет**.

`client:app/workers/parser_events_worker.py:200` (`handle_content_parsed`) сверяет event.job_id с
существующим job и равенство user_blogger_id; несовпадение — ValueError до записи.
`_get_matching_job` делает то же для heartbeat/finished/failed. Known links ищутся по этой привязке,
не по глобальному blogger. `_persist_batch_content` записывает parsed_content и content_metrics_daily;
`handle_parse_finished` — followers_daily. Восстановление незавершённых batches использует job/account
из БД и сохранённые accepted_items, не новый произвольный tenant id.

Граница доверия: producer RabbitMQ и целостность Postgres. Сопоставление известных UUID **не является
аутентификацией producer**: обладатель доступа к брокеру с корректной парой job/account может подделать
метрики. Пользовательского HTTP-пути для публикации таких событий не найдено. Broker ACL и credentials
не проверялись. Отдельной сверки `job.workspace_id == user_blogger.workspace_id` в event handler нет;
совместность задаёт create_parse_task. FK не являются составной межтабличной tenant-проверкой.
Прямая запись в БД/брокер в эту гарантию не входит.

### C5. Синхронизация WB и служебные запросы

`client:app/services/wildberries/sync.py:34` (`sync_workspace`) получает credential своего workspace из
API либо доверенного scheduler; список nmID выводится из справочника этого workspace, вставка получает
`credential.workspace_id`. `client:app/services/wildberries/scheduler.py:1` обходит все credentials;
это служебный обход, не клиентский API. Доступ к данным WB привязан к ключу, а сохранение — к workspace.

`SELECT 1` не читает клиентские данные. Миграции меняют общую схему; отсутствие WHERE workspace
у DDL не означает утечку. Доступ к сервисным учётным записям ClickHouse и реальная конфигурация
RLS/ACL не проверены: защита, доказанная здесь, находится в приложении.

## 3. Полный реестр ClickHouse

Охват исходников `app`: **23 места исполнения: 19 query + 4 insert** в client; в parser — **0**.
Регулярный поиск и независимый AST-подсчёт сходятся. Из них 19 обращений к контенту/истории без явного
workspace зарегистрированы по отдельности как I01–I19; 3 WB-операции с workspace; 1 служебный SELECT 1.
В CTE нет дополнительных точек исполнения: это части тех же SQL.

В каждой строке указаны caller/источник tenant/роль через ссылку на цепочку C1–C5 выше; они являются
частью доказательства строки. Для I-находок серьёзность **информационная**: архитектурная косвенная
изоляция, эксплуатация через обследованный API не показана. Предпосылка нарушения — непроверенный
внутренний caller или повреждённая связь Postgres; ожидается изоляция A от B, по коду сохранена.
Сценарий для каждой I-строки: создать синтетические A/B, по аккаунту с одинаковой ссылкой и разными
метриками; вызвать указанный caller для A, затем чужой id/пустой scope. Ожидание — только A либо
404/пусто; для записей — несовпадающая пара job/account отвергнута, согласованная записана только под
проверенным аккаунтом. Фактический статус — код; SQL analytics дополнительно проверен локально,
БД/HTTP не выполнялись. UUID строк нельзя считать разрешёнными только потому, что они UUID.

| ID | Место исполнения / функция | Таблица / операция | Caller / происхождение tenant | Фильтр / роль | Вердикт / доказательство |
| --- | --- | --- | --- | --- | --- |
| A4-I01 | `client:app/db/clickhouse/crud/analytics.py:99` — `count_content` | parsed_content; query | get_content (лента/карточка/портал), C1/C2 | нет workspace; blogger_ids IN в latest_content_cte; staff scope / portal self | косвенная защита; код + локальный SQL |
| A4-I02 | `client:app/db/clickhouse/crud/analytics.py:119` — `list_content` | parsed_content; query | get_content (лента/карточка/портал), C1/C2 | нет workspace; blogger_ids IN в latest_content_cte; staff scope / portal self | косвенная защита; код + локальный SQL |
| A4-I03 | `client:app/db/clickhouse/crud/analytics.py:143` — `sum_views` | parsed_content; query | get_summary (предыдущий период), C1 | нет workspace; blogger_ids IN в latest_content_cte; staff scope / portal self | косвенная защита; код + локальный SQL |
| A4-I04 | `client:app/db/clickhouse/crud/analytics.py:160` — `aggregate_metrics` | parsed_content; query | get_summary/get_blogger_summary; plan._creator_actuals, C1/C2 | нет workspace; blogger_ids IN в latest_content_cte; staff scope / portal self | косвенная защита; код + локальный SQL |
| A4-I05 | `client:app/db/clickhouse/crud/analytics.py:186` — `series_by_period` | parsed_content; query | get_summary/get_blogger_summary, C1/C2 | нет workspace; blogger_ids IN в latest_content_cte; staff scope / portal self | косвенная защита; код + локальный SQL |
| A4-I06 | `client:app/db/clickhouse/crud/analytics.py:210` — `views_by_user_blogger` | parsed_content; query | get_summary, C1 | нет workspace; blogger_ids IN в latest_content_cte; staff scope / portal self | косвенная защита; код + локальный SQL |
| A4-I07 | `client:app/db/clickhouse/crud/analytics.py:229` — `top_video` | parsed_content; query | get_blogger_summary, C2 | нет workspace; blogger_ids IN в latest_content_cte; staff scope / portal self | косвенная защита; код + локальный SQL |
| A4-I08 | `client:app/db/clickhouse/crud/analytics.py:252` — `stats_aggregate_by_user_blogger` | parsed_content; query | get_blogger_stats_bulk/_metrics_by_user_blogger → creator rollups/curators, C2 | нет workspace; blogger_ids IN в latest_content_cte; staff scope / portal self | косвенная защита; код + локальный SQL |
| A4-I09 | `client:app/db/clickhouse/crud/analytics.py:275` — `weekly_trend_by_user_blogger` | parsed_content; query | get_blogger_stats_bulk → bloggers/creator accounts, C2 | нет workspace; blogger_ids IN в latest_content_cte; staff scope / portal self | косвенная защита; код + локальный SQL |
| CH-S | `client:app/db/clickhouse/crud/health.py:6` — `ping` | нет (SELECT 1); query | health.service.get_readiness, C5 | не нужен; служебный | не читает данные |
| A4-I10 | `client:app/db/clickhouse/crud/history.py:24` — `insert_followers_daily` | followers_daily; insert | parser_events._record_followers_snapshot ← parse.finished, C4 | нет workspace; user_blogger_id в каждой строке; доверенный event/recovery | косвенная защита; код |
| A4-I11 | `client:app/db/clickhouse/crud/history.py:31` — `insert_content_metrics_daily` | content_metrics_daily; insert | parser_events._persist_batch_content ← content.parsed/recovery, C4 | нет workspace; user_blogger_id в каждой строке; доверенный event/recovery | косвенная защита; код |
| A4-I12 | `client:app/db/clickhouse/crud/history.py:57` — `followers_snapshots` | followers_daily; query | get_creator_history (кабинет/портал), C1/C2 | нет workspace; blogger_ids IN в обеих ветках UNION; staff scope / portal self | косвенная защита; код |
| A4-I13 | `client:app/db/clickhouse/crud/history.py:84` — `content_snapshots` | content_metrics_daily; query | get_creator_history (кабинет/портал), C1/C2 | нет workspace; blogger_ids IN в обеих ветках UNION; staff scope / portal self | косвенная защита; код |
| A4-I14 | `client:app/db/clickhouse/crud/parsed_content.py:21` — `insert_parsed_content` | parsed_content; insert | parser_events._persist_batch_content ← content.parsed/recovery, C4 | нет workspace; user_blogger_id в каждой строке; доверенный event/recovery | косвенная защита; код |
| A4-I15 | `client:app/db/clickhouse/crud/parsed_content.py:41` — `select_known_links` | parsed_content; query | parser_events._known_links ← content.parsed, C4 | нет workspace; user_blogger_id = параметр + links IN; доверенный event/recovery | косвенная защита; код |
| A4-I16 | `client:app/db/clickhouse/crud/product_analytics.py:77` — `rollup_by_product` | parsed_content; query | product_service.get_rollups, C3 | нет workspace; blogger_ids IN в latest_content_cte; staff scope | косвенная защита; код |
| A4-I17 | `client:app/db/clickhouse/crud/product_analytics.py:101` — `daily_by_product` | parsed_content; query | product_service.get_daily, C3 | нет workspace; blogger_ids IN в latest_content_cte; staff scope | косвенная защита; код |
| A4-I18 | `client:app/db/clickhouse/crud/product_analytics.py:128` — `videos_for_product` | parsed_content; query | product_service.get_videos, C3 | нет workspace; blogger_ids IN в latest_content_cte; staff scope | косвенная защита; код |
| A4-I19 | `client:app/db/clickhouse/crud/product_analytics.py:155` — `coverage` | parsed_content; query | product_service.get_coverage, C3 | нет workspace; blogger_ids IN в latest_content_cte; staff scope | косвенная защита; код |
| CH-W1 | `client:app/db/clickhouse/crud/wb_sales.py:27` — `upsert_days` | wb_sales_daily; insert | sync_workspace ← sync_now/scheduler, C5 | workspace_id в каждой строке INSERT; owner/manager API либо scheduler | tenant из credential, C5 |
| CH-W2 | `client:app/db/clickhouse/crud/wb_sales.py:50` — `rollup_by_nm_ids` | wb_sales_daily; query | product_service.get_rollups, C3 | workspace_id + nm_ids внутри вложенного SELECT; staff; scope продаж отсутствует | между workspace защищён; A4-F01 |
| CH-W3 | `client:app/db/clickhouse/crud/wb_sales.py:99` — `daily_orders_buyouts` | wb_sales_daily; query | product_service.get_daily, C3 | workspace_id + nm_ids внутри вложенного SELECT; staff; scope продаж отсутствует | между workspace защищён; A4-F01 |

Дополнительно учтены служебные точки вне Python app:

| ID | Источник | Операция/таблица | Caller, tenant, вердикт |
| --- | --- | --- | --- |
| S01 | `client:docker-compose.local.yml:187` | SELECT 1 | healthcheck контейнера; нет клиентских данных, workspace не нужен |
| S02 | `client:docker-compose.prod.yml:153` | SELECT 1 | тот же служебный healthcheck |
| S03 | `client:docker-compose.local.yml:70` | запуск clickhouse-migrations | операторский процесс; не API; библиотечные запросы журнала миграций не представлены в исходниках приложения |
| S04 | `client:docker-compose.prod.yml:166` | запуск clickhouse-migrations | тот же процесс в prod; не запускался |
| D01 | `client:app/db/clickhouse/migrations/001_create_parsed_content_table.sql:1` | CREATE parsed_content | общая схема; I01–I19 отражают отсутствие workspace в контенте |
| D02 | `client:app/db/clickhouse/migrations/002_add_parsed_content_is_remix.sql:1` | ALTER parsed_content | добавление колонки, не выборка клиентских данных |
| D03 | `client:app/db/clickhouse/migrations/003_create_followers_daily.sql:1` | CREATE followers_daily | схема истории |
| D04 | `client:app/db/clickhouse/migrations/004_create_content_metrics_daily.sql:1` | CREATE content_metrics_daily | схема истории |
| D05 | `client:app/db/clickhouse/migrations/005_create_wb_sales_daily.sql:1` | CREATE wb_sales_daily | явный workspace в данных и ORDER BY |

Необследованных кандидатов исполнения CH в исходниках `app` — **0**. Внутренние запросы установленного
драйвера/мигратора, содержимое чужого `docker-compose.hosts.local.yml`, runtime-настройки и production
не входят в этот счёт и не объявляются проверенными. Pool `_new_client` создаёт драйвер, а
`get_client`/`get_ch_client` выдают его; дополнительных доменных SQL они не строят.
`utils.build_insert_data` сериализует модели в колонки/значения, не исполняет запрос.

В parser восемь совпадений `session.execute` относятся к **Postgres**, не CH:
`parser:app/rabbitmq/job_state.py:44` очистка завершённых старых jobs;
`:50` создание job; `:83` renew lease; `:98` batch;
`:119` decision; `:156` запись invalid failure; `:171` terminal;
`:203` cache platform-account. Дополнительные scalar SELECT того же файла читают job по id,
batch по job+sequence/batch_id, cache по user_blogger_id+platform. Tenant — косвенно id из доверенной
команды; роли API здесь нет. Глобальный retention DELETE — служебный, а не API-доступ к чужим данным.

## 4. Матрица ролей и отрицательные границы

S — superuser-флаг; O — owner; M — manager; C — curator; K — creator.
S не отдельная workspace-роль: для обычного кабинета действует одновременно роль User и его workspace.
Доступ «все workspace» есть только у `/admin/*`. Неактивный пользователь не проходит даже при S.

| Семейство | Dependency | O | M | C | K | S | Реальный scope / чужой id / пусто |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/creators`, карточка, аккаунты, контент, история | StaffUserDep + WorkspaceIdDep | весь A | свои + своих кураторов | свои | 403 | по роли | C1/C2; B или невидимый A → 404; пустой scope → пустые списки |
| `/bloggers`, parsing settings | StaffUserDep + WorkspaceIdDep | весь A | scope | scope | 403 | по роли | C2; фильтры account/creator проверены; постраничные роллапы только по разрешённым строкам |
| `/analytics/content`, `/summary`, `/blogger/{id}/summary` | StaffUserDep + WorkspaceIdDep | весь A | scope | scope | 403 | по роли | C1; чужие blogger_ids → 404; пустой scope не снимает IN |
| `/analytics/curators` | OwnerOrManagerUserDep | все A | свои кураторы + сам | 403 | 403 | по роли | visible_creator_ids → пары creator/curator → аккаунты → CH; пусто не становится всеми |
| `/analytics/products*`, `/content-coverage` | StaffUserDep | все A | контент scope | контент scope | 403 | по роли | C3; чужой product → 404; **продажи workspace-wide F01** |
| `/products` CRUD, assignments | StaffUserDep | все A | все A | все A | 403 | по роли | product id+workspace; назначения **без actor F02**, даже пустой scope не помогает |
| `/creators/import` | StaffUserDep | A | A | A | 403 | по роли | применение link проверяет scope; **dry-run F05** |
| `/parsing-jobs` POST/GET/list | StaffUserDep | все A | scope | scope | 403 | по роли | C4; чужой job → 404, чужой фильтр списка → пусто; нет запуска чужого account |
| `/workspace/schedule` | StaffUserDep + проверка write роли | чтение/запись | чтение/запись | только чтение | 403 | по роли | общий A; управление всем расписанием менеджером — явное правило ADR-008 |
| `/bloggers/{id}/schedule` | StaffUserDep | A | scope | scope | 403 | по роли | проверка C2 до чтения/записи по account id |
| `/creators/{id}/keywords`, `/articles` | StaffUserDep | A | scope | scope | 403 | по роли | require_creator + workspace/key/creator при операциях |
| `/workspace/keywords` | OwnerOrManagerUserDep | A | A | 403 | 403 | по роли | workspace-wide настройка |
| `/workspace/plan-categories` | Staff read; OwnerOrManager write | A | A | чтение | 403 | по роли | id категории + A |
| `/creators/{id}/plan` | StaffUserDep | A | scope | scope | 403 | по роли | require_creator_for_analytics → C2; чужой category → 404 |
| `/creator/profile`, `/accounts`, `/results*`, `/plan` | CreatorUserDep | 403 | 403 | 403 | только свой id | по роли | current_user.id; body не выбирает другого creator; CH через C1/C2 |
| `/team/members` | OwnerOrManager read; Owner write | A | чтение всех staff A | 403 | 403 | по роли | общий список сотрудников; creator-данные не возвращает; чужой user → 404 |
| `/team/invites` | StaffUserDep | все A | свои | свои | 403 | по роли | revoke owner/автор; разрешённые роли O→M/C/K, M→C/K, C→K; **replay F03** |
| `/team/invites/accept` | публичный + rate limit | по токену | по токену | по токену | по токену | по токену | hash + срок + unused/unrevoked + email; workspace/роль из invite, не клиента |
| `/workspace/wb-credential` | Staff read; OwnerOrManager write/sync | A | A | статус | 403 | по роли | get по A; ключ в нормальном ответе отсутствует; F04 для текста ошибки |
| `/me`, `/me/quota` | CurrentUser GET; Owner PATCH/quota | свой профиль/квота A | свой профиль | свой профиль | свой профиль | по роли | GET не принимает чужой user; PATCH только имя своего workspace; квота owner A |
| `/admin/*` | SuperuserDep | 403 без S | 403 без S | 403 без S | 403 без S | все | явное исключение ADR-004: workspace параметр разрешён только здесь |
| `/internal/workspaces/{id}/quota/refill` | VerifyDep / X-Admin-Key | только с ключом | то же | то же | то же | то же | сервисное исключение, JWT/роль не заменяют ключ; живые ключи не проверялись |

Якоря маршрутов: `client:app/api/dependencies.py:141`, `client:app/api/analytics/routes.py:70`,
`client:app/api/creators/routes.py:117`, `client:app/api/products/routes.py:21`,
`client:app/api/plan/routes.py:29`, `client:app/api/schedules/routes.py:15`,
`client:app/api/content_keys/routes.py:27`, `client:app/api/team/routes.py:31`,
`client:app/api/wb/routes.py:11`, `client:app/api/admin/routes.py:33`, `client:app/api/quota/routes.py:21`.

Экспорты: поиск `export|download|csv|xlsx` в `client/app/api` не нашёл серверного маршрута выгрузки.
CSV/PDF строит web из уже полученных API-данных (`web:src/lib/exportCsv.ts:1`, `web:src/lib/pdf.ts:1`).
Таким образом экспорт наследует и C1/C3, и F01/F02, если выгружает эти поля; отдельного обхода CH нет.
Приёмка браузерного поведения — задача QA, в этом аудите не выполнялась.

## 5. Находки с воспроизведением

Для всех сценариев A/B — два **синтетических** workspace, только фейки либо отдельно разрешённый
одноразовый тестовый стенд без соцсетей. Не использовать существующие данные/ключи и не запускать сбор.
Здесь описаны также HTTP-сценарии для будущей QA; они **не выдаются за выполненные**.

### A4-F01 — продажи WB выходят за creator scope

**Средняя серьёзность:** финансовые показатели всего A доступны M/C, включая C без креаторов.
Между A/B изоляция сохранена. Предпосылки: staff в A, credential со статусом ok, реальные nmID
в справочнике и сохранённые строки продаж (в тесте — синтетические).

Цепочка: `/analytics/products` или `/products/daily` → StaffUserDep →
`client:app/api/analytics/product_service.py:104` и `client:app/api/analytics/product_service.py:177`
→ WB rollup/daily с workspace, но без visible_creator_ids. В `wb_sales_daily` вообще нет creator id.
Ожидается соблюдение ADR-004 либо явно утверждённое исключение; фактически C получает сумму всего A.
Сценарий: у C_A нет креаторов, у другого куратора есть продукт P_A; продажи A=17, B=91 на тот же nmID.
Запрос C_A выдаёт 17, контент — 0; B=91 не выдаётся. **Код + локальный сценарий get_daily**, HTTP не проверен.
Гипотеза исправления: согласовать доступ к workspace-wide продажам, затем закрыть неподходящим ролям
или спроектировать атрибуцию отдельно; нельзя молча делить продажи между креаторами.

### A4-F02 — назначения продуктов обходят scope, возможна замена чужих назначений

**Высокая серьёзность:** не только раскрытие имени/ника/UUID/сценариста чужого креатора A, но и запись.
Предпосылки: C/M_A, существующий продукт с назначением скрытого креатора A. Знать id продукта можно
из общего `/products`; специальных прав owner не требуется.

Цепочка: `client:app/api/products/routes.py:85` и `client:app/api/products/routes.py:100` →
`client:app/api/products/service.py:191` (`get_assignments`), `client:app/api/products/service.py:217` (`put_assignments`) →
`client:app/db/postgres/queries/products.py:141` (`list_assignments`), `client:app/db/postgres/queries/products.py:154` (`delete_assignments`).
Actor в сервис не передаётся. Проверены product.workspace и account.workspace, но не видимость creator.
PUT удаляет **весь** набор назначений продукта после валидации переданных items.

Сценарий: GET C_A по P_A возвращает hidden_creator_A; PUT с пустым `items` удаляет назначения и чужих
для C креаторов A. PUT с аккаунтом B отвергается проверкой known_accounts; продукт B → 404.
Ожидается отсутствие доступа к hidden_creator_A и сохранность его назначений. Фактически фильтра
нет. **Код; чтение подтверждено локальным сценарием**, запись в реальную БД не выполнялась.
Гипотеза: отдельная задача на проверку actor и семантику полной замены при частичном scope.

### A4-F03 — replay приглашения возвращает секрет другому сотруднику

**Высокая серьёзность при выполнении предпосылок:** bearer-токен приглашения позволяет принять
приглашение, указав известный email и собственный пароль; отдельного подтверждения email в accept нет.
Это не автоматическое повышение до owner: ранняя `_ensure_inviter_can_invite` ограничивает роль,
а fingerprint должен совпасть. Предпосылки: C/M_A знает `Idempotency-Key` **и точное тело** активного
чужого invite на разрешённую ему роль (например, creator). Ключ не раскрывается обычным list API;
случайное угадывание не объявляется доказанным.

Цепочка: POST `/team/invites` → `client:app/api/team/service.py:241` (`create_invite`) →
`client:app/db/postgres/crud/workspace_scoped.py:124` (workspace+key FOR UPDATE) →
`client:app/api/team/service.py:275` (active + fingerprint → decrypt → ответ),
аналогичный путь после IntegrityError на `:324`. Проверки invited_by_user_id нет,
хотя list/revoke ограничивают автора. `client:app/api/team/service.py:445` (`accept_invite`)
проверяет hash/email, но не право того сотрудника, который достал токен.

Сценарий: O_A создаёт invite I_A на creator; C_A повторяет тот же POST с тем же key/body и получает
тот же токен. Для B такой key не находит I_A из-за workspace-фильтра. Ожидание — 403/404/409 без
секрета либо разрешённый повтор только исходному автору. **Код + локальный сценарий ветки replay**:
active/fingerprint/decrypt подменены фейками успешной проверки; криптография и HTTP не проверялись.
Гипотеза: проверка автора до восстановления секрета на обоих путях, с отдельно согласованным
поведением owner. Документальное «показывается один раз» не описывает действительный replay.

### A4-F04 — ошибка WB может вынести секрет в статус и ответ

**Средняя, условная:** подтверждён небезопасный канал, но реальная утечка WB-ключа не установлена.
Предпосылка: ответ WB с HTTP ≥400 кроме обработанных 401/429 или сетевое исключение содержит
чувствительные данные. Нельзя считать, что настоящий WB обязательно отражает Authorization.

`client:app/services/wildberries/client.py:74` (`_post`) помещает `response.text[:300]` в ошибку;
`client:app/services/wildberries/sync.py:62` превращает str(exc) в result.error_message;
`:89` сохраняет его в credential; `client:app/api/wb/service.py:14` возвращает last_error_message
всем staff A. Ожидание — безопасный код/описание без внешнего сырого тела, фактически текст проходит.

Сценарий: fake WB для A отвечает 400 с маркером `SYNTHETIC-SECRET-IN-UPSTREAM-BODY`; проверить его
прохождение в исключение, результат синка и статус. B хранит отдельную credential и этот статус не
получает. **Код + локальный сценарий _post** подтверждает перенос маркера в исключение;
последующие переходы доказаны кодом. Реальный WB, HTTP, запись credential не выполнялись.
Гипотеза: whitelist сообщений, запрет сырого upstream-body в публичном статусе; проверить также
неожиданные ошибки scheduler, которые попадают в logger.exception.

### A4-F05 — предпросмотр импорта раскрывает существование скрытой привязки

**Низкая серьёзность:** oracle существования/принадлежности внутри A, без выдачи полных метрик.
Предпосылка: staff A угадывает или знает имя креатора и handle, скрытые его scope.
`client:app/api/creators/routes.py:117` → `client:app/api/creators/import_service.py:74`
(поиск имени в workspace без scope) + `:90` (`_linked_creator_id`, также без scope) →
`settings_updated`/`skipped` в dry-run. Actor используется лишь в ветках записи.

Сценарий: в A скрытый креатор «Тест скрытый» с синтетическим TT handle; отправить CSV с этой парой,
`dry_run=true`, от C_A без креаторов. Получится «аккаунт уже привязан этому креатору», а для
существующей только в B пары — прогноз нового аккаунта в A. Ожидание — не раскрывать факт скрытой
привязки. **Код**, отдельный runtime-сценарий не выполнялся. `dry_run=false` до обновления вызывает
`link_creator_account` и `_require_creator`, поэтому обход записи чужого креатора здесь не доказан.
Гипотеза: scope на lookup и согласование нейтрального ответа для невидимых совпадений.

## 6. Секреты и документальные расхождения

### WB: вход → хранение → использование → выход

PUT `/workspace/wb-credential` принимает `api_key` как строку с ограничением длины:
`client:app/api/wb/schemas.py:7`; допуск O/M, workspace из пользователя.
`client:app/api/wb/service.py:31` передаёт ключ в `encrypt_secret` перед записью.
`client:app/services/secret_box.py:19` берёт `settings.app.invite_token_encryption_key`
(имя env `INVITE_TOKEN_ENCRYPTION_KEY`), иначе `settings.jwt.private_key_value`
(настройка `API_JWT_PRIVATE_KEY`). SHA-256 + urlsafe base64 **выводят Fernet-ключ**;
сам WB-токен шифруется Fernet, а не хешируется. Значения конфигурации не читались.

`client:app/db/postgres/models/wb_credential.py:24`: encrypted_key хранится Text;
у workspace_id уникальная связь. Запрос credential всегда по workspace, кроме доверенного scheduler.
Перед WB-вызовом `decrypt_secret` восстанавливает ключ в памяти; `_headers` кладёт его в Authorization.
Успешная схема ответа не имеет api_key/encrypted_key; маппер перечисляет только статусы.
Путь ошибок — F04. Raw key не передаётся в штатные log_action; это не доказательство безопасности
инфраструктурного request logging, reverse proxy и системного хранения — их не проверяли.

После замены ключа last_sync_status сбрасывается; при отсутствии nmID sync не делает WB-запрос и
не выставляет новый ok. `is_sales_connected` требует `last_sync_status == 'ok'`, а не просто наличия
строки credential. Флаг проверен **по коду**, никакой реальный workspace не объявляется подключённым.

### Приглашения, refresh и «API tokens»

Приглашение: `secrets.token_urlsafe(32)` → SHA-256 в token_hash для поиска + **отдельно Fernet** в
encrypted_token для идемпотентного восстановления. Ответ создания содержит token и URL, list —
без raw token; used/revoked очищают encrypted_token. По истечению срока raw ciphertext остаётся,
но `_ensure_invite_is_active` запрещает восстановление обычным путём.
`client:app/api/team/service.py:57`, `client:app/db/postgres/crud/workspace_scoped.py:156`,
`client:app/api/team/mappers.py:1`. Нельзя утверждать, что приглашения «никогда не возвращаются»:
они возвращаются при создании и replay (F03). Роль и workspace в URL — текст для UX, accept доверяет БД.

Refresh: `client:app/api/auth/services/refresh_tokens.py:18` создаёт случайный токен (64 байта),
`:22` сохраняет SHA-256, **не шифротекст**. `client:app/db/postgres/models/refresh_session.py:20`
содержит hash, family, expiry, rotation/revocation; raw в БД не сохраняется.
`client:app/api/auth/services/session.py:97` обрабатывает reuse через отзыв семьи;
`:158` делает ротацию и проверяет active user/workspace. Cookie: HttpOnly, SameSite=Lax,
Secure вне local/dev/tests, path `/api-v2/auth` при стандартном префиксе. Реальные cookie не читались.
JWT-auth для каждого обращения заново загружает User, а не доверяет старой роли в токене.

`client:app/db/postgres/models/user_api_tokens.py:11` — **баланс кредитов парсинга**, не API-ключи:
monthly/purchased remaining/reserved, spent_total. Здесь нечего шифровать или хешировать.
C4 резервирует/списывает кредиты owner нужного workspace; системный refill защищён отдельным ключом.

Общие оговорки: shared Fernet derivation означает связанную ротацию WB/invite и риск утраты
расшифровки при смене исходного секрета без миграции. Это операционный долг, не выполненная миграция.
Обработка validation ошибок WB-key не имеет специального редактирования поля в create_app;
отражение значения ввода в 422 зависит от библиотечного обработчика, отдельно не воспроизводилось.
Не заявляется безопасность всех исключений/логов на основании отсутствия токена в response schema.

### Другие границы и расхождения документации

- `bloggers` — глобальный справочник площадок, `user_bloggers` — tenant-привязка. Текущее followers_count
  обновляется по глобальному blogger_id при parse.finished, поэтому другой workspace с тем же публичным
  аккаунтом увидит обновлённое число подписчиков. Это общие публичные данные, не приватный контент A;
  дневная история и ролики остаются под отдельными user_blogger_id.
- В `link_creator_account` допустима привязка не назначенного креатору аккаунта A к своему креатору.
  `_require_creator` проверяет цель, а не scope прежней «ничьей» привязки. Поведение требует отдельного
  уточнения политики unassigned; не выдаётся за доказанную межклиентскую утечку.
- В модели ClickHouse **нет FK к Postgres**. Формулировки о FK-модели в старой матрице/памяти нельзя
  понимать как физическую проверку ClickHouse. Равенство обеспечивают описанные callers.
- `security.md` обещает скоуп для объектов; F01/F02/F05 показывают границы этого обещания. Обновляется
  только краткий итог и ссылка; ADR и память напрямую не переписываются.
- `data-model.md` сравнивает workspace_id WB с parsed_content, но последний его не содержит.
  «Показывается один раз» для invite верно для UX, не для идемпотентного API. Координатору переданы
  эти расхождения для консолидации после QA.

## 7. Проверка и команды

Команды исполнялись из указанных репозиториев, без чтения `.env` и без соединений с БД/площадками:

```sh
# В каждом из web/client/parser
git status --short
git branch --show-current
git rev-parse HEAD
# client
rg -n 'clickhouse|ClickHouse' app
rg -n 'workspace_id|visible_creator_ids|access_scope' app/api app/services app/db/clickhouse app/workers
rg -n 'Fernet|encrypted_key|secret_box' app
rg -n '\.(query|execute|command|insert|raw_query|raw_insert|query_df|query_np)\(' app --glob '*.py'
rg -n 'get_blogger_stats\(|get_blogger_stats_bulk\(|get_creator_rollups\(|get_creator_history\(|get_plan_status\(' app
rg -n 'export|download|csv|xlsx' app/api -g '*.py'
rg -n 'clickhouse|ClickHouse|clickhouse-client|\.command\(' --glob '*.py' --glob '*.sh' --glob '*.yml' --glob '*.yaml' --glob '!docs/**' --glob '!tests/**' --glob '!docker-compose.hosts.local.yml' .
# parser
rg -n 'clickhouse|ClickHouse|\.query\(|\.execute\(|\.command\(|\.insert\(' app -g '*.py'
# Из web: сценарий приложения не импортирует
python3 "$PAPERCLIP_RUN_SCRATCH_DIR/a4_verify.py"
git diff --check
```

`clickhouse|ClickHouse`: 86 строк совпадений client/app, в том числе импорты/комментарии;
по scope — 535 строк. Это **не число SQL**. Реестр получен по местам вызова драйвера и сверке AST:
23 из 23; Python command/execute на CH не найдено. parser: 0 CH, 8 execute Postgres.
Сценарий использует только стандартную библиотеку Python, текст ниже; файл временный,
результат и полный текст сохранены здесь, поэтому удаление run scratch не теряет доказательства.

Существующие pytest не запускались: `tests/conftest.py` импортирует logger, тот импортирует settings;
`client:app/config/settings.py:19` задаёт `env_file='.env'`. Без специальной изоляции запуск нарушил бы
запрет чтения секретов. Docker/HTTP также не проверялись; причина — выбранный безопасный метод,
а не утверждение, что Docker сейчас недоступен. Новых production-тестов и зависимостей нет.
Для docs-only согласно задаче не требуются полный pytest/миграции/e2e/build/typecheck/lint приложения.

Результат локального сценария (exit 0):

```text
PASS A4-F01: пустой scope manager/curator получает WB A, workspace B не передан
PASS A4-F02: назначения раскрывают креатора A вне scope; SQL workspace проверен отдельно
PASS A4-F03: повтор чужого активного приглашения A возвращает синтетический токен; фейк B пуст
PASS A4-F04: тело ошибочного upstream-ответа без редактирования попадает в исключение
PASS NEGATIVE: резолвер отвергает B-foreign/A-hidden, сохраняет пустой scope
PASS SQL: 9/9 запросов analytics сохраняют фильтр CTE; SQL не исполнялся в ClickHouse
```

Фейки намеренно задают принадлежность A/B; сценарий **не доказывает SQL-изоляцию Postgres**,
не проверяет реальную криптографию, HTTP dependencies или семантику SQL на сервере.
Это локальное подтверждение конкретных веток управления, дополненное отдельной трассировкой кода.

Проверка ссылок и реестра выполняется этим самостоятельным скриптом (стандартная библиотека):

```python
import ast, re
from pathlib import Path
roots = {"web": Path.cwd(), "client": Path("/Users/step/Documents/client"),
         "parser": Path("/Users/step/Documents/parser/parser")}
s = Path("docs/architecture/workspace-isolation-audit-2026-09-21.md").read_text()
refs = set(re.findall(r"(client|parser|web):([^\s`]+?):(\d+)", s))
for repo, rel, line in refs:
    path = roots[repo] / rel
    assert path.exists(), path
    assert 0 < int(line) <= len(path.read_text().splitlines()), (path, line)
actual = set()
for path in (roots["client"] / "app/db/clickhouse/crud").glob("*.py"):
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            if node.func.attr in {"query", "insert", "command", "execute"}:
                actual.add((str(path.relative_to(roots["client"])), str(node.lineno)))
registered = set(re.findall(r"`client:(app/db/clickhouse/crud/[^:]+):(\d+)` —", s))
assert actual == registered and len(actual) == 23
print("Ссылки:", len(refs), "ошибок: 0; CH: 23/23; пропущенных: 0")
```

Результат: **98 уникальных ссылок файл:строка, 0 отсутствующих файлов, 0 выходов за длину файла;
CH 23/23, пропущенных 0**. `git diff --check` — exit 0. Номера якорей дополнительно сверены
с текстом функций. На завершение web HEAD = `c031762908f4b6a3c6448c994b5a73c0e479dd44`: за время
аудита появились чужие коммиты в общем рабочем каталоге; это не SHA аудита.
Исходные SHA client/parser остались прежними.

**Блокер сдачи:** `git add -- docs/architecture/workspace-isolation-audit-2026-09-21.md docs/architecture/security.md`
завершился exit 128: `Unable to create .../.git/index.lock: Operation not permitted`.
Профиль песочницы разрешает запись документации, но `.git` доступен только для чтения; escalation запрещён.
Локального SHA аудита **нет**, staged-изменений этой работы нет. Обход ограничения не предпринимался.
Координатору нужно обеспечить разрешённый запуск с записью `.git` либо выполнить разрешённый
локальный docs-коммит готовых двух файлов. Затем исполнитель проверяет SHA/состав и передаёт задачу в in_review.
Сообщение коммита: `docs: аудит изоляции клиентов (A4)` и ровно один trailer
`Co-Authored-By: Paperclip <noreply@paperclip.ing>`. Чужие файлы включать нельзя.


## 8. Передача

Критерий успеха — полный реестр точек CH, проверяемая цепочка авторизации каждой из них,
отдельные находки с предпосылками и границами доказательств, WB/invite/refresh/квоты, отсутствие
изменений кода/секретов, документ audit в задаче, локальный docs-коммит и независимый QA.
Наличие дефектов не мешает приёмке **аудита**, но не позволяет объявить продукт безопасным.

QA повторяет трассировку F01–F05, границ I01–I19 и служебных исключений, проверяет пути и
runtime-оговорки. Координатор после QA согласует отдельные исправления и консолидирует память.
A3 и прочие разделы в рамках этой задачи не начаты. Push/PR/merge не выполнялись.

## Приложение. Воспроизводимый локальный сценарий

```python
import ast
import asyncio
from datetime import date, timedelta
from pathlib import Path
from types import SimpleNamespace as N
from unittest.mock import AsyncMock
from enum import Enum

ROOT = Path('/Users/step/Documents/client')

def load(path, names, context):
    tree = ast.parse((ROOT / path).read_text())
    nodes = [n for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name in names]
    assert len(nodes) == len(names)
    for n in nodes:
        n.decorator_list = []
    module = ast.Module(body=ast.parse('from __future__ import annotations').body + nodes, type_ignores=[])
    exec(compile(ast.fix_missing_locations(module), path, 'exec'), context)
    return context

class Role(Enum):
    OWNER = 'owner'
    MANAGER = 'manager'
    CURATOR = 'curator'
    CREATOR = 'creator'

async def main():
    day = date(2026, 9, 21)
    # Два синтетических workspace; фейки вместо PostgreSQL/ClickHouse.
    sales = AsyncMock(side_effect=lambda client, workspace, ids, **kw: {day: (17 if workspace == 'A' else 91, 3)})
    c = load('app/api/analytics/product_service.py', ['get_daily'], {
        '_product_articles': AsyncMock(return_value=(['123456'], ['P'])),
        '_scope': AsyncMock(return_value=[]),
        'get_sales_connected': AsyncMock(return_value=True),
        '_real_nm_ids_by_product': AsyncMock(return_value=({'P': [123456]}, [123456])),
        'ch_wb_sales': N(daily_orders_buyouts=sales),
        'ProductDailyResponse': N, 'timedelta': timedelta,
    })
    for role in ['manager', 'curator']:
        out = await c['get_daily'](None, None, 'A', actor=N(role=role), product_id='P', date_from=day, date_to=day)
        assert out[0].orders == 17 and out[0].videos == 0
    assert all(call.args[1] == 'A' for call in sales.call_args_list)
    print('PASS A4-F01: пустой scope manager/curator получает WB A, workspace B не передан')

    foreign = N(user_blogger_id='creator-outside-scope-A', screenwriter='Синтетический сценарист')
    c = load('app/api/products/service.py', ['get_assignments'], {
        'get_product': AsyncMock(return_value=N()),
        'product_queries': N(list_assignments=AsyncMock(return_value=[(foreign, '123456', False)])),
        'analytics_queries': N(list_account_titles=AsyncMock(return_value={foreign.user_blogger_id: ('TT', 'fake', 'Чужой креатор A')})),
        'AssignmentResponse': N, 'AssignmentListResponse': N,
    })
    out = await c['get_assignments'](None, 'A', 'P')
    assert out.items[0].creator_name == 'Чужой креатор A'
    assert 'actor' not in c['get_assignments'].__annotations__
    print('PASS A4-F02: назначения раскрывают креатора A вне scope; SQL workspace проверен отдельно')

    invite = N(invited_by_user_id='owner-A', encrypted_token='SYNTHETIC-CIPHER')
    lookup = AsyncMock(side_effect=lambda session, ws, key: invite if ws == 'A' else None)
    c = load('app/api/team/service.py', ['create_invite', '_ensure_inviter_can_invite'], {
        'UserRole': Role,
        '_INVITABLE_ROLES': {'curator': frozenset({'creator'})},
        'InviteRoleForbiddenError': PermissionError,
        'profile_queries': N(get_workspace=AsyncMock(return_value=N(name='Тест A'))),
        'invite_request_fingerprint': lambda **kw: 'same-fingerprint',
        'workspace_scoped': N(get_team_invite_by_idempotency_key_for_update=lookup),
        '_ensure_invite_is_active': lambda x: x,
        '_ensure_matching_invite_fingerprint': lambda x, f: None,
        'decrypt_invite_token': lambda v: 'SYNTHETIC-INVITE',
        'map_invite_created': lambda x, **kw: N(**kw),
        'build_invite_url': lambda *args, **kw: 'synthetic-url',
        'IntegrityError': type('IntegrityError', (Exception,), {}),
    })
    result = await c['create_invite'](N(rollback=AsyncMock()), 'A', invited_by_user=N(id='curator-A', role='curator'), role='creator', expires_in_days=7, email='synthetic@example.invalid', idempotency_key='known-synthetic-key')
    assert result.token == 'SYNTHETIC-INVITE'
    assert await lookup(None, 'B', 'known-synthetic-key') is None
    print('PASS A4-F03: повтор чужого активного приглашения A возвращает синтетический токен; фейк B пуст')

    c = load('app/services/wildberries/client.py', ['_post'], {
        '_MAX_RETRIES': 3, '_headers': lambda k: {},
        'WildberriesApiError': RuntimeError, 'WildberriesRateLimitedError': RuntimeError,
    })
    fake = N(_client=N(post=AsyncMock(return_value=N(status_code=400, text='SYNTHETIC-SECRET-IN-UPSTREAM-BODY'))), _api_key='synthetic')
    try:
        await c['_post'](fake, '/fake', {})
        raise AssertionError('Ожидалась ошибка')
    except RuntimeError as e:
        assert 'SYNTHETIC-SECRET-IN-UPSTREAM-BODY' in str(e)
    print('PASS A4-F04: тело ошибочного upstream-ответа без редактирования попадает в исключение')

    # Отрицательные проверки резолвера: чужой ID отвергнут до CH; пустой scope не расширяется.
    class Missing(Exception): pass
    c = load('app/api/analytics/service.py', ['resolve_workspace_user_blogger_ids'], {
        'access_scope': N(visible_creator_ids=lambda actor: 'synthetic-scope'),
        'workspace_scoped': N(list_analytics_user_blogger_ids=AsyncMock(return_value=['A-visible'])),
        'AnalyticsBloggerNotFoundError': Missing,
    })
    for foreign_id in ['B-foreign', 'A-hidden']:
        try:
            await c['resolve_workspace_user_blogger_ids'](None, 'A', actor=N(), blogger_ids=[foreign_id])
            raise AssertionError('Ожидался отказ')
        except Missing: pass
    c['workspace_scoped'].list_analytics_user_blogger_ids.return_value = []
    assert await c['resolve_workspace_user_blogger_ids'](None, 'A', actor=N()) == []
    print('PASS NEGATIVE: резолвер отвергает B-foreign/A-hidden, сохраняет пустой scope')

    # Все реальные SQL-функции исполняются с fake CH; SQL на сервер не отправляется.
    contexts = {}
    calls = []
    async def query(sql, **kwargs):
        calls.append((sql, kwargs.get('parameters', {})))
        return N(result_rows=[])
    client = N(query=query)
    a = ast.parse((ROOT/'app/db/clickhouse/crud/analytics.py').read_text())
    names = [n.name for n in a.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
    c = load('app/db/clickhouse/crud/analytics.py', names, {'_TABLE':'parsed_content', '_PERIOD_EXPRESSIONS':{'day':'content_date'}, '_DEFAULT_PERIOD_EXPRESSION':'content_date'})
    for n in names:
        if not n.startswith('_') and n != 'latest_content_cte':
            kw = {'sort_column':'views','sort_dir':'desc','limit':1,'offset':0} if n == 'list_content' else {'granularity':'day'} if n == 'series_by_period' else {}
            await c[n](client, ['A-visible'], **kw)
    assert len(calls) == 9
    assert all('pc.user_blogger_id IN {blogger_ids:Array(UUID)}' in sql and p['blogger_ids']==['A-visible'] for sql,p in calls)
    print('PASS SQL: 9/9 запросов analytics сохраняют фильтр CTE; SQL не исполнялся в ClickHouse')

asyncio.run(main())
```
