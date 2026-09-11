# Что нужно добавить на сайт — сверка с `parsersocialmedia-develop`

Дата: 2026-09-11. Сверялись: SPA `smip/web` ↔ бэкенд `client` (`/api-v2`) ↔ парсер
`/Users/step/PycharmProjects/parsersocialmedia-develop/app`.

Предыдущие аудиты: [frontend-backend-gaps-2026-07-10.md](frontend-backend-gaps-2026-07-10.md),
[parser-capabilities-vs-site-2026-07-22.md](parser-capabilities-vs-site-2026-07-22.md),
[backend-parser-fix-handoff.md](backend-parser-fix-handoff.md),
[product-analytics-contract.md](product-analytics-contract.md).

## 0. Контекст, без которого список не имеет смысла

Сайт и `develop` — два разных продукта, которые друг с другом не разговаривают.

- `develop` — монолит вокруг Google Sheets: 20 эндпоинтов, все `POST` («запусти задачу»,
  «загрузи файл»), ни одного `GET` для чтения. Данные живут в листах и в DataLens поверх
  ClickHouse. Свой auth (username + admin-key), префикс `/api`.
- Сайт ходит в `client` (`/api-v2`). `client` ждёт парсер по RabbitMQ (`parse.requested` →
  `content.parsed`). **Ни одна локальная копия парсера этот контракт не реализует** — в них
  нет RabbitMQ-кода вообще.

Следствие: цепочка «добавил креатора → парсер собрал → цифры на дашборде» не замыкается.
`parsing_status` навсегда `parsing`, везде нули. Это не фронтовая проблема, но пока она не
решена, половина пунктов ниже будет видна только на пустых экранах.

**Решить до начала работ по списку:** парсер получает RabbitMQ-консьюмер под контракт
`client` (короткий путь), или сайт переориентируется на `develop` (тогда там нужен `GET`-слой с
нуля). Дальше документ исходит из первого варианта.

## 1. Блокеры вне сайта (нужны от бэкенда, иначе экраны останутся пустыми)

| # | Что | Где | Зачем сайту |
|---|---|---|---|
| B1 | RabbitMQ-консьюмер в парсере под `docs/RABBITMQ_CONTRACTS.md` из `client` | парсер | дашборд, креаторы, ролики |
| B2 | Кредиты на свежем воркспейсе (внешний `refill` или стартовый баланс) — сейчас `POST /creators/{id}/accounts` → 402 | `client` | добавление креатора |
| B3 | 9 роутов продуктовой витрины по `product-analytics-contract.md` | `client` | Продукты, Контент × Продукты, WB |
| B4 | `GET/PUT /workspace/schedule` (таблица `workspace_schedules` есть, роута нет) | `client` | Настройки → Синхронизация |
| B5 | Роллап-метрики в `CreatorResponse` (список креаторов отдаёт только имя и теги) | `client` | Креаторы, Аналитика · Креаторы/Кураторы, Дашборд |
| B6 | `platform`, `author`, `is_remix` в `ParsedContent`; `followers` и дневные дельты | `client` | Ролики, карточка креатора, «Динамика» |
| B7 | `limit ≤ 100` на `GET /bloggers` — сайт шлёт `limit=500` и получает 422 (см. F1) | оба | индекс блогеров |
| **B8** | **`POST /creators` больше нет (405).** Креатор создаётся инвайтом: `POST /team/invites` `{role: creator, email, curator_id?, tags?}` + заголовок `Idempotency-Key`; в `GET /creators` он появляется только после принятия инвайта (`/team/invites/accept`). Текущий флоу «Добавить креатора» (`createCreatorFromDraft`) не работает; нужно продуктовое решение: переделать add-flow под инвайт по email (и когда/кем привязываются аккаунты) — обнаружено 2026-09-11 | `client` + продукт | добавление креатора, онбординг, F17, F19 |

## 2. Что добавить на сайте — по приоритету

Критерий: сначала то, что сломано или обманывает пользователя, потом то, что бэкенд уже
умеет, а сайт не показывает, потом новое.

### P0 — сломано или показывает выдуманное · ✅ сделано 2026-09-11 (F3 — облегчённо: тарифы оставлены для MVP, F11 — кнопки убраны)

| # | Что сделать | Файл | Комментарий |
|---|---|---|---|
| F1 | `GET /bloggers?limit=500` → пагинация по 100 (`offset`) до `total` | `src/api/client.ts:343` | бэкенд отвечает 422, индекс блогеров никогда не строится → в ленте роликов нет платформы и автора |
| F2 | Убрать демо-данные из форм: `anna@seasilk.ru` / `demo12345`, `SeaSilk Content`, `@dimaloseff` | `src/screens/Auth.tsx:28-29,187-188,330` | |
| F3 | «Оплата»: убрать `SEED_BILLING` (Pro 14 800 ₽, карта 4402, «1 июля 2026», 64 %/41 % бары, счета `INVOICES`) — оставить только реальную квоту из `/me/quota`; остальное — честный «не подключено» | `src/screens/Account.tsx:395-…`, `src/data/store.ts:121-127`, `src/data/mock.ts:234-239` | эндпоинтов биллинга нет |
| F4 | «Настройки»: убрать «SeaSilk Content / seasilk.ru» и «все площадки OK» — показывать название воркспейса из сессии, статусы площадок не выдумывать | `src/screens/Account.tsx:29-35,675-…` | |
| F5 | Сайдбар: название воркспейса из регистрации вместо `SEASILK CONTENT` | `src/components/Shell.tsx` | |
| F6 | Портал креатора: убрать литералы `+34%`, `+8`, `+18%`, `+0,4 пп`, спарклайны `[5,6,6,8…]`, «Обновлено 4 мин назад» | `src/screens/Portal.tsx:116,127-132` | |
| F7 | DataLens-экран: убрать «Когорты по нишам» (`Math.sin()`), «DataLens · Подключено», нерабочие табы; «Поделиться» либо копирует ссылку, либо убрать | `src/screens/DataLens.tsx:45-52,183-193` | |
| F8 | Дашборд: табы Просмотры/Подписчики/ER должны переключать серию (сейчас `metric` не читается); «Обновить» → реальный refetch | `src/screens/Dashboard.tsx:270,537-539` | нужен B6 для подписчиков |
| F9 | Ролики: фильтр «Период» должен фильтровать (сейчас меняет только заголовок); переключатель Сетка/Список либо рендерит сетку, либо убрать | `src/screens/Videos.tsx:31,141-152` | |
| F10 | Регистрация: показывать причину из `detail` (сейчас общее «Не удалось создать пространство»); `/join` — «минимум 8 символов», не 6 | `src/screens/Auth.tsx` | бэкенд, например, не принимает `.local`-домены |
| F11 | Кнопка «Продолжить с Яндекс ID» — иконка Telegram; либо убрать кнопку до OAuth, либо поставить правильную иконку | `src/screens/Auth.tsx:234` | |
| F12 | `/design-kit`: карточка «Цвета» пустая — `flexShrink: 0` на `KitCard` | `src/screens/DesignKit.tsx:18` | |

### P1 — сайт не отправляет то, что показывает как отправленное · ✅ сделано 2026-09-11 (см. статусы в строках)

| # | Что сделать | Файл | Статус |
|---|---|---|---|
| F13 | «Редактировать креатора» → `PATCH /creators/{id}` (сейчас только локальный store) | `src/components/EditCreatorModal.tsx` | ✅ 2026-09-11 — `display_name`, `tags`, `curator_id`; новые ссылки → `POST …/accounts`. ⛔ удаление аккаунта: в API нет `DELETE /creators/{id}/accounts/{id}`, существующие аккаунты не выбрасываем |
| F14 | «Архивировать» → `DELETE /creators/{id}` (сейчас `store.archiveCreator`) | `src/screens/Creators.tsx`, `Profile.tsx` | ✅ 2026-09-11 с подтверждением. «Архивировать аккаунт» и «Обновить сейчас» в профиле убраны (⛔ нет эндпоинта) |
| F15 | Inline-смена куратора в таблице креаторов → PATCH | `src/screens/Creators.tsx` | ✅ 2026-09-11 — кандидаты из `GET /team/members` (кроме креаторов), шлём `curator_id` (`getCuratorOptions` в `client.ts`) |
| F16 | Логаут → `POST /auth/logout` (ревокация refresh) | `src/lib/auth.tsx` | ✅ 2026-09-11 — сеть не блокирует локальный выход |
| F17 | «Доступ креатора»: ссылка портала генерируется `Math.random()` на клиенте, «Отправить письмо» — тост | `src/screens/CreatorAccess.tsx` | ✅ 2026-09-11 — фейковая ссылка и кнопка-тост убраны; экран ведёт на «Команда», где инвайт `role=creator` выдаёт бэкенд (см. B8). ⛔ полноценный экран доступа — после решения по B8 |
| F18 | Удаление участника команды → `DELETE /team/members/{id}` (кнопка `⋯` — тост) | `src/screens/Account.tsx` | ✅ 2026-09-11 — кнопка «удалить» с подтверждением, владельца удалить нельзя. Заодно: инвайт получил поле email + `Idempotency-Key` (иначе 422) |
| F19 | Шаг 2 добавления креатора: куратор, частота, инвайт помечены «не отправляется» | `src/screens/AddFlow.tsx` | ✅ 2026-09-11 — секция «Команда» и «Частота обновления» убраны. ⚠ сам add-flow не работает из-за B8 |
| F20 | Экран «Парсинг запущен»: polling `GET /creators/{id}` до `done/error` | `src/screens/AddFlow.tsx` | ✅ 2026-09-11 — каждые 5 с, максимум 3 мин, затем «идёт дольше обычного» |
| F21 | `/verify-email`: «Отправить повторно» — только таймер; «Пропустить (демо)» убрать | `src/screens/Auth.tsx` | ✅ 2026-09-11 — обе кнопки убраны, осталось «Продолжить». ⛔ resend-эндпоинта в API нет |

### P2 — парсер уже умеет, сайт не показывает

| # | Что добавить | Где на сайте | Источник в парсере |
|---|---|---|---|
| F22 | Площадки **Likee** и **Dzen**: тип `Platform`, `PARSE_PLATFORMS`, `detectPlatform`, фильтры, иконки | `src/data/types.ts:13`, `mock.ts:21`, `store.ts:145-154`, `Filters.tsx:12` | `app/messengers/likee`, `app/messengers/dzen` |
| F23 | Признак **ремикса** у ролика (чип в ленте и на карточке, фильтр) | Ролики, Профиль | колонка P, `app/api/videos/remix.py`; нужно B6 |
| F24 | **Подписчики** как реальная метрика с историей (сейчас KPI на 6 экранах = 0) | Дашборд, Креаторы, Профиль, Портал, Аналитика | `get_followers_count` у всех 7 площадок; нужно B6 |
| F25 | **Динамика по дням** на карточке креатора (сейчас EmptyState) | `src/screens/Profile.tsx:383-396` | `daily_metrics` (дельты views/likes/comments/shares по дате); нужно B6 |
| F26 | **Расписание** воркспейса: включить «Синхронизацию» в настройках (`saveSchedule` уже написан) | `src/screens/Account.tsx:729-769`, `client.ts:668` | cron в `task_schedules`; нужно B4 |
| F27 | **Режимы поиска артикулов** OFF / FILTER / TAG вместо `relevant\|all`; выровнять грамматику артикулов (`\d{6,}`, `WW\d{6,}`, `YM\d{6,}`) | `src/lib/wb.ts`, `AddFlow.tsx`, `EditCreatorModal.tsx` | `ArticleSearchMode`, `app/services/articles.py` |
| F28 | **Человекочитаемые ошибки парсинга** («VK 15/18», «TikTok 10221», таймаут, не найден) в статусе аккаунта и в «Истории обновлений» | Креаторы (точка error/ban), Профиль | `_build_manager_friendly_error` в `app/api/bloggers/service.py` |
| F29 | Умное извлечение handle из вставленной ссылки (сейчас substring-поиск) | `store.detectPlatform` | `app/services/handle_extractor.py` — портировать правила |
| F30 | Включить `FEATURES.wb`: экран «Продажи WB», WB-секция в профиле (артикулы/ключевые слова — эндпоинты есть) | `src/lib/flags.ts`, `routes.tsx:70`, `Profile.tsx:508` | воронка WB `/marketplace/wb`; нужно B3 |
| F31 | «Продукты», «Контент × Продукты», карточка продукта — экраны готовы, ждут B3 | `src/screens/Products.tsx`, `ContentProducts.tsx`, `ProductDetail.tsx` | витрины ClickHouse `content_*`, `product_*` |
| F32 | Импорт из **Google Sheets** (сейчас заглушка «Скоро»): список блогеров, артикулы | `src/components/Mvp.tsx:250-360` | `/gs-upload-ch/*`, `BloggersSheet` A:H |
| F33 | Загрузка `.xlsx`: WB «Детальные показатели», «Воронка продаж», реклама по подменным артикулам, TrueStats, себестоимость | новый раздел «Данные» / в «Продажах WB» | `/marketplace/wb/*/upload`, `/truestats/product-daily/upload`, `/cost-upload/truestats` |
| F34 | **Финансы**: P&L, «Финансы Upgrade», FIN-OS — как минимум встраивание DataLens-дашборда вместо декоративного экрана | `src/screens/DataLens.tsx` | `scripts/datalens/fin_os/*`, вьюхи `pnl_*`, `card_buyout_share` |
| F35 | HR-лист креаторов (зарплаты, отправки образцов) — раздел «Команда → Креаторы» или в профиль | Команда / Профиль | `/creators-upload/sheet`, таблицы `creators`, `creator_payroll`, `creator_shipments` |
| F36 | Поиск по **ключевым словам** (VK newsfeed) — экран «Конкуренты / упоминания» | новый экран | `app/messengers/vk/vk_api/parserByKeyword.py` |
| F37 | **Аналитика по кураторам** с бэкенда вместо группировки в браузере | `src/screens/CuratorAnalytics.tsx` | нужен `GET /analytics/curators` (B5) |

### P3 — обещания без бэкенда (решить: делать или убрать)

| # | Что | Где | Состояние |
|---|---|---|---|
| F38 | Telegram: «Отправить доступ», «Настроить уведомления», переключатели уведомлений | `Mvp.tsx:83`, `Welcome.tsx:49`, Настройки | нигде нет ни бота, ни SMTP, ни очереди. Бот есть только в ветке `parsersocialmedia-etap1` |
| F39 | Оплата ЮKassa: кнопка ведёт сразу на `/success` | `src/screens/Pay.tsx:213` | интеграции нет |
| F40 | Яндекс ID, восстановление пароля | `Auth.tsx:98,117,232` | тосты «в разработке» |
| F41 | «Удалить пространство» | `Account.tsx` | тост «обратитесь в поддержку» |
| F42 | Сайдбар «Продюсер · soon» | `Shell.tsx` | ✅ 2026-09-11 — пункт убран |
| F43 | «Синхронизировано N мин назад» в шапке | `Shell.tsx` | нет источника (`last_parsed_at` на `/me`) |
| F44 | «3 места свободно в тарифе Pro», «Квота Pro — 5 000 кредитов/мес», «Площадки: все 6» | `Account.tsx`, `Welcome.tsx`, `mock.ts` | ✅ 2026-09-11 — литералы убраны, тарифы «все 5» |

## 3. Мёртвый код, который можно удалить или подключить

✅ 2026-09-11 удалены: `getWorkers`, `getWbSales`, `getInvoices`, `getTiers`, `mock()`/`DELAY`, фикстура `TEAM`, `PLAT_URL.PI`.
Осталось (не трогали — используются лендингом/дизайн-китом или требуют проверки): `apiCreatorLogin`, `createCreator`, `getCreatorAccounts`, `/workspace/keywords`, `AllVideos`, `toast.soon()`, `store.consumeQuota/resetQuota/resetDemo`, `WORKERS`, `ALL_VIDEOS`, `WB_SALES`.

Исходный список: `getWorkers`, `getWbSales`, `getInvoices`, `getTiers` (моки с задержкой 220 мс),
`apiCreatorLogin`, `createCreator`, `getCreatorAccounts`, три функции `/workspace/keywords`,
компонент `AllVideos`, `toast.soon()`, `store.consumeQuota/resetQuota/resetDemo`,
`PLAT_URL.PI` в `EditCreatorModal.tsx:20`, фикстуры `WORKERS`, `ALL_VIDEOS`, `TEAM`, `WB_SALES`.

## 4. Порядок работ (предложение)

1. B1 + B2 — без них ничего не проверить на живых данных.
2. P0 целиком (F1–F12): один спринт, без зависимостей от бэкенда, кроме F8.
3. P1 (F13–F21): эндпоинты почти все есть.
4. B3 → F30, F31 (экраны готовы).
5. B4–B6 → F22–F28.
6. Решение по P3: что закрываем бэкендом, что убираем с сайта.
