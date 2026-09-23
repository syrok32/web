# Архитектура: обзор

Проверено по коду 19.09.2026 (все три репозитория, ветка `feat/release-v1`).
Целевая архитектура, принятая 23.09.2026, отдельно помечена ниже и ещё не
считается реализованной.

```
┌────────────────┐   /api-v2 (REST, JWT)   ┌──────────────────┐  RabbitMQ  ┌──────────────────┐
│  smip/web SPA  │ ──────────────────────▶ │  client (FastAPI) │ ─────────▶ │  parser           │
│  React + Vite  │ ◀────────────────────── │  Postgres + CH    │ ◀───────── │  (соцсети)        │
└────────────────┘                          └──────────────────┘            └──────────────────┘
                                             parse.requested →              ← content.parsed,
                                                (через outbox)                parse.finished/failed,
                                                                               parse.heartbeat
```

Фронт ходит **только** в `client` (ADR-001); `client` ставит задачи парсеру через
RabbitMQ и получает результаты обратно. Фронт никогда не обращается к парсеру
напрямую. Интеграция `client` ↔ `parser` **работает**: `client` публикует
`ParseRequested` через outbox (`app/rabbitmq/publisher.py`,
`app/workers/outbox_worker.py`), `parser` слушает очередь и возвращает
`content.parsed` / `parse.heartbeat` / `parse.finished` / `parse.failed`
(`app/rabbitmq/topology.py`), с DLQ и повторами.

## Три репозитория

| Репозиторий | Роль | Где |
| --- | --- | --- |
| `web` (этот) | SPA кабинета: React 18 + TypeScript + Vite + react-router | `/Users/step/Downloads/smip/web` |
| `client` | REST-бэкенд кабинета (`/api-v2`), Postgres + ClickHouse, оркестрация парсинга через RabbitMQ, воркеры `scheduler`/`outbox`/`parser_events` | `/Users/step/Documents/client` |
| `parser` | сбор данных с 7 площадок (TikTok, YouTube, Instagram, VK, Threads, Likee, Дзен), слушает RabbitMQ, своей БД ClickHouse не имеет | `/Users/step/Documents/parser/parser` |

Референсный (не трогаем, только для сверки возможностей) — `parsersocialmedia-develop`,
легаси-монолит вокруг Google Sheets, который продукт заменяет (ADR-003).

Контракт API — код `client` в `app/api/` (36 маршрутов сайта, детали —
`docs/architecture/api.md`), а не `docs/api/openapi.yaml`: спека версии 1.1.0
отстала (см. `docs/product/functional-map-2026-09-18.md`).

## Фронтенд (`web`)

- **Маршруты** — `src/routes.tsx` (таблица `ROUTES`, 36 записей, каждая —
  code-split `React.lazy`), `src/App.tsx` (провайдеры, `RequireAuth`/`RequireRole`/
  `RequireSuperuser`, гварды по пути через `rolesForPath` — `nav.ts:90`). Два
  параметрических маршрута вне таблицы `ROUTES` — `/app/profile/:handle` и
  `/app/products/:id` (`PROFILE_ELEMENT`/`PRODUCT_ELEMENT` — `src/routes.tsx:96-111`).
- **Экраны** — `src/screens/*.tsx`, общие компоненты — `src/components/*`, оболочка
  кабинета — `src/components/Shell.tsx` + `src/components/app-shell/*`.
- **Меню и роли (ADR-004)** — `src/components/app-shell/nav.ts`: `navForUser`
  строит меню по `TeamRole` (`owner|manager|curator|creator`), пункт без маршрута
  в меню не попадает.
- **Данные** — `src/api/client.ts` делает HTTP-вызовы и маппит DTO → view-model
  (плюс `src/api/products.ts`, `src/api/plan.ts`, `src/api/wb.ts`, `src/api/admin.ts`
  для соответствующих разделов), результат кладётся в `src/data/store.ts` (кэш на
  `useSyncExternalStore`, без сторонних state-библиотек — ADR-005). Экраны читают
  через `useStore`/`useApi` (`src/lib/useApi.ts`).
- **Сессия** — JWT в `localStorage`, `http()` сам обновляет токен через
  `/auth/refresh` и разлогинивает при повторном 401 (`src/lib/session.ts`,
  `src/lib/auth.tsx`). Это текущее состояние; целевое — memory-only по ADR-020.
- **Bootstrap** — `src/lib/bootstrap.tsx` после входа тянет креаторов, квоту,
  расписание.
- **Флаги** — `src/lib/flags.ts` (`wb`, `ai`): выключенные разделы остаются в коде,
  но скрыты из роутов/меню (`SOON_ITEMS` — `nav.ts:75-78`).
- **Стили** — CSS-переменные, тёмная/светлая тема (`src/lib/theme.tsx`,
  `src/styles/*`), по умолчанию светлая.
- **UI-кит** — Tailwind v4 + shadcn/ui (Base UI) + TanStack Table (ADR-005, вторую
  UI-библиотеку не подключаем).

## Бэкенд (`client`)

- FastAPI, префикс `/api-v2` (`app/__main__.py:73`), разделы в `app/api/*`
  (auth, team, creators, портал `creator`, bloggers, schedules, parsing_jobs,
  analytics, content_keys, products, wb, plan, me, admin, health) — полный список
  эндпоинтов и роли доступа — `docs/architecture/api.md`.
- Хранение: Postgres (сущности, расписания, права) + ClickHouse (метрики роликов,
  `parsed_content`, воронка WB). Модель данных — `docs/architecture/data-model.md`.
- Очереди — RabbitMQ, публикация через паттерн outbox (защита от потери сообщений
  при падении между записью в БД и отправкой в очередь).
- Воркеры (по `CLAUDE.md`/окружению): `scheduler_worker` — периодический сбор по
  расписанию (ADR-008) и почасовая синхронизация Wildberries (ADR-014);
  `outbox_worker` — публикация исходящих событий; `parser_events_worker` — приём
  событий от `parser`.
- Секреты (ключ поставщика WB, токен приглашения) — шифруются Fernet, наружу не
  отдаются (`app/services/secret_box.py`, ADR-014, инвариант 6 в project-memory).

## Парсер (`parser`)

- Слушает `RabbitMQ` (`ParseRequested`), собирает 7 площадок, публикует результат
  обратно: `content.parsed`, `parse.heartbeat`, `parse.finished`, `parse.failed`.
- Своей ClickHouse не имеет — только Postgres (`app/db/postgres`); история роликов
  живёт в ClickHouse `client`, не парсера (см. project-memory §7 В-7 — важно для
  задачи миграции легаси-истории M3, там разные схемы ключей).
- Документация парсера — `parser/docs/RABBITMQ_CONTRACT.md` (контракт очередей),
  `parser/docs/PARSING_CAPABILITIES.md` (что умеет каждая площадка),
  `parser/docs/OPERATIONS.md` (эксплуатация).

## Целевой контур 23.09.2026 — ещё не реализован

Три принятых решения задают следующую границу реализации:

- [ADR-018](decisions/ADR-018-stable-profile-first-parsing-v2.md): один job
  выполняет потоковый profile pass, затем URL-fallback по отсутствующим IDs;
  `client` владеет settlement/counters, parser — acquisition и provider issues.
- [ADR-019](decisions/ADR-019-creator-kpi-bot-parity.md): формулы KPI живут в
  чистом domain service `client`, commerce data приходит через read-only
  repository adapter; Telegram-бот остаётся golden reference, не runtime dependency.
- [ADR-020](decisions/ADR-020-memory-only-web-session.md): access token/user/role
  хранятся только в памяти SPA, reload восстанавливается через вращаемую
  HttpOnly refresh-cookie и актуальный server profile.

Порядок rolling deploy: аддитивные Postgres/ClickHouse migrations и tolerant
consumer → parser producer → client API → web. URL-fallback, новый billing и
KPI parity включаются отдельными feature flags; rollback не удаляет новые данные.

## Принципы

1. Один источник HTTP на фронте — `client.ts` (+ `products.ts`/`plan.ts`/`wb.ts`/
   `admin.ts`); экраны не знают про URL.
2. **Нет mock-режима (ADR-002).** Нет данных → честное пустое состояние, никаких
   выдуманных чисел в продуктовых экранах. Витрина всех состояний — `/app/states`.
3. Экран, чей эндпоинт не реализован на бэкенде, показывает «не подключено» и
   называет недостающий роут, а не подставляет ноль.
4. Изоляция по воркспейсу (ADR-011): данные одного клиента не видны другому.
5. Документация — источник истины по решениям (ADR); расхождение кода с ADR не
   повод переписывать ADR — выносится владельцу продукта
   (`docs/product/project-memory.md`, раздел 7).
6. Новая версия метрик оплачивается на каждый новый job; replay и дубль внутри
   job не оплачиваются повторно (ADR-018).
7. Ошибка источника не представляется нулём, а финансовые поля отсекаются
   server-side по роли (ADR-019).

## Что смотреть дальше

- Разбор экранов по маршрутам — `docs/pages/` (карта соответствия — `docs/pages/00-index.md`).
- Полная сверка 12 разделов продукта с кодом — `docs/product/functional-map-2026-09-18.md`.
- Статусы фич F1–F45/B1–B8/M1–M5 — `docs/development/roadmap.md`.
- Инварианты, ADR, открытые вопросы владельцу — `docs/product/project-memory.md`.
