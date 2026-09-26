# Instagram

Как SMIP собирает рилсы Instagram-аккаунта и их метрики через RapidAPI-провайдера `social-api4`.

Проверено: 25.09.2026 по коду web 40fddfa, client 4969741, parser 2ab86e5.
Номера строк взяты из рабочих копий client `d392279` и parser `d7d865f`. Коммиты после указанных в строке выше касаются только YouTube и импорта таблицы, код Instagram они не меняют.

## 1. Кратко

- С профиля собираем **только вкладку Reels**: эндпоинт `v1/reels`. Фото, карусели и обычные посты ленты из профиля не попадают. Одиночный пост `/p/…` можно добрать только по прямой ссылке.
- Метрики: просмотры (`play_count`), лайки, комментарии, репосты. Только Instagram заполняет признак ремикса (`is_remix`).
- Провайдер — RapidAPI, хост `social-api4.p.rapidapi.com`. **Главный риск (В-10):** legacy-продукт ушёл с этого провайдера, потому что у `social-api4` «закончилась подписка». Активна ли подписка сейчас, никто не проверял.
- Живой canary не запускался. Всё ниже проверено только по коду и фикстурам.

## 2. Провайдер и доступ

| Что | Значение | Где в коде |
| --- | --- | --- |
| Провайдер | RapidAPI, хост `social-api4.p.rapidapi.com`, заголовки `x-rapidapi-key` / `x-rapidapi-host` | `parser:app/messengers/instagram/api/core.py:24-27` |
| Ключ | `INSTAGRAM_API_KEY` | `parser:app/config/settings.py:27-28` |
| Прокси | `PROXIES`, общий пул | `parser:app/config/settings.py:76-105` |
| Режим и квота | `EXTERNAL_API_MODE` (по умолчанию `disabled`), `EXTERNAL_API_CANARY_DAILY_LIMIT` (≤ 10) | `parser:app/config/settings.py:164-168` |
| Код площадки | `IG` | `parser:app/config/constants.py:37`, `client:app/config/constants.py:50` |
| HTTP-клиент | httpx, таймаут 30 с | `parser:app/messengers/instagram/api/core.py:28-33` |

Эндпоинты. Все вызовы — `GET`.

| Метод парсера | URL | Параметры | Зачем |
| --- | --- | --- | --- |
| `get_user_info` | `/v1/info` | `username_or_id_or_url` | числовой id профиля (`pk`) и подписчики (`core.py:123-137`) |
| `get_search_reels` | `/v1/reels` | `username_or_id_or_url`, `pagination_token` (со 2-й страницы) | лента рилсов (`core.py:100-121`) |
| `get_info_reels` | `/v1/post_info` | `code_or_id_or_url`, `include_insights=true` | один пост или рилс для добора (`core.py:81-98`) |

Стоимость и тариф в коде не описаны. **Не проверено.**

## 3. Как распознаётся ссылка и находится профиль

**Ссылка на профиль (client).** Разрешены хосты `instagram.com` и `www.instagram.com`. Путь — ровно один сегмент, он не должен совпадать со служебным разделом (`p`, `reel`, `reels`, `stories`, `tv`, `explore`, `accounts`, `direct`). Ведущий `@` снимается, ник переводится в нижний регистр (`client:app/services/social_url.py:21-23`, `:61-64`, `:167`).

- `https://instagram.com/Creator` → `("IG", "creator")`.
- `instagram.com/p/…`, `/reel/…`, `/creator/reel/…` не принимаются как профиль (`client:tests/test_services/test_social_url_security.py:121-129`).
- `m.instagram.com` и `instagr.am` в allowlist нет. Такие ссылки отклоняются.

Web повторяет те же правила в `profilePlatformForUrl` (`web:src/lib/parsing-workflow.ts:17`, `:113-115`).

**Allowlist для `target_urls`** — тот же: `instagram.com`, `www.instagram.com`. Он одинаковый в `client:app/services/platform_hosts.py:9`, `parser:app/rabbitmq/schemas.py:19` и `web:src/lib/parsing-workflow.ts:9`. Эталон — фикстура `platform_target_hosts.v2.json`.

**Канонический id аккаунта.** Parser один раз переводит ник в `pk` (числовой id профиля) через `/v1/info`: `data.user.pk`, иначе `data.pk`/`data.id` (`parser:app/messengers/instagram/service/instagram_service.py:60-68`). Этот id сохраняется в `parser_platform_accounts`: Instagram входит в `INTERNAL_ACCOUNT_ID_PLATFORMS` (`parser:app/workers/content_parser.py:37-43`). Дальше лента запрашивается по `pk`.

**Канонический id материала** (`external_content_id`) — shortcode, то есть код из ссылки `/reel/<code>/`. **Регистр в нём значим:** `link_parser` возвращает `(code, code)`, а worker в этом случае регистр не трогает (`parser:app/messengers/instagram/parserByUsername.py:95-104`, `parser:app/workers/content_parser.py:90-96`).

## 4. Сбор ленты профиля

- **Пагинация.** `pagination_token` лежит в **корне** ответа, а не в `data` (`instagram_service.py:156`). Размер страницы код не задаёт, его определяет провайдер. **Не проверено.**
- **Streaming.** Рилсы отдаются по одному, worker собирает пачки по 25. Если потребитель закрыл генератор, следующая страница не запрашивается (`:106-167`).
- **Условия остановки:**
  1. Пустой `data.items` (`:140-142`).
  2. Первый **незакреплённый** рилс с `taken_at` не позже `after_date` (`should_stop_processing`, `:169-194`). Закреплённый рилс определяется так: id автора есть в `clips_tab_pinned_user_ids` **или** в `timeline_pinned_user_ids`. Проверять нужно оба поля: какое из них заполнено, зависит от ленты (исправление SMI-25).
  3. Нет `pagination_token` (`:157-159`).
  4. Повтор токена → `ProviderTruncated("provider_repeated_token")` (`:160-165`).
  5. Лимит задачи 30 → `max_items_reached`, `truncated=true` (`content_parser.py:352-359`).
- Закреплённые старые рилсы пропускаются без остановки чтения (`process_reel`, `:220-230`).

## 5. Какие данные и метрики собираются

У ленты и у карточки одного поста **разная форма ответа**. Код разбирает их отдельно.

| Поле `content.parsed` | Лента `v1/reels` | Карточка `v1/post_info` | Примечание |
| --- | --- | --- | --- |
| `link` | `https://www.instagram.com/reel/{code}/` | то же, даже для `/p/…` | `:249`, `:355` |
| `content_date` | `taken_at` | `data.caption.created_at` | нет даты в карточке → «не найдено или удалено» (`:336-338`) |
| `views` | `play_count` | `data.metrics.play_count` | нет поля → `0` (`:238`, `:345`) |
| `likes` | `like_count` | `data.metrics.like_count` | нет поля → `0` |
| `comments` | `comment_count` | `data.metrics.comment_count` | нет поля → `0` |
| `shares` | `reshare_count` | `data.metrics.share_count` | названия полей разные |
| `description` | `caption.text` | `data.caption.text` | |
| `is_remix` | `clips_metadata.mashup_info.mashup_type`: `True`/`False`. Нет словаря `mashup_info` → `null` | всегда `null` | `:196-207` |
| `content_kind` | `"video"` | `"video"` | константа (`:268`, `:380`) |
| `author_id` | `user.pk`/`user.id`/`owner`/`user_id` элемента | `data.user.pk`… | в ленте `author_verification` переписывается на `profile_feed` (`:457-459`) |
| подписчики | `/v1/info`: `data.follower_count`, запасной путь — `edge_followed_by.count` | — | `:47-58`. Форма ответа не сверена с живым API (`parser:docs/PARSING_CAPABILITIES.md:131`) |

**`content_kind`.** Всегда `video`. Добор по ссылке `/p/<code>` на фото или карусель тоже даст `content_kind="video"` и ссылку `/reel/<code>/`. Признаки типа медиа из ответа (`media_type`, `product_type`) код не читает.

**Нули.** Отсутствующий счётчик превращается в `0` (`:238-247`), то есть «нет данных» неотличимо от нуля.

## 6. Добор по прямой ссылке (url_fallback)

1. `link_parser` ищет шаблон `instagram\.com/(?:reel|p|tv)/([A-Za-z0-9_-]+)` (`parserByUsername.py:96`). Работают ссылки `instagram.com/reel/CODE/`, `/p/CODE/`, `/tv/CODE/`, в том числе с `?igsh=…`.
   **Не работают**, хотя хост разрешён: `instagram.com/reels/CODE/` и `instagram.com/<ник>/reel/CODE/`. Второй формат docstring называет поддерживаемым (`:80`), но регулярное выражение его не находит (проверено на примерах 25.09.2026). По таким ссылкам пишется issue.
2. `link_parser` не возвращает автора, поэтому предварительной проверки автора нет (`content_parser.py:94-96`, `:106-107`).
3. `GET /v1/post_info?code_or_id_or_url=<code>&include_insights=true`. Если `data` пустое или нет `caption.created_at`, возникает `ValueError("Instagram видео по ссылке не найдено или удалено")` (`instagram_service.py:328-338`).
4. **Проверка автора после ответа.** `data.user.pk`/`id` или `data.user_id` сверяется с ником задачи, с `pk` аккаунта и с авторами из профиля. Не совпало → `author_mismatch`. Нет автора → `author_unverified` (`content_parser.py:396-405`).

## 7. Повторы, таймауты, rate limit, прокси, квота canary

Всё как у TikTok — это общий декоратор `improved_api_call(platform="IG", max_retries=3)` (`parser:app/messengers/instagram/api/core.py:60`):

- 429 → пауза `Retry-After` (по умолчанию 5 с);
- 5xx, 408, 420 → пауза 1 с, затем 2 с;
- сетевой сбой → переход на следующий адрес `PROXIES`;
- остальные 4xx → без повтора, тело ответа отбрасывается.

Подробная таблица — в [tiktok.md](tiktok.md#7-повторы-таймауты-rate-limit-прокси-квота-canary).

- **Квота canary** считается на провайдера `IG` перед каждой попыткой, включая повторы (`core.py:77`, `parser:app/services/external_api_policy.py:67-80`).
- **Цена одного запуска** (оценка по коду): `v1/info` (только в первый раз) + страницы `v1/reels` + ещё один `v1/info` на подписчиков — этот запрос делается **в каждом** запуске (`instagram_service.py:53`) + один `v1/post_info` на ссылку добора.

## 8. Ошибки и их классификация

| Ситуация | Что делает код | Код | Что видит пользователь |
| --- | --- | --- | --- |
| Профиль не найден: в `/v1/info` нет `pk`/`id` | `ValueError("Instagram profile id was not found")` (`instagram_service.py:65-67`) | `account_not_found` | «Последний сбор завершился с ошибкой» (web ждёт ключ `not_found`, `web:src/lib/safe-errors.ts:19`) |
| 404 от провайдера | `APIError(404)` | `account_not_found` | то же |
| Закрытый аккаунт | отдельной обработки нет. Вероятно, пустой `items` → 0 материалов без ошибки. **Не проверено** | — | задача без материалов |
| Рилс удалён (добор) | `ValueError("…не найдено или удалено")` | issue `account_not_found` | «Не удалось обработать часть данных площадки» |
| 429 после повторов | `APIError(429)`, в ленте обёрнут в `RuntimeError("Ошибка API Instagram…")` (`:118-126`) | `rate_limited` | «Площадка временно ограничила запросы…» |
| 5xx, сеть | `APIError(≥500)` | `platform_unavailable` | «Площадка временно недоступна» |
| **Подписка `social-api4` не активна (В-10)** | RapidAPI отвечает 4xx (какой именно, **не проверено**). Тело отбрасывается, маркеры «not subscribed» не видны (`rate_limit_pass_decorator.py:161-174`) | скорее всего `parser_error` | «Последний сбор завершился с ошибкой» |
| Повтор токена | `ProviderTruncated` | issue `provider_repeated_token`, `truncated=true` | «Выдача ограничена площадкой или лимитом задачи» |

## 9. Обновление метрик уже известных роликов (refresh)

Работает так же, как у всех лент (ADR-007). `refresh_days` (по умолчанию 7) опускает нижнюю границу одного прохода по вкладке Reels. Рилсы окна уходят повторно со свежими `play_count`/`like_count`… (`parser:app/workers/content_parser.py:46-67`). Посты `/p/…`, которые добраны по ссылке, в ленте Reels не появятся. Поэтому их метрики обновятся только если снова передать ту же ссылку в `target_urls`. Отдельного точечного refresh нет.

## 10. Известные ограничения и открытые вопросы

- **В-10** ([project-memory](../../product/project-memory.md), раздел открытых вопросов). Провайдер `social-api4`, от которого legacy отказался («закончилась подписка», замена — `instagram-looter2.p.rapidapi.com`). Черновик решения — ADR-016 (не принят). Даже если подписка кончится, пользователь, скорее всего, увидит общую ошибку, а не «нет доступа к площадке» (раздел 8).
- Из профиля собираются только рилсы. Фото и карусели не собираются.
- `content_kind` всегда `video`, в том числе для `/p/…`.
- `link_parser` не понимает `/reels/CODE` и `/<ник>/reel/CODE`.
- Отсутствующий счётчик превращается в `0` (инвариант 12).
- `is_remix` известен только для рилсов из ленты. У добранных по ссылке — `null`.
- `info_from_link` в задачах не используется (`instagram_service.py:277-312`).
- Форма ответа `v1/info` (подписчики) не сверена с живым API.

## 11. Тесты и доказательства

| Файл | Что проверяет |
| --- | --- |
| `parser:tests/test_messengers/test_profile_service_contracts.py:114-164` | профиль и ссылка: автор, `profile_feed`, `share_count`. Удалённый рилс → «не найдено или удалено». 429 → `RuntimeError` |
| `parser:tests/test_messengers/test_provider_api_contracts.py:28-58` | три эндпоинта `social-api4` собираются без сети. Работа вне контекста запрещена |
| `parser:tests/test_messangers/test_instagram_pinned_stop.py:23-66` | остановка с учётом обоих полей закрепления |
| `parser:tests/test_messangers/test_instagram_remix.py:30-40` | три состояния `is_remix` |
| `parser:tests/test_messangers/test_instagram_parser.py` | адаптер `IByUsername`, `link_parser` |
| `parser:tests/test_messangers/test_streaming_pagination.py:101` | остановка после закрытия потребителя |
| `parser:tests/test_messengers/test_content_kind_contract.py:171` | профиль и ссылка дают одинаковый `content_kind` |
| `client:tests/test_services/test_social_url_security.py:85`, `:121-129` | форматы ссылок на профиль |

Фикстуры — синтетические словари в тестах. Записанных живых ответов `social-api4` в репозиториях нет.

- **Проверено по фикстурам: да.** 286 passed в офлайн-прогоне 25.09.2026 (`EXTERNAL_API_MODE=disabled`).
- **Проверено вживую: нет.** Canary не запускался, подписка не проверена.

## 12. Ключевые файлы

- `parser:app/messengers/instagram/api/core.py:26` — хост. `:81-137` — три эндпоинта.
- `parser:app/messengers/instagram/service/instagram_service.py:47-68` — подписчики и `pk`. `:106-167` — пагинация. `:169-194` — закрепления. `:196-275` — разбор рилса. `:314-397` — прямая ссылка. `:434-459` — `profile_feed`.
- `parser:app/messengers/instagram/parserByUsername.py:72-104` — `link_parser`.
- `parser:app/messengers/services/rapid/rate_limit_pass_decorator.py:45-262` — повторы.
- `parser:app/workers/content_parser.py:37-43`, `:90-96`, `:318-427` — id аккаунта, identity, профиль и добор.
- `client:app/services/social_url.py:21-23`, `:61-64` — профиль.
- `client:app/services/platform_hosts.py:9` — allowlist.
