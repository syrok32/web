# Обновление роликов: статические доказательства и остаток A3

Дата сверки: **22.09.2026**. Задача: [SMI-33](/SMI/issues/SMI-33), родитель —
[SMI-22](/SMI/issues/SMI-22). Авторская сверка по исходникам; **независимая QA-проверка
ещё не выполнена**. Это документ и протокол, не результат нагрузочного теста.

Основание — принятый владельцем чекпоинт `cd24160f-1ce3-4529-a662-1a8fd00d1920`
22.09.2026 14:39 UTC (17:39 МСК), зафиксированный в поручении SMI-33:
**A4 принят; A3 разрешён как измерения без изменения кода/данных и платных действий**.
[Отчёт SMI-32](/SMI/issues/SMI-32#comment-f06f8491-57e1-4e4c-8f30-edb24bb66601)
завершил статическое исследование, но его формулировки «A3 завершён» и
«runtime за рамками A3» не закрывают исходную приёмку A3.

## 1. Срез и происхождение доказательств

| Репозиторий | SHA на момент сверки | Ветка |
| --- | --- | --- |
| web | `abb8a3f7cb89d428856b02023f6bb72acef5478b` | `feat/release-v1` |
| client | `c5166a3d0a0225b942bbe8272742a2d4f83357ff` | `feat/release-v1` |
| parser | `2ce34129ebe7ddc8c704a1101dd6ece191e0bf15` | `feat/release-v1` |

SHA совпадают со срезом SMI-32. В web до работы изменены
`docs/product/project-memory.md`, `docs/development/changelog.md`,
`.claude/settings.local.json`, есть неотслеживаемый отчёт SMI-29; в client —
неотслеживаемый `docker-compose.hosts.local.yml`; parser чистый.
Локальные настройки и compose не читались. Исходники, указанные ниже, без
незакоммиченных изменений. SHA не доказывают соответствие запущенному проду.

Прочитаны [CLAUDE.md](../../CLAUDE.md), [память](../product/project-memory.md),
[functional-map](../product/functional-map-2026-09-18.md),
[roadmap](../development/roadmap.md),
[матрица A1](../api/mvp-vs-smip-matrix-2026-09-20.md),
[ADR-007](decisions/ADR-007-refresh-recent-metrics-single-pass.md),
[ADR-008](decisions/ADR-008-raspisanie-sbora.md),
[ADR-012](decisions/ADR-012-glubina-pervogo-sbora.md).

Ниже ссылки client/parser ведут к исходникам в рабочих каталогах. Для повторной
сверки на другой машине используйте путь после корня репозитория и SHA из таблицы;
например `git -C /Users/step/Documents/client show c5166a3d0a0225b942bbe8272742a2d4f83357ff:app/services/parser_tasks.py`.
Это проверяемые локальные ссылки, а не опубликованные удалённые коммиты.

| Класс | Что установлено | Граница |
| --- | --- | --- |
| Код | Указанные ниже ветвления, поля, константы и SQL | Статически сверено автором; не runtime-конфигурация |
| Расчёт | Количество операций при явно заданных условиях | Не секунды и не измеренная скорость |
| Гипотезы | Три возможных улучшения и кандидат feed_batch | Не реализованы и не одобрены к реализации |
| Runtime | **Не измерено**: throughput, внешние запросы/ролик, latency | Разрешённого источника агрегатов/экспорта в задании нет |

SMI-32 уже установила отсутствие доступного Docker socket. Повторная попытка
не делалась; это не утверждение об остановке сервисов пользователя. В SMI-33 не
запускались сбор, воркеры, контейнеры, миграции и запросы к БД/площадкам; не читались
.env, секреты, логи, сырые payload и пользовательские данные. Подключения и runtime
не менялись. **Не проверено вживую**.

## 2. Путь обновления и сохранения истории

1. **API → ParseRequested → outbox.**
   [create_parse_task](/Users/step/Documents/client/app/services/parser_tasks.py:80)
   создаёт одну задачу на аккаунт: проверяет requester/workspace/роль, баланс и
   Idempotency-Key/fingerprint; ParsingJob и OutboxEvent сохраняются одним commit.
   Повтор ключа в workspace возвращает ту же задачу при совпадении fingerprint.
   Проверки конкретного API scope находятся также на уровне маршрута/queries:
   это описание пути, не повторная приёмка безопасности A4.
   `has_active_job` не запрещает создать задачу с другим ключом: она остаётся queued.
   [Выборка outbox](/Users/step/Documents/client/app/db/postgres/crud/outbox_events.py:18)
   удерживает её за более ранней активной задачей того же user_blogger_id
   (при равном created_at порядок задаёт id). Это сериализация queued-цепочки.

2. **Outbox → RabbitMQ.**
   [Воркер](/Users/step/Documents/client/app/workers/outbox_worker.py:36)
   берёт `FOR UPDATE SKIP LOCKED LIMIT 1`, публикует последовательно и отмечает
   published_at в транзакции. Успешный цикл сразу берёт следующую команду;
   `POLL_INTERVAL_SECONDS=1` — ожидание после пустой выборки/неуспеха, а не предел
   «одна команда в секунду».
   [Publisher](/Users/step/Documents/client/app/rabbitmq/publisher.py:15)
   использует persistent-сообщение, correlation_id=job_id и одно robust-соединение
   на процесс. Между публикацией и commit возможен сбой и повтор команды.
   Транспорт: `parser.commands / parse.requested → parser.parse_requests`;
   [топология parser](/Users/step/Documents/parser/parser/app/rabbitmq/topology.py:1).

3. **RabbitMQ → parser → лента.**
   [parse_worker](/Users/step/Documents/parser/parser/app/workers/parse_worker.py:37)
   задаёт prefetch=1 и последовательно await-ит process_message; одна задача на
   процесс, число живых процессов неизвестно. Решения порций слушаются отдельно.
   Heartbeat отправляется сразу и затем с обычным интервалом 30 с.
   [content_parser](/Users/step/Documents/parser/parser/app/workers/content_parser.py:42)
   расширяет один проход до полуночи МСК «сегодня − refresh_days»; повтор ссылки
   внутри задачи убирает emitted_links. У client при двух датах выбирается
   min(last_parsing_date, first_parsing_date), поэтому глубина может превышать окно.
   [Потолок](/Users/step/Documents/client/app/services/parser_tasks.py:62) 30 материалов
   применяется при effective after_date <= 0; при положительной дате потолка нет.
   Это ограничение выдаваемых материалов, не измеренное число внешних HTTP-вызовов.

4. **Лента → content.parsed → ожидание решения.**
   [Порции](/Users/step/Documents/parser/parser/app/workers/content_parser.py:149)
   до 25 элементов; остаток сбрасывается при окончании ленты/потолке, таймера
   неполной порции нет. batch_id=uuid5(job_id, batch:sequence).
   [JobStateStore](/Users/step/Documents/parser/parser/app/rabbitmq/job_state.py:95)
   сохраняет payload порции в Postgres и при повторе читает сохранённый вариант.
   После публикации parser ждёт parse.batch_decision, затем читает следующую порцию.
   SELECT решения — с паузой 0,1 с, окно 30 с, до трёх публикаций той же порции.
   90 с — сумма окон, не строгий timeout всей операции: БД, renew lease и публикации
   добавляют время. После порций следует запрос подписчиков с timeout 60 с;
   контент уже может быть виден, пока job ещё не finished.

5. **content.parsed → parser_events_worker → ClickHouse.**
   `parser.events / content.parsed → clients_layer.parser_events`,
   [prefetch client=1](/Users/step/Documents/client/app/rabbitmq/connection.py:23).
   [Обработчик](/Users/step/Documents/client/app/workers/parser_events_worker.py:196)
   блокирует job/аккаунт/баланс; фильтрует старые/некорректные материалы и дубли,
   делает CH SELECT известных ссылок; резервирует кредиты только для новых ссылок,
   сохраняет accepted_items и порцию, commit №1. Затем
   [две последовательные вставки](/Users/step/Documents/client/app/workers/parser_events_worker.py:101)
   в parsed_content и content_metrics_daily; settlement и commit №2;
   публикация решения, отметка и commit №3.
   `accepted_items = free_items + accepted_billable`: известные ссылки обновляются
   бесплатно, даже если не входят в оплаченный префикс входной порции.
   job.saved_items_count включает такие обновления и не равен числу новых роликов.
   Recovery проходит незавершённые порции с паузой 5 с после прохода;
   [финализация](/Users/step/Documents/client/app/workers/parser_events_worker.py:173)
   ждёт сохранения всех sequence до last_sequence. Это не единая транзакция
   Postgres + две CH-таблицы; восстановление опирается на сохранённую порцию.

6. **ClickHouse → история → чтение.**
   [parsed_content DDL](/Users/step/Documents/client/app/db/clickhouse/migrations/001_create_parsed_content_table.sql:1):
   ReplacingMergeTree(parsed_at), ключ (user_blogger_id,link), TTL от content_date
   два года. Физические версии могут сосуществовать до merge; это не бессрочный
   журнал всех обновлений.
   [Дневные метрики](/Users/step/Documents/client/app/db/clickhouse/migrations/004_create_content_metrics_daily.sql:1):
   ключ (user_blogger_id,link,date), версия updated_at. Последняя версия за день
   заменяет предыдущую, разные дни сохраняются; дата снимка выбирается в МСК
   обработчиком client. В этой DDL TTL для дневной таблицы не задан.
   При чтении [latest_content_cte](/Users/step/Documents/client/app/db/clickhouse/crud/analytics.py:39)
   использует argMax: ждать фонового merge для обычного чтения не требуется.
   Раздельные вставки/повторы не доказывают атомарную видимость обеих таблиц.

7. **API аналитики → UI.**
   [get_content](/Users/step/Documents/client/app/api/analytics/service.py:134)
   сначала получает разрешённые user_blogger_id из Postgres, затем CH count и list.
   Если разрешённых id нет, возвращает пустой результат без этих двух CH-запросов.
   [fetchAllContent](../../src/api/client.ts:730) последовательно читает страницы
   по 500, максимум 40: **20 000 строк**. getVideos ждёт всю ленту и индекс блогеров.
   При большей выборке есть усечение, не только задержка.
   [Videos](../../src/screens/Videos.tsx:104) вызывает useApi(getVideos, []);
   [useApi](../../src/lib/useApi.ts:16) обновляет при mount/deps/reload, без таймера.
   На уже открытом списке время появления новой версии не ограничено автообновлением.
   [AppAddParsing](../../src/screens/AddFlow.tsx:518) отдельно опрашивает статус
   креатора через 5 с после предыдущего запроса, примерно до 3 минут; это не
   обновление списка роликов. Первый опрос тоже откладывается на 5 с.

Дополнительные границы дедупликации: unique(workspace_id,idempotency_key) в
[ParsingJob](/Users/step/Documents/client/app/db/postgres/models/parsing_job.py:11),
unique(job_id) в [OutboxEvent](/Users/step/Documents/client/app/db/postgres/models/outbox_event.py:11),
unique(job_id,batch_id) и unique(job_id,sequence) в
[ParsingJobBatch](/Users/step/Documents/client/app/db/postgres/models/parsing_job_batch.py:11).
Parser использует lease/job_id и повтор terminal event; сохранённое состояние
не бессрочно (дефолт retention 168 часов в
[настройках parser](/Users/step/Documents/parser/parser/app/config/settings.py:137)).
Ни одна из этих мер отдельно не даёт end-to-end exactly-once.

### Расхождения с решениями и контрактами — без исправлений

- ADR-007 говорит о тарификации каждого обновления. Код client и раздел
  [контракта parser об обновлениях](/Users/step/Documents/parser/parser/docs/RABBITMQ_CONTRACT.md:72)
  говорят о бесплатном обновлении известной ссылки; ADR-012 также говорит о
  бесплатном повторе. **Уточнение к SMI-32:**
  [контракт client](/Users/step/Documents/client/docs/RABBITMQ_CONTRACTS.md:58)
  прямо говорит «оплачивается как материал» — согласия двух контрактов здесь нет.
- В [контракте parser](/Users/step/Documents/parser/parser/docs/RABBITMQ_CONTRACT.md:147)
  accepted_items_count описан как сохранённый и оплаченный префикс. Код сохраняет
  free_items + accepted_billable, поэтому эта семантика тоже расходится.
- ADR-008 описывает has_active_job как препятствие второй одновременной задаче.
  Ручной путь допускает несколько queued-заданий с разными ключами, а outbox
  сериализует отправку. Это не доказательство параллельного сбора одного аккаунта.
- ADR-012 описывает потолок как однократный, но условие кода — after_date <= 0;
  число запусков само по себе не является условием. Глубина по min двух дат может
  оставаться больше окна refresh_days. ADR не переписаны; решения за CEO/владельцем.

## 3. Расчёт операций — не измерение времени

Для одной задачи с N уникальными принятыми материалами, без повторов, отсева,
остановки по кредитам, при заполненных порциях, B = ceil(N/25).
Обычная непустая принятая порция: B content.parsed + B решений, B CH SELECT
известных ссылок, 2B CH INSERT и 3B явных commit client.

| Сценарий | Порции | content + decision | CH SELECT известных | CH INSERT | commit client |
| --- | ---: | ---: | ---: | ---: | ---: |
| N=30, batch=25 | 2 (25+5) | 4 | 2 | 4 | 6 |
| N=1000, batch=25 | 40 | 80 | 40 | 80 | 120 |
| N=1000, гипотеза batch=50 | 20 | 40 | 20 | 40 | 60 |

Не включены команда, heartbeat, финал, подписчики, retry/recovery, прочие SQL
и commit parser. Это не общий счёт запросов к БД или к внешней площадке.

Для M строк кабинета, стабильного total и полных промежуточных страниц:
P = min(40,max(1,ceil(M/500))) HTTP контента. Если есть разрешённые аккаунты,
обычный путь даёт 2P CH-запросов count/list. При M=20 000 — 40 HTTP и 80 CH;
при M>20 000 остаются 40 HTTP, но теряется полнота. Справочники отдельно.

Номинальная пауза обнаружения решения около 0–0,1 с плюс SQL/планировщик;
частота опроса порядка 10 SELECT/с и порядка 900 за три полных окна — оценка,
не измеренный счётчик и не точный предел (есть граничные SELECT и время SQL).
Пауза пустого outbox около 0–1 с, статуса UI около 0–5 с плюс HTTP — не SLA.
Уменьшение количества запросов не означает такое же ускорение по времени.

## 4. Гипотезы из SMI-32

Все эксперименты ниже — для отдельной согласованной задачи/стенда, не для запуска
в SMI-33. Критерии предложены для проверки, не являются обещанием результата.

| Гипотеза | Ожидаемый проверяемый эффект | Как опровергнуть / риски |
| --- | --- | --- |
| Ограниченный polling активных задач с reload роликов на terminal | На синтетическом стенде для 100 переходов terminal новая версия видна не позднее выбранного интервала polling + измеренных HTTP/render; после terminal/unmount лишних запросов нет | Не ускоряет parser; остановка/ошибки и длительный сбор должны отображаться честно. От первой порции до terminal ожидание может оставаться большим |
| Серверная пагинация видимой страницы | При 20 000 строк начальное чтение контента: 1 HTTP/2 CH вместо 40/80; отдельно измерить p50/p95 первого render | Сохранить фильтры и экспорт всей выборки, доступ к строкам после 20 000. Снижение времени не выводить из числа запросов |
| Batch 25 → 50 после замера оборота порции | При N=1000 и прежних условиях 20 порций, 40 CH INSERT, 60 commit client; сравнить p50/p95 полного времени и первой порции, SQL/с и CH parts | Считать успехом только при снижении полного p95 без ухудшения согласованного бюджета первой видимости; payload и заранее собранный объём при исчерпании квоты растут |

`feed_batch.py` — отдельный кандидат из [матрицы A1](../api/mvp-vs-smip-matrix-2026-09-20.md),
а не готовый перенос: слой используется TikTok, Instagram, Likee; нужен новый
контракт «обновить эти id списком», оценка **L**. Происхождение этого вывода —
принятая A1, не новое независимое исследование MVP в SMI-33. Перед реализацией
нужны спека/варианты/ADR и согласование. Ни ускорение, ни стоимость не измерены.

## 5. Незакрытые метрики A3 и пассивный протокол

**Все значения ниже: «не измерено».** Доступ к готовым безопасным агрегатам или
обезличенный экспорт не предоставлен. Протокол не выполнялся. Он использует
только уже происходящий разрешённый трафик; запуск задач ради выборки запрещён.

Общее окно W: последние полные сутки 00:00–24:00 МСК, [t0,t1), 86 400 секунд;
если выборки мало — до семи уже прошедших полных суток с указанием каждой даты.
Длительности считать из timestamptz/UTC; МСК — для границ окна и отчёта.
Считать по площадкам; не экспортировать идентификаторы аккаунтов, workspace, job,
ссылки, тексты SQL/ошибок, payload, заголовки или ключи. Join по техническим id
делает уполномоченный оператор на стороне источника, наружу — только агрегаты.
Малые группы (<10 задач) объединять по дням или подавлять, не выдавая деталей.

Для длительностей нужны n_valid, n_missing, n_negative, n_unfinished, p50/p95;
квантили — percentile_cont с линейной интерполяцией. Целевой минимум: 100 задач
для job-метрик, 1000 порций для batch-метрик на площадку. p99 только при n>=1000;
меньшая выборка — явно предварительная, не основание для SLA.
Завершённые задачи не должны скрывать неуспешные/незавершённые: отдельно статусы,
ошибки, возраст незавершённых и доля пропусков. Цели выборки не разрешают новый сбор.

| Метрика / единицы | Источник и формула | Окно / выборка | Ограничение |
| --- | --- | --- | --- |
| Throughput сохранений, материалов/с | client parsing_job_batches: sum(accepted_items_count) для content_persisted_at в W / длительность W | W, все сохранённые порции; указать n_batches и n_jobs | Включает обновления известных материалов; не число уникальных новых роликов. Отдельно job throughput = count(finished_at в W)/секунды W по статусам |
| Внешние запросы/ролик, запросов/материал | Готовый счётчик попыток запросов адаптера / счётчик выданных материалов той же когорты задач | Задачи, стартовавшие в W; >=100 задач и >=1000 материалов, догляд завершения отдельно | Нужны существующие агрегаты с совпадающим покрытием; учитывать retry, lookup аккаунта и followers отдельными категориями. saved_items_count — иной знаменатель. Если счётчиков нет, восстановить по job.duration нельзя |
| Внешняя latency, мс | Готовая гистограмма длительностей запросов по площадке, p50/p95/p99 | W, >=1000 попыток; успехи/429/ошибки отдельно | Нет начала/конца запросов в моделях job/batch; не читать сырые логи. Квантили гистограмм приблизительны, указать buckets |
| До публикации команды, с | outbox_events.published_at − created_at | Созданные в W, >=100; отдельно pending/dead | Включает очередь предыдущей задачи, retry и работу publisher; не только брокер |
| До первого обработанного события, с | parsing_jobs.started_at − created_at | Созданные в W, >=100 | started_at выставляет client по heartbeat/content; не timestamp получения parser и не чистая очередь |
| Выполнение / полный срок job, с | finished_at − started_at / finished_at − created_at | Созданные в W, >=100; статусы отдельно | Включает followers, retry и финализацию; исключение зависших даёт смещение, их возраст показать отдельно |
| Оборот порции parser, с | parser_batches.decision_received_at − created_at | Порции, созданные в W, >=1000 | Не чистая сеть; parser retention по дефолту 168 ч, старых строк может не быть |
| Сохранение порции client, с | parsing_job_batches.content_persisted_at − created_at | Порции, созданные в W, >=1000 | Включает транзакции/CH/recovery, не измеряет отдельный INSERT |
| Публикация решения client, с | decision_published_at − content_persisted_at | Та же когорта порций | Не время получения parser; timestamps записаны около операций, не в точке UI-видимости |
| Первая сохранённая порция, с | min(batch.content_persisted_at) − job.created_at | Job созданы в W, >=100, отдельный счёт без порций | Это нижний этап пути, не UI time-to-first-content и не полный срок задачи |
| Очереди и нагрузка | Готовые RabbitMQ ready/unacked/consumer_count; CH длительности query/insert, active parts/merges | W, существующий шаг до 60 с; ожидаемо 1440 точек/сутки, указать пропуски | Число реплик и реальные overrides неизвестны. Запрос к system.query_log может раскрыть SQL: экспорт только агрегатов без query/params |
| Сохранение → видимость UI, мс | Только существующая обезличенная трассировка: t_render новой версии − t_persist той же версии | W, >=100 сопоставимых просмотров | В job/batch нет t_render. Без такой трассировки не измерено; открытый Videos не обновляется таймером. finished_at не заменяет render |

Поля моделей сверены:
[client job](/Users/step/Documents/client/app/db/postgres/models/parsing_job.py:11),
[client batch](/Users/step/Documents/client/app/db/postgres/models/parsing_job_batch.py:11),
[outbox](/Users/step/Documents/client/app/db/postgres/models/outbox_event.py:11),
[parser batch](/Users/step/Documents/parser/parser/app/db/postgres/models/job_state.py:32).
Для разностей между сервисами обязательны сведения о синхронизации часов;
даже внутри сервиса created_at БД и timestamps приложения могут иметь дрейф.
Отрицательные интервалы не обнулять: исключить из квантилей и показать их количество.
Перцентили разных дней не усреднять; нужны объединённая выборка на стороне
оператора либо совместимые гистограммы. При неполном покрытии источников не
сопоставлять числитель одного окна со знаменателем другого.

### Воспроизводимая последовательность после получения доступа/экспорта

1. Координатор SMI-22 фиксирует источник, ответственного оператора, окно, разрешённые
   агрегатные поля, число реплик/версии и полноту сохранённой телеметрии. Сначала
   готовый экспорт; имеющаяся read-only панель — альтернатива без смены подключений.
2. Оператор считает когорты/формулы таблицы на своей стороне, не выгружая строки.
   Форма CSV/JSON: metric, platform, window_start/end с timezone, source_version,
   cohort, unit, n_valid/missing/negative/unfinished, sum/count или p50/p95/p99,
   histogram_bounds (если есть), coverage и ограничения. Нули только при
   подтверждённом полном покрытии, иначе null + причина «не измерено».
3. Агент проверяет схему экспорта и согласованность единиц/окон/знаменателей,
   считает rate=sum/seconds и проверяет n; не выводит из агрегата неизвестные стадии.
   Никаких новых запросов/подключений ради недостающих метрик.
4. QA независимо проверяет формулы, достаточность выборки и ограничения. Метрики
   без источника остаются незакрытыми; CEO оформляет дальнейшее решение владельца.

**Конкретный вопрос владельцу, подготовленный для координатора после QA:**
«Можете предоставить обезличенный экспорт уже существующих агрегатов за последние
полные сутки МСК (при малой выборке — до 7 суток) по схеме выше: количества задач и
сохранённых материалов, распределения длительностей outbox/job/batch, счётчики и
гистограммы запросов к площадкам, готовые метрики RabbitMQ/CH/UI, с полнотой покрытия
и числом реплик; либо назвать существующую read-only панель и оператора, который
имеет право выдать эти агрегаты без смены подключений? Какие из источников уже
собираются?» Это запрос источника измерений, не повторное разрешение A3.

Записи телеметрии в этой задаче не требуется и не выполнялось. Если существующих
счётчиков нет и потребуется инструментирование/запись данных, сначала CEO готовит
короткий ADR: A — остаться на пассивном экспорте с неполными метриками; B — добавить
обезличенные счётчики/тайминги с ограничением полей, хранения и нагрузки. A не меняет
код, но не закрывает неизвестные стадии; B требует согласования, изменения кода и,
при новой таблице, миграции. Это развилка для будущего ADR, не принятое решение.

## 6. Проверки и передача

Критерий SMI-33: доказательный документ, проверяемые ссылки и арифметика,
воспроизводимый протокол и честный остаток. **A3 в целом не закрыт**.
Изменений кода/схем/API/контрактов нет; pytest, e2e, typecheck, lint и миграции
не запускались: они не проверяют этот docs-only результат и могут инициировать
запрещённую для текущей задачи запись/живые обращения.

Проверка ниже запускается из web, только stdlib, без импорта приложения и сети:

```bash
python3 - <<'PY_CHECK'
import ast, math, re
from pathlib import Path
p = Path('docs/architecture/video-refresh-performance-2026-09-22.md')
links = re.findall(r'\]\(([^)]+)\)', p.read_text())
checked = 0
for link in links:
    if link.startswith('/SMI/'):
        continue  # Paperclip-ссылки проверяются через API отдельно
    path, _, line = link.rpartition(':') if re.search(r':\d+$', link) else (link, '', '')
    q = Path(path) if path.startswith('/') else p.parent / path
    assert q.is_file(), link
    if line:
        assert 1 <= int(line) <= len(q.read_text().splitlines()), link
    checked += 1
sources = {
    '/Users/step/Documents/parser/parser/app/workers/content_parser.py':
        {'BATCH_SIZE': 25, 'BATCH_DECISION_TIMEOUT_SECONDS': 30,
         'BATCH_DECISION_MAX_ATTEMPTS': 3, 'BATCH_DECISION_POLL_INTERVAL_SECONDS': .1,
         'FOLLOWERS_TIMEOUT_SECONDS': 60},
    '/Users/step/Documents/parser/parser/app/workers/parse_worker.py':
        {'REQUESTS_PREFETCH_COUNT': 1, 'HEARTBEAT_INTERVAL_SECONDS': 30},
    '/Users/step/Documents/client/app/workers/outbox_worker.py': {'POLL_INTERVAL_SECONDS': 1},
    '/Users/step/Documents/client/app/services/parser_tasks.py': {'FIRST_RUN_ITEM_LIMIT': 30},
}
for path, expected in sources.items():
    tree = ast.parse(Path(path).read_text())
    actual = {t.id: ast.literal_eval(n.value) for n in tree.body
              if isinstance(n, ast.Assign) and isinstance(n.value, ast.Constant)
              for t in n.targets if isinstance(t, ast.Name)}
    assert all(actual[k] == v for k, v in expected.items()), path
for n, size, expected in [(30,25,(2,4,2,4,6)), (1000,25,(40,80,40,80,120)),
                           (1000,50,(20,40,20,40,60))]:
    b = math.ceil(n/size)
    assert (b,2*b,b,2*b,3*b) == expected
assert 500*40 == 20000
assert min(40,max(1,math.ceil(20000/500))) == 40
assert 30*3 == 90 and 90/.1 == 900
print(f'PASS: {checked} ссылок; 9 констант AST; 3 сценария операций; предел UI и окна ожидания')
PY_CHECK
git diff --check
```

Фактически выполнено: приведённая stdlib-команда — PASS (42 ссылки, 9 констант,
3 сценария операций); `git diff --check` — exit 0. Ссылки задач и исходного
комментария дополнительно проверены через Paperclip API. Это проверка существования
и арифметики; независимая проверка существенных утверждений остаётся за QA.

**Продолжение 22.09.2026:** предыдущая попытка локального коммита была
заблокирована запретом записи `.git/index.lock` (exit 128). В текущей сессии
по поручению владельца выполняется локальный docs-коммит: новый документ и
только дополнения SMI-33 в памяти/changelog. SHA и результат коммита фиксируются
в итоговом комментарии Paperclip. Чужие изменения исключены из индекса и
сохраняются в рабочих файлах. Push/PR не выполняются.

Следующий этап — штатный QA в review-этапе SMI-33: проверить существенные
утверждения по коду, ссылки/арифметику и границы измерений. После QA координатор
SMI-22 оформляет доступ или запрос экспорта владельцу. Исправления и A5 не запускать.
