# TikTok

Как SMIP собирает ролики и метрики TikTok-аккаунта: от ссылки в кабинете до строки в `content.parsed`.

Проверено: 25.09.2026 по коду web 40fddfa, client d392279, parser d7d865f.
Номера строк взяты из рабочих копий client `d392279` и parser `d7d865f`. Коммиты после указанных в строке выше касаются только YouTube и импорта таблицы, код TikTok они не меняют.

## 1. Кратко

- Собираем ленту публикаций аккаунта с метриками: просмотры, лайки, комментарии, репосты. Официального API нет. Источник — сторонний сервис на **RapidAPI** (это маркетплейс платных API-посредников), хост `tiktok-api23.p.rapidapi.com`.
- Профиль ищется по нику, после этого работа идёт по `secUid` — постоянному внутреннему id аккаунта TikTok.
- Главные ограничения: все запросы платные и по умолчанию выключены (`EXTERNAL_API_MODE=disabled`). Короткие ссылки `vm.`/`vt.tiktok.com` по добору не работают. Закрытый аккаунт от пустого на уровне кода не отличается.
- Живой canary (пробный прогон на реальном API с жёстким суточным лимитом) не запускался ни разу. Всё описанное ниже проверено только по коду и фикстурам.

## 2. Провайдер и доступ

| Что | Значение | Где в коде |
| --- | --- | --- |
| Провайдер | RapidAPI, хост `tiktok-api23.p.rapidapi.com`, заголовки `x-rapidapi-key` / `x-rapidapi-host` | `parser:app/messengers/tiktok/api/core.py:23` |
| Ключ | `TIKTOK_API_KEY` | `parser:app/config/settings.py:23-24` |
| Прокси | `PROXIES`: список через запятую, один пул на TikTok, Instagram, Threads, Likee и Дзен | `parser:app/config/settings.py:76-105` |
| Режим внешних запросов | `EXTERNAL_API_MODE` (`disabled` / `fixture` / `canary` / `production`), по умолчанию `disabled` | `parser:app/config/settings.py:164-168` |
| Суточный лимит canary | `EXTERNAL_API_CANARY_DAILY_LIMIT`: от 1 до 10, по умолчанию 10 | `parser:app/config/settings.py:168` |
| Код площадки | `TT` и в parser, и в client | `parser:app/config/constants.py:35`, `client:app/config/constants.py:48` |
| HTTP-клиент | httpx, таймаут 30 с, до 100 соединений | `parser:app/messengers/tiktok/api/core.py:24-29` |

Эндпоинты провайдера. Все вызовы — `GET`.

| Метод парсера | URL | Параметры | Зачем |
| --- | --- | --- | --- |
| `get_user_id` | `/api/user/info` | `uniqueId=<ник>` | `secUid` и подписчики (`core.py:91-105`) |
| `get_search_tt` | `/api/user/posts` | `secUid`, `count=35`, `cursor` (первый — `"0"`) | лента профиля (`core.py:107-128`) |
| `get_info_tiktok` | `/api/post/detail` | `videoId` | один ролик для добора по ссылке (`core.py:75-89`) |

Стоимость запроса и тариф подписки в коде не описаны, в репозиториях их нет. **Не проверено.**

## 3. Как распознаётся ссылка и находится профиль

**Ссылка на профиль (client).** Функция `parse_profile_url` принимает только точный хост из списка разрешённых хостов (allowlist) и путь из одного сегмента `@ник`:

- `https://tiktok.com/@Creator` → `("TT", "creator")`. Ник переводится в нижний регистр (`client:app/services/social_url.py:167`).
- `vm.tiktok.com` и `vt.tiktok.com` отклоняются: короткая ссылка не называет аккаунт (`client:app/services/social_url.py:45-48`).
- `tiktok.com/creator` без `@` и `tiktok.com/@creator/video/123` отклоняются: это не профиль (`client:tests/test_services/test_social_url_security.py:109-113`).

Web проверяет то же самое заранее, до отправки на сервер: `profilePlatformForUrl` (`web:src/lib/parsing-workflow.ts:98-101`).

**Разрешённые хосты для ссылок на ролики (`target_urls`).** Для TikTok это `tiktok.com`, `www.tiktok.com`, `vm.tiktok.com`, `vt.tiktok.com`. Список одинаковый в трёх местах:

- `client:app/services/platform_hosts.py:7`
- `parser:app/rabbitmq/schemas.py:17`
- `web:src/lib/parsing-workflow.ts:7`

Эталонная фикстура одна и та же во всех трёх репозиториях: `platform_target_hosts.v2.json` (web: `src/test-fixtures/platform-target-hosts.json`). Файлы побайтно совпадают.

**Канонический id аккаунта.** `client` отправляет в parser ник (`account`). Parser один раз превращает его в `secUid` через `/api/user/info` и сохраняет в своей таблице `parser_platform_accounts`. Ключ записи — `user_blogger_id` (`parser:app/workers/content_parser.py:193-205`, `parser:app/rabbitmq/job_state.py:228-245`). Следующие задачи берут `secUid` из этой таблицы. Поэтому смена ника в TikTok сбор не ломает, пока жив `secUid`.

- Строку считают готовым `secUid`, если она начинается с `MS4` и длиннее 50 символов. Тогда запрос `user/info` пропускается (`parser:app/messengers/tiktok/service/tik_tok_service.py:32-34`, `:506-509`).
- `secUid` берётся из `userInfo.user.secUid`. Если поля нет, возникает `ValueError("Не удалось получить secUid…")` (`tik_tok_service.py:99-106`).

**Канонический id ролика** (`external_content_id`) — числовой id видео из ссылки `…/@ник/video/<id>` (`parser:app/workers/content_parser.py:90-96`, `parser:app/messengers/tiktok/parserByUsername.py:77-83`).

## 4. Сбор ленты профиля

```mermaid
sequenceDiagram
  participant W as worker (content_parser)
  participant S as ServiceTikTokScraper
  participant R as tiktok-api23 (RapidAPI)
  W->>S: get_all_info(secUid, after_date)
  loop страницы по 35
    S->>R: GET /api/user/posts?secUid&count=35&cursor
    R-->>S: data.itemList, data.cursor, data.hasMore
    S-->>W: ролики по одному (streaming)
  end
  W->>W: пачки по 25, стоп на 30 (profile_limit)
```

- **Streaming.** Сервис отдаёт ролики по одному, не дожидаясь конца ленты. Worker собирает из них пачки по 25 (`BATCH_SIZE`). Если потребитель закрыл генератор, следующая страница не запрашивается (`tik_tok_service.py:225-292`, `parser:app/workers/content_parser.py:30`).
- **Курсор.** Первый запрос идёт с `cursor="0"`, следующий курсор берётся из `data.cursor` (`tik_tok_service.py:278-292`).
- **Условия остановки:**
  1. Пустой `itemList` — конец ленты (`:259-264`).
  2. Ответ `204` или пустое тело. Так TikTok сообщает о конце ленты, код превращает это в `{"itemList": [], "hasMore": false}`. Раньше такой ответ ронял задачу после десятков успешных страниц (`core.py:122-127`).
  3. Первый **незакреплённый** ролик с датой не позже `after_date`. На нём чтение сразу заканчивается (`should_stop_processing`, `:307-318`). Закреплённые (`isPinnedItem`) старые ролики пропускаются, но чтение не останавливают (`process_video`, `:334-337`).
  4. Нет курсора или `hasMore=false` (`:279-284`).
  5. Повтор курсора. Это исключение `ProviderTruncated("provider_repeated_cursor")`, то есть «выдача обрезана площадкой» (`:285-290`).
  6. Лимит глубины задачи — `profile_limit`, не больше 30 (`parser:app/rabbitmq/schemas.py:44-46`, `:94-95`). После него worker ставит `reason="max_items_reached"` и `truncated=true` (`content_parser.py:352-359`, `:442-445`).
- **Даты.** `createTime` переводится в московское время. Граница `after_date` строгая: ролик ровно на границе не берётся (`:316-318`, `:334-337`).

## 5. Какие данные и метрики собираются

| Поле `content.parsed` | Откуда в ответе провайдера | Примечание |
| --- | --- | --- |
| `link` | собирается как `https://www.tiktok.com/@{author.uniqueId}/video/{id}` | `tik_tok_service.py:345` |
| `external_content_id` | `id` из ссылки | регистр не важен, id числовой |
| `content_date` | `createTime` → дата по Москве | `parser:app/rabbitmq/schemas.py:251-252` |
| `views` | `stats.playCount` | нет поля → `0` (`:340-341`) |
| `likes` | `stats.diggCount` | нет поля → `0` |
| `comments` | `stats.commentCount` | нет поля → `0` |
| `shares` | `stats.shareCount` | нет поля → `0` |
| `description` | `desc` | обрезается до 4096 символов |
| `article` | артикулы из `desc` | `fetch_articles` |
| `is_remix` | не заполняется | всегда `null` |
| `content_kind` | константа `"video"` | `tik_tok_service.py:204` |
| `author_id` | `secUid`, **переданный в запрос**, а не поле автора из элемента ленты | `author_verification="payload"` (`:205-207`) |
| подписчики | `userInfo.statsV2.followerCount`: точное число строкой. Запасной путь — округлённое `stats.followerCount` | уходит в `parse.finished.followers_count` (`:133-151`) |

**Когда `0` на самом деле значит «нет данных».** Если провайдер не прислал счётчик, в поле попадает `0`, а не `null` (`:340-344`). Поэтому пустой счётчик в TikTok неотличим от настоящего нуля.

**`content_kind`.** Любая публикация TikTok помечается как `video`. Фото-карусели (photo mode) код не распознаёт: ссылка на них всё равно строится как `/video/<id>`. Какой `content_kind` провайдер на самом деле отдаёт для фото, **не проверено**.

Сохранённые в TikTok ролики (`collectCount`) и число подписок не собираются.

## 6. Добор по прямой ссылке (url_fallback)

**Что.** Если в запуск передали ссылки на ролики (`target_urls`, до 20 штук), parser после прохода по профилю отдельно запрашивает те из них, которых в профиле не было.

**Как:**

1. `link_parser` вытаскивает из ссылки `(ник, id видео)` по шаблону `tiktok\.com/@([^/]+)/video/(\d+)` (`parserByUsername.py:76-83`). Ссылки `vm.`/`vt.tiktok.com` дают `ValueError` «Short TikTok URLs not supported». Ссылки `/photo/…` и `m.tiktok.com/v/…` дают «Invalid TikTok URL format» (`:87-93`). Ошибка записывается в issue (запись об ошибке по одной ссылке) с `source="url_fallback"`, остальные ссылки продолжают обрабатываться (`content_parser.py:370-377`).
2. Ролик, который уже пришёл из профиля (та же пара `(TT, id)`), повторно не запрашивается (`:379-382`).
3. **Предварительная проверка автора.** Ник из ссылки (в нижнем регистре, без `@`) сверяется с `account` задачи, с `secUid` и с авторами, уже встреченными в профиле. Если не совпало, issue `author_mismatch` пишется без запроса к провайдеру (`:383-393`).
4. `GET /api/post/detail?videoId=…`. Если нет `itemInfo.itemStruct` или `createTime`, возникает `ValueError("…не найдено или удалено")` (`tik_tok_service.py:425-433`).
5. **Итоговая проверка автора.** `author_id` берётся из `itemStruct.author.secUid`. Если его нет, делается отдельный запрос `user/info` по нику (`:449-452`). Затем `author_id` сверяется с `secUid` аккаунта (`content_parser.py:396-405`). У элемента из добора `collection_source="url_fallback"` (`:406-410`).

**Риски.** Короткие ссылки из мобильного приложения (`vm.tiktok.com/…`) client принимает (хост разрешён), а parser по ним ничего не делает: пользователь увидит issue. Хост в allowlist есть, поддержки нет. Это расхождение.

## 7. Повторы, таймауты, rate limit, прокси, квота canary

Все три RapidAPI-площадки используют один декоратор `improved_api_call(platform="TT", max_retries=3)` (`parser:app/messengers/services/rapid/rate_limit_pass_decorator.py:45-262`).

| Ситуация | Поведение | Строки |
| --- | --- | --- |
| 2xx | успех | `:119-124` |
| 429 | ждать `Retry-After` (по умолчанию 5 с) и повторить. После 3-й попытки — `APIError(429)` | `:127-141` |
| 5xx, 408, 420 | пауза 1 с, затем 2 с, и повтор. После 3-й попытки — `APIError(status)` | `:144-158` |
| прочие 4xx | без повтора, `APIError(status)`. **Тело ответа не сохраняется** | `:161-174` |
| таймаут, сетевая ошибка, ошибка прокси | переход на следующий адрес `PROXIES` и повтор. После 3-й попытки — `APIError(503, "Network error")` | `:190-211`, `_switch_proxy` `:14-42` |

- **Таймаут** одного запроса — 30 с (`core.py:29`).
- **Прокси.** Пул общий на процесс. Указатель на текущий адрес живёт в памяти до рестарта worker, адрес в логи не пишется (`settings.py:84-105`).
- **Квота canary.** `authorize_external_request("TT")` вызывается внутри `api_request`, то есть **перед каждой попыткой, включая повторы** (`core.py:71`). В режиме `canary` одна попытка списывает одну единицу из суточного лимита в таблице `external_api_quotas`: 10 попыток на площадку за московские сутки (`parser:app/services/external_api_policy.py:27-48`, `:67-80`). Когда лимит кончился, возникает `CanaryQuotaExceeded`, а задача получает код `rate_limited`. В режиме `disabled` возникает `ExternalAPIBlocked`, код `provider_unavailable` (`parser:app/workers/errors.py:64-68`).
- **Цена одного запуска в попытках** (оценка по коду): `user/info` (только в первый раз) + страницы по 35 роликов (для 30 роликов — 1 страница) + ещё один `user/info` для подписчиков, если `secUid` уже был в таблице и кеш ответа пуст (`tik_tok_service.py:140-143`) + один `post/detail` на каждую ссылку добора. Живьём не измерено.

## 8. Ошибки и их классификация

Parser переводит исключение в код по всей цепочке причин: сначала по типу, потом по тексту (`parser:app/workers/errors.py:94-116`). В `client` код сохраняется как есть (`client:app/workers/parser_events_worker.py:535-539`). Текст сообщения parser для отдельных ошибок по ссылкам client обнуляет (`:131-135`), web показывает свой текст по коду.

| Ситуация | Что делает код | Код | Что видит пользователь (web) |
| --- | --- | --- | --- |
| Аккаунт удалён или заблокирован: `user/info` отвечает `statusCode=10221` | `ValueError("TikTok аккаунт удалён или заблокирован")`, обёрнутый в `RuntimeError("Неожиданная ошибка TikTok…")` (`tik_tok_service.py:95-97`, `:123-131`) | `account_banned` (по тексту) | «Аккаунт заблокирован на площадке» (`web:src/lib/safe-errors.ts:16`) |
| Ник не найден, `secUid` нет | `ValueError("Не удалось получить secUid…")` | `account_not_found` | **«Последний сбор завершился с ошибкой»**: web ждёт ключ `not_found`, а приходит `account_not_found` (`safe-errors.ts:19`) |
| Закрытый аккаунт | отдельной обработки нет. Вероятно, пустая лента → 0 материалов без ошибки. **Не проверено** | — | задача без материалов |
| Удалённый ролик по ссылке | `ValueError("…не найдено или удалено")`, или 404 от провайдера | issue `account_not_found` (по тексту «не найден») | «Не удалось обработать часть данных площадки» |
| 429 после повторов | `APIError(429)` | `rate_limited` | «Площадка временно ограничила запросы…» |
| 5xx, сеть | `APIError(≥500)` | `platform_unavailable` | «Площадка временно недоступна» |
| Подписка RapidAPI не оплачена или кончился месячный лимит | обычно 4xx (какой именно, **не проверено**). Тело ответа отбрасывается, поэтому маркеры «not subscribed» из `errors.py:41-48` не срабатывают | скорее всего `parser_error` | «Последний сбор завершился с ошибкой» |
| Повтор курсора | `ProviderTruncated` | issue `provider_repeated_cursor`, `truncated=true` | «Выдача ограничена площадкой или лимитом задачи» (`web:src/components/ParsingJobStatus.tsx:74`) |
| Лимит 30 | — | `reason=max_items_reached`, `truncated=true` | то же |

Ошибка профиля не валит задачу, если есть ссылки для добора или уже что-то отправлено. Задача падает (`parse.failed`), только если не собрано вообще ничего (`content_parser.py:360-366`, `:426-427`).

## 9. Обновление метрик уже известных роликов (refresh)

Отдельного запроса «обновить ролик по id» нет (ADR-007). При каждом запуске client передаёт `refresh_days` из настроек аккаунта, по умолчанию 7 (`client:app/db/postgres/models/blogger_parsing_info.py:34`). Worker опускает нижнюю границу прохода по ленте до полуночи по Москве дня «сегодня − `refresh_days`». Ролики в этом окне уходят в `content.parsed` повторно, уже со свежими метриками (`parser:app/workers/content_parser.py:46-67`, `:328-329`). Каждая принятая версия платная (ADR-018). Окно тоже ограничено 30 материалами на задачу: у аккаунта с большим числом публикаций за неделю часть окна не обновится.

## 10. Известные ограничения и открытые вопросы

- Короткие ссылки `vm`/`vt` для добора: хост разрешён, но не поддерживается (раздел 6).
- Фото-карусели помечаются как `video` со ссылкой `/video/…`. **Не проверено**, работает ли такая ссылка.
- Закрытый аккаунт и аккаунт без роликов не различаются.
- Ошибка подписки RapidAPI, скорее всего, покажется как общая ошибка (раздел 8).
- `author_id` в ленте — это запрошенный `secUid`, а не автор из элемента ленты. Подтверждение автора держится на том, что элемент пришёл из ленты этого аккаунта.
- Отсутствующий счётчик превращается в `0`. Это расходится с инвариантом 12 «ошибка источника — не ноль» ([project-memory](../../product/project-memory.md), раздел 3).
- `get_views_tiktok` и `info_from_link` в задачах не вызываются, их используют только тесты (`tik_tok_service.py:48-79`, `:380-412`).
- Живой canary не проводился (см. [release-report](../../development/release-report-2026-09-25.md), таблица «Площадки»).

## 11. Тесты и доказательства

| Файл | Что проверяет |
| --- | --- |
| `parser:tests/test_messengers/test_profile_service_contracts.py:66-111` | профиль и прямая ссылка сохраняют автора и метрики. 10221 → `RuntimeError`. 404 → «не найдено или удалено» |
| `parser:tests/test_messengers/test_provider_api_contracts.py:89` | ответ 204 — конец ленты |
| `parser:tests/test_messangers/test_tiktok_pagination_end.py` | 204 и нормальная страница |
| `parser:tests/test_messangers/test_streaming_pagination.py:36-73` | остановка после закрытия потребителя. Повтор курсора → truncation |
| `parser:tests/test_messangers/test_proxy_rotation.py` | переключение прокси при сетевом сбое |
| `parser:tests/test_messengers/test_content_kind_contract.py:164-171` | профиль и ссылка дают одинаковый `content_kind` |
| `parser:tests/test_external_api_policy.py:106`, `:141` | квота canary 10 в сутки. Все площадки проходят через проверку до обращения в сеть |
| `parser:tests/test_rabbitmq/test_errors.py:15-38` | 10221 → `account_banned`, 429 → `rate_limited` |
| `client:tests/test_services/test_social_url_security.py:80`, `:109-113` | форматы ссылок на профиль |

Фикстуры — словари прямо в тестах. Отдельных JSON-файлов с ответами TikTok нет, так что это синтетика по форме ответа, а не записанные живые ответы.

- **Проверено по фикстурам: да.** Прогон 25.09.2026 офлайн, `EXTERNAL_API_MODE=disabled`, набор тестов TikTok/Instagram/Threads и общих: 286 passed. Порог покрытия 80 % на частичном наборе ожидаемо не пройден.
- **Проверено вживую: нет.** Canary не запускался.

## 12. Ключевые файлы

- `parser:app/messengers/tiktok/api/core.py:23` — хост. `:75-128` — три эндпоинта.
- `parser:app/messengers/tiktok/service/tik_tok_service.py:81-131` — `secUid`, 10221. `:225-292` — пагинация. `:307-368` — стоп и разбор ролика. `:414-487` — прямая ссылка.
- `parser:app/messengers/tiktok/parserByUsername.py:62-93` — `link_parser`.
- `parser:app/messengers/services/rapid/rate_limit_pass_decorator.py:45-262` — повторы и прокси.
- `parser:app/services/external_api_policy.py:51-94` — режимы и квота canary.
- `parser:app/workers/content_parser.py:230-447` — профиль, пачки по 25, добор, truncation.
- `parser:app/workers/errors.py:9-116` — коды ошибок.
- `parser:app/rabbitmq/schemas.py:16-24` — allowlist хостов. `:94-95` — лимит 30.
- `client:app/services/social_url.py:45-48`, `:167` — ссылка на профиль.
- `client:app/services/parser_tasks.py:102-122` — нормализация `target_urls`.
- `web:src/lib/parsing-workflow.ts:6-14`, `:98-101` — хосты и проверка профиля на фронте.
- `web:src/lib/safe-errors.ts:1-32` — тексты ошибок.
