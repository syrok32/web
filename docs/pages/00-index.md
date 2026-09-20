# Карта соответствия: маршруты → `docs/pages`

> Нумерация файлов `docs/pages/NN-*.md` не следует порядку `ROUTES` в
> `src/routes.tsx` — номер закрепляется за файлом произвольно в момент его
> создания (SMI-17). Эта страница — единственный источник правды о том, какой
> номер что означает; при добавлении новой страницы номер сюда дописывается.
>
> Всего маршрутов сайта — **36** (`src/routes.tsx`, массив `ROUTES`; `/app/sales`
> считается, хотя скрыт флагом `FEATURES.wb` — `src/lib/flags.ts`). Два
> параметрических маршрута вне массива (`/app/profile/:handle`,
> `/app/products/:id`) документируются вместе с ближайшим пунктом сайтмапа
> (карточка креатора, карточка продукта), отдельных номеров не получают.
>
> Драйв-даун по креатору (`CreatorDrilldown` внутри `/app/analytics/creators`,
> ADR-015) покрыт задачей SMI-15, не SMI-17 — отмечен как готовый.
>
> Проверено: 20.09.2026.

| № | Раздел (`routes.tsx` `section`) | Маршрут | Экран (`src/screens/*`) | Файл | Статус |
| --- | --- | --- | --- | --- | --- |
| 07 | 00 · Система | `/design-kit` | `DesignKit.tsx` | `07-design-kit.md` | **есть** |
| 08 | 01 · Маркетинг | `/` | `Landing.tsx` | `08-landing.md` | **есть** |
| 09 | 02 · Вход | `/login` | `Auth.tsx` (`AppLogin`) | `09-login.md` | **есть** |
| 10 | 02 · Вход | `/signup` | `Auth.tsx` (`AppSignup`) | `10-signup.md` | **есть** |
| 11 | 02 · Вход | `/verify-email` | `Auth.tsx` (`AppVerifyEmail`) | `11-verify-email.md` | **есть** |
| 12 | 02 · Вход | `/forgot-password` | `Auth.tsx` (`AppForgotPassword`) | `12-forgot-password.md` | **есть** |
| 13 | 02 · Вход | `/reset-password` | `Auth.tsx` (`AppResetPassword`) | `13-reset-password.md` | **есть** |
| 14 | 02 · Вход | `/onboarding` | `Auth.tsx` (`AppOnboarding`) | `14-onboarding.md` | **есть** |
| 15 | 02 · Вход | `/creator-login` | `Auth.tsx` (`AppCreatorLogin`) | `15-creator-login.md` | **есть** |
| 16 | 02 · Вход | `/join` | `Auth.tsx` (`AppManagerJoin`) | `16-join.md` | **есть** |
| 17 | 03 · Кабинет | `/app/welcome` | `Welcome.tsx` (`AppWelcome`) | `17-welcome.md` | **есть** |
| 05 | 03 · Кабинет | `/app/dashboard` | `Dashboard.tsx` | `05-dashboard.md` | **есть** |
| 02 | 03 · Кабинет | `/app/creators` | `Creators.tsx` | `02-creators.md` | **есть** |
| 03 | 03 · Кабинет | `/app/profile/:handle` (сайтмап: `/app/profile`) | `Profile.tsx` | `03-creator-card.md` | **есть** |
| 04 | 03 · Кабинет | `/app/videos` | `Videos.tsx` | `04-videos.md` | **есть** |
| 01 | 04 · Добавление | `/app/creators/add` | `AddFlow.tsx` (`AppAddName`) | `01-add-creator.md` | **есть** |
| 20 | 04 · Добавление | `/app/creators/add/parsing` | `AddFlow.tsx` (`AppAddParsing`) | `20-add-parsing.md` | **есть** |
| 21 | 04 · Добавление | `/app/creators/access` | `CreatorAccess.tsx` | `21-creator-access.md` | **есть** |
| 22 | 05 · Аналитика | `/app/sales` (флаг `FEATURES.wb`, сейчас выключен) | `Sales.tsx` (`AppSales`) | `22-sales.md` | **есть** |
| 18 | 05 · Аналитика | `/app/datalens` | `DataLens.tsx` (`AppDataLens`) | `18-datalens.md` | **есть** |
| 19 | 05 · Аналитика | `/app/datalens/states` | `DataLens.tsx` (`AppDataLensStates`) | `19-datalens-states.md` | **есть** |
| 23 | 05 · Аналитика | `/app/states` | `DataLens.tsx` (`AppStates`) | `23-states.md` | **есть** |
| 06 | 05 · Аналитика | `/app/analytics/creators` | `CreatorAnalytics.tsx` | `06-creator-analytics.md` | **есть** (SMI-15) |
| 24 | 05 · Аналитика | `/app/analytics/curators` | `CuratorAnalytics.tsx` | `24-curator-analytics.md` | **есть** |
| 25 | 05 · Аналитика | `/app/products` (+ `/app/products/:id`) | `Products.tsx` / `ProductDetail.tsx` | `25-products.md` | **есть** |
| 26 | 05 · Аналитика | `/app/analytics/products` | `ContentProducts.tsx` | `26-content-products.md` | **есть** |
| 27 | 06 · Портал | `/portal` | `Portal.tsx` (`CreatorPortal`) | `27-portal.md` | **есть** |
| 28 | 07 · Аккаунт | `/app/team` | `Account.tsx` (`AppTeam`) | `28-team.md` | **есть** |
| 29 | 07 · Аккаунт | `/app/billing` | `Account.tsx` (`AppBilling`) | `29-billing.md` | **есть** |
| 30 | 07 · Аккаунт | `/app/settings` | `Account.tsx` (`AppSettings`) | `30-settings.md` | **есть** |
| 31 | 08 · Оплата | `/app/billing/pay` | `Pay.tsx` (`AppPaySelect`) | `31-pay-select.md` | **есть** |
| 32 | 08 · Оплата | `/app/billing/pay/checkout` | `Pay.tsx` (`AppPayCheckout`) | `32-pay-checkout.md` | **есть** |
| 33 | 08 · Оплата | `/app/billing/pay/success` | `Pay.tsx` (`AppPaySuccess`) | `33-pay-success.md` | **есть** |
| 35 | 08 · Оплата | `/app/billing/pay/error` | `Pay.tsx` (`AppPayError`) | `35-pay-error.md` | **есть** |
| 36 | 08 · Оплата | `/app/billing/trial-ending` | `Pay.tsx` (`AppTrialEnding`) | `36-trial-ending.md` | **есть** |
| 34 | 09 · Платформа | `/app/admin` | `Admin.tsx` (`AppAdmin`) | `34-admin.md` | **есть** |

Не в таблице (параметрический, без своего номера, документируется у карточки
продукта — задача SMI-17 не создаёт под него отдельный файл):

| Маршрут | Экран | Куда смотреть |
| --- | --- | --- |
| `/app/products/:id` | `ProductDetail.tsx` (`AppProductDetail`) | `25-products.md`, раздел «Карточка продукта» |

## Прогресс SMI-17

Готовы все 36 файлов. Приёмка задачи — 35 маршрутов (36 минус drill-down,
`06-creator-analytics.md` сделан в рамках SMI-15) — выполнена.

Формат — как у уже готовых страниц: назначение и доступ (роль по ADR-004,
`nav.ts`/`rolesForPath`), источники данных (эндпоинт `client` по коду
`app/api/…`, не по `openapi.yaml`), состояния загрузки/пусто/ошибки (ADR-002),
что не сделано (ссылка на `roadmap.md` F…/В… или на находку Р… из
`functional-map-2026-09-18.md`), дата проверки и ссылки `файл:строка`.

Известное ограничение: `01`–`05` написаны раньше (24.06.2026, до интеграции с
`client` и до формата с «Проверено: <дата>») и не были обновлены в этой задаче
— формат и часть содержимого устарели относительно `06`–`36`. Отдельная
находка, не входит в объём SMI-17 (см. changelog).
