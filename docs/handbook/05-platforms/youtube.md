# YouTube

Как SMIP собирает ролики и метрики YouTube-канала: от ссылки в кабинете до строки в `content.parsed`.

Проверено: 25.09.2026 по коду web 40fddfa, client d392279, parser d7d865f.
Поверх этих коммитов учтены более свежие правки про ID канала: client `f42a138` (импорт из таблицы) и parser `e7bd4ea` (прямой ID канала); номера строк ниже взяты из рабочих копий client `d392279` и parser `d7d865f`.

## 1. Кратко

- Собираем все загрузки канала: ролики, Shorts и трансляции, которые попали в плейлист загрузок. Источник — официальный **YouTube Data API v3** (публичный API Google с ключом, без OAuth).
- Метрики ролика: просмотры, лайки, комментарии. Репостов API не отдаёт, поэтому `shares` всегда `0`.
- Главное ограничение — **дневная квота Google в единицах** на каждый ключ. Когда квота кончается на всех ключах, задача завершается с `rate_limited`.
- Shorts от обычного видео код **не отличает**: у всех роликов `content_kind = "video"`, а ссылка строится как `/shorts/<id>`.

## 2. Провайдер и доступ

| Что | Значение | Где в коде |
| --- | --- | --- |
| Провайдер | YouTube Data API v3 через библиотеку `aiogoogle` (`^5.17.0`) | `parser:app/messengers/youtube/api/core.py:3`, `parser:pyproject.toml:16` |
| Как подключаемся | `Aiogoogle(api_key=…)` + `discover("youtube", "v3")` (скачивание описания API) | `parser:app/messengers/youtube/api/core.py:35-39` |
| Ключи | `YOUTUBE_API_KEYS` — несколько ключей через запятую | `parser:app/config/settings.py:37-47` |
| Режим внешних запросов | `EXTERNAL_API_MODE` (`disabled` / `fixture` / `canary` / `production`), по умолчанию `disabled` | `parser:app/config/settings.py:165-168` |
| Суточный лимит canary | `EXTERNAL_API_CANARY_DAILY_LIMIT`, 1..10, по умолчанию 10 | `parser:app/config/settings.py:168` |
| Код площадки | `YT` (и в parser, и в client) | `parser:app/config/constants.py:36`, `client:app/config/constants.py:49` |

Значения ключей в справочник не пишем. Их описание есть в `parser/docs/OPERATIONS.md` (строка 49).

### Методы API и расход квоты

**Квота** — суточный лимит Google на ключ, считается в «единицах». За каждый вызов метода списывается фиксированное число единиц, и оно не зависит от объёма ответа. По умолчанию у ключа 10 000 единиц в сутки. Эта цифра взята из документации Google: в коде её нет, и на наших ключах её никто не проверял.

| Метод | Зачем | Параметры | Единиц за вызов | Где |
| --- | --- | --- | --- | --- |
| `channels.list(forHandle=@…)` | найти канал по @handle | `part=snippet` | 1 | `core.py:238-259` |
| `search.list(type=channel)` | запасной поиск канала по тексту | `maxResults=10` | **100** (по документации Google; в коде не указано) | `core.py:114-136` |
| `channels.list(id=…, part=snippet)` | проверить кандидата из поиска по `customUrl`/названию | — | 1 | `core.py:261-282`, вызов `youtube_service.py:229` |
| `channels.list(id=…, part=contentDetails)` | узнать id плейлиста загрузок (`relatedPlaylists.uploads`) | кэшируется в памяти клиента на время задачи | 1 | `core.py:157-179` |
| `playlistItems.list` | страница ленты | `maxResults=50`, `pageToken` | 1 | `core.py:182-191` |
| `videos.list(part=statistics)` | метрики пачкой до 50 id через запятую | — | 1 | `core.py:193-213`, `youtube_service.py:540-565` |
| `videos.list(part=snippet,statistics)` | один ролик по прямой ссылке | — | 1 | `core.py:215-236`, `youtube_service.py:637` |
| `channels.list(part=statistics)` | число подписчиков | — | 1 | `youtube_service.py:136` |

В коде стоимость «1 единица» записана только в комментариях: `youtube_service.py:411` и `:540`.

**Сколько стоит одна задача (оценка по коду).** Канал уже привязан по `channel_id`, в нём ≤ 50 новых роликов:
`contentDetails` (1) + `playlistItems` (1) + `videos.list` (1) + подписчики (1) = **4 единицы**. Каждые следующие 50 роликов добавляют ещё 2 единицы.
Первое разрешение имени через `forHandle` стоит 1 единицу. Если handle не найден и срабатывает запасной `search.list`, это до двух поисков (`@name` и `name`) = **200 единиц** плюс до 10 вызовов `channels.list` на каждый поиск.

### Ротация ключей

**Что.** Ключи из `YOUTUBE_API_KEYS` перебираются по кругу, когда на текущем ключе кончается квота.
**Как.** `_make_request` делает не больше N попыток, где N — число ключей (`core.py:76`). Ошибку квоты он узнаёт по тексту: `quotaExceeded`, `dailyLimitExceeded` или «quota … exceeded» (`core.py:51-58`). Тогда вызывается `rotate_key()` (`settings.py:69-73`), и запрос повторяется со следующим ключом. Любая другая ошибка пробрасывается сразу, без повтора (`core.py:94-95`). Когда ключи кончились, выбрасывается `RuntimeError("Квота YouTube исчерпана для всех настроенных API-ключей…")` (`core.py:110-112`).
**Риски.**
- Номер текущего ключа живёт только в памяти процесса (`_cur_idx`, `settings.py:44`). Он не сбрасывается в полночь по времени Google и не делится между процессами worker.
- С одним ключом `rotate_key()` возвращает `False`, и запрос не повторяется.
- Сетевые ошибки и 5xx не повторяются вообще: у YouTube нет своего цикла повторов.
**Как проверить.** `parser:tests/test_messengers/test_provider_api_contracts.py:170` (распознавание ошибки квоты); `parser:tests/test_rabbitmq/test_errors.py:29` (ошибка квоты → `rate_limited`).

## 3. Как распознаётся ссылка и находится профиль

### Client: ссылка на профиль → `(YT, username)`

`client:app/services/social_url.py:51-58`, функция `_youtube_username`:

| Ввод | Результат | Примечание |
| --- | --- | --- |
| `https://www.youtube.com/@Ve_ron_a` | `ve_ron_a` | handle, приводится к нижнему регистру |
| `https://youtube.com/channel/UCAbCdEf…` (24 символа) | `UCAbCdEf…` | **регистр сохраняется** (`social_url.py:162-167`, коммит `4969741`) |
| `https://youtube.com/c/SomeName` | `somename` | старый custom URL |
| `https://youtube.com/user/SomeUser` | `someuser` | старое имя пользователя |
| `https://youtu.be/…` | ошибка 422 | короткая ссылка ведёт на ролик, а не на канал (`social_url.py:52-53`) |
| `youtube.com/watch?v=…`, `/shorts/…` | ошибка 422 | ведёт не на профиль |

Хосты берутся из общего списка (allowlist) `client:app/services/platform_hosts.py:8`: `youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`. Такой же список есть в parser `parser:app/rabbitmq/schemas.py:18` и во фронтенде `web:src/test-fixtures/platform-target-hosts.json`. Во фронтенде ссылку на профиль проверяет `web:src/lib/parsing-workflow.ts:105-111`.

**Почему регистр ID канала важен.** ID вида `UC` + 22 символа чувствителен к регистру. Раньше client приводил всё к нижнему регистру, получался чужой или несуществующий ID, и привязка ломалась. Исправлено в двух местах:
- ссылки `/channel/…` — `client:app/services/social_url.py:162-167`;
- голый ID в импорте из таблицы — `client:app/services/sheet_import.py:32` и `:114`, коммит `f42a138`.

Доказательство: `client:docs/testing/youtube-channel-id-case.tdd.md`. Уже сохранённые ID в нижнем регистре этот фикс **не лечит**, их нужно проверять отдельно.

### Parser: username → `channel_id`

YouTube входит в `INTERNAL_ACCOUNT_ID_PLATFORMS` (`parser:app/workers/content_parser.py:37-43`). Поэтому имя разрешается в `channel_id` один раз, а результат сохраняется в состоянии parser для этого `user_blogger_id` (`content_parser.py:193-205`). Следующие задачи идут сразу по `channel_id`.

Порядок в `ServiceYouTubeScraper.get_channel_id` (`parser:app/messengers/youtube/service/youtube_service.py:143-334`):

1. Если строка похожа на ID канала (`UC…`, длина 24), она возвращается без запросов к API (`:162-163`, коммит `e7bd4ea`). Та же проверка есть в `get_all_info` (`:762-765`).
2. `channels.list(forHandle=@name)`. Это самый точный способ (`:175-188`). Любая ошибка здесь проглатывается, дальше работает поиск.
3. `search.list` по `@name`, затем по `name` (`:191-273`). Кандидаты проверяются так:
   - точное совпадение `channelTitle` после нормализации (NFKC, без `@`, casefold);
   - совпадение `customUrl` или названия из `channels.list(snippet)`;
   - «мягкое» совпадение по `difflib`. Оно принимается, если счёт = 1.0 или счёт ≥ 0.78 и отрыв от второго кандидата ≥ 0.15 (`:275-301`).
4. Если ничего не подошло, выбрасывается `ValueError("YouTube канал не найден…")` → `account_not_found`.

Риски:
- Ссылки `/c/` и `/user/` — это не handle. Для них `forHandle` может ничего не найти, и тогда работает дорогой и неточный `search.list` (100 единиц за вызов).
- Мягкое совпадение в теории может привязать похожий чужой канал. Порог 0.78 подобран в коде, вживую его никто не калибровал.

## 4. Сбор ленты профиля

```mermaid
sequenceDiagram
  participant W as worker (content_parser)
  participant S as ServiceYouTubeScraper
  participant G as YouTube Data API
  W->>S: get_all_info(channel_id, after_date)
  S->>G: channels.list(contentDetails) → uploads playlist id
  loop страницы по 50
    S->>G: playlistItems.list(pageToken)
    S->>G: videos.list(statistics, до 50 id)
    S-->>W: UserContentInfo по одному
  end
  W->>W: порция 25 → content.parsed → ждём parse.batch_decision
```

- **Лента** — плейлист загрузок канала `UU…` (`core.py:157-191`). Страница — 50 элементов (`maxResults=50`).
- **Метрики** запрашиваются одним `videos.list` на страницу, то есть 1 вызов на 50 роликов (`youtube_service.py:411-415`).
- **Условия остановки** (`youtube_service.py:351-454`):
  - первый ролик с `publishedAt` раньше `after_date` (`should_stop_processing`, `:456-467`). Лента считается упорядоченной от новых к старым;
  - нет `nextPageToken` — конец ленты (`:428-434`);
  - повтор уже виденного `pageToken` → `ProviderTruncated("provider_repeated_token")` (`:435-440`). Задача помечается `truncated`;
  - потолок глубины в worker: `effective_profile_limit` = `profile_limit`, иначе `max_items`, иначе **30** (`parser:app/rabbitmq/schemas.py:93-95`). При первом прогоне без даты client тоже ставит 30 (`client:app/services/parser_tasks.py:25`).
- **Порции.** Worker копит элементы и отправляет их пачками по 25 (`BATCH_SIZE`, `content_parser.py:30`). Следующая пачка не собирается, пока не пришло решение по текущей.
- Генератор выдаёт ролики постранично и прекращает запросы, как только потребитель закрыл его. Проверено тестом `parser:tests/test_messangers/test_streaming_pagination.py:76`.

Не проверено: `snippet.publishedAt` у элемента плейлиста — это, по документации Google, время **добавления в плейлист**. Для загрузок оно обычно совпадает с загрузкой ролика, но для отложенных публикаций и премьер может расходиться. На живых данных не сверялось.

## 5. Какие данные и метрики собираются

| Поле `ContentParsedItem` | Откуда | Примечание |
| --- | --- | --- |
| `link` | `https://www.youtube.com/shorts/<videoId>` | строится так для **любого** ролика (`youtube_service.py:516`, `:646`) |
| `external_content_id` | `videoId`, 11 символов | из `link_parser` (`parserByUsername.py:81-87`); регистр важен |
| `content_date` | `snippet.publishedAt` → календарный день по Москве | `youtube_service.py:485`, `parser:app/rabbitmq/schemas.py:251-252` |
| `views` | `statistics.viewCount` | нет в ответе → `0` (`safe_int`, `youtube_service.py:499-508`) |
| `likes` | `statistics.likeCount` | скрытые лайки → `0` |
| `comments` | `statistics.commentCount` | отключённые комментарии → `0` |
| `shares` | всегда `0` | см. ниже |
| `description` | `snippet.title` (заголовок) | `youtube_service.py:530`, `:685` |
| `article` | артикулы из `description + title` | `youtube_service.py:515`, `:652` |
| `content_kind` | всегда `"video"` | `youtube_service.py:68` |
| `is_remix` | `null` | YouTube его не заполняет |
| автор | `channel_id` из запроса (лента) или `snippet.channelId` (прямая ссылка); `author_verification = "payload"` | `youtube_service.py:69-71` |

**Почему `shares = 0`.** В YouTube Data API нет счётчика репостов. Поле `favoriteCount` устарело, всегда равно 0 и репостами никогда не было, поэтому код его сознательно не читает (`youtube_service.py:511-512`, `:666`). Проверено тестом `parser:tests/test_messangers/test_youtube_service.py:77`. На графиках ER и репостов YouTube всегда будет давать 0 репостов, и это не ошибка сбора.

**Shorts и обычное видео.** По коду тип не различается:
- `content_kind` у всех роликов `"video"`;
- ссылка всегда `/shorts/<id>`, даже для длинного ролика или записи трансляции.

Контракт `content_kind` («тип по надёжному признаку») это не нарушает: надёжного признака Shorts в ответе `playlistItems`/`videos.list` код не ищет. Проверено тестом `parser:tests/test_messengers/test_content_kind_contract.py:36-52`.

Не проверено: открывается ли ссылка `/shorts/<id>` для длинного ролика. По нашим наблюдениям YouTube перенаправляет такую ссылку на `/watch`, но живой проверки не было.

**Подписчики** берутся из `channels.list(part=statistics).subscriberCount`. Если канал скрывает подписчиков, возвращается `null`, и это не считается ошибкой (`youtube_service.py:129-141`). Worker запрашивает их один раз после сбора, с тайм-аутом 60 с. Любой сбой даёт `null` (`content_parser.py:208-227`).

## 6. Добор по прямой ссылке (url_fallback)

**Что.** Оператор может приложить до 20 ссылок на конкретные ролики (`target_urls`). Worker добирает их после ленты (`content_parser.py:368-422`).

**Как.**
1. `link_parser` вытаскивает `videoId` из `watch?v=`, `youtu.be/` или `shorts/` (`parserByUsername.py:80-89`). Для YouTube он возвращает `(video_id, video_id)`: автора из ссылки узнать нельзя.
2. Поэтому `_link_identity` оставляет владельца пустым (`content_parser.py:90-96`), и предварительная проверка автора пропускается (`_author_matches` с пустым owner → `True`, `content_parser.py:99-113`).
3. `get_content_info` вызывает `videos.list(snippet,statistics)` (`youtube_service.py:621-703`) и берёт `snippet.channelId` как автора.
4. Worker сверяет `channelId` с `channel_id` аккаунта (`content_parser.py:396-405`). Если не совпало → issue `author_mismatch` «Материал принадлежит другому аккаунту».
5. Удалённый или приватный ролик возвращается с пустым `items` → `ValueError("YouTube видео по ссылке не найдено или удалено")`.

Какие ссылки не поддерживаются (issue на ссылку, код `parser_error`):
- `youtube.com/live/<id>` и `youtube.com/embed/<id>`;
- `watch?feature=…&v=<id>`, когда `v` стоит не первым параметром.

Причина — регулярное выражение требует `watch?v=` сразу после пути (`parserByUsername.py:81`).

**Как проверить.** `parser:tests/test_messangers/test_youtube_parser.py:66`, `:114`; общие тесты fallback — `parser:tests/test_rabbitmq/test_parse_worker.py:1096`.

## 7. Повторы, таймауты, rate limit, прокси, квота canary

| Механизм | Поведение | Где |
| --- | --- | --- |
| Повторы | только при ошибке квоты: смена ключа, не больше N попыток (N — число ключей); сеть и 5xx не повторяются | `core.py:76-112` |
| Таймаут | в `__init__` задано `self.timeout = 30.0`, но оно **нигде не используется**. Реальный таймаут — значение по умолчанию в `aiogoogle` (не проверено) | `core.py:21` |
| Прокси | не используются: YouTube ходит напрямую | — |
| Rate limit Google (429 / `rateLimitExceeded`) | отдельно не обрабатывается. Если в тексте есть «rate limit», классификатор даст `rate_limited` | `parser:app/workers/errors.py:27`, `:109` |
| Canary | перед **каждым** обращением к Google вызывается `authorize_external_request("YT")`, включая `discover` при открытии клиента | `core.py:38`, `:89`; `parser:app/services/external_api_policy.py:83-94` |

**Квота canary.** Это защитный режим `EXTERNAL_API_MODE=canary`: не больше 10 попыток в сутки по Москве на площадку. Счётчик хранится в PostgreSQL parser, таблица `external_api_quotas`, и увеличивается атомарным upsert (`external_api_policy.py:27-48`, `:67-80`). Для YouTube одна задача по уже известному каналу съедает около **5 попыток**: discover, contentDetails, playlistItems, videos.list, подписчики. Значит, при лимите 10 в сутки проходит примерно 2 задачи. Тест подтверждает, что discover тоже считается: `parser:tests/test_messengers/test_provider_api_contracts.py:146` ожидает 9 вызовов гейта: 8 запросов + discover. Когда лимит превышен → `CanaryQuotaExceeded` → `rate_limited` (`errors.py:65-66`).

## 8. Ошибки и их классификация

Классификатор — `parser:app/workers/errors.py:94-116`. Сначала он смотрит на тип исключения, потом на текст всей цепочки исключений. Parser кладёт в `message` текст из `ERROR_MESSAGES` (`errors.py:9-19`), но web показывает не его, а свой безопасный текст по коду (см. поправку под таблицей).

| Ситуация | Что происходит в коде | `error_code` | Текст parser (`message`; web его не показывает) |
| --- | --- | --- | --- |
| Канал не найден (handle/поиск) | `ValueError("YouTube канал не найден…")` | `account_not_found` | «Юзернейм не был найден» |
| У канала нет плейлиста загрузок / канал не найден по id | `ValueError("Channel … not found")` в цепочке | `account_not_found` | то же |
| Квота исчерпана на всех ключах | `RuntimeError("Квота YouTube исчерпана…")` → маркер «квота» | `rate_limited` | «Площадка ограничила частоту запросов, повторится на следующем прогоне» |
| Canary-лимит на сутки | `CanaryQuotaExceeded` | `rate_limited` | то же |
| `EXTERNAL_API_MODE=disabled` | `ExternalAPIBlocked` | `provider_unavailable` | «Нет доступа к площадке…» |
| Неверный или пустой ключ | ошибка Google 400; текст «API key not valid» содержит маркер `api key` → `provider_unavailable` (**не проверено** на живом ответе) | `provider_unavailable`? | «Нет доступа к площадке…» |
| Повтор `pageToken` | `ProviderTruncated("provider_repeated_token")` | issue `provider_repeated_token`, `truncated=true` | «Площадка не позволила безопасно продолжить пагинацию» |
| Удалённый или приватный ролик по прямой ссылке | `ValueError("…не найдено или удалено")` → маркер «не найден» | issue `account_not_found` | «Юзернейм не был найден» — **текст вводит в заблуждение**: речь о ролике, а не об аккаунте |
| Прочее | — | `parser_error` | «Ошибка при парсинге аккаунта» |

> Поправка по коду web: колонка «Текст parser» — это `message` из `ERROR_MESSAGES` (`parser:app/workers/errors.py:9-19`). Web его не показывает: `last_error_code` аккаунта идёт через `safeAccountErrorMessage`, код задачи и issues — через `safeProviderIssueMessage` (`web:src/api/client.ts:435`, `:1430`, `:1439`). Для `account_not_found`, `account_private`, `parser_error`, `platform_unavailable`, `provider_unavailable` в карточке аккаунта будет общий текст «Последний сбор завершился с ошибкой», в issue — «Не удалось обработать часть данных площадки» (кроме `platform_unavailable`/`provider_unavailable`/`rate_limited`, у которых свои тексты, `web:src/lib/safe-errors.ts:1-13`).


Приватного канала в понятиях Data API нет. Недоступные ролики просто не попадают в плейлист или в ответ `videos.list`. Если для ролика из ленты `videos.list` не вернул статистику, в лог пишется предупреждение, а метрики становятся 0 (`youtube_service.py:494-497`).

Задача целиком падает (`parse.failed`), только если лента упала, ссылок для добора нет и ничего не отправлено (`content_parser.py:360-366`). Иначе ошибка попадает в `issues`, задача завершается `partial_failure`.

## 9. Обновление метрик уже известных роликов (refresh)

- Client передаёт `refresh_days`. По умолчанию это 7 дней из `blogger_parsing_info.refresh_days` (`client:app/db/postgres/models/blogger_parsing_info.py:34`), в команду оно уходит в `client:app/services/parser_tasks.py:269-283`.
- Parser расширяет нижнюю границу одного прохода ленты до полуночи по Москве дня «сегодня − `refresh_days`» (`content_parser.py:46-67`). Ролики из этого окна приходят заново с текущими метриками, как обычные элементы `content.parsed`.
- Отдельного запроса «метрики по списку id» нет: `videos.list` и так вызывается на каждую страницу ленты. Для YouTube окно в 7 дней стоит +1–2 единицы квоты на каждые 50 роликов в окне.
- В ClickHouse client версии одного ролика схлопываются по `(user_blogger_id, platform, external_content_id)` (`client:app/db/clickhouse/crud/analytics.py:94`).
- Потолок `profile_limit` (≤ 30) действует на весь проход, включая ролики окна. Если за неделю вышло больше 30 роликов, часть из них в этом проходе не обновится.

## 10. Известные ограничения и открытые вопросы

- Shorts и обычные ролики не различаются: `content_kind="video"`, ссылка `/shorts/…`. Лендинг обещает «Видео, Shorts, подписки» (`web:src/screens/Landing.tsx:280`), а разделения в данных нет.
- `shares` всегда 0: это ограничение API, а не баг.
- Старые `channel_id`, сохранённые в нижнем регистре до `4969741`, нужно проверить и поправить данными. Код этого не делает (`client:docs/testing/youtube-channel-id-case.tdd.md`).
- Номер текущего ключа не сохраняется и не синхронизируется между процессами worker.
- Нет повторов на сетевые сбои и 5xx; объявленный таймаут 30 с не применяется.
- Запасной `search.list` дорог (100 единиц) и неточен.
- Текст «Юзернейм не был найден» для удалённого ролика по прямой ссылке вводит в заблуждение.
- Живой canary не запускался, поэтому поведение на реальных ответах Google не подтверждено. См. ADR-018 в [project-memory](../../product/project-memory.md): «Profile-first job … gated canary». Отдельного пункта В-* про YouTube в памяти проекта нет.

## 11. Тесты и доказательства

| Файл | Что проверяет |
| --- | --- |
| `parser:tests/test_messangers/test_youtube_parser.py` | адаптер: лента, прямая ссылка, `link_parser`; `:86` — ID канала без поиска handle |
| `parser:tests/test_messangers/test_youtube_service.py:38` | один `videos.list` на страницу |
| `parser:tests/test_messangers/test_youtube_service.py:65` | пачки по 50 id |
| `parser:tests/test_messangers/test_youtube_service.py:77` | `shares` не читается из `favoriteCount` |
| `parser:tests/test_messengers/test_provider_api_contracts.py:146`, `:170`, `:181` | сборка запросов, кэш uploads, гейт canary, ошибки квоты и отсутствие uploads |
| `parser:tests/test_messengers/test_content_kind_contract.py:36` | `content_kind="video"` в ленте и по ссылке |
| `parser:tests/test_messangers/test_streaming_pagination.py:76` | остановка запросов после закрытия потребителя |
| `parser:tests/test_messangers/test_followers.py:119` | подписчики, скрытый счётчик → `null` |
| `parser:tests/test_rabbitmq/test_errors.py:29-30` | квота → `rate_limited`, канал не найден → `account_not_found` |
| `parser:tests/test_external_api_policy.py:149` | YouTube-клиент не выходит в сеть без разрешения гейта |
| `parser:docs/testing/youtube-channel-id-resolution.tdd.md` | доказательство RED/GREEN для прямого ID канала |
| `client:docs/testing/youtube-channel-id-case.tdd.md` | доказательство для регистра ID в client |

- Проверено по фикстурам: **да**. Все тесты работают на подменённом `aiogoogle` или `AsyncMock`, без сети.
- Проверено вживую: **нет**, canary не запускался.

## 12. Ключевые файлы

- `parser:app/messengers/youtube/parserByUsername.py:12-97` — адаптер `IByUsername`, `link_parser` (`:63-89`)
- `parser:app/messengers/youtube/api/core.py:10-282` — клиент Data API, ротация ключей (`:60-112`)
- `parser:app/messengers/youtube/service/youtube_service.py:143` — `get_channel_id`
- `parser:app/messengers/youtube/service/youtube_service.py:351` — `iter_videos`
- `parser:app/messengers/youtube/service/youtube_service.py:469` — `process_video`
- `parser:app/messengers/youtube/service/youtube_service.py:621` — `get_content_info`
- `parser:app/config/settings.py:37-73` — `YOUTUBE_API_KEYS`, `rotate_key`
- `parser:app/services/external_api_policy.py:51-94` — режимы и canary
- `parser:app/workers/content_parser.py:37`, `:230-447` — профиль, fallback, порции
- `parser:app/workers/errors.py:94` — классификация ошибок
- `client:app/services/social_url.py:51-58`, `:162-167` — разбор ссылки и регистр ID
- `client:app/services/sheet_import.py:32`, `:114` — ID канала в импорте из таблицы
- `client:app/services/platform_hosts.py:8` — allowlist хостов
- `web:src/lib/parsing-workflow.ts:105-111` — проверка ссылки на профиль во фронтенде
