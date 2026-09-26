# Likee

Как SMIP собирает ролики и метрики аккаунтов Likee: откуда берутся данные, как устроены пагинация, защита от бана IP и классификация ошибок.

Проверено: 25.09.2026 по коду web 40fddfa, client d392279, parser d7d865f.
(На момент проверки worktree уже стояли на client `d392279` и parser `d7d865f`; коммиты после базовых меняют только YouTube и импорт таблиц — файлы Likee и общий worker не затронуты, `git diff --stat 2ab86e5 HEAD`.)

## 1. Кратко

Собираем ролики публичного аккаунта Likee: ссылку, дату, просмотры, лайки, комментарии, репосты, подпись и артикулы из подписи. Источник — **неофициальный веб-API** `api.like-video.com` (тот, которым пользуется сайт likee.video), без ключа и без платного посредника. Главное ограничение: API не документирован, может поменяться или забанить IP без предупреждения; вживую адаптер в этом сервисе не проверялся.

## 2. Провайдер и доступ

| Что | Значение |
| --- | --- |
| Провайдер | веб-API `https://api.like-video.com/likee-activity-flow-micro` (`parser:app/messengers/likee/api/core.py:26`) |
| Эндпоинты | `POST /official_website/WebView/getProfileDetail` — профиль; `POST /videoApi/getUserVideo` — лента; `POST /videoApi/getVideoInfo` — один ролик (`core.py:27-29`) |
| Ключ / токен | не нужен; заголовок только `content-type: application/json` (`core.py:54-61`) |
| Код площадки | `LK` (`parser:app/config/constants.py:39`, `client:app/config/constants.py:54`) |
| Прокси | `PROXIES` — общий пул через запятую для всех площадок (`parser:app/config/settings.py:76-81`) |
| Режим внешних запросов | `EXTERNAL_API_MODE` (`disabled` по умолчанию / `fixture` / `canary` / `production`) и `EXTERNAL_API_CANARY_DAILY_LIMIT` (1–10, по умолчанию 10) (`parser:app/config/settings.py:164-168`) |
| Стоимость | прямой оплаты провайдеру нет; платят за трафик прокси. Для пользователя каждая принятая версия метрик списывает кредиты (ADR-018, [`../../architecture/decisions/ADR-018-stable-profile-first-parsing-v2.md`](../../architecture/decisions/ADR-018-stable-profile-first-parsing-v2.md)) |

**Ворота внешних запросов.** Перед *каждой* HTTP-попыткой, включая повторы, вызывается `authorize_external_request("LK")` (`core.py:142`). В режиме `disabled` запрос запрещён, в `fixture` разрешён только с подменённым транспортом (тесты), в `canary` атомарно списывается одна попытка из суточной квоты площадки по московской дате, в `production` проходит без ограничений (`parser:app/services/external_api_policy.py:67-80`).

## 3. Как распознаётся ссылка и находится профиль

**В client (добавление аккаунта).** Хосты Likee: `likee.video`, `www.likee.video`, `l.likee.video` (`client:app/services/platform_hosts.py:12`). Профиль принимается только в форме `https://likee.video/@<username>` — ровно один сегмент пути, начинающийся с `@` (`client:app/services/social_url.py:39-42`, `:67-70`). Короткий хост `l.likee.video` отклоняется: по нему нельзя узнать аккаунт (`social_url.py:68-69`). Username приводится к нижнему регистру (`social_url.py:167`). Фронт повторяет то же правило (`web:src/lib/parsing-workflow.ts:127-128`).

**В parser.** Значение `account` из команды может быть:

1. username (`@name`, `name` или ссылка на профиль) — `normalize_username` (`parser:app/messengers/likee/service/likee_service.py:84-97`);
2. числом — это либо **публичный id** (yyuid — число, которое приложение Likee показывает пользователю), либо **внутренний uid** (число, которое понимает лента). По виду их не различить (`likee_service.py:132-157`).

**Канонический id — внутренний `uid`.** Лента `getUserVideo` принимает только его. Worker один раз разрешает `account` в uid через `get_user_id_from_user_name` и сохраняет его в состоянии задачи для этого `user_blogger_id`; следующие задачи идут сразу по uid (`parser:app/workers/content_parser.py:37-43`, `:193-205`). Разрешение числа: `getProfileDetail` понимает yyuid, но не uid — успешный ответ означает «это yyuid, вот его uid», «не найдено» — «это уже uid» (`likee_service.py:159-172`). Если по сохранённому числу лента пустая на первой странице, сервис один раз пробует перевести его как yyuid и повторяет запрос (`likee_service.py:278-293`).

**Ссылка на ролик** (для url_fallback): `https://likee.video/@<username>/video/<postId>` → `(username, postId)`; короткая `https://likee.video/v/<код>` → `("", код)` — автора в ней нет (`likee_service.py:178-196`). Каноническая ссылка, которую отдаёт парсер: `https://likee.video/@<likeeId>/video/<postId>` (`likee_service.py:174-176`).

## 4. Сбор ленты профиля

```mermaid
sequenceDiagram
  participant W as worker
  participant S as ServiceLikeeScraper
  participant L as api.like-video.com
  W->>S: get_all_info(uid, after_date)
  S->>L: getUserVideo {uid, count:50, lastPostId:""}
  L-->>S: videoList[50]
  S-->>W: ролики новее after_date (поштучно)
  S->>L: getUserVideo {lastPostId: postId последнего}
  L-->>S: videoList[] (пусто → конец)
```

- **Страница:** до 50 роликов (`count` зажат в 1…50, `core.py:239-255`; `PAGE_SIZE = 50`, `likee_service.py:50`).
- **Курсор:** `lastPostId` — `postId` последнего ролика предыдущей страницы; пустая строка — первая страница (`likee_service.py:309-316`).
- **Пауза** между страницами 0,3 с (`likee_service.py:52`, `:317`).
- **Если пришло имя, а не uid**, сначала читается профиль; приватный аккаунт — выход без ошибки (`likee_service.py:260-264`). Флаг `privateAccount` проверяется и на каждой странице ленты (`likee_service.py:275-277`).
- **Условия остановки** (`likee_service.py:272-317`):
  - пустая страница — конец ленты;
  - при `after_date > 0` — страница, на которой нет ни одного ролика новее `after_date`;
  - у последнего ролика нет `postId`;
  - курсор повторился — `ProviderTruncated("provider_repeated_cursor")` (типизированное «обрезано площадкой», см. раздел 8);
  - потребитель перестал читать — генератор закрывается, следующая страница не запрашивается (проверено тестом `test_likee_stops_upstream_after_consumer_closes`, `parser:tests/test_messangers/test_streaming_pagination.py:145`).
- **Пачки и лимит задачи.** Worker копит элементы и отправляет `content.parsed` порциями по 25 (`BATCH_SIZE = 25`, `content_parser.py:30`), ждёт `parse.batch_decision` на каждую. Лимит профиля за задачу — `profile_limit` (или устаревший `max_items`), не больше 30, по умолчанию 30 (`parser:app/rabbitmq/schemas.py:45-46`, `:93-95`). При достижении лимита задача завершается с `reason = max_items_reached` и `truncated = true` (`content_parser.py:352-359`, `:442-445`). Практический вывод: одна задача Likee обычно укладывается в первую страницу из 50.

## 5. Какие данные и метрики собираются

Маппинг — `process_video` (`likee_service.py:221-242`). Имена полей API менялись, поэтому читаются и новые camelCase, и старые snake_case.

| Поле `content.parsed` | Откуда в ответе Likee | Примечание |
| --- | --- | --- |
| `link` | `likeeId` + `postId` → `https://likee.video/@<likeeId>/video/<postId>` | без `likeeId` берётся username/uid задачи |
| `external_content_id` | `postId` из ссылки | worker берёт его из `link_parser` (`content_parser.py:334`) |
| `content_date` | `postTime` (или `uploadDate`, `publishedAt`) | секунды, миллисекунды или ISO; день по Москве (`likee_service.py:198-213`, `schemas.py:252`). Нет даты → `0` (1970-01-01) |
| `views` | `playCount` / `play_count` / `video_count` | всегда число: нет поля → `0`, не `null` |
| `likes` | `likeCount` / `like_count` | нет поля → `0` |
| `comments` | `commentCount` / `comment_count` | нет поля → `0` |
| `shares` | `shareCount` / `share_count` | у Likee репосты есть и собираются |
| `description` | `msgText`, иначе `title`, иначе `postLongDesc` | обрезается до 4096 символов |
| `article` | артикулы из `msgText` + `title` + `postLongDesc` | шаблоны — в `parser/docs/PARSING_CAPABILITIES.md`, раздел «Поиск артикулов» |
| `content_kind` | константа `"video"` | у Likee нет других типов публикаций |
| `is_remix` | не заполняется | всегда `null` |
| `followers_count` (в `parse.finished`) | `getProfileDetail` → `userinfo.fansCount` | отдельный запрос профиля после сбора; нет поля → `null`, а не `0` (`likee_service.py:117-130`) |

Важно: `0` в `views`/`likes`/`comments` может означать и «нет поля в ответе», и настоящий ноль — различить нельзя (`_as_int`, `likee_service.py:34-38`).

**Автор.** Каждому ролику ленты ставится `author_id = uid` и `author_verification = "payload"` (`likee_service.py:237-238`): worker сверяет `author_id` с `account`/сохранённым uid и отбрасывает чужое как `author_mismatch` (`content_parser.py:335-341`).

## 6. Добор по прямой ссылке (url_fallback)

**Что.** Если в команде есть `target_urls` (до 20 ссылок на ролики, хосты из allowlist, `schemas.py:47`, `:80-91`), после прохода по ленте worker добирает ролики, которых в ленте не оказалось.

**Как** (`content_parser.py:367-422`, `likee_service.py:342-401`):

1. `link_parser` достаёт `(username, postId)`. Если username в ссылке не совпадает ни с `account`, ни с сохранённым uid, ни с авторами уже собранных роликов — `author_mismatch` без запроса к Likee (`content_parser.py:383-393`).
2. Прямой запрос `getVideoInfo` по `postId`. Эндпоинт нестабилен: его ошибка не валит добор (`likee_service.py:347-357`).
3. Если ответ есть — автор берётся из `posterUid` (или `uid`) ответа.
4. Если нет — поиск ролика постранично по ленте автора (username из ссылки или `account`). У короткой ссылки `/v/<код>` автора нет, поэтому без прямого ответа — «не найдено» (`likee_service.py:366-368`).
5. **Проверка автора после ответа:** `author_id` из ответа сверяется с `account`, uid и авторами профиля; не совпал — `author_mismatch`, нет автора — `author_unverified` (`content_parser.py:396-405`). Элемент уходит с `collection_source = "url_fallback"`.

**Риски.** Хост `l.likee.video` проходит allowlist команды (`schemas.py:22`), но `link_parser` его не принимает (`likee_service.py:185`) — такая ссылка превратится в issue `parser_error`. Совпадает ли `<код>` короткой ссылки `/v/` с `postId` — **не проверено** (нет живых фикстур).

## 7. Повторы, таймауты, rate limit, прокси, квота canary

**Что / зачем.** Неофициальный API часто отвечает временными ошибками и банит IP; повторы и ротация прокси позволяют не терять задачу из-за одного сбоя.

**Как** (`core.py:130-229`):

| Ситуация | Поведение |
| --- | --- |
| HTTP 429 | повтор; пауза по `Retry-After` (нет заголовка — 5 с) |
| HTTP 408, 420, 5xx | повтор; пауза 0,5 → 1 → 2 с |
| сетевой сбой, пустое тело, битый JSON | повтор; пауза 0,5 → 1 → 2 с |
| HTTP 200 с `code` 50003 или 52010 («system busy») | повтор (`_RETRIABLE_API_CODES`, `core.py:30`, `:188-202`) |
| HTTP 200 с другим `code ≠ 0` | сразу `APIError(status_code=code)` |
| прочие 4xx | сразу `APIError`, без повтора |
| HTML вместо JSON | признак бана IP, см. ниже |

- Попыток — 3 (`max_retries=3`), таймаут запроса 15 с (`core.py:42-43`).
- Не больше 5 одновременных запросов к Likee на процесс — общий семафор (`core.py:15`, `:141`) и `max_connections=5` (`core.py:60`).

**Детектор бана IP и сдвиг прокси.** Ответ, тело которого начинается с `<!doctype` или `<html`, считается баном — у Likee других HTML-ответов нет, при этом статус может быть и 200, и 403 (`core.py:63-67`, `:145-147`). Счётчик серии — **общий для всех задач процесса** (атрибут класса `_ban_streak`, `core.py:34-37`): у каждой задачи свой клиент, и счётчик экземпляра не дорос бы до порога. После 5 HTML-ответов подряд вызывается `settings.proxy.rotate_proxy()`: указатель пула `PROXIES` сдвигается по кругу, HTTP-клиент пересобирается на новом адресе (`core.py:69-106`, `parser:app/config/settings.py:91-106`). Если адрес один или пул пуст — только предупреждение в лог. Любой нормальный JSON-ответ обнуляет серию (`core.py:157`). Если попытки кончились на HTML — `APIError(503)` → `platform_unavailable`.

**Риски.** Указатель пула живёт в памяти процесса до рестарта worker и **общий для всех площадок** — бан Likee сдвинет прокси и для Дзена (`settings.py:82`, `:92-93`).

**Квота canary.** В режиме `canary` каждая попытка (включая повторы и запрос профиля для подписчиков) списывает единицу из 10 в сутки на провайдера `LK`; превышение — `CanaryQuotaExceeded` → код `rate_limited` (`external_api_policy.py:76-80`, `parser:app/workers/errors.py:65-66`). При пагинации по 50 и 3 попытках на запрос 10 попыток хватает на 1 профиль + несколько страниц.

**Как проверить.** `test_html_ban_series_rotates_shared_proxy_pool_across_jobs` (`parser:tests/test_messangers/test_likee_parser.py:281`), `test_api_retries_temporary_likee_error` (`:258`), `test_external_api_policy.py:143-166` (ворота вызываются до сети).

## 8. Ошибки и их классификация

Код ошибки для `parse.failed` и для issues выбирает `classify_error` — сначала по типу исключения, потом по тексту (`parser:app/workers/errors.py:94-116`).

| Ситуация | Что делает код | Код | Что видит пользователь (web) |
| --- | --- | --- | --- |
| Профиль не найден (`userinfo` пуст) | `ValueError("Likee user not found")`, `core.py:234-236` | `account_not_found` | в карточке аккаунта — общий текст «Последний сбор завершился с ошибкой» (см. раздел 10) |
| Приватный аккаунт при сборе ленты | тихий выход, 0 роликов, **без ошибки** (`likee_service.py:262-264`, `:275-277`) | — | задача «завершена», роликов 0 |
| Приватный аккаунт при url_fallback | `ValueError("Likee account is private")`, `likee_service.py:377-378` | `parser_error` (маркера «private» в классификаторе нет) | «Не удалось обработать часть данных площадки» |
| Ролик не найден (url_fallback) | `ValueError("Likee video not found")` | `account_not_found` | общий текст issue |
| Бан IP, 5xx, сеть после всех попыток | `APIError(503)` | `platform_unavailable` | «Площадка временно недоступна» (`web:src/lib/safe-errors.ts:3`) |
| 429 после всех попыток | `APIError(429)` | `rate_limited` | «Площадка временно ограничила запросы…» |
| `code` 50003/52010 после всех попыток | `APIError(status_code=code)` — ≥ 500 | `platform_unavailable` | «Площадка временно недоступна» |
| Повтор курсора | `ProviderTruncated("provider_repeated_cursor")` | issue `provider_repeated_cursor`, `truncated = true` | «Выдача ограничена площадкой или лимитом задачи» (`web:src/components/ParsingJobStatus.tsx:74`) |
| Квота canary исчерпана | `CanaryQuotaExceeded` | `rate_limited` | как 429 |
| `EXTERNAL_API_MODE=disabled` | `ExternalAPIBlocked` | `provider_unavailable` | «Площадка временно недоступна» |
| Ролик другого автора | `AuthorMismatch` | `author_mismatch` | общий текст issue |

Правило задачи: если проход по ленте упал и за всю задачу (включая добор) не отправлено ни одного ролика — `parse.failed` с кодом ошибки ленты; если хоть что-то отправлено — `parse.finished` с `reason = partial_failure`, списком issues и `failed_items_count` (`content_parser.py:360-366`, `:426-431`). `ProviderTruncated` при уже отправленных роликах даёт `truncated = true`, а не ошибку; без единого ролика он тоже закончится `parse.failed` (`content_parser.py:426-427`).

## 9. Обновление метрик уже известных роликов (refresh)

Отдельного запроса «метрики по списку id» нет. Клиент передаёт `refresh_days` (0–90, по умолчанию 7 — `client:app/db/postgres/models/blogger_parsing_info.py:34`), и worker **опускает нижнюю границу одного прохода ленты** до полуночи по Москве дня «сегодня − `refresh_days`» (`content_parser.py:46-67`). Ролики окна приходят с текущими метриками как обычные элементы `content.parsed` после новых; ролики старше окна отбрасываются (`content_parser.py:328-329`). Для Likee это просто более длинная лента по курсору. Refresh платный — каждая принятая версия метрик списывает кредиты (ADR-018).

Ограничение: лимит 30 элементов на задачу общий для новых и обновляемых роликов — у активного автора окно refresh может не поместиться.

## 10. Известные ограничения и открытые вопросы

- **API неофициальный.** Адаптер перенесён из старого продукта и проверен только unit-тестами на ответах сохранённой формы (`parser/docs/PARSING_CAPABILITIES.md`, раздел «Ограничения»). Вживую — нет (canary не запускался, [`../../development/release-report-2026-09-25.md`](../../development/release-report-2026-09-25.md)).
- **Приватный аккаунт неотличим от пустого** при сборе ленты: задача успешна с 0 роликов, пользователь не узнаёт причину.
- **Коды ошибок parser не совпадают со словарём web.** Parser отдаёт `account_not_found`, `account_private`, `parser_error`; web знает `not_found`, `private_account` (`web:src/lib/safe-errors.ts:15-24`), client коды не переводит. Итог — общий текст вместо «аккаунт не найден».
- **`l.likee.video`** разрешён в allowlist, но не разбирается `link_parser` (раздел 6).
- **Регистр username.** Client приводит username к нижнему регистру; нечувствителен ли `getProfileDetail` к регистру — **не проверено**.
- **Закреплённые ролики** в ленте Likee: есть ли они и ломают ли остановку по `after_date` — **не проверено** (в коде обработки нет).
- `feed_batch.py` старого продукта (пакетное обновление метрик) не перенесён — см. раздел 7 [`../../product/project-memory.md`](../../product/project-memory.md) (запись о матрице MVP → SMIP). Открытых В-* именно по Likee нет.

## 11. Тесты и доказательства

| Файл | Что покрывает |
| --- | --- |
| `parser:tests/test_messangers/test_likee_parser.py` | код `LK` (`:55`), `link_parser` (`:68`, `:72`), нормализация username (`:86`), маппинг полей нового и старого API (`:90`, `:106`), курсор `lastPostId` и фильтр даты (`:122`), uid vs yyuid (`:137-188`), приватный профиль (`:190`), прямой lookup и откат к ленте (`:199`, `:211`), подписчики `null` (`:223`), полный путь адаптера на записанных ответах (`:231`), повтор 52010 (`:258`), `account_not_found` (`:271`), бан IP и ротация прокси (`:281`) |
| `parser:tests/test_messangers/test_streaming_pagination.py:145` | остановка пагинации при закрытии потребителя |
| `parser:tests/test_messengers/test_content_kind_contract.py:95`, `:165` | `content_kind = "video"` и в ленте, и в прямом lookup |
| `parser:tests/test_messengers/test_parser_adapters_contract.py:39-42` | адаптер соблюдает общий интерфейс `IByUsername` |
| `parser:tests/test_external_api_policy.py:143-166` | ворота `LK` вызываются до сетевого запроса |
| `parser:tests/fixtures/contracts/platform_target_hosts.v2.json` | согласованный с client allowlist хостов |

- Проверено по фикстурам: **да** — 25.09.2026 прогон `test_likee_parser.py`, `test_dzen_parser.py`, контрактных тестов, `test_external_api_policy.py`, `test_streaming_pagination.py`: 100 passed (порог coverage всего проекта при частичном прогоне ожидаемо не пройден).
- Проверено вживую: **нет** — canary не запускался.

## 12. Ключевые файлы

- `parser:app/messengers/likee/api/core.py:18-261` — HTTP-клиент: эндпоинты (`:26-29`), бан-детектор (`:63-106`), повторы (`:130-229`)
- `parser:app/messengers/likee/service/likee_service.py:47-401` — нормализация (`:74-97`), uid (`:132-172`), ссылки (`:174-196`), маппинг (`:221-242`), лента (`:253-317`), прямой lookup (`:342-401`)
- `parser:app/messengers/likee/parserByUsername.py:10-63` — адаптер `IByUsername`
- `parser:app/workers/content_parser.py:30`, `:37-67`, `:193-205`, `:230-447` — пачки, окно refresh, uid, профиль + url_fallback
- `parser:app/workers/errors.py:9-116` — коды ошибок
- `parser:app/services/external_api_policy.py:51-94` — ворота и квота canary
- `parser:app/config/settings.py:76-106`, `:164-168` — `PROXIES`, `EXTERNAL_API_MODE`
- `parser:app/rabbitmq/schemas.py:16-24`, `:245-272` — allowlist хостов, маппинг в `content.parsed`
- `client:app/services/social_url.py:67-70`, `client:app/services/platform_hosts.py:12`
- `web:src/lib/parsing-workflow.ts:12`, `:127-128`; `web:src/lib/safe-errors.ts:1-32`
