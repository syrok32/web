# Threads

Как SMIP собирает посты Threads-аккаунта и их метрики через RapidAPI-провайдера `threads-api4`. Без браузера и без логина.

Проверено: 25.09.2026 по коду web 40fddfa, client 4969741, parser 2ab86e5.
Номера строк взяты из рабочих копий client `d392279` и parser `d7d865f`. Коммиты после указанных в строке выше касаются только YouTube и импорта таблицы, код Threads они не меняют.

## 1. Кратко

- Собираем посты (треды) аккаунта: лайки, ответы, репосты вместе с цитатами. Просмотры собираем, только если провайдер их прислал, иначе `views=null`. Источник — RapidAPI, хост `threads-api4.p.rapidapi.com`.
- `content_kind` у всех материалов `post`.
- **Главное ограничение — глубина истории.** Legacy упирался примерно в 25 постов без курсора и тогда переходил на скролл в браузере (Playwright). ADR-018 браузер запрещает (В-9 закрыт). Код распознаёт обрыв выдачи **только по повтору курсора**. Обрыв «ровно 25 и `has_next_page=false`» выглядит как нормальный конец ленты (раздел 10).
- Живой canary не запускался.

## 2. Провайдер и доступ

| Что | Значение | Где в коде |
| --- | --- | --- |
| Провайдер | RapidAPI, хост `threads-api4.p.rapidapi.com` | `parser:app/messengers/threads/api/core.py:27-31` |
| Ключ | `THREADS_API_KEY` | `parser:app/config/settings.py:31-32` |
| `THREADS_USERNAME`, `THREADS_PASSWORD` | объявлены в настройках, **в коде не используются**. Остались от браузерного сбора, который запрещён ADR-018 | `parser:app/config/settings.py:33-34` |
| Прокси | `PROXIES`, общий пул | `parser:app/config/settings.py:76-105` |
| Режим и квота | `EXTERNAL_API_MODE` (по умолчанию `disabled`), `EXTERNAL_API_CANARY_DAILY_LIMIT` (≤ 10) | `parser:app/config/settings.py:164-168` |
| Код площадки | `TH` | `parser:app/config/constants.py:38`, `client:app/config/constants.py:51` |
| HTTP-клиент | httpx, таймаут 30 с, до 50 соединений | `parser:app/messengers/threads/api/core.py:32-37` |

Эндпоинты. Все вызовы — `GET`.

| Метод | URL | Параметры | Используется |
| --- | --- | --- | --- |
| `get_user_info` | `/api/user/info` | `username` | `pk` и подписчики (`core.py:77-85`) |
| `get_user_posts` | `/api/user/posts` | `user_id`, `end_cursor` | лента (`core.py:87-104`) |
| `get_post_info` | `/api/post/detail` | `post_id` | добор и склейка частей треда (`core.py:106-117`) |
| `get_post_id_by_url` | `/api/post/get-id` | `url` | code из ссылки → `post_id` (`core.py:132-138`) |
| `get_user_replies` | `/api/user/replies` | `user_id` | **нигде не вызывается** (`core.py:119-130`) |

Стоимость и тариф не описаны. **Не проверено.**

## 3. Как распознаётся ссылка и находится профиль

**Ссылка на профиль (client).** Разрешены хосты `threads.net`, `www.threads.net`, `threads.com`, `www.threads.com`. Путь — ровно `@ник`, ник переводится в нижний регистр (`client:app/services/social_url.py:39-42`, `:151-152`, `:167`). Пример: `https://threads.net/@Creator` → `("TH", "creator")` (`client:tests/test_services/test_social_url_security.py:86`). Web: `web:src/lib/parsing-workflow.ts:102-104`.

**Allowlist для `target_urls`** — те же четыре хоста. Они одинаковые в `client:app/services/platform_hosts.py:11`, `parser:app/rabbitmq/schemas.py:21` и `web:src/lib/parsing-workflow.ts:11`.

**Ссылка на пост (parser).** Шаблон `threads\.(?:net|com)/@([^/]+)/post/([A-Za-z0-9_-]+)`, без учёта регистра. Результат — `(ник, code)` (`parser:app/messengers/threads/link_utils.py:4-18`). Каноническая ссылка всегда строится на `www.threads.net` (`:8`, `:21-22`). Формат `threads.net/t/CODE` шаблон не распознаёт.

**Канонический id аккаунта** — `pk`: `data.user.pk` или `data.user.id` из `/api/user/info` (`parser:app/messengers/threads/service/threads_service.py:64-104`). Он кешируется в `parser_platform_accounts` (`parser:app/workers/content_parser.py:37-43`, `:193-205`). Строку из цифр длиной от 6 символов код считает готовым `pk`. Перед этим он убирает пробелы и неразрывные пробелы, которые вставляет Google Sheets (`threads_service.py:43-50`, `:622-625`).

**Канонический id материала** — `code` поста из ссылки.

## 4. Сбор ленты профиля

- **Страница.** Ответ читается из `data.mediaData.edges[]`. Каждый `edge.node.thread_items[]` — это тред. Основной пост — `thread_items[0].post` (`threads_service.py:160-165`, `:361-371`). Размер страницы задаёт провайдер. **Не проверено.**
- **Отличие от TikTok и Instagram:** посты старше `after_date` **пропускаются**, но страница дочитывается до конца. Посты идут не строго по времени: закреплённые стоят сверху, бывают задержки индексации (`:373-376`).
- **Условия остановки:**
  1. Пустые `edges`. Если это первая страница, в лог пишется предупреждение «профиль пуст либо контент скрыт Threads для всех, кроме владельца» (`:340-358`).
  2. **Хвост страницы** старше `after_date`. Хвост — последний edge, хронологически самый старый пост страницы (`_tail_post_of_page`, `:149-158`, `:389-394`).
  3. Нет `page_info.end_cursor` или `has_next_page=false` (`:396-402`).
  4. Повтор курсора → `ProviderTruncated("provider_repeated_cursor")` (`:403-408`).
  5. Лимит задачи 30 → `max_items_reached`, `truncated=true` (`content_parser.py:352-359`).
- **Склейка треда.** Текст собирается из всех `thread_items` одного edge (`:378`). Если элемент один, а подпись похожа на «1/2» (регулярное выражение `\d/\d`), делается **дополнительный запрос** `post/detail`. Он дособирает продолжения, которые провайдер отдаёт отдельными edge, чтобы не потерять артикулы из ответа «2/2». Ошибка этого запроса молча игнорируется (уровень DEBUG), и остаётся текст первой части (`:208-240`, `:379-382`).

## 5. Какие данные и метрики собираются

| Поле `content.parsed` | Откуда (`post`) | Примечание |
| --- | --- | --- |
| `link` | `https://www.threads.net/@{post.user.username}/post/{code}` | `:470-472` |
| `content_date` | `taken_at` | пост без `taken_at` пропускается (`:459-461`) |
| `views` | `view_count`, иначе `views_count`. **Нет обоих → `null`**, а не 0 | `:674-680` |
| `likes` | `like_count` | нет поля → 0 |
| `comments` | `text_post_app_info.direct_reply_count`, иначе `direct_reply_count`, иначе `reply_count` | `:669-673` |
| `shares` | `repost_count + quote_count`: из `text_post_app_info`, запасной путь — корень `post` | `:666-668`, `:683` |
| `description` | склеенный текст треда | в профиле — все части edge. При добре — только части автора (`target_username`) |
| `article` | артикулы из склеенного текста | |
| `is_remix` | не заполняется | `null` |
| `content_kind` | константа `"post"` | `threads_service.py:142` |
| `author_id` | в ленте — **запрошенный `pk`**, при добре — `post.user.pk`/`id` | `author_verification="payload"` (`:143-145`) |
| подписчики | `/api/user/info` → `data.user.follower_count` | `:106-111` |

**Почему `views=null`, а не 0.** По ADR-018 ошибка источника не должна превращаться в ноль. `UserContentInfo.views` допускает `None` (`parser:app/messengers/interfaces/iByUsername.py:16`), и client принимает `views: int | None` (`client:app/rabbitmq/schemas.py:58`). У Threads это единственное такое поле: остальные счётчики при отсутствии становятся `0`. Дополнительный HTML-запрос за просмотрами не делается (`parser:docs/PARSING_CAPABILITIES.md:74`).

**`content_kind`.** Всегда `post`, даже если в посте видео. Тип медиа код не читает.

## 6. Добор по прямой ссылке (url_fallback)

1. `link_parser` → `(ник, code)`. Ник из ссылки сверяется с `account` задачи и с авторами профиля **до** запроса к провайдеру. Не совпал → `author_mismatch` без запроса (`parser:app/workers/content_parser.py:383-393`).
2. `get_content_info(ник, code)` (`threads_service.py:525-610`):
   - `code` → `post_id` через `/api/post/get-id?url=https://www.threads.net/@ник/post/code` (`:278-288`);
   - если `post_id` получен: `/api/post/detail?post_id=…`, основной пост — первый edge, текст — из всех edge автора (`:537-542`, `:563-567`);
   - если `post_id` не получен: запасной путь `_find_post_by_code`. Он листает ленту через `get_user_posts`, пока не найдёт `code` или не кончатся страницы. У этого цикла **нет защиты от повтора курсора и нет лимита страниц** (`:255-276`, `:543-545`);
   - нет поста или `taken_at` → `ValueError("Threads пост не найден или удалён")` (`:547-552`).
3. **Автор.** `post.user.pk`/`id`. Если провайдер автора не прислал, делается `get_user_id(ник из ссылки)` (`:570-575`). То есть автор тогда «подтверждён» ником из самой ссылки, а не ответом провайдера. От чужой ссылки защищает только предварительная проверка из шага 1.

## 7. Повторы, таймауты, rate limit, прокси, квота canary

Общий декоратор `improved_api_call(platform="TH", max_retries=3)` (`core.py:64`):

- 429 → пауза `Retry-After`;
- 5xx, 408, 420 → пауза 1 с, затем 2 с;
- сетевой сбой → переход на следующий адрес `PROXIES`;
- остальные 4xx → без повтора.

Подробно — в [tiktok.md](tiktok.md#7-повторы-таймауты-rate-limit-прокси-квота-canary).

Квота canary на провайдера `TH` считается перед каждой попыткой (`core.py:73`). Это важно, потому что Threads тратит запросы **больше других**:

- каждый пост с «1/2» в ленте — лишний `post/detail`;
- добор по ссылке — 2 запроса (`get-id` + `detail`), в худшем случае — проход по всей ленте;
- подписчики — ещё один `user/info` в каждом запуске.

При canary-лимите 10 попыток в сутки одна задача с парой многочастных тредов может его исчерпать. Это оценка по коду, живьём не измерялось.

## 8. Ошибки и их классификация

| Ситуация | Что делает код | Код | Что видит пользователь |
| --- | --- | --- | --- |
| Ник не найден: в `user/info` нет `pk`/`id` | `ValueError("Пользователь Threads не найден")` (`threads_service.py:95-97`) | `account_not_found` | «Последний сбор завершился с ошибкой» (ключ web `not_found` не совпадает с кодом, `web:src/lib/safe-errors.ts:19`) |
| Контент скрыт Threads, закрытый или пустой профиль | пустой первый `edges` → предупреждение в логе, 0 материалов, **без ошибки** (`:341-352`) | — | задача без материалов. Отличить закрытый профиль от пустого нельзя |
| Пост удалён (добор) | `ValueError("…не найден или удалён")` или 404 | issue `account_not_found` | «Не удалось обработать часть данных площадки» |
| 429 / 5xx / сеть | `APIError`, обёрнутый в `RuntimeError` | `rate_limited` / `platform_unavailable` | тексты из `safe-errors.ts:2-3` |
| Подписка RapidAPI не активна | 4xx без тела (`rate_limit_pass_decorator.py:161-174`) | скорее всего `parser_error` | общая ошибка |
| Повтор курсора | `ProviderTruncated` | `provider_repeated_cursor`, `truncated=true` | «Выдача ограничена площадкой или лимитом задачи» (`web:src/components/ParsingJobStatus.tsx:74`) |
| Провайдер отдал ~25 постов и `has_next_page=false` | нормальный конец | — | **ничего**. Неполнота не видна |

## 9. Обновление метрик уже известных роликов (refresh)

Работает как у всех лент (ADR-007): `refresh_days` (по умолчанию 7) расширяет один проход (`parser:app/workers/content_parser.py:46-67`). Для Threads есть два нюанса:

- лента дочитывается постранично до хвоста старше окна, так что старые закреплённые посты в окно не попадут;
- если глубина ленты у провайдера ограничена, посты старше этой глубины обновляться перестанут. Об этом никто не узнает (раздел 10).

## 10. Известные ограничения и открытые вопросы

- **В-9** ([project-memory](../../product/project-memory.md)) закрыт ADR-018 ([решение](../../architecture/decisions/ADR-018-stable-profile-first-parsing-v2.md), пункт 5 «Порядок выполнения»): browser-fallback, cookies и логин/пароль не переносятся. Вернуть их можно только новым ADR.
- **Расхождение с ADR-018 и отчётом о релизе.** Там сказано, что «provider truncation явно возвращается пользователю» и «неполная история помечается». В коде Threads `truncated` появляется только при повторе курсора или на лимите 30. Предел примерно в 25 постов без курсора, из-за которого legacy переходил на браузер, код не распознаёт. Нужно проверить на canary, как провайдер отдаёт конец ленты.
- Переменные `THREADS_USERNAME` и `THREADS_PASSWORD` объявлены, но не используются. `parser/docs/OPERATIONS.md:52` описывает их как «учётные данные Threads».
- `_find_post_by_code` без защиты от повтора курсора и без лимита страниц.
- Автор при добре может «подтверждаться» ником из ссылки (раздел 6).
- Закрытый профиль, скрытый Threads и пустой профиль не различаются.
- `get_user_replies` — мёртвый метод. Ответы автора под чужими тредами не собираются.
- `content_kind="post"` даже для видео.

## 11. Тесты и доказательства

| Файл | Что проверяет |
| --- | --- |
| `parser:tests/test_messengers/test_profile_service_contracts.py:167-213` | профиль и ссылка: склейка «2/2» из `post/detail`, `shares = repost + quote`, `views=None` без поля. Строка `"123 456"` понимается как `pk` |
| `parser:tests/test_messengers/test_profile_service_contracts.py:216-228` | нет `pk` → «не найден». Нет `post_id` и пустая лента → «не найден или удалён» |
| `parser:tests/test_messengers/test_provider_api_contracts.py:61-86` | все пять эндпоинтов собираются без сети |
| `parser:tests/test_messangers/test_streaming_pagination.py:121` | остановка после закрытия потребителя |
| `parser:tests/test_messengers/test_content_kind_contract.py:75-90`, `:164` | `content_kind="post"` в профиле и по ссылке |
| `parser:tests/test_messangers/test_followers.py`, `test_description.py` | подписчики и текст треда |
| `client:tests/test_services/test_social_url_security.py:39`, `:86` | хосты и формат профиля |

Отдельного файла `test_threads_parser.py` в `tests/test_messangers/` нет, в отличие от TikTok и Instagram. Тестов на повтор курсора у Threads и на `_find_post_by_code` с многими страницами тоже нет. Фикстуры — синтетические словари.

- **Проверено по фикстурам: да.** 286 passed в офлайн-прогоне 25.09.2026.
- **Проверено вживую: нет.** Canary не запускался, реальная глубина ленты `threads-api4` неизвестна.

## 12. Ключевые файлы

- `parser:app/messengers/threads/api/core.py:30` — хост. `:77-138` — эндпоинты.
- `parser:app/messengers/threads/link_utils.py:4-22` — разбор ссылки и каноническая ссылка.
- `parser:app/messengers/threads/service/threads_service.py:64-111` — `pk` и подписчики. `:307-410` — пагинация. `:208-240` — склейка треда. `:525-610` — прямая ссылка. `:660-684` — метрики.
- `parser:app/messengers/threads/parserByUsername.py:61-75` — `link_parser`.
- `parser:app/config/settings.py:31-34` — ключ и неиспользуемые логин/пароль.
- `parser:app/workers/content_parser.py:318-447` — оркестрация, truncation.
- `client:app/services/social_url.py:151-152` — профиль.
- `client:app/services/platform_hosts.py:11` — allowlist.
