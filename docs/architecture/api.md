# API: контракт с бэкендом

- Спецификация: [`../api/openapi.yaml`](../api/openapi.yaml) (v1.1.x, clients-layer `/api-v2`).
- Живой Swagger при запущенном `client`: http://localhost:8000/api-v2/docs.
- Все вызовы — в `src/api/client.ts` и `src/api/products.ts`.

## Что сайт вызывает сегодня

| Область | Эндпоинты |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `POST /portal/token-login`, `POST /team/join` |
| Креаторы | `GET/POST /creators`, `GET/PATCH/DELETE /creators/{id}`, `GET/POST /creators/{id}/accounts`, `GET /creators/{id}/content` |
| Парсинг | `PATCH /bloggers/{id}/parsing`, `POST /bloggers/{id}/reparse`, `GET /bloggers` (limit ≤ 100) |
| Аналитика | `GET /analytics/summary`, `GET /analytics/content` |
| Команда | `GET /team/members`, `DELETE /team/members/{id}`, `GET/POST /team/invites`, `DELETE /team/invites/{token}` |
| Квота | `GET /me/quota` |
| WB (флаг `wb`) | `GET/POST/DELETE /creators/{id}/articles`, `GET/POST/DELETE /creators/{id}/keywords` |
| Продукты (нет на бэкенде) | `/products*`, `/analytics/products*`, `/analytics/content-coverage` — контракт в [`../api/product-analytics-contract.md`](../api/product-analytics-contract.md) |
| Расписание (нет на бэкенде) | `GET/PUT /workspace/schedule` |

## Известные расхождения

- [`../api/frontend-backend-gaps-2026-07-10.md`](../api/frontend-backend-gaps-2026-07-10.md) — тонкие DTO.
- [`../api/backend-parser-fix-handoff.md`](../api/backend-parser-fix-handoff.md) — блокеры бэкенда.
- [`../api/web-todo-vs-parser-2026-09-11.md`](../api/web-todo-vs-parser-2026-09-11.md) §1 — что нужно от бэкенда (B1–B7).

## Правила

- Ошибку «роут не реализован» бэкенд отдаёт как `501`, не `200` с нулями; пустой результат — `200 []`, не `404`.
- `from`/`to` включительно; счётчики без `NaN`/`null`.
- Платформы: `TT | YT | IG | VK | TH` (маппинг из `SocialPlatform` бэкенда 1:1).
