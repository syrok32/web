# Функциональная карта SMIP — сверка с кодом (18.09.2026)

**Что это.** Разбор 12 разделов продукта по фактическому коду трёх репозиториев.
Каждая строка — пункт карты, статус, доказательство (путь к файлу или роут) и
расхождение с документацией, если оно есть.

**Как читать статусы.**

| Статус | Значение |
| --- | --- |
| **есть** | Экран/эндпоинт существует в коде и подключён к реальному источнику данных. |
| **частично** | Существует, но работает не полностью: часть данных не приходит, часть UI выключена флагом или заглушена. |
| **план** | В коде только UI или только намерение; рабочего контура нет. |
| **не проверено** | Доказательства в коде не нашёл. |

**Граница метода.** Это статическая сверка кода, а не прогон приложения. Статус
«есть» означает «код и маршрут на месте, источник данных настоящий», а не
«проверено руками в браузере». Runtime-прогон — отдельная задача (SMI-3).

**Срез кода.**

| Репозиторий | Путь | Ветка | Коммит |
| --- | --- | --- | --- |
| `web` | `/Users/step/Downloads/smip/web` | `feat/release-v1` | `dcd8a59` |
| `client` | `/Users/step/Documents/client` | `feat/release-v1` | `38f2266` |
| `parser` | `/Users/step/Documents/parser/parser` | `feat/release-v1` | `a54f654` |

Пути вида `app/api/...` относятся к `client`, `app/...` с messengers/workers — к
`parser`, `src/...` и `docs/...` — к `web`.

---

## 1. Вход и доступ

| Пункт | Статус | Доказательство | Расхождение с документацией |
| --- | --- | --- | --- |
| Регистрация | есть | `/signup` → `src/routes.tsx:54`; `POST /auth/register` — `app/api/auth/routes/registration.py` | — |
| Вход по email/паролю | есть | `/login` → `src/routes.tsx:53`; `POST /auth/login` — `app/api/auth/routes/session.py` | — |
| Обновление и выход из сессии | есть | `POST /auth/refresh`, `POST /auth/logout` — `app/api/auth/routes/session.py`; авторефреш — `src/api/client.ts:125` | — |
| Сброс пароля | есть | `/forgot-password`, `/reset-password` → `src/routes.tsx:56-57`; `POST /auth/password/forgot`, `POST /auth/password/reset` — `app/api/auth/routes/password_reset.py` | **Р-1**: `openapi.yaml:223,243` называет их `/auth/password-reset/request` и `/auth/password-reset/confirm`. Фронт ходит по фактическим путям (`src/api/client.ts:1151,1156`) — расходится именно спека. |
| Подтверждение email | план | Экран `/verify-email` → `src/routes.tsx:55`; текст «подтверждение можно завершить позже» — `src/screens/Auth.tsx:514` | **Р-2**: эндпоинта подтверждения на бэкенде нет (в `app/api/auth` только регистрация, сессия, сброс пароля). Экран информационный. |
| Вход креатора | частично | `/creator-login` → `src/routes.tsx:59`; вход идёт обычным `POST /auth/login` | **Р-3**: `openapi.yaml:1318` описывает `/portal/token-login` (вход по коду). На бэкенде его нет; это прямо зафиксировано в коде — `src/screens/Auth.tsx:400`. |
| Присоединение по приглашению | есть | `/join` → `src/routes.tsx:60`; `POST /team/invites/accept` — `app/api/team/routes.py` | **Р-4**: `openapi.yaml:1282` описывает `/team/join`, `openapi.yaml:1268` — `/team/invites/{token}`. Реальные пути другие. |
| Защита маршрутов | есть | `RequireAuth` / `RequireRole` / `RequireSuperuser` — `src/App.tsx:36-48`, `src/lib/auth.tsx:108,113,120` | — |
| Онбординг после регистрации | есть | `/onboarding` → `src/routes.tsx:58`; `src/screens/Auth.tsx:305` | — |

## 2. Роли и команда

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Иерархия ролей owner / manager / curator / creator | есть | `src/components/app-shell/nav.ts:38-39`, `rolesForPath` — `nav.ts:90`; ADR-004 | — |
| Меню по ролям | есть | `navForUser` — `src/components/app-shell/nav.ts:81` | — |
| Список участников, смена роли, удаление | есть | `/app/team` → `src/routes.tsx:83`; `GET/PATCH/DELETE /team/members` — `app/api/team/routes.py` | — |
| Приглашения (создать, отозвать, принять) | есть | `src/screens/Account.tsx:349` (`AppTeam`); `GET/POST /team/invites`, `DELETE /team/invites/{invite_id}` — `app/api/team/routes.py` | — |
| Токен приглашения показывается один раз | есть | `src/screens/Account.tsx:444` | — |
| Назначение куратора креатору | есть | `getCuratorOptions` — `src/screens/Creators.tsx:10`; `PATCH /team/members/{curatorId}` — `src/api/client.ts:935` | — |
| Приглашение креатора в портал | есть | `POST /creators/{id}/invite` — `app/api/creators/routes.py`; `src/api/client.ts:946`; `/app/creators/access` → `src/routes.tsx:70` | — |
| Админ-консоль платформы (суперюзер) | есть | `/app/admin` → `src/routes.tsx:93`; `src/api/admin.ts`; `app/api/admin/routes.py` (`/admin/workspaces`, `/admin/users`, `/admin/parsing-jobs`) | **Р-5**: раздела `/admin` нет в `openapi.yaml`. |

## 3. Креаторы и аккаунты площадок

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Список креаторов | есть | `/app/creators` → `src/routes.tsx:64`; `GET /creators` — `app/api/creators/routes.py`; `src/api/client.ts:453` | — |
| Карточка креатора | есть | `/app/profile/:handle` → `src/App.tsx:70`; `GET /creators/{id}` | — |
| Создание, правка, архив, восстановление | есть | `POST/PATCH/DELETE /creators/{id}` — `app/api/creators/routes.py`; `getArchivedCreators`, `restoreCreatorApi` — `src/screens/Creators.tsx:10` | — |
| Мастер добавления креатора | есть | `/app/creators/add`, `/app/creators/add/parsing` → `src/routes.tsx:68-69` | — |
| Привязка аккаунтов площадок | есть | `GET/POST /creators/{id}/accounts` — `app/api/creators/routes.py`; `src/api/client.ts:653,678` | — |
| Архив/восстановление одного аккаунта | есть | `archiveAccount`, `restoreAccount` — `src/screens/Profile.tsx:6`; `PATCH /bloggers/{id}` | — |
| Импорт креаторов из таблиц | есть | `POST /creators/import` — `app/api/creators/routes.py`; `src/api/client.ts:1322`; ADR-009 | **Р-6**: импорта нет в `openapi.yaml`. |
| Ключевые слова креатора и воркспейса | есть | `app/api/content_keys/routes.py` (`/workspace/keywords`, `/creators/{id}/keywords`); `src/api/client.ts:1034-1044` | — |
| Артикулы креатора | есть | `/creators/{id}/articles` — `app/api/content_keys/routes.py`; `src/api/client.ts:1059-1070` | — |
| Поддержанные площадки | есть | `parser`: VK, TT, YT, IG, TH, LK, DZ — `docs/PARSING_CAPABILITIES.md`, каталог `app/messengers/` | **Р-7**: `CLAUDE.md` перечисляет TikTok, YouTube, Instagram, VK, Threads. Парсер умеет ещё Likee и Дзен — карта площадок в описании проекта уже, чем реальность. |

## 4. Сбор данных (парсер)

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Разовый запуск парсинга аккаунта | есть | `POST /parsing-jobs` — `app/api/parsing_jobs/routes.py`; `startParsing` — `src/api/client.ts:1077`, вызовы в `src/screens/Profile.tsx:892,1135` и `src/screens/Creators.tsx:125` | **Р-8**: `/parsing-jobs` нет в `openapi.yaml`. |
| Очередь команд client → parser | есть | `client`: `publish_parse_requested` — `app/rabbitmq/publisher.py:75`, outbox — `app/workers/outbox_worker.py:68`; `parser`: биндинг `ROUTING_PARSE_REQUESTED` — `app/rabbitmq/topology.py:50` | **Р-9**: `CLAUDE.md` утверждает, что «на 2026-09-11 этой интеграции нет». Интеграция есть — утверждение устарело. |
| Приём результатов parser → client | есть | `content.parsed`, `parse.heartbeat`, `parse.finished`, `parse.failed` — `app/rabbitmq/topology.py:8-11,33-36` | — |
| DLQ и повторы | есть | `app/rabbitmq/topology.py:42-64`, `app/rabbitmq/consumer.py:42-73` | — |
| Расписание сбора по воркспейсу | есть | `GET/PUT /workspace/schedule` — `app/api/schedules/routes.py`; UI — `src/screens/Account.tsx`; ADR-008 | — |
| Расписание по отдельному аккаунту | есть | `GET/PUT/DELETE /bloggers/{id}/schedule` — `app/api/schedules/routes.py`; UI — `src/screens/Profile.tsx` | **Р-10**: в `openapi.yaml` есть только `/workspace/schedule` (строка 790), пер-аккаунтного расписания нет. |
| Настройки парсинга аккаунта (глубина, окно обновления) | есть | `GET/PATCH /bloggers/{id}/parsing` — `app/api/bloggers/routes.py`; `refresh_days` — `app/db/postgres/models/blogger_parsing_info.py:33`; ADR-012 | — |
| Потолок глубины прохода | есть | `parser`, коммит `a54f654` — `ParseRequested.max_items` | — |
| Квота запросов | есть | `GET /me/quota` — `app/api/me/routes.py`; `POST /internal/workspaces/{id}/quota/refill` — `app/api/quota/routes.py`; UI — `src/screens/Account.tsx:615` | — |
| Архивация останавливает сбор | не проверено | ADR-010 существует (`docs/architecture/decisions/ADR-010-...`), поведение в коде `client` отдельно не подтверждал | Проверить на стороне `client` (задача для «Бэкенд SMIP»). |

## 5. Ролики

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Лента роликов | есть | `/app/videos` → `src/routes.tsx:66`; `GET /analytics/content` — `app/api/analytics/routes.py`; `src/api/client.ts:726,736` | — |
| Пагинация ленты | есть | `src/api/client.ts:736` (`limit/offset`) | — |
| Ролики внутри карточки креатора | есть | `GET /creators/{id}/content` — `app/api/creators/routes.py`; `src/api/client.ts:694` | — |
| Ролики продукта | есть | `GET /analytics/products/{id}/videos` — `app/api/analytics/routes.py` | **Р-11**: нет в `openapi.yaml`. |
| AI-разбор ролика | план | Код есть, но выключен флагом: `FEATURES.ai = false` — `src/lib/flags.ts`; использование — `src/screens/Videos.tsx:353,414`; в меню висит как «Скоро» — `src/components/app-shell/nav.ts:77` | — |

## 6. Аналитика

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Дашборд | есть | `/app/dashboard` → `src/routes.tsx:63`; `getAnalyticsSummary` + `getVideos` — `src/screens/Dashboard.tsx:294,296`; `GET /analytics/summary` | — |
| Аналитика по креаторам | частично | `/app/analytics/creators` → `src/routes.tsx:76`; экран собирает `getCreators` + `getAnalyticsSummary` — `src/screens/CreatorAnalytics.tsx:38-39` | Выделенного эндпоинта «топ креаторов + drill-down» нет; есть `GET /analytics/blogger/{id}/summary`, экран его не использует. Это и есть предмет SMI-4→SMI-6. |
| Аналитика по кураторам | есть | `/app/analytics/curators` → `src/routes.tsx:77`; `getCuratorAnalytics` — `src/screens/CuratorAnalytics.tsx:46`; `GET /analytics/curators` | **Р-12**: нет в `openapi.yaml`. |
| История результатов креатора | есть | `GET /creators/{id}/history` — `app/api/creators/routes.py`; `src/api/client.ts:1276` | — |
| Покрытие контента | есть | `GET /analytics/content-coverage` — `app/api/analytics/routes.py` | **Р-13**: нет в `openapi.yaml`. |
| DataLens | частично | `/app/datalens` → `src/routes.tsx:73`; экран — `src/screens/DataLens.tsx` | **Р-14**: это собственный экран «продвинутой аналитики» на `GET /analytics/summary`, внешнего встраивания Яндекс DataLens в коде нет (`iframe` в `DataLens.tsx` отсутствует). При этом в тарифах DataLens продаётся как отдельная платная опция — `src/screens/Account.tsx:560` (`DATALENS_PRICE`). Название вводит в заблуждение. |
| Витрина состояний (loading/empty/error) | есть | `/app/states`, `/app/datalens/states` → `src/routes.tsx:74-75` | — |
| Экспорт CSV / PDF | есть | `src/lib/exportCsv.ts` (исп. `src/screens/Sales.tsx:19`), `src/lib/pdf.ts` (исп. `src/screens/DataLens.tsx:15`) | — |

## 7. Продукты и продажи Wildberries

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Справочник продуктов | есть | `/app/products` → `src/routes.tsx:78`; CRUD — `app/api/products/routes.py`; ADR-011 | **Р-15**: весь раздел `/products` отсутствует в `openapi.yaml`. |
| Карточка продукта | есть | `/app/products/:id` → `src/App.tsx:74`, `PRODUCT_ELEMENT` — `src/routes.tsx:111` | — |
| Привязка креаторов к продукту | есть | `GET/PUT /products/{id}/assignments` — `app/api/products/routes.py` | — |
| Контент × Продукты | есть | `/app/analytics/products` → `src/routes.tsx:79`; `GET /analytics/products`, `/analytics/products/daily` — `app/api/analytics/routes.py`; `docs/api/product-analytics-contract.md` | — |
| Воронка WB в списках продуктов (корзины → заказы → выкупы) | есть | `src/screens/Products.tsx:45-46,855-857`; коммит `52de105` | — |
| Ключ поставщика WB в настройках | есть | `src/screens/Account.tsx:815` (`WildberriesCard`), `src/api/wb.ts`; `GET/PUT/DELETE /workspace/wb-credential` — `app/api/wb/routes.py`; ADR-014 | **Р-16**: раздела `/wb` нет в `openapi.yaml`. |
| Ручная синхронизация WB | есть | `POST /workspace/wb-credential/sync` — `app/api/wb/routes.py`; `syncWbNow` — `src/screens/Account.tsx:24` | — |
| Отдельный экран «Продажи WB» | план | Экран написан (`src/screens/Sales.tsx`), но выключен: `FEATURES.wb = false` — `src/lib/flags.ts`; роут добавляется условно — `src/routes.tsx:72`; в меню как «Скоро» — `src/components/app-shell/nav.ts:76` | **Р-17**: противоречие внутри продукта — ключ WB и воронка в списках продуктов работают, а экран «Продажи WB» и блок WB в карточке креатора (`src/screens/Profile.tsx:1245`) скрыты тем же флагом. Флаг надо либо включать, либо объяснять. |

## 8. План и KPI креаторов (F45)

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Категории плана воркспейса | есть | `GET/POST /workspace/plan-categories`, `PATCH /workspace/plan-categories/{id}` — `app/api/plan/routes.py`; `src/api/plan.ts:105-136` | **Р-18**: раздела плана нет в `openapi.yaml`. |
| План креатора (назначение и статус) | есть | `GET/PATCH /creators/{id}/plan` — `app/api/plan/routes.py`; `assignCreatorPlan`, `getCreatorPlan` — `src/screens/Profile.tsx:8` | — |
| Свой план в портале креатора | есть | `GET /creator/plan` — `app/api/plan/routes.py`; `getMyPlan` — `src/screens/Portal.tsx:13` | — |
| Зоны выполнения (темп, а не «план минус факт») | есть | `PlanZone` — `src/api/plan.ts:38,62`; компонент `src/components/PlanCard.tsx`; спека `docs/superpowers/specs/2026-09-13-creator-plan-kpi-design.md` | — |
| Денежная ставка за план | план | Прямо зафиксировано, что в этой версии её нет — `src/api/plan.ts:7-8` | — |

## 9. Портал креатора

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Вход в портал | есть | `/portal` → `src/routes.tsx:81`; редирект по роли — `src/screens/Auth.tsx:410` | См. **Р-3** (входа по коду нет). |
| Свой профиль | есть | `GET /creator/profile` — `app/api/creators/routes.py:370`; `getMyCreatorProfile` — `src/screens/Portal.tsx:76` | **Р-19**: портального раздела `/creator/*` нет в `openapi.yaml`. |
| Свои аккаунты + самостоятельное добавление | есть | `GET/POST /creator/accounts` — `app/api/creators/routes.py:385,402`; `src/screens/Portal.tsx:77`, `addMyAccount` | — |
| Свои результаты и сводка | есть | `GET /creator/results`, `/creator/results/summary` — `app/api/analytics/routes.py:182,220`; `src/screens/Portal.tsx:78` | — |
| История результатов | есть | `GET /creator/results/history` — `app/api/analytics/routes.py:249`; `src/screens/Portal.tsx:79` | — |
| План/факт в портале | есть | `src/screens/Portal.tsx:80` (`getMyPlan`) | Комментарий в `src/components/Shell.tsx` говорит, что пункт «План/факт» из меню портала убран, хотя данные на экране есть — расхождение навигации и содержимого, мелкое. |

## 10. Оплата

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Экран «Оплата» | есть | `/app/billing` → `src/routes.tsx:84`; `src/screens/Account.tsx:553` | — |
| Тариф и его стоимость | частично | Тариф берётся из локального стора — `store.getBilling()`, `src/screens/Account.tsx:556`; честная подпись «оплата на сайте подключится позже — тариф пока назначает менеджер» — `src/screens/Account.tsx:600` | — |
| Квота в биллинге | есть | `useStore(() => store.getQuota())` от `GET /me/quota` — `src/screens/Account.tsx:564` | — |
| Экраны оплаты ЮKassa (выбор → checkout → успех/ошибка) | план | `/app/billing/pay*` → `src/routes.tsx:87-91`; `src/screens/Pay.tsx` | **Р-20**: на бэкенде нет ни одного платёжного эндпоинта — в `client` отсутствует раздел billing/subscription/payment. UI полностью автономный. |
| Способ оплаты | план | `PaymentModal` пишет в локальный стор — `src/screens/Account.tsx:568` | То же, что Р-20. |
| Уведомление об окончании триала | план | `/app/billing/trial-ending` → `src/routes.tsx:91` | То же. |

## 11. Настройки

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Экран настроек | есть | `/app/settings` → `src/routes.tsx:85`; `src/screens/Account.tsx:1095` | — |
| Профиль пользователя | есть | `GET/PATCH /me` — `app/api/me/routes.py` | — |
| Расписание сбора | есть | см. раздел 4 | — |
| Ключевые слова воркспейса | есть | `/workspace/keywords` — `app/api/content_keys/routes.py` | — |
| Wildberries | есть | `src/screens/Account.tsx:1149` (`<WildberriesCard />`) | См. Р-16, Р-17. |
| Настройки отображения | частично | Хранятся только в браузере — `src/screens/Account.tsx:1109` («настройки этого экрана хранятся в браузере») | Между устройствами не переносятся. |
| Площадки пользователя | не проверено | — | **Р-21**: `openapi.yaml:301,315` описывает `/me/platforms` и `/me/platforms/{platform}`; на бэкенде у `/me` только `""` и `/quota` (`app/api/me/routes.py:10`). Эндпоинта нет, UI тоже не нашёл. |

## 12. Сквозное

| Пункт | Статус | Доказательство | Расхождение |
| --- | --- | --- | --- |
| Светлая/тёмная тема | есть | `src/lib/theme.tsx` (`ThemeProvider`, `ThemeToggle`), подключение — `src/App.tsx:54,85`; по умолчанию светлая — `theme.tsx:21` | — |
| Глобальный поиск | частично | Поле в шапке — `src/components/Shell.tsx:150-158`. По Enter уходит на `/app/creators`, **не передавая запрос** — `Shell.tsx:156` | Строка поиска выглядит рабочей, но фильтр не применяется. Кандидат в backlog. |
| Состояния загрузки/пусто/ошибка | есть | `src/components/States.tsx` (`ErrorState`), `useApi` — `src/lib/useApi.ts`; витрина — `/app/states` | — |
| Честное «не подключено» вместо выдуманных цифр | есть | ADR-002; пример — `src/screens/Sales.tsx:5-10`, `src/screens/DataLens.tsx:23-27` | — |
| Дизайн-кит | есть | `/design-kit` → `src/routes.tsx:49`; `src/screens/DesignKit.tsx` | — |
| Карта экранов | есть | `/screens` → `src/App.tsx:78`; `src/screens/ScreensIndex.tsx` | — |
| Раздел «Скоро» в меню | есть | `SOON_ITEMS` — `src/components/app-shell/nav.ts:75-78`; рендер — `AppSidebar.tsx:100-109` | — |
| Код-сплиттинг экранов | есть | `lazyEl` — `src/routes.tsx:26-33` | — |
| 404 | есть | `src/App.tsx:79` | — |
| Лендинг | есть | `/` → `src/routes.tsx:51`; `src/screens/Landing.tsx` | — |
| E2E-тесты | есть | `playwright.config.ts`, каталог `e2e/`, команда `npm run test:e2e` | Покрытие не измерял. |

---

## Сводка расхождений (источник для backlog)

### A. Спека API отстала от бэкенда — самое крупное

`docs/api/openapi.yaml` (версия 1.1.0) описывает 34 пути. Фактический `client`
ушёл далеко вперёд: в спеке **целиком отсутствуют** разделы `/products`,
`/analytics/products*`, `/analytics/curators`, `/analytics/content-coverage`,
`/workspace/plan-categories` и `/creators/{id}/plan`, `/workspace/wb-credential*`,
`/admin/*`, `/parsing-jobs`, `/creator/*` (портал), `/bloggers/{id}/schedule`,
`/creators/import`, `/creators/{id}/invite`.

Отдельно — пути, которые в спеке есть, а в коде нет или называются иначе:

| № | Спека говорит | Код говорит |
| --- | --- | --- |
| Р-1 | `/auth/password-reset/request`, `/auth/password-reset/confirm` | `/auth/password/forgot`, `/auth/password/reset` |
| Р-3 | `/portal/token-login` | удалён, вход креатора через `/auth/login` |
| Р-4 | `/team/join`, `/team/invites/{token}` | `/team/invites/accept`, `/team/invites/{invite_id}` |
| Р-21 | `/me/platforms`, `/me/platforms/{platform}` | нет такого эндпоинта |
| — | `/bloggers/{id}/reparse` | нет; есть `GET/PATCH /bloggers/{id}/parsing` |

**Риск:** спека — заявленный контракт между тремя командами. Пока она врёт,
любой новый участник напишет нерабочий код. Это задача №1 из этой сверки.

### B. Устаревшие утверждения в описании проекта

- **Р-9.** `CLAUDE.md`: «С `client` он должен общаться по RabbitMQ; на 2026-09-11
  этой интеграции нет». Интеграция есть: `client` публикует `ParseRequested`
  через outbox, `parser` слушает очередь, обратные события (`content.parsed`,
  `parse.finished`, `parse.failed`, `parse.heartbeat`) забираются с DLQ и
  повторами.
- **Р-7.** `CLAUDE.md` перечисляет 5 площадок, парсер поддерживает 7 (плюс Likee
  и Дзен).

### C. Продуктовые противоречия

- **Р-17.** Wildberries наполовину включён: ключ поставщика, синхронизация и
  воронка в списках продуктов работают, а экран «Продажи WB» и блок WB в карточке
  креатора спрятаны за `FEATURES.wb = false` и висят в меню как «Скоро».
  Решение: включать флаг или зафиксировать, почему половина функции скрыта.
- **Р-14.** «DataLens» в кабинете — это наш собственный экран аналитики, а не
  встроенный Яндекс DataLens, при этом в тарифах он продаётся отдельной строкой.
  Либо переименовать раздел, либо честно описать, что продаётся.
- **Р-20.** Весь блок оплаты (ЮKassa, тарифы, способ оплаты, триал) существует
  только как UI: на бэкенде нет ни одного платёжного эндпоинта, тариф живёт в
  локальном сторе. На самом экране «Оплата» это подписано честно, на экранах
  `/app/billing/pay*` — нет.
- **Р-2.** Экран подтверждения email есть, механизма подтверждения нет.
- Глобальный поиск в шапке принимает запрос и теряет его при переходе.

### D. Не проверено

- Останавливает ли архивация креатора сбор данных (ADR-010) — проверять в
  `client`.
- Реальное покрытие e2e-тестами относительно этой карты.

---

## Что из этого делать дальше (предложение приоритетов)

1. **Привести `openapi.yaml` к фактическому бэкенду.** Без этого любая
   параллельная работа двух команд будет расходиться. Владелец — «Бэкенд SMIP».
2. **Решить судьбу `FEATURES.wb`.** Продуктовое решение, не инженерное.
3. **Подписать статус оплаты на экранах `/app/billing/pay*`** — как это уже
   сделано на `/app/billing` (ADR-002 требует честности).
4. **Поправить `CLAUDE.md`** (RabbitMQ и список площадок).
5. **Аналитика по креаторам: drill-down** — уже заведено как SMI-6.
6. **Мелочь с понятной ценой:** передавать запрос из глобального поиска.
