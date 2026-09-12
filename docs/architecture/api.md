# API: контракт с бэкендом

Актуально на 2026-09-11 (ветка `feat/release-v1` в `client`). Сверено с живым `/api-v2`.

- Живой Swagger при запущенном `client`: http://localhost:8000/api-v2/docs.
- Все вызовы сайта — в `src/api/client.ts` и `src/api/products.ts`; экраны URL не знают.
- `docs/api/openapi.yaml` в этом репо устарел (v1.1.x); источник правды — живой `/api-v2/openapi.json`.

## Роли и видимость (ADR-004)

`owner | manager | curator | creator` + флаг `users.is_superuser` (админ платформы).
Сотрудники (owner/manager/curator) видят креаторов по скоупу (`client/app/services/access_scope.py`):
владелец — всех, менеджер — своих и креаторов своих кураторов, куратор — своих. Объект вне
скоупа отдаётся как **404**, а не 403.

## Что сайт вызывает сегодня

| Область | Эндпоинты | Кто |
|---|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | все |
| Инвайты | `GET/POST /team/invites` (`role`: manager·curator·creator, `email`, `Idempotency-Key`), `DELETE /team/invites/{invite_id}`, `POST /team/invites/accept` (публичный) | owner/manager/curator по правилам ADR-004 |
| Команда | `GET /team/members` (с `manager_user_id`), `DELETE /team/members/{id}`, `PATCH /team/members/{id}` `{manager_user_id}` | owner (PATCH/DELETE) |
| Креаторы | `GET /creators?limit≤100&offset`, `POST /creators` `{display_name, curator_id?, tags?}` (без email), `GET/PATCH/DELETE /creators/{id}`, `GET/POST /creators/{id}/accounts`, `GET /creators/{id}/content`, `POST /creators/{id}/invite` `{email, expires_in_days}` + `Idempotency-Key` | staff |
| Парсинг | `POST /parsing-jobs` `{user_blogger_id}` + `Idempotency-Key`, `GET /parsing-jobs`, `GET /parsing-jobs/{id}`, `GET/PATCH /bloggers/{id}/parsing`, `GET /bloggers?limit≤100` | staff |
| Расписание | `GET/PUT /workspace/schedule` (PUT — владелец·менеджер), `GET/PUT/DELETE /bloggers/{id}/schedule` (DELETE — вернуть аккаунт к правилу пространства) | staff |
| Аналитика | `GET /analytics/summary`, `GET /analytics/content` | staff |
| Креатор (портал) | `GET /creator/results`, `GET /creator/results/summary` | creator |
| Квота | `GET /me/quota` | **только owner** |
| WB (флаг `wb`) | `GET/POST/DELETE /creators/{id}/articles`, `GET/POST/DELETE /creators/{id}/keywords` | staff |
| Продукты (нет на бэкенде) | `/products*`, `/analytics/products*`, `/analytics/content-coverage` — контракт `docs/api/product-analytics-contract.md` | — |

## Ловушки (проверено на живом стеке)

1. **`{blogger_id}` в `/bloggers/{blogger_id}/…` — это id привязки аккаунта** (`user_bloggers.id` =
   `SocialAccount.id` на сайте), а не глобальный `blogger_id`. То же для `user_blogger_id` в `/parsing-jobs`.
2. **Привязка аккаунта не запускает парсинг.** После `POST /creators/{id}/accounts` сайт сам вызывает
   `POST /parsing-jobs` (так делает мастер «Добавить креатора»).
3. `GET /creators` и `GET /bloggers` отдают максимум 100 за запрос — сайт листает до `total`.
4. Ссылку-приглашение сайт собирает от своего адреса (`${origin}/join?t=`): бэкенд строит `url`
   от `FRONTEND_BASE_URL`, локально это прод-домен.
5. `/me/quota` — только владелец; остальные роли получают 403.

## Удалено / не существует

`/team/join` (→ `/team/invites/accept`), `/portal/token-login` (креатор входит по email+паролю),
`/bloggers/{id}/reparse` (→ `/parsing-jobs`),
`DELETE /team/invites/{token}` (→ по id).

## Правила

- Роут не реализован → бэкенд отдаёт `501`, не `200` с нулями; пустой результат — `200 []`.
- `from`/`to` включительно; счётчики без `NaN`/`null`.
- Платформы: `TT | YT | IG | VK | TH | LK | DZ`.
