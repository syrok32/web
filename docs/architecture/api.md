# API: контракт с бэкендом

Проверено по коду 19.09.2026 (`client` `app/api/`, ветка `feat/release-v1`). Источник
истины — код, а не `docs/api/openapi.yaml`: спека версии 1.1.0 описывает 34 пути и
отстала от бэкенда (см. `docs/product/functional-map-2026-09-18.md`, раздел «Сводка
расхождений A», и `project-memory.md` §7 В-1). Живой Swagger при запущенном `client`:
`http://localhost:8000/api-v2/docs` — не проверялось вживую в этой задаче (Docker в
песочнице не поднят).

- Все вызовы сайта — в `src/api/client.ts`, `src/api/products.ts`, `src/api/plan.ts`,
  `src/api/wb.ts`, `src/api/admin.ts`; экраны URL не знают.
- Все пути ниже — без глобального префикса `/api-v2` (его добавляет
  `app.include_router(router, prefix=prefix)` — `client:app/__main__.py:73`).

Раздел «Целевой аддитивный контракт» в конце описывает принятую архитектуру
ADR-018–020, **которой в текущем backend ещё нет**. До реализации код `client`
остаётся источником истины для фактических ответов.

## Роли и видимость (ADR-004)

`owner | manager | curator | creator` + флаг `users.is_superuser` (админ платформы,
не привязан к воркспейсу). Иерархия и меню — `src/components/app-shell/nav.ts`:
`STAFF = owner|manager|curator`, `LEADS = owner|manager`.

Скоуп по ролям (`client/app/services/access_scope.py` — не проверялся построчно в
этой задаче, поведение подтверждено функциональной картой 18.09.2026): владелец видит
всех креаторов пространства, менеджер — своих и креаторов своих кураторов, куратор —
только своих. Объект вне скоупа — **404**, а не 403.

Зависимости FastAPI, которые реально режут доступ (видно в сигнатурах хендлеров):
`StaffUserDep` (owner/manager/curator), `OwnerOrManagerUserDep` (owner/manager),
`OwnerUserDep` (только owner), `CreatorUserDep` (только creator), `SuperuserDep`
(только `is_superuser`).

## Что сайт вызывает сегодня — по разделам `app/api/`

| Раздел | Эндпоинты | Кто (зависимость) |
| --- | --- | --- |
| **Auth** (`auth/routes/*`, префикс `/auth`) | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/password/forgot`, `/auth/password/reset` | без роли (сессии ещё нет) |
| **Команда** (`team/routes.py`) | `GET /team/members`, `PATCH/DELETE /team/members/{user_id}`, `GET/POST /team/invites`, `DELETE /team/invites/{invite_id}`, `POST /team/invites/accept` (публичный, по токену) | staff; `PATCH/DELETE /team/members` и создание инвайта — owner/manager |
| **Креаторы** (`creators/routes.py`, префикс `/creators`) | `GET/POST /creators`, `POST /creators/import`, `GET/PATCH/DELETE /creators/{id}`, `GET/POST /creators/{id}/accounts`, `GET /creators/{id}/content`, `GET /creators/{id}/history`, `POST /creators/{id}/invite` | staff, скоуп по роли |
| **Портал креатора** (`creators/routes.py`, `portal_router`, префикс `/creator`) | `GET /creator/profile`, `GET/POST /creator/accounts` | `CreatorUserDep` — только сам креатор |
| **Аккаунты площадок** (`bloggers/routes.py`, префикс `/bloggers`) | `GET/POST /bloggers`, `GET/PATCH/DELETE /bloggers/{id}`, `GET/PATCH /bloggers/{id}/parsing` | staff |
| **Расписание** (`schedules/routes.py`) | `GET/PUT /workspace/schedule`, `GET/PUT/DELETE /bloggers/{id}/schedule` (`DELETE` — вернуть аккаунт к правилу пространства) | staff; `PUT` — owner/manager |
| **Парсинг** (`parsing_jobs/routes.py`, префикс `/parsing-jobs`) | `POST /parsing-jobs` (202, требует `Idempotency-Key`), `GET /parsing-jobs`, `GET /parsing-jobs/{id}` | staff |
| **Аналитика** (`analytics/routes.py`, префикс `/analytics`) | `GET /analytics/content`, `/analytics/summary`, `/analytics/curators`, `/analytics/blogger/{id}/summary`, `/analytics/products`, `/analytics/products/daily`, `/analytics/products/{id}/videos`, `/analytics/content-coverage` | staff; `/analytics/curators` — owner/manager |
| **Портал: результаты** (`analytics/routes.py`, `creator_router`, префикс `/creator`) | `GET /creator/results`, `/creator/results/summary`, `/creator/results/history` | только creator |
| **Ключевые слова и артикулы** (`content_keys/routes.py`) | `GET/POST/DELETE /workspace/keywords{,/{id}}`, `GET/POST/DELETE /creators/{id}/keywords{,/{kid}}`, `GET/POST/DELETE /creators/{id}/articles{,/{aid}}` | staff; создание/удаление — owner/manager |
| **Продукты** (`products/routes.py`, префикс `/products`) | `GET/POST /products`, `GET/PATCH/DELETE /products/{id}`, `GET/PUT /products/{id}/assignments` | staff (ADR-011); назначения — в скоупе роли (ADR-004, A4-F02) |
| **Wildberries** (`wb/routes.py`) | `GET/PUT/DELETE /workspace/wb-credential`, `POST /workspace/wb-credential/sync` | staff; экран и WB-блок в профиле скрыты `FEATURES.wb = false` (см. В-2) |
| **План/KPI** (`plan/routes.py`) | `GET/POST /workspace/plan-categories`, `PATCH /workspace/plan-categories/{id}`, `GET/PATCH /creators/{id}/plan`, `GET /creator/plan` | staff (категории, план креатора); `/creator/plan` — только creator |
| **Я / квота** (`me/routes.py`, префикс `/me`) | `GET/PATCH /me`, `GET /me/quota` | `PATCH /me` и `GET /me/quota` — только owner (`OwnerUserDep`, `me/routes.py:36,55`) |
| **Квота (служебное)** (`quota/routes.py`, префикс `/internal/workspaces`) | `POST /internal/workspaces/{id}/quota/refill` | внутренний эндпоинт, не для UI-ролей |
| **Админ-консоль** (`admin/routes.py`, префикс `/admin`) | `GET/PATCH /admin/workspaces`, `PATCH /admin/workspaces/{id}`, `GET/PATCH /admin/users`, `GET /admin/parsing-jobs` | только `is_superuser` (`SuperuserDep`) |
| **Health** (`health/routes.py`) | `GET /health`, ещё один служебный `GET` | без роли |

Разделов, которых **нет** на бэкенде: биллинг/подписки/платежи (весь `/app/billing/pay*`
— автономный UI, см. Р-20), подтверждение email (см. Р-2), `/me/platforms` (см. Р-21).

## Ловушки (из функциональной карты и кода)

1. **`{blogger_id}` в `/bloggers/{blogger_id}/…`** — это id привязки аккаунта
   (`user_bloggers.id`), а не глобальный id блогера. То же для `user_blogger_id` в
   `/parsing-jobs`.
2. **Привязка аккаунта не запускает парсинг.** После `POST /creators/{id}/accounts`
   сайт сам вызывает `POST /parsing-jobs` (так делает мастер «Добавить креатора»).
3. `GET /creators` и `GET /bloggers` отдают максимум 100 за запрос — сайт листает до
   `total` (`src/api/client.ts`).
4. Ссылку-приглашение сайт собирает от своего адреса (`${origin}/join?t=`); бэкенд
   строит `url` от `FRONTEND_BASE_URL`.
5. `/me/quota` и `PATCH /me` — только владелец; остальные роли получают 403.
6. **`FEATURES.wb = false`** прячет три вещи одним флагом: экран `/app/sales`,
   WB-блок в карточке креатора, редактор подменных артикулов в мастере добавления —
   при этом `GET/PUT/DELETE /workspace/wb-credential` и воронка в списках продуктов
   уже работают вне флага (см. project-memory §7 В-2).

## Удалено / не существует (расхождение с `openapi.yaml`)

`/team/join` (→ `/team/invites/accept`), `/portal/token-login` (креатор входит по
email+паролю через `/auth/login`), `/bloggers/{id}/reparse` (→ `/parsing-jobs`),
`DELETE /team/invites/{token}` (→ по `{invite_id}`), `/auth/password-reset/request`
и `/auth/password-reset/confirm` (→ `/auth/password/forgot`, `/auth/password/reset`),
`/me/platforms` (эндпоинта нет вовсе).

Полный перечень расхождений спеки с кодом — `docs/product/functional-map-2026-09-18.md`,
раздел «Сводка расхождений A».

## Правила

- Роут не реализован → бэкенд отдаёт `501`, не `200` с нулями; пустой результат —
  `200 []` (ADR-002 на стороне бэкенда).
- `from`/`to` включительно; счётчики без `NaN`/`null`.
- Платформы: `TT | YT | IG | VK | TH | LK | DZ` (7 площадок — `src/data/types.ts:13`,
  парсер умеет Likee и Дзен сверх исходных пяти, см. project-memory §5).

## Целевой аддитивный контракт ADR-018–020

### Parsing jobs

`POST /parsing-jobs` принимает прежний `user_blogger_id` и новый
`target_urls` (0–20). URL нормализуются в canonical IDs, входят в
idempotency fingerprint и должны соответствовать платформе аккаунта.

`POST`, list и detail responses получают status
`queued|running|completed|partial|failed|cancelled|insufficient_credits` и поля
`discovered`, `new`, `updated`, `skipped`, `failed`, `charged`,
`finish_reason`, `truncated`, `issues[]`. Максимум — 50 принятых версий на job;
каждая `new`/`updated` оплачивается, replay не оплачивается.

`issues[]` содержит только безопасные machine codes и сообщения. Raw provider
response хранится только в редактированных server logs. Полный wire/data
contract — [ADR-018](decisions/ADR-018-stable-profile-first-parsing-v2.md).

### Content provenance

Content responses аддитивно получают `external_content_id`, `content_kind`,
`discovery_source` и `collection_source`. `discovery_source` неизменен после
первого обнаружения; `collection_source` относится к выбранной версии метрик.
Старый `link` остаётся, но больше не является единственным identity key.

### KPI

Существующие plan endpoints сохраняются и получают новые targets/funnel,
`requested_metric`, `effective_metric`, source/attribution state, video-plan,
pace и compensation breakdown. Добавляются:

- `GET /creators/{id}/plan/history?months=12` — staff в creator scope;
- `GET /creator/plan/history?months=12` — только текущий creator.

Money fields сериализуются owner/manager только для доступных creator records.
Обе роли также получают обезличенный workspace-wide WB aggregate — явное
исключение ADR-004 без чужих creator rows/drill-down. Curator/creator не получают
ключи с суммами. Изменять tiers и money config может только owner. Полные формулы и fallback semantics —
[ADR-019](decisions/ADR-019-creator-kpi-bot-parity.md).

### Auth

Login/register/invite accept/refresh возвращают единый `AuthResponse` с
коротким access token и актуальным `user`; refresh token остаётся только в
HttpOnly cookie. `/auth/refresh` и `/auth/logout` проверяют Origin. Web не
персистит token/user/role и восстанавливает их при bootstrap по ADR-020.
