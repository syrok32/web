# Архитектура: обзор

```
┌────────────────┐   /api-v2 (REST, JWT)   ┌──────────────────┐  RabbitMQ  ┌──────────────────┐
│  smip/web SPA  │ ──────────────────────▶ │  client (FastAPI) │ ─────────▶ │  парсер соцсетей  │
│  React + Vite  │ ◀────────────────────── │  Postgres + CH    │ ◀───────── │  (develop/etap1)  │
└────────────────┘                          └──────────────────┘            └──────────────────┘
                                             parse.requested →              ← content.parsed,
                                                                              parse.finished/failed
```

## Три репозитория

| Репозиторий | Роль | Где |
|---|---|---|
| `smip/web` (этот) | SPA кабинета | `/Users/step/Downloads/smip/web` |
| `client` | REST-бэкенд кабинета, хранение, оркестрация парсинга через RabbitMQ | `/Users/step/Documents/client`, `docs/ARCHITECTURE.md` там же |
| `parsersocialmedia-*` | сбор данных с площадок; сегодня — монолит вокруг Google Sheets без RabbitMQ | `/Users/step/PycharmProjects/parsersocialmedia-develop` |

Подробная сверка возможностей: [`../api/web-todo-vs-parser-2026-09-11.md`](../api/web-todo-vs-parser-2026-09-11.md) §0.

## Фронтенд

- **Маршруты** — `src/routes.tsx` (таблица `ROUTES`), `src/App.tsx` (провайдеры, `RequireAuth`).
- **Экраны** — `src/screens/*`, общие компоненты — `src/components/*`, оболочка — `Shell.tsx`.
- **Данные** — `src/api/client.ts` делает все HTTP-вызовы и маппит DTO → view-model,
  затем кладёт в `src/data/store.ts` (кэш на `useSyncExternalStore`). Экраны читают
  store через `useStore` / `useApi`. Новых state-библиотек нет — это осознанно.
- **Сессия** — JWT в `localStorage`, `http()` сам обновляет токен через `/auth/refresh`
  и разлогинивает при повторном 401 (`src/lib/session.ts`, `src/lib/auth.tsx`).
- **Bootstrap** — `src/lib/bootstrap.tsx` после входа тянет креаторов, квоту, расписание.
- **Флаги** — `src/lib/flags.ts` (`wb`, `ai`): выключенные разделы остаются в коде.
- **Стили** — CSS-переменные, тёмная/светлая тема (`src/lib/theme.tsx`, `src/styles/*`).

## Принципы

1. Один источник HTTP — `client.ts`; экраны не знают про URL.
2. Нет данных → честное пустое состояние (ADR-002), никаких фикстур в продуктовых экранах.
3. Экран, чей эндпоинт не реализован (404/405/501), показывает «не подключено» и
   называет недостающий роут (см. `src/api/products.ts`).
