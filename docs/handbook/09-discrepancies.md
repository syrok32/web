# 09. Расхождения: документы и интерфейс против кода

О чём: всё, что авторы справочника нашли при сверке. Где документ, ADR или экран говорит
одно, а код делает другое. В коде здесь ничего не исправлено: это список для решения
владельца и планирования.

Проверено: 25.09.2026 по коду web 40fddfa, client d392279, parser d7d865f.

Группы:

- **A.** Дефекты, которые ломают сценарий пользователя или показывают ему неверные данные.
- **B.** Документация (ADR, runbook, docs соседних репозиториев) расходится с кодом.
- **C.** Интерфейс обещает то, чего нет.
- **D.** Мелкое и косметика.

По каждому пункту: **что**, **где**, **чем грозит**, **что предлагается**. «Верно по коду» —
значит, код считаем источником истины, а документ надо поправить. Если исправлять надо код,
это сказано явно.

## Топ-10 по важности

| # | Пункт | Коротко |
| --- | --- | --- |
| 1 | [A2](#a2) | Сброс пароля не работает: письмо несёт `?token=`, экран ждёт `?t=` |
| 2 | [A1](#a1) | Коды ошибок parser не совпадают со словарём web: пользователь почти всегда видит общий текст, «Повторить» почти не появляется |
| 3 | [A3](#a3) | Деньги и WB-воронка в KPI недоступны без ручного вызова API: атрибуцию креатора нельзя создать из web |
| 4 | [A4](#a4) | Дашборд превращает неизвестные просмотры (`null`) в 0: нарушение ADR-002 |
| 5 | [A5](#a5) | Период дашборда не уходит в API: «Просмотры · 30 дней» — за всё время, прирост не показывается никогда |
| 6 | [A8](#a8) | Каждый повторный сбор перечитывает и оплачивает до 30 последних материалов |
| 7 | [B1](#b1) + [C1](#c1) | Дата начала сбора не снимает лимит 30 материалов, хотя память проекта и модалка обещают полный профиль |
| 8 | [A7](#a7) | Обычный первый сбор длинного профиля почти всегда «Частично завершён», хотя ошибок нет |
| 9 | [A9](#a9) | Короткие хосты `vm.tiktok.com`, `l.likee.video`, публикации `zen.yandex.ru` принимаются, но всегда падают в parser |
| 10 | [A10](#a10) | Добор по ссылке для VK почти всегда даёт `author_mismatch` |

Следующие по важности: [A14](#a14) (артикулы из мастера теряются), [B12](#b12) (обрыв ленты Threads
не распознаётся), [A12](#a12) (предпросмотр приглашения не работает).

---

## A. Дефекты, ломающие сценарий пользователя

<a id="a1"></a>
### A1. Коды ошибок parser не совпадают со словарём web

- **Что.** parser отдаёт `account_not_found`, `account_private`, `author_mismatch`, `author_unverified`,
  `parser_error`, `provider_page_cap`, `provider_repeated_cursor`, `provider_repeated_token`,
  `provider_unavailable` (`parser:app/workers/errors.py:9-19`, `parser:app/workers/content_parser.py:115-145`).
  client хранит их как есть (`client:app/workers/parser_events_worker.py:535-539`). web знает
  `not_found`, `private_account`, `private_content`, `provider_timeout`, `provider_error`
  (`web:src/lib/safe-errors.ts:1-24`).
- **Чем грозит.** Пользователь видит «Последний сбор завершился с ошибкой» / «Не удалось обработать
  часть данных площадки» вместо причины. Кнопка «Повторить» реально появляется только для
  `rate_limited` и `platform_unavailable`.
- **Что предлагается.** Исправить код web: выровнять словарь под коды parser (источник — таблица кодов
  в `parser/docs/RABBITMQ_CONTRACT.md` плюс `provider_unavailable`), добавить тест на полный перечень.
- Подробно: [04-parsing-flow.md](04-parsing-flow.md), раздел 4.4 и «Расхождения».

<a id="a2"></a>
### A2. Сброс пароля: ссылка из письма не открывается

- **Что.** client строит ссылку `EMAIL_PASSWORD_RESET_URL?token=<токен>` (`client:app/services/email.py:14`),
  экран web читает параметр `?t=` (`web:src/screens/Auth.tsx:651`) и показывает «Ссылка неполная».
- **Чем грозит.** Забывший пароль пользователь не может войти. Обходного пути в интерфейсе нет.
- **Что предлагается.** Исправить код: договориться об одном имени параметра (web читает оба
  на переходный период) и добавить сквозной тест письмо → экран.
- Подробно: [02-auth-and-roles.md](02-auth-and-roles.md), 1.4.

<a id="a3"></a>
### A3. KPI-деньги недоступны без ручной атрибуции через API

- **Что.** ADR-019 описывает автоматический подбор кандидатов ФИО из `display_name` и legacy-алиасов
  (attributed / unattributed / ambiguous). Код использует только явные строки
  `creator_commerce_attributions`, их создаёт owner/manager через
  `POST /creators/{id}/commerce-attributions` (`client:app/api/plan/routes.py:221`). В web такого UI нет.
  `resolve_attribution` (`client:app/services/creator_attribution.py:33`) нигде в `app/` не вызывается.
- **Чем грозит.** Даже с настроенным `KPI_CLICKHOUSE_*` воронка и деньги KPI всегда «нет данных»
  (`attribution_missing`).
- **Что предлагается.** Решение владельца: либо UI атрибуции в карточке креатора, либо включить
  автоподбор по ADR-019. До решения — поправить ADR-019 под фактический контракт.
- Подробно: [06-sections.md](06-sections.md), 2.2.

<a id="a4"></a>
### A4. Дашборд показывает неизвестные просмотры нулём

- **Что.** API отдаёт `views: null` и `views_complete=false` (`client:app/api/analytics/schemas.py:78-85`),
  `getAnalyticsSummary` (`web:src/api/client.ts:1072-1083`) флаг не читает и превращает `null` в 0:
  день графика = 0 (`web:src/screens/Dashboard.tsx:49`), ER «0,0%», площадка выпадает из суммы.
- **Чем грозит.** Нарушение ADR-002 («ошибка источника не ноль»): при Threads в выборке цифры занижены без пометки.
- **Что предлагается.** Исправить код web: протащить `views_complete`, показывать «—» и подпись «неполные данные».
- Подробно: [03-home.md](03-home.md), 3.6.

<a id="a5"></a>
### A5. Период дашборда не уходит в API, прирост не показывается

- **Что.** `web:src/api/client.ts:1075` вызывает `/analytics/summary?granularity=day` без `date_from/date_to`.
  KPI, ER и донат считаются за всё время. Без дат `client:app/api/analytics/service.py:285` оставляет
  прошлый период 0, `_growth_pct` (`:118-123`) отдаёт 0.0, и плашка «+N% за месяц»
  (`web:src/screens/Dashboard.tsx:509,515,587`) не появляется никогда.
- **Чем грозит.** Подпись «Просмотры · 30 дней» вводит в заблуждение, фильтр «Период» фактически не работает.
- **Что предлагается.** Исправить код web: передавать даты периода; либо честно подписать «за всё время».
- Подробно: [03-home.md](03-home.md), 0 и 3.3.

<a id="a6"></a>
### A6. Загрузка и ошибка дашборда выглядят как нули

- **Что.** `Dashboard.tsx:294-296` не читает `loading`/`error` из `useApi`.
- **Чем грозит.** Пока идёт запрос или если он упал, пользователь видит нули — нарушение ADR-002.
- **Что предлагается.** Исправить код web: скелетон при загрузке, явное состояние ошибки.
- Подробно: [03-home.md](03-home.md), 3.9.

<a id="a7"></a>
### A7. Первый сбор почти всегда «Частично завершён»

- **Что.** Упор в `profile_limit` даёт `reason=max_items_reached` и `truncated=true`
  (`parser:app/workers/content_parser.py:357-359`, `:442-445`); client считает любой `truncated`
  частичным результатом (`client:app/workers/parser_events_worker.py:338-340`).
- **Чем грозит.** Пользователь видит жёлтый статус и думает, что что-то сломалось, хотя сбор прошёл штатно.
- **Что предлагается.** Исправить код: различать «лимит задачи» и «площадка оборвала выдачу»; первое —
  `completed` с пометкой «собраны последние 30».
- Подробно: [04-parsing-flow.md](04-parsing-flow.md), 4.4.

<a id="a8"></a>
### A8. Повторный сбор каждый раз оплачивает до 30 материалов

- **Что.** ADR-007 описывает окно `refresh_days` как дополнительное чтение поверх `after_date`. В client
  `after_date = min(last_parsing_date, first_parsing_date)` (`client:app/services/parser_tasks.py:261-267`),
  а `first_parsing_date` ставится днём первого сбора (`client:app/workers/parser_events_worker.py:334-335`),
  поэтому граница не сдвигается, и каждый запуск перечитывает до 30 последних материалов, каждая версия
  стоит 1 кредит.
- **Чем грозит.** Расход кредитов по расписанию выше ожидаемого. Вывод из кода, вживую не проверен.
- **Что предлагается.** Решение владельца по модели оплаты refresh (ADR-007, «что может потребовать
  пересмотра»); затем правка расчёта `after_date` или тарифов.
- Подробно: [04-parsing-flow.md](04-parsing-flow.md), 6.1.

<a id="a9"></a>
### A9. Короткие и старые хосты проходят приём, но parser их не разбирает

- **Что.** Allowlist `target_urls` (`client:app/services/platform_hosts.py:7`, `:12-13`,
  `parser:app/rabbitmq/schemas.py:17-23`) пропускает:
  - `vm.tiktok.com` / `vt.tiktok.com` — `parser:app/messengers/tiktok/parserByUsername.py:87-91` их отвергает;
  - `l.likee.video` — `link_parser` принимает только `likee.video` / `www.likee.video`
    (`parser:app/messengers/likee/service/likee_service.py:185`);
  - публикации `zen.yandex.ru` — регулярка ищет только `dzen\.ru/` (`parser:app/messengers/dzen/service/dzen_service.py:20`).
    Профили `zen.yandex.ru/media/<канал>` client разбирает верно (`client:app/services/social_url.py:91`).
- **Чем грозит.** Ссылка принята и оплачена резервом, а добор всегда заканчивается issue `parser_error`.
- **Что предлагается.** Либо убрать хосты из allowlist (общая фикстура `platform_target_hosts.v2.json`
  в обоих репозиториях), либо научить parser раскрывать короткие ссылки редиректом.
- Подробно: [05-platforms/tiktok.md](05-platforms/tiktok.md), [05-platforms/likee.md](05-platforms/likee.md), [05-platforms/dzen.md](05-platforms/dzen.md).

<a id="a10"></a>
### A10. Добор по ссылке для VK почти всегда `author_mismatch`

- **Что.** `_author_matches` (`parser:app/workers/content_parser.py:383-393`) сравнивает числовой `owner_id`
  из ссылки с коротким именем аккаунта. Совпадение возможно, только если посты этого владельца уже
  встретились в ленте того же прогона (`profile_owners`, `:341`). Тестом для VK не покрыто.
- **Чем грозит.** Ролик VK, которого нет среди последних 30 постов стены, по прямой ссылке не добирается.
- **Что предлагается.** Исправить код parser: разрешать `owner_id` аккаунта один раз (`users.get` / `groups.getById`)
  и кешировать; добавить тест.
- Подробно: [05-platforms/vk.md](05-platforms/vk.md), раздел 6.

<a id="a11"></a>
### A11. Instagram: ссылки вида `/<ник>/reel/CODE/` и `/reels/CODE/` не распознаются

- **Что.** Docstring `parser:app/messengers/instagram/parserByUsername.py:80` обещает формат
  `instagram.com/<ник>/reel/CODE/`, регулярка `:96` его не принимает.
- **Чем грозит.** Такие ссылки добора дают issue вместо ролика.
- **Что предлагается.** Исправить регулярку, добавить фикстуры на обе формы.
- Подробно: [05-platforms/instagram.md](05-platforms/instagram.md), раздел 3.

<a id="a12"></a>
### A12. Ссылка-приглашение теряет `r` и `w`

- **Что.** ADR-013 и `docs/pages/16-join.md`: ссылка несёт `r`/`w` для текста экрана. web пересобирает
  ссылку как `origin/join?t=…` и выбрасывает их (`web:src/api/client.ts:1268-1273`).
- **Чем грозит.** Приглашённый не видит, в какую команду и на какую роль его зовут.
- **Что предлагается.** Исправить код web: сохранять параметры из ответа сервера.
- Подробно: [02-auth-and-roles.md](02-auth-and-roles.md), 1.6.

<a id="a13"></a>
### A13. Двойной клик создаёт два приглашения

- **Что.** web генерирует новый `Idempotency-Key` на каждый вызов и не повторяет запрос
  (`web:src/api/client.ts:1240`, `:1307`); серверная идемпотентность (`client:app/api/team/service.py:307-319`)
  из UI не используется.
- **Чем грозит.** Дубли приглашений, путаница с активной ссылкой.
- **Что предлагается.** Исправить код web: ключ на открытие модалки, блокировка кнопки на время запроса.

<a id="a14"></a>
### A14. Артикулы из мастера добавления креатора теряются

- **Что.** Шаг «WB-аналитика» пишет артикулы только в локальный стор (`web:src/screens/AddFlow.tsx:206`,
  `store.setArticles`), ключевые слова не отправляются, секция видна при `FEATURES.wb=false`. На сервер
  уходит только `article_search_mode`.
- **Чем грозит.** Пользователь вводит данные, после перезагрузки их нет. Нарушение ADR-002.
- **Что предлагается.** Скрыть секцию при `FEATURES.wb=false` или сохранять артикулы через API продуктов.
- Подробно: [06-sections.md](06-sections.md), 1.1.

<a id="a15"></a>
### A15. Ошибка подписки RapidAPI классифицируется как `parser_error`

- **Что.** Тест `parser:tests/test_rabbitmq/test_errors.py:71-76` проверяет `provider_unavailable` на тексте
  «You are not subscribed», но декоратор `parser:app/messengers/services/rapid/rate_limit_pass_decorator.py:161-174`
  превращает 4xx в `APIError("Client error status N")` без тела ответа, и маркеры `errors.py:41-48` не срабатывают.
- **Чем грозит.** Истёкшая подписка TikTok/Instagram/Threads (риск В-10) выглядит как сбой парсера,
  а не как недоступность провайдера. Тест проверяет недостижимый путь.
- **Что предлагается.** Исправить код parser: сохранять безопасный фрагмент тела 4xx или код статуса 401/403
  маппить в `provider_unavailable`; переписать тест через декоратор.

<a id="a16"></a>
### A16. Likee: приватный аккаунт при доборе даёт `parser_error`

- **Что.** В ленте приватный аккаунт — пустой результат без ошибки (`likee_service.py:262-264`, `:275-277`),
  как и пишет `parser/docs/PARSING_CAPABILITIES.md`. В url_fallback приватность — `ValueError` без маркера
  (`likee_service.py:377-378`) → `parser_error` (`parser:app/workers/errors.py:94-116`). Код `account_private`
  для Likee не выдаётся никогда.
- **Чем грозит.** Пользователь не узнаёт, что аккаунт закрыт.
- **Что предлагается.** Добавить маркер приватности в сообщение или отдельное исключение.

## B. Документация врёт относительно кода

<a id="b1"></a>
### B1. Дата начала сбора не снимает лимит 30 материалов

- **Что.** `project-memory.md`, инвариант 9: «явная дата снимает этот частный предел (30)». Код client всегда
  передаёт `profile_limit` 1..30 (`client:app/services/parser_tasks.py:270`, `:334`), `first_run_item_limit`
  (`:92-94`) не вызывается, комментарий `:21-24` устарел; parser по умолчанию тоже 30
  (`parser:app/rabbitmq/schemas.py:94-95`). ADR-018 формулирует лимит верно.
- **Чем грозит.** Владелец ждёт полную историю с выбранной даты, получает 30 последних материалов.
- **Что предлагается.** Поправить инвариант 9 и комментарий; если нужна глубокая история — отдельное решение
  (несколько запусков или повышенный лимит с отдельной оплатой).

<a id="b2"></a>
### B2. Куратор не запускает парсинг

- **Что.** `client/docs/ROLE_MATRIX.md:42` — `/parsing-jobs` куратору «в скоупе»; ADR-004 — куратор «запускает
  парсинг». Код: `POST /parsing-jobs` — `OwnerOrManagerUserDep` (`client:app/api/parsing_jobs/routes.py:32`),
  `GET` — Staff. Страницы `docs/pages/20-add-parsing.md` и `30-settings.md` (ручки WB `/workspace/wb-credential*`)
  уже поправлены 25.09.
- **Что предлагается.** Верно по коду; поправить ROLE_MATRIX и ADR-004 (или вынести вопрос владельцу).

<a id="b3"></a>
### B3. ROLE_MATRIX не описывает WB, продукты, план/KPI и расписания

- **Что.** Права по коду: `client:app/api/wb/routes.py:13-43`, `client:app/api/products/routes.py:24-105` (Staff),
  `client:app/api/plan/routes.py:42-247`, `client:app/api/schedules/routes.py:18-61`.
- **Что предлагается.** Дописать строки; до тех пор источник — [02-auth-and-roles.md](02-auth-and-roles.md), 3.6.

<a id="b4"></a>
### B4. Fingerprint запуска строится не по отсортированным каноническим id

- **Что.** ADR-018: fingerprint по отсортированным canonical target IDs. Код хэширует нормализованные URL в порядке
  запроса (`client:app/services/parser_tasks.py:136-147`). web сортирует ссылки сам (`web:src/api/client.ts:1471`),
  поэтому на практике порядок стабилен.
- **Что предлагается.** Сортировать на сервере или поправить ADR.

<a id="b5"></a>
### B5. Статус сверки `reconciling` не описан

- **Что.** `client/docs/token-balance-policy.md` и `RABBITMQ_CONTRACTS.md`: pending | consistent | mismatch |
  unavailable | not_applicable. В коде есть ещё `reconciling` (`client:app/db/postgres/crud/parsing_jobs.py:240`).
- **Что предлагается.** Дописать в документы.

<a id="b6"></a>
### B6. `provider_unavailable` отсутствует в контракте parser

- **Что.** Таблица кодов в `parser/docs/RABBITMQ_CONTRACT.md` без `provider_unavailable`; parser его шлёт
  (`parser:app/workers/errors.py:17`).
- **Что предлагается.** Дописать.

<a id="b7"></a>
### B7. VK: «повторяются до 9 раз» верно только для `wall.get`

- **Что.** `PARSING_CAPABILITIES.md:73`; одиночные запросы (`wall.getById`, `video.get`, `users.get`, `groups.getById`)
  повторяют только код 6 (`parser:app/messengers/vk/vk_api/api/core.py:134-142`), до 9 раз — только `wall.get` (`:86-94`).
- **Что предлагается.** Поправить документ.

<a id="b8"></a>
### B8. VK: постоянные коды не всегда завершают задачу `parse.failed`

- **Что.** `PARSING_CAPABILITIES.md:73`: коды 5, 15, 18, 30, 100, 113, 200, 203 — сразу `parse.failed`. Код
  (`parser:app/workers/content_parser.py:360-366`) так делает, только если нет `target_urls` и ничего не отправлено;
  иначе это issue и `partial_failure`.
- **Что предлагается.** Поправить документ.

<a id="b9"></a>
### B9. VK: просмотры поста с видео берутся у видео

- **Что.** Документы — «просмотры поста». Код берёт `video.views`, при отсутствии — 0, даже если у поста есть
  `views` (`parser:app/messengers/vk/vk_api/services/parserByUsernameServices.py:93`; тест
  `parser:tests/test_messangers/test_vk_services.py:128`).
- **Чем грозит.** Занижение просмотров по свежим клипам; 0 вместо «неизвестно».
- **Что предлагается.** Решение: брать `post.views` как запасной или `null`; поправить документ.

<a id="b10"></a>
### B10. Дзен: refresh дочитывает страницу каждого ролика

- **Что.** `PARSING_CAPABILITIES.md` для refresh пишет только «лента канала, не глубже 20 страниц»; код дополнительно
  читает HTML-страницу каждого ролика окна (`dzen_service.py:151-169`).
- **Чем грозит.** Незаметный расход квоты canary и трафика прокси.
- **Что предлагается.** Дописать в документ.

<a id="b11"></a>
### B11. setup.md: «CORS на 3000 не мешает» — для refresh мешает

- **Что.** `docs/development/setup.md`, раздел 0.5. Прокси Vite с `changeOrigin` меняет `Host`, не `Origin`
  (`web:vite.config.ts:19-24`), а `AUTH_TRUSTED_ORIGINS` по умолчанию = CORS (`client:app/config/settings.py:65-68`,
  `client:.env.example:13`) → `/auth/refresh` и `/auth/logout` отвечают 403. Вывод по коду, вживую не проверен.
- **Что предлагается.** Поправить setup.md; в `.env.example` добавить `http://localhost:5173`.
- Подробно: [07-operations.md](07-operations.md), раздел 1.

<a id="b12"></a>
### B12. Threads: обрыв выдачи не распознаётся

- **Что.** ADR-018 (п. 5) и итоговый отчёт релиза («неполная история помечается») обещают явную пометку.
  Код ставит truncation только при повторе курсора (`parser:app/messengers/threads/service/threads_service.py:396-408`);
  упор в ~25 постов с `has_next_page=false` выглядит как нормальный конец ленты.
- **Чем грозит.** Неполная история Threads выдаётся за полную.
- **Что предлагается.** canary на реальном аккаунте, затем эвристика (ровно N постов и `has_next_page=false` →
  `truncated`). Итоговый отчёт исправлен 25.09.
- Подробно: [05-platforms/threads.md](05-platforms/threads.md), раздел 10.

<a id="b13"></a>
### B13. «Усечение — не ошибка» верно не всегда

- **Что.** `ProviderTruncated` не пробрасывается сразу (`parser:app/workers/content_parser.py:365`), но если за задачу
  не отправлено ни одного элемента, он поднимается в `parse.failed` с `parser_error` (`:426-427`).
- **Что предлагается.** Уточнить документы: усечение не ошибка только при хотя бы одном отправленном элементе.

<a id="b14"></a>
### B14. `THREADS_USERNAME` / `THREADS_PASSWORD` описаны, но не используются

- **Что.** `parser/docs/OPERATIONS.md:52` — «учётные данные Threads»; в коде объявлены
  (`parser:app/config/settings.py:33-34`), нигде не используются; ADR-018 логин запрещает.
- **Что предлагается.** Убрать строку из OPERATIONS и поля из настроек.

<a id="b15"></a>
### B15. Instagram резолвится в `pk`, а не работает по имени

- **Что.** `PARSING_CAPABILITIES.md:55`: «для VK, Instagram и Дзена публичного имени достаточно». Код резолвит
  Instagram в `pk` и кеширует (`parser:app/workers/content_parser.py:37-43`, `:193-205`).
- **Что предлагается.** Поправить документ.

<a id="b16"></a>
### B16. Нули вместо `null` — поведение смешанное

- **Что.** `PARSING_CAPABILITIES.md:53` требует `0` для отсутствующей метрики; инвариант 12 и ADR-018 — «ошибка
  источника не ноль». TikTok/Instagram ставят 0 (`tik_tok_service.py:340-344`, `instagram_service.py:238-247`),
  Threads для `views` — `null` (`threads_service.py:674-680`).
- **Что предлагается.** Решение владельца по единому правилу; затем выровнять адаптеры и документ.

<a id="b17"></a>
### B17. `author_verification=payload` не значит «независимо подтверждён»

- **Что.** Поле описано так в `parser:app/messengers/interfaces/iByUsername.py:21-29`, но в ленте TikTok/Threads
  `author_id` = запрошенный `secUid`/`pk` (`tik_tok_service.py:205-207`, `threads_service.py:143-145`); в доборе Threads
  без `post.user` автор берётся из ника в ссылке (`threads_service.py:570-575`).
- **Что предлагается.** Поправить описание; подтверждение фактически держится на членстве в ленте и предпроверке ника.

<a id="b18"></a>
### B18. ADR-019: эндпоинта истории KPI нет

- **Что.** ADR-019 обещает `GET /creators/{id}/plan/history?months=12` и `/creator/plan/history`. В коде их нет; web
  делает 12 запросов `/kpi?month=` (`web:src/api/plan.ts:343-351`); `rolling_12_plan_months`
  (`client:app/services/creator_kpi.py:174`) в `app/` не вызывается.
- **Что предлагается.** Поправить ADR или сделать эндпоинт (12 запросов на карточку — лишняя нагрузка).

<a id="b19"></a>
### B19. ADR-019: код `source_unavailable` не существует

- **Что.** API отдаёт `source_status="unavailable"` и отдельно `source_reason` (`client:app/api/plan/service.py:670-672`).
- **Что предлагается.** Поправить ADR.

<a id="b20"></a>
### B20. ADR-020: fallback без Web Locks и ключи localStorage

- **Что.** ADR-020: без Web Locks вкладка ждёт broadcast и делает один запрос. Код: аренда в localStorage
  `smip-auth-refresh-lease` на 30 с с heartbeat; без localStorage refresh не выполняется вовсе
  (`web:src/api/client.ts:183-249`, `:257-266`). Кроме того, в localStorage есть несекретные ключи
  `smip-logout-pending-v1` и `smip-auth-refresh-lease` (`web:src/lib/session.ts:16`, `web:src/api/client.ts:183`) — в ADR не упомянуты.
- **Что предлагается.** Дописать ADR (код строже ADR, это не дефект).

<a id="b21"></a>
### B21. Шапка `client.ts` говорит «MOCK»

- **Что.** Комментарий `web:src/api/client.ts:1-13`: «The app stays a MOCK», пути `/auth/signup` и `GET /portal/{token}`.
  Код: живой бэкенд, `/auth/register`, входа по токену нет.
- **Что предлагается.** Переписать комментарий.

<a id="b22"></a>
### B22. Итоговый отчёт: «видна история всех замеров»

- **Что.** `docs/development/release-report-2026-09-25.md` утверждал, что у ролика видна история всех замеров. web не
  вызывает `GET /creators/{id}/content-history` (`client:app/api/creators/routes.py:277`). **Исправлено в отчёте 25.09.**
- Связано с [C2](#c2).

<a id="b23"></a>
### B23. Память проекта: устаревшие ловушки в разделе 6

- **Что.** «Отправить доступ — тост-заглушка `Mvp.tsx:87`»: сейчас кнопка выключена с подписью «Отправка доступа пока
  недоступна» (`web:src/components/Mvp.tsx:86-90`); экран `/app/creators/access` ни откуда не открывается.
  «Тумблеры уведомлений локальные (`Account.tsx:1156-1164`)»: сейчас выключенные тумблеры с подписью «доставка не
  подключена» (`web:src/screens/Account.tsx:764-782`). В-5 остаётся открытым.
- **Что предлагается.** Обновить раздел 6 `project-memory.md`.

<a id="b24"></a>
### B24. В-12: выбранный эндпоинт WB не внедрён

- **Что.** Память проекта 20.09: владелец выбрал `/api/analytics/v3/sales-funnel/products` (SMI-28). client всё ещё
  вызывает `/api/v2/nm-report/detail/history` (`client:app/services/wildberries/client.py:18`).
- **Что предлагается.** Отметить в памяти проекта статус «решено, не реализовано» и завести задачу.

<a id="b25"></a>
### B25. `docs/architecture/overview.md` отстал

- **Что.** Пишет, что JWT в `localStorage` и ADR-018/019/020 «ещё не реализованы»; по коду сессия только в памяти
  (`web:src/lib/session.ts:11`), фазы 0–10 реализованы. Префикс API — настройка `PATH_PREFIX`
  (`client:app/config/settings.py:33`), а не `app/__main__.py:73`. Описан rolling deploy, хотя parsing v2 — только
  stop-the-world.
- **Что предлагается.** Обновить overview; актуальная картина — [01-architecture.md](01-architecture.md).

<a id="b26"></a>
### B26. `docs/development/setup.md`: разделы о parser описывают старый проект

- **Что.** Раздел 4.3 озаглавлен «Парсер (`parsersocialmedia-develop`)», раздел 5 перечисляет redis/celery, раздел 6
  «Парсер» говорит о testcontainers и пороге покрытия 1 %. Фактически: `parser:tests/conftest.py` testcontainers не
  использует, integration идёт по `PARSER_INTEGRATION_DATABASE_DSN` (`parser:tests/integration/conftest.py:14-26`),
  порог покрытия 80 % (`parser:pyproject.toml:40`). Разделы 4.3 и 5 целиком не перепроверялись.
- **Что предлагается.** Переписать разделы о parser по `parser/docs/OPERATIONS.md`; до тех пор —
  [07-operations.md](07-operations.md), раздел 2.

## C. Интерфейс обещает то, чего нет

<a id="c1"></a>
### C1. «Без ссылок будет собран профиль целиком»

- **Что.** `web:src/components/StartParsingModal.tsx:59`; по коду собирается максимум 30 последних материалов.
- **Что предлагается.** Текст «будут собраны последние 30 публикаций профиля». Связано с [B1](#b1).

<a id="c2"></a>
### C2. «История метрик недоступна: API пока отдаёт только текущий снимок»

- **Что.** Текст в карточке публикации (`web:src/components/CreatorContentPanel.tsx:187-190`) ложен: API истории есть
  (`GET /creators/{id}/content-history`, `client:app/api/creators/routes.py:277-306`), web его не вызывает.
- **Что предлагается.** Подключить ручку (график замеров в карточке) или честно написать «ещё не подключено в интерфейсе».
- Подробно: [06-sections.md](06-sections.md), 2.1.

<a id="c3"></a>
### C3. /verify-email: «Письмо со ссылкой отправлено»

- **Что.** `web:src/screens/Auth.tsx:510`; client не отправляет писем, кроме сброса пароля (`client:app/services/email.py:9`).
- **Что предлагается.** Убрать обещание письма или сделать подтверждение email.

<a id="c4"></a>
### C4. /creator-login: «ссылка-приглашение из письма менеджера»

- **Что.** `web:src/screens/Auth.tsx:472`; приглашения письмом не отправляются, ссылка только в ответе
  `POST /team/invites` (`client:app/api/team/service.py:355-358`).
- **Что предлагается.** «Попросите у менеджера ссылку-приглашение».

<a id="c5"></a>
### C5. Лендинг расходится с продуктом

- **Что.** 5 площадок (`web:src/screens/Landing.tsx:278-284`, `:948`, `:1042`) и «6 соцсетей» (`:808`) при 7 в продукте;
  FAQ про тариф «Pro+» (`:952`), которого нет; «личный план/факт» в портале (`:951`), которого нет; «Видео, Shorts,
  подписки» для YouTube (`:280`), хотя Shorts не отличаются (`parser:app/messengers/youtube/service/youtube_service.py:68`).
- **Что предлагается.** Выровнять тексты лендинга.
- Подробно: [03-home.md](03-home.md), 4.2.

<a id="c6"></a>
### C6. «VK Видео» вместо стены VK

- **Что.** web называет площадку «VK Видео» (`web:src/components/Filters.tsx:13`, `web:src/screens/Account.tsx:46`),
  лендинг — «Клипы и сообщества» (`Landing.tsx:282`); parser собирает любые посты стены с просмотрами, включая
  текстовые (`content_kind="post"`, `parserByUsernameServices.py:109-121`).
- **Что предлагается.** Подпись «VK».

<a id="c7"></a>
### C7. Элементы дашборда, которые ни на что не влияют

- **Что.** Подпись «Просмотры по дням · 90 дней» (`Dashboard.tsx:580`) при окне не больше 31 дня (`:343`); фильтр
  «Сортировка» (`:301`, `:449-458`) ни на что не влияет; табы «Кто отработал» меняют только подпись
  (`web:src/components/Tables.tsx:31-32`, `:114-115`); клик по дню в «Разборе по дням» не меняет топ.
- **Что предлагается.** Подключить или убрать.
- Подробно: [03-home.md](03-home.md), 3.3.

<a id="c8"></a>
### C8. Поиск обещает ролики и площадки

- **Что.** Placeholder «Поиск креаторов, роликов, площадок…» (`web:src/components/Shell.tsx:133`); ищет только
  креаторов (`:156`).
- **Что предлагается.** «Поиск креаторов».

<a id="c9"></a>
### C9. «Тариф Pro · Активен» без платёжного API

- **Что.** `/app/billing` берёт тариф и цену из стартового значения локального стора (`web:src/data/store.ts:125-132`).
- **Чем грозит.** Нарушение ADR-002, пользователь видит неподтверждённый статус оплаты (В-4).
- **Что предлагается.** «Тариф не подключён» до появления платёжного API.

<a id="c10"></a>
### C10. Кнопки, недоступные роли

- **Что.** «Добавить креатора» (welcome, дашборд) и «Перейти в Команду» видны куратору, но маршруты только для
  owner/manager (`web:src/components/app-shell/nav.ts:67`, `:91`) — куратор молча возвращается на дашборд
  (`web:src/lib/auth.tsx:133`). InviteModal предлагает роль «Менеджер» любому, кто открыл `/app/team`, включая
  manager (`web:src/screens/Account.tsx:138`), сервер вернёт 403 (`client:app/api/team/service.py:168-177`).
- **Что предлагается.** Скрывать по роли.

## D. Мелкое и косметика

- <a id="d1"></a>**D1. Статус `cancelled` без отмены.** Контракт и web знают `cancelled` (`web:src/lib/parsing-workflow.ts:177`,
  `web:src/components/ParsingJobStatus.tsx:11`); client только перечисляет его (`client:app/db/postgres/crud/parsing_jobs.py:429`),
  но нигде не ставит. Отмены в продукте нет. Предложение: либо сделать отмену, либо убрать статус из UI.
- <a id="d2"></a>**D2. Мёртвый массив `NAV`.** `web:src/components/Shell.tsx:27-56` не используется; реальное меню —
  `web:src/components/app-shell/nav.ts:41-72`. Удалить.
- <a id="d3"></a>**D3. YouTube: таймаут не применяется.** Docstring `parser:app/messengers/youtube/api/core.py:15` обещает
  централизованные таймауты, `self.timeout = 30.0` (`:21`) не используется — действует дефолт aiogoogle.
- <a id="d4"></a>**D4. TikTok 10221 классифицируется по тексту.** `ValueError` удалённого аккаунта оборачивается в
  `RuntimeError("Неожиданная ошибка TikTok…")` (`tik_tok_service.py:95-97`, `:123-131`), `account_banned` получается
  только по тексту. Хрупко, но покрыто `test_errors.py:23`. В `PARSING_CAPABILITIES.md` не упомянуто.
- <a id="d5"></a>**D5. «Юзернейм не был найден» для ролика.** `ERROR_MESSAGES["account_not_found"]` (`parser:app/workers/errors.py:10`)
  отдаётся и для удалённого ролика по прямой ссылке (YouTube, VK), и для публикации Дзена, не найденной в ленте
  (маркер «не найден» в «не найдена», `errors.py:37`, `:114`). Нужен отдельный код `content_not_found`.
- <a id="d6"></a>**D6. KPI: значения, которых web не знает.** web ждёт `fallback_reason=sales_fallback_to_buyouts`
  (`web:src/components/CreatorKpiPanel.tsx:33`), сервер отдаёт `sales_is_buyouts` (`client:app/services/creator_kpi.py:142`).
  web знает `source_status=error` (`web:src/api/plan.ts:8`), сервер отдаёт только `available/unavailable/stale`
  (`client:app/repositories/creator_commerce.py:21-24`); причин `kpi_source_not_configured` и
  `kpi_workspace_tenant_not_allowed` в `SOURCE_REASON` web нет. Итог — общий текст вместо точного.
- <a id="d7"></a>**D7. Создание креатора куратором.** Сервер `POST /creators` пускает curator (`client:app/api/creators/routes.py:97`),
  web закрывает `/app/creators/add` (`nav.ts:91`). Сознательно: добавление запускает платный сбор. Зафиксировать в ROLE_MATRIX.
- <a id="d8"></a>**D8. Имя e2e-теста устарело.** `web:e2e/live.spec.ts:8` — «notification toggle flips and survives reload
  (localStorage)», а тумблеры выключены. Не проверялось, проходит ли тест.
- <a id="d9"></a>**D9. HEAD в брифе и отчёте.** Отчёт фиксирует client 4969741 / parser 2ab86e5; поверх есть client `f42a138`
  (голый UC-ID в импорте таблицы, `client:app/services/sheet_import.py:114`) и parser `e7bd4ea` (прямой UC-ID без поиска,
  `youtube_service.py:162-163`). Актуальные HEAD — client d392279, parser d7d865f. В отчёт добавлена пометка.
- <a id="d10"></a>**D10. Страницы `docs/pages/*`, уже поправленные 25.09.** 05-dashboard (донат 6 площадок с Pinterest,
  расположение компонентов), 08-landing (переключение navpill), 09-login («Запомнить меня»), 10-signup (текст ошибок),
  16-join (роли в ссылке), 17-welcome (тумблеры), 20-add-parsing (права запуска), 27-portal (`RequirePortal`),
  30-settings (пути WB). Действий не требуется.
- <a id="d11"></a>**D11. `CLAUDE.md`: «React 18».** `web:package.json:30-31` — `react` и `react-dom` `^19.3.0`. Поправить строку о стеке.

## Сводка

| Группа | Пунктов |
| --- | --- |
| A. Дефекты | 16 |
| B. Документация | 26 |
| C. Интерфейс обещает | 10 |
| D. Мелкое | 11 |
| **Всего** | **63** (из 82 исходных заметок после объединения дублей) |
