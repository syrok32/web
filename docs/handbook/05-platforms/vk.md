# VK

Как SMIP собирает публикации со стены VK (человека или сообщества) и их метрики.

Проверено: 25.09.2026 по коду web 40fddfa, client d392279, parser d7d865f.
Номера строк сверены с рабочими копиями client `d392279` и parser `d7d865f`. Файлы VK с `2ab86e5` не менялись.

## 1. Кратко

- Лентой профиля считается **стена** (`wall.get`) владельца — человека или сообщества. Собираются все посты со счётчиком просмотров: и посты с видео или клипом, и обычные текстовые посты.
- Провайдер — официальный VK API `https://api.vk.ru/method`, версия `5.251`, с одним токеном `VK_API_KEY`.
- Главное ограничение: раздел «Видео/Клипы» сообщества отдельно не читается. Клип, который не попал на стену, в сбор не попадёт. Добрать его можно только по прямой ссылке.

## 2. Провайдер и доступ

| Что | Значение | Где в коде |
| --- | --- | --- |
| API | VK API, `base_url = https://api.vk.ru/method`, `v = 5.251` | `parser:app/messengers/vk/vk_api/api/core.py:15`, `:23` |
| Почему 5.251 | с этой версии VK отдаёт полное описание видео или клипа. В старых версиях оно обрезалось примерно до 243 символов, и артикулы в конце терялись | `core.py:12-15` |
| Авторизация | заголовок `Authorization: Bearer <VK_API_KEY>` | `core.py:55-60` |
| Переменная окружения | `VK_API_KEY` (один токен, ротации нет) | `parser:app/config/settings.py:19-20` |
| Режим внешних запросов | `EXTERNAL_API_MODE`, `EXTERNAL_API_CANARY_DAILY_LIMIT` | `parser:app/config/settings.py:165-168` |
| Код площадки | `VK` | `parser:app/config/constants.py:34` |
| Стоимость | в коде не описана; официальный API оплаты не требует | — |

Не проверено: какой тип токена нужен, сервисный или пользовательский. Код просто передаёт строку. От типа токена зависит, какие стены отдаёт `wall.get`.

Какие методы вызываются:

| Метод | Зачем | Где |
| --- | --- | --- |
| `wall.get(domain, offset, count=100)` | лента профиля | `parser:app/messengers/vk/vk_api/api/wall.py:6-21` |
| `wall.getById(posts=<owner>_<post>)` | один пост по прямой ссылке | `wall.py:23-36` |
| `video.get(videos=<owner>_<video>)` | клип или видео по прямой ссылке, если это не пост | `wall.py:38-55` |
| `users.get(fields=domain,followers_count)` | подписчики человека | `parser:app/messengers/vk/vk_api/api/users.py:6-20` |
| `groups.getById(group_ids, fields=members_count)` | участники сообщества | `parser:app/messengers/vk/vk_api/api/groups.py:6-20` |
| `newsfeed.search` | поиск по ключевому слову (`parserByKeyword`). Worker профиля его **не использует** | `parser:app/messengers/vk/vk_api/api/newsfeed.py:7-23` |

## 3. Как распознаётся ссылка и находится профиль

### Client: ссылка → `(VK, username)`

`client:app/services/social_url.py:73-87` (`_vk_username`) и константы `:26-34`.

| Ввод | Результат | Почему |
| --- | --- | --- |
| `https://vk.com/millasha666` | `millasha666` | короткое имя |
| `https://vk.com/club240569779`, `/public123`, `/id744012181` | `club240569779`, … | числовые адреса проходят как есть |
| `https://vk.com/clips/somebody` | `somebody` | `clips`, `video`, `audio`, `wall`, `photo`, `im`, `feed` — служебные разделы, автор стоит **следующим** сегментом (`:29`, `:77-84`) |
| `https://vk.com/wall-1_2`, `/clip-1_2`, `/video-1_2` | 422 | это ссылка на материал, а не на профиль (`:30-33`, `:75-76`) |
| `vk.com/away.php`, `vk.com/share.php` | 422 | служебные страницы |

После разбора имя обрезается по краям и приводится к нижнему регистру (`social_url.py:167`). Разрешённые хосты: `vk.com`, `www.vk.com`, `vk.ru`, `www.vk.ru` (`client:app/services/platform_hosts.py:10`, то же в `parser:app/rabbitmq/schemas.py:20`). Хоста `vkvideo.ru` в списке **нет**, поэтому такие ссылки не принимаются ни как профиль, ни как `target_urls`. Во фронтенде те же правила продублированы в `web:src/lib/parsing-workflow.ts:116-126`.

### Parser: канонический идентификатор

VK **не входит** в `INTERNAL_ACCOUNT_ID_PLATFORMS` (`parser:app/workers/content_parser.py:37-43`). Имя из client в числовой id не превращается: `account` сразу уходит в `wall.get` как параметр `domain` (`content_parser.py:193-196`, `wall.py:13-18`). Проверено тестом `parser:tests/test_rabbitmq/test_parse_worker.py:306`.

**`owner_id`** — числовой id владельца стены в VK. У человека он положительный (`744012181`), у сообщества отрицательный (`-155464693`). Parser берёт его из каждого поста и записывает автором материала (`author_id`). Из него же строится ссылка `vk.com/wall<owner_id>_<post_id>`.

Не проверено: примет ли `wall.get` в параметре `domain` строки вида `id744012181`, `club240569779`, `public123`. Код передаёт их без преобразования, тестов на это нет.

## 4. Сбор ленты профиля

```mermaid
flowchart TD
  A["wall.get domain=account, count=100, offset"] --> B{"пост старше after_date?"}
  B -- "да, закреплён" --> C["пропустить, читать дальше"]
  B -- "да, не закреплён" --> D["стоп"]
  B -- нет --> E{"есть views у поста или у вложенного видео?"}
  E -- нет --> F["пропустить"]
  E -- да --> G["_parse_post → UserContentInfo"]
  G --> H["worker: порции по 25, потолок profile_limit"]
  C --> B
```

- **Страницы.** Пагинация по `offset`: после каждой страницы `offset += 100` (`core.py:110-111`). Пустой `items` означает конец стены (`core.py:100-101`). Ветка `next_from` в общем цикле (`core.py:115-117`) нужна только для `newsfeed.search`.
- **Порядок и `after_date`.** Стена идёт от новых постов к старым. Чтение останавливается на первом **незакреплённом** посте, у которого `date < after_date` (`parser:app/messengers/vk/vk_api/services/wall.py:26-31`).
- **Закреплённые посты.** Закреплённый пост (`is_pinned`) стоит на стене первым, даже если он старый. Если по нему остановиться, свежие посты под ним потеряются, поэтому старый закреплённый пост пропускается и чтение продолжается (`wall.py:27-30`). Проверено тестом `parser:tests/test_messangers/test_vk_services.py:105`.
- **Фильтр по просмотрам.** В сбор идут только посты, у которых есть `views` у самого поста или у вложенного видео (`wall.py:33-35`). Посты без счётчика просмотров пропускаются молча.
- **Потолок и порции.** В worker действует общий потолок `effective_profile_limit`, по умолчанию 30 (`parser:app/rabbitmq/schemas.py:93-95`). Элементы отправляются порциями по 25 (`content_parser.py:30`). Когда потолок достигнут, генератор закрывается (`aclosing`, `wall.py:23`), и следующие страницы не запрашиваются.
- **Защиты от повтора курсора нет.** В отличие от YouTube, TikTok и Дзена, для VK нет `ProviderTruncated`: пагинация по offset не может «застрять» на одном курсоре.

### Почему выдаются посты стены, а не «видео»

Единственный источник ленты в коде — `wall.get`, отдельного чтения раздела видео или клипов нет. Поэтому:

- пост с вложенным видео или клипом превращается в материал с `content_kind="video"` и ссылкой на **пост** (`vk.com/wall<owner>_<id>`), а не на видео (`parserByUsernameServices.py:82-107`);
- текстовый пост с просмотрами тоже собирается: `content_kind="post"` (`:109-124`);
- репост чужой записи на стене собирается как пост владельца стены. Вложения репоста лежат в `copy_history`, а этот массив код не читает, поэтому такой репост считается текстовым постом. Вывод сделан по коду, тестом не покрыт.

Фронтенд называет площадку «VK Видео» (`web:src/components/Filters.tsx:13`, `web:src/screens/Account.tsx:46`), а лендинг обещает «Клипы и сообщества» (`web:src/screens/Landing.tsx:282`). Фактически в данных есть и обычные посты.

## 5. Какие данные и метрики собираются

Разбор поста — `parser:app/messengers/vk/vk_api/services/parserByUsernameServices.py:74-126`. Берётся только **первое** вложение типа `video`.

| Поле | Пост с видео или клипом | Текстовый пост | Примечание |
| --- | --- | --- | --- |
| `link` | `https://vk.com/wall<owner_id>_<post_id>` | то же | `:94`, `:112` |
| `external_content_id` | `post_id` (без `owner_id`) | то же | `link_parser`, `parser:app/messengers/vk/vk_api/parserByUsername.py:52-61` |
| `views` | `video.views`, нет → `0` | `post.views.count` | `:93`, `:111` |
| `likes` | `post.likes.count` | `post.likes.count` | `:96`, `:113` |
| `comments` | `video.comments`, нет → `0` | `post.comments.count` | `:97`, `:114` |
| `shares` | `post.reposts.count` | `post.reposts.count` | `:98`, `:115` |
| `content_date` | `video.date` → день по Москве | `post.date` | `:95`, `:113` |
| `description` | текст поста, иначе название видео, иначе описание | текст поста | `:101`, `:119` |
| `article` | артикулы из описания видео + текста поста | из текста поста | `:87-91`, `:110` |
| `content_kind` | `"video"` | `"post"` | `:102`, `:120` |
| автор | `str(post.owner_id)`, в ленте `author_verification="profile_feed"` | то же | `:99-100`; `parserByUsername.py:42-44` |

### Как считаются просмотры

- **Пост с видео.** Берутся просмотры **видео** (`video.views`), а не поста. Если у видео нет счётчика (ещё обрабатывается или недоступно), записывается `0`, даже если у самого поста просмотры есть. Проверено тестом `parser:tests/test_messangers/test_vk_services.py:128`: у поста `views.count=50`, у видео счётчика нет, в результате `views=0`.
- **Текстовый пост.** Берутся просмотры поста, `post.views.count`.
- **Прямая ссылка на клип через `video.get`.** Берутся просмотры видео, `video.views` (`parserByUsernameServices.py:140`).

Комментарии у поста с видео тоже считаются по видео, а лайки и репосты — по посту. Это смешанная модель: метрики одного материала приходят из двух объектов VK.

**Дата.** У поста с видео `published` берётся из `video.date`, то есть из даты загрузки ролика (`:95`), а фильтр `after_date` смотрит на `post.date` (`wall.py:26`). Клип, загруженный раньше и опубликованный на стене позже, получит раннюю `content_date`. При обновлении метрик worker отбрасывает такие материалы как старые, если `published < refresh_since` (`content_parser.py:328-329`). На данных это не проверялось.

**Подписчики** (`parser:app/messengers/vk/vk_api/services/profile.py:29-73`):
- у сообщества (`club…`, `public…` или отрицательный id) — `groups.getById.members_count`;
- у человека — `users.get.followers_count`;
- если `users.get` не узнал короткое имя, оно пробуется как сообщество (`:71-73`).

Проверено тестом `parser:tests/test_messangers/test_followers.py:40`.

## 6. Добор по прямой ссылке (url_fallback)

**Как.**
1. `link_parser` ищет в ссылке `(-?\d+)_(\d+)` и возвращает `(owner_id, post_id)` (`parserByUsername.py:52-61`). Подходят `wall-1_2`, `clip-1_2`, `video-1_2` и `?w=wall-1_2`.
2. **Предварительная проверка автора** (`parser:app/workers/content_parser.py:383-393`). `owner_id` из ссылки должен совпасть с одним из трёх значений:
   - `account` (это короткое имя, например `millasha666`);
   - `account_id` (для VK это тот же `account`);
   - одним из `owner_id`, встреченных в ленте этого же прохода (`profile_owners`, `:341`).
3. `get_content_info`: сначала `wall.getById`. Если пусто — `video.get`: для клипа id в ссылке — это id **видео**, а не поста (`parserByUsernameServices.py:61-72`, `wall.py:38-55`).
4. После загрузки `owner_id` материала сверяется ещё раз (`content_parser.py:396-405`).

**Важное следствие (выведено из кода, отдельного теста для VK нет).** Короткое имя вроде `millasha666` никогда не равно числовому `owner_id`. Значит, ссылка на пост пройдёт проверку автора, только если в этом же прогоне лента отдала хотя бы один пост этого владельца. Если лента пустая или упала (например, все посты старше `after_date`), каждая ссылка получит issue `author_mismatch` «Материал принадлежит другому аккаунту». Даже для ссылок вида `id…` и `club…` строка `id744012181` ≠ `744012181`, а `club123` ≠ `-123`.

Если материал удалён или не найден, `get_content_info` выбрасывает `RuntimeError("content not found: …")` (`parserByUsernameServices.py:72`). Классификатор видит маркер «not found» и ставит issue `account_not_found` с текстом parser «Юзернейм не был найден», хотя речь о посте (в web это превращается в общий «Не удалось обработать часть данных площадки», `web:src/lib/safe-errors.ts:26-28`).

**Риск дублей.** Для клипа по ссылке `clip<owner>_<video_id>` `external_content_id` равен id видео, а для поста в ленте — id поста. Один и тот же клип может попасть в данные дважды: как пост со стены и как клип по ссылке. Кроме того, id постов и id видео — разные пространства номеров, и в теории они могут совпасть внутри одного аккаунта.

## 7. Повторы, таймауты, rate limit, прокси, квота canary

| Механизм | Лента (`_get_response_many`) | Одиночный запрос (`_get_response_one`) |
| --- | --- | --- |
| Какие ошибки повторяются | все, кроме постоянных `5, 15, 18, 30, 100, 113, 200, 203` (`core.py:18`, `:86-94`) | **только 6** (Too many requests), остальные падают сразу (`core.py:134-142`) |
| Сколько повторов | до 9 попыток (`_retry_bound = 9`), пауза 1 с (`core.py:28-29`) | то же |
| Таймаут HTTP | 30 с (`core.py:35`, `:82`) | 30 с, задан на клиенте (`core.py:39-42`) |
| Прокси | нет | нет |

Постоянные коды — ошибки, которые повтор не исправит:

| Код | Смысл |
| --- | --- |
| 5 | неверный токен |
| 15, 30, 200, 203 | доступ закрыт |
| 18 | страница удалена или заблокирована |
| 100, 113 | неверные параметры или id |

Эти пояснения взяты из комментария в коде, `core.py:16-17`.

Коды 9 (flood control) и 29 (rate limit reached) в ленте повторяются до 9 раз как «временные». В одиночных запросах они сразу приводят к ошибке.

HTTP-статус не проверяется: сразу вызывается `response.json()` (`core.py:85`). Если VK ответит не JSON (HTML-страница, 5xx без тела), получится ошибка разбора → вероятно `parser_error`. Это **не проверено**.

**Canary.** `authorize_external_request("VK")` вызывается перед **каждой** попыткой, включая повторы (`core.py:77`, `:126`). В режиме `canary` (10 попыток в сутки на площадку) обычная задача тратит 2–3 попытки: `wall.get` плюс подписчики. Но одна неудачная задача с кодом 10 может потратить 9 попыток на повторы. Проверено тестом `parser:tests/test_external_api_policy.py:148`, `:178-181`.

## 8. Ошибки и их классификация

VK возвращает ошибку в теле ответа `{"error": {"error_code": N, "error_msg": …}}`. Код превращает её в `VKAPIError` с полем `error_code` (`parser:app/messengers/errors/baseErrors.py:26-33`). Классификатор смотрит на код (`parser:app/workers/errors.py:21-24`, `:71-80`), а если код ничего не дал — на текст.

| Код VK | Повторяется в ленте? | `error_code` задачи | Текст parser (`message`; web его не показывает) |
| --- | --- | --- | --- |
| 15, 30, 200, 203 | нет | `account_private` | «Аккаунт закрыт — контент доступен только участникам» |
| 18 | нет | `account_banned` | «Аккаунт удалён или заблокирован» |
| 113 | нет | `account_not_found` | «Юзернейм не был найден» |
| 6 | да, до 9 раз | `rate_limited` | «Площадка ограничила частоту запросов, повторится на следующем прогоне» |
| 9, 29 | да, до 9 раз | `rate_limited` | то же |
| 5 (токен), 100 (параметры) | нет | по тексту; скорее всего `parser_error` (**не проверено**) | «Ошибка при парсинге аккаунта» |
| 10 (internal server error) и прочие | да, до 9 раз | `platform_unavailable` (по маркеру «server error») | «Временный сбой платформы, повторится на следующем прогоне» |
| canary-лимит | — | `rate_limited` | то же, что для 6 |
| `EXTERNAL_API_MODE=disabled` | — | `provider_unavailable` | «Нет доступа к площадке…» |
| пост нельзя разобрать (нет `likes` и т. п.) | — | `parser_error` | «Ошибка при парсинге аккаунта» |

> Поправка по коду web: колонка «Текст parser» — это `message` из `ERROR_MESSAGES` (`parser:app/workers/errors.py:9-19`). Web его не показывает: `last_error_code` аккаунта идёт через `safeAccountErrorMessage`, код задачи и issues — через `safeProviderIssueMessage` (`web:src/api/client.ts:435`, `:1430`, `:1439`). Для `account_not_found`, `account_private`, `parser_error`, `platform_unavailable`, `provider_unavailable` в карточке аккаунта будет общий текст «Последний сбор завершился с ошибкой», в issue — «Не удалось обработать часть данных площадки» (кроме `platform_unavailable`/`provider_unavailable`/`rate_limited`, у которых свои тексты, `web:src/lib/safe-errors.ts:1-13`).


Проверено тестом `parser:tests/test_rabbitmq/test_errors.py:15-21`, `:35`. Сквозной пример «закрытая стена → `account_private`» — `parser:tests/test_rabbitmq/test_parse_worker.py:793`.

Задача падает целиком (`parse.failed`), только если лента упала, ссылок для добора нет и ничего не отправлено (`content_parser.py:360-366`). В остальных случаях ошибка записывается в `issues`, и задача завершается `partial_failure`. Усечения (truncated) у VK не бывает.

## 9. Обновление метрик уже известных роликов (refresh)

- Client передаёт `refresh_days`, по умолчанию 7 (`client:app/db/postgres/models/blogger_parsing_info.py:34`, `client:app/services/parser_tasks.py:269-283`).
- Parser сдвигает `after_date` одного прохода `wall.get` до полуночи по Москве дня «сегодня − `refresh_days`» (`content_parser.py:46-67`). Посты из окна приходят заново с текущими счётчиками. `wall.getById` для этого не нужен: id всё равно берутся со стены (`parser/docs/PARSING_CAPABILITIES.md`, раздел «Обновление метрик недавних материалов»).
- Версии одного материала в ClickHouse схлопываются по `(user_blogger_id, platform, external_content_id)` (`client:app/db/clickhouse/crud/analytics.py:94`).
- Потолок `profile_limit` (≤ 30) распространяется и на материалы окна.
- Метрики ссылок, добавленных через `url_fallback`, сами не обновляются. Они обновятся, только если пост попадёт в окно ленты или ссылку передадут снова. Вывод по коду.

## 10. Известные ограничения и открытые вопросы

- Раздел «Видео/Клипы» отдельно не читается: собирается только то, что есть на стене.
- Просмотры поста с видео берутся у видео. Если у видео нет счётчика, в данных будет 0 при ненулевых просмотрах поста.
- Дата поста с видео берётся из `video.date`, а граница — из `post.date`.
- Добор по ссылке фактически работает, только если лента того же прогона отдала посты этого владельца (см. раздел 6).
- `external_content_id` = только `post_id` или только `video_id`. Возможны дубли одного клипа.
- Один токен, без ротации и без прокси.
- Коды 9 и 29 не повторяются в одиночных запросах.
- Название «VK Видео» в интерфейсе не соответствует данным: в них есть и текстовые посты.
- Пункта В-* про VK в [project-memory](../../product/project-memory.md) нет. Живой canary не запускался (ADR-018: «gated canary», реализация впереди).

## 11. Тесты и доказательства

| Файл | Что проверяет |
| --- | --- |
| `parser:tests/test_messangers/test_vk_services.py:58` | постоянные коды 5, 15, 18, 30, 100, 113 не повторяются |
| `…:69` | код 6 повторяется |
| `…:83` | временная ошибка (10) падает после лимита повторов |
| `…:94` | `_get_response_one` выбрасывает типизированную ошибку |
| `…:105` | остановка на первом старом посте, старый закреплённый пост пропускается |
| `…:119` | без `after_date` читаются все страницы |
| `…:128` | видео без счётчиков → 0 |
| `parser:tests/test_messangers/test_vk_api.py` | адаптер и `link_parser` (`:96`, `:104`) |
| `parser:tests/test_messengers/test_content_kind_contract.py:191` | пост с видео и клип по ссылке — `video` |
| `parser:tests/test_messangers/test_followers.py:40` | подписчики человека и сообщества |
| `parser:tests/test_rabbitmq/test_errors.py:15-21` | коды VK → коды задачи |
| `parser:tests/test_rabbitmq/test_parse_worker.py:306`, `:793` | VK без разрешения id; закрытая стена → `account_private` |

- Проверено по фикстурам: **да**, тесты на подменённом HTTP-клиенте, без сети.
- Проверено вживую: **нет**, canary не запускался.
- Не покрыто тестами:
  - `url_fallback` для VK с проверкой автора;
  - репосты (`copy_history`);
  - `domain` вида `id…` и `club…`;
  - ответ VK не в формате JSON.

## 12. Ключевые файлы

- `parser:app/messengers/vk/vk_api/parserByUsername.py:11-61` — адаптер, `link_parser` (`:52-61`)
- `parser:app/messengers/vk/vk_api/services/parserByUsernameServices.py:74` — `_parse_post`
- `parser:app/messengers/vk/vk_api/services/parserByUsernameServices.py:128` — `_parse_video`
- `parser:app/messengers/vk/vk_api/services/wall.py:22-45` — стена, закреплённые посты, фильтр по просмотрам
- `parser:app/messengers/vk/vk_api/services/profile.py:29-73` — подписчики
- `parser:app/messengers/vk/vk_api/api/core.py:11-148` — HTTP, повторы, постоянные коды
- `parser:app/messengers/vk/vk_api/api/wall.py:6-55` — `wall.get`, `wall.getById`, `video.get`
- `parser:app/messengers/errors/baseErrors.py:26-33` — `VKAPIError`
- `parser:app/workers/errors.py:21-24`, `:71-80` — классификация кодов VK
- `parser:app/workers/content_parser.py:37-43`, `:383-405` — VK без разрешения id; проверка автора в fallback
- `client:app/services/social_url.py:26-34`, `:73-87` — разбор ссылки VK
- `client:app/services/platform_hosts.py:10` — allowlist хостов
- `web:src/lib/parsing-workflow.ts:116-126` — проверка профиля VK во фронтенде
