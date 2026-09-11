# Changelog

Формат: дата · что изменилось · где. Новые записи сверху.

## 2026-09-11 · Релиз v1, фаза F5 — новый UI-стек и каркас

- React 19.3 + Tailwind v4 (без глобального preflight на время миграции) + shadcn/ui на Base UI,
  TanStack Table (ADR-005). Токены под префиксом `--ui-*`, светлая/тёмная тема.
- Каркас кабинета: shadcn Sidebar с меню по ролям (владелец/менеджер/куратор, ADR-004),
  сворачивание до иконок, меню пользователя; `RequireRole` на маршрутах `/app/*`
  (креатора уводит в портал). Из шапки убраны выдуманные «Синхронизировано 4 мин назад» и «3 уведомления».
- CLI shadcn притащил сторонний npm-пакет `cn` — удалён, импорты переведены на `@/lib/utils`.

## 2026-09-11 · Релиз v1, фаза F1 — парсинг из конца в конец ✅

- Настоящий сервис-парсер — `Documents/parser/parser` (RabbitMQ уже был реализован); три копии
  в `PycharmProjects` — старый продукт на Google Sheets, источник логики для переноса.
- parser `c3d9024`: Dockerfile + `parser-migrate`/`parser-worker` в compose, подключение к брокеру
  `client` через сеть `client_default`, отдельный пользователь брокера `parser`.
- parser `7ef5fd4`: `followers_count` = null вместо 0 (не затирает подписчиков), входящие команды
  игнорируют неизвестные поля, воркер не падает на ошибке обработчика.
- client `98e3453`: токены не резервируются под элементы, которые не примет ClickHouse.
- Сквозной прогон на реальном YouTube-канале прошёл: ролик в кабинете через 5 с (`scripts/e2e_parse.py`).

## 2026-09-11 · P1 (автономный цикл, ветка `web/p1-no-backend`)

- **Найден блокер B8:** `POST /creators` в живом API нет (405); креатор создаётся инвайтом
  `POST /team/invites` `{role: creator, email}` + `Idempotency-Key` и появляется после принятия.
  Текущий add-flow не работает — нужно продуктовое решение.
- F13 — модалка редактирования шлёт `PATCH /creators/{id}` (имя, теги, `curator_id`) и `POST …/accounts` для новых ссылок — `EditCreatorModal.tsx`.
- F14 — «Архивировать» → `DELETE /creators/{id}` с подтверждением; в профиле убраны «Архивировать аккаунт» / «Обновить сейчас» (нет эндпоинта) — `Creators.tsx`, `Profile.tsx`.
- F15 — inline-смена куратора шлёт `curator_id`; кандидаты из команды (`getCuratorOptions`) — `Creators.tsx`, `client.ts`, `types.ts` (`TeamMember.id/roleKey`).
- F16 — логаут вызывает `POST /auth/logout` — `lib/auth.tsx`.
- F17 — фейковая ссылка портала и кнопка-тост убраны; экран ведёт на «Команда» — `CreatorAccess.tsx`.
- F18 — удаление участника команды через `DELETE /team/members/{id}`; инвайт получил email + `Idempotency-Key` — `Account.tsx`, `client.ts`.
- F19 — со второго шага добавления убраны «Команда» и «Частота обновления» — `AddFlow.tsx`.
- F20 — экран «Парсинг запущен» опрашивает `GET /creators/{id}` каждые 5 с до 3 мин — `AddFlow.tsx`.
- F21 — `/verify-email`: убраны фиктивный «Отправить повторно» и «Пропустить (демо)» — `Auth.tsx`.
- §3 — удалены `mock()`, `DELAY`, `getWorkers/getWbSales/getInvoices/getTiers`, фикстура `TEAM`, `PLAT_URL.PI`.
- F42 — «Продюсер · soon» убран из сайдбара — `Shell.tsx`. F44 — литералы «3 места свободно», «Квота Pro — 5 000», «Площадки: все 6» → убраны / «все 5» — `Account.tsx`, `Welcome.tsx`, `mock.ts`.

## 2026-09-11

- **P0 из списка работ (F1–F12) закрыт на сайте:**
  - `GET /bloggers` — страницы по 100 вместо `limit=500` (бэкенд отвечал 422, индекс не строился) — `src/api/client.ts`.
  - Формы входа/регистрации/онбординга без демо-данных; ошибка регистрации показывает причину от бэкенда; `/join` — минимум 8 символов; кнопки «Яндекс ID» убраны до OAuth — `src/screens/Auth.tsx`.
  - Название воркспейса в сайдбаре из сессии; дефолты SeaSilk убраны — `Shell.tsx`, `lib/settings.tsx`.
  - «Оплата»: убраны литералы (дата списания, карта 4402, 64 %/41 %, счета-фикстуры); квота — из `/me/quota` с подпиской; тарифы оставлены для MVP — `Account.tsx`, `data/store.ts`.
  - «Настройки»: площадки без выдуманного «OK» — `Account.tsx`.
  - Портал креатора без литералов дельт и спарклайнов — `Portal.tsx`.
  - DataLens: удалены «Когорты» (`Math.sin()`), «Подключено», «Поделиться», Q2, пустые табы — `DataLens.tsx`.
  - Дашборд: «Обновить» перезапрашивает данные; табы Подписчики/ER убраны до B6 — `Dashboard.tsx`.
  - Ролики: «Период» фильтрует по дате; переключатель Сетка/Список убран — `Videos.tsx`.
  - Дизайн-кит: карточка «Цвета» больше не схлопывается — `DesignKit.tsx`.
- `docs/development/setup.md`: как реально поднять `client` локально (override хостов, пересборка образов, свежие БД).
- Добавлен `CLAUDE.md` с рабочими правилами проекта.
- Документация приведена к структуре `product / architecture / development`:
  `RUNBOOK.md` → `development/setup.md`, `SMIP_SITE_STATE_AND_VISION.md` → `product/vision.md`,
  устаревший `IMPLEMENT_GUIDE_FOR_CLAUDE_CODE.md` → `development/archive/`.
- ADR-001 (сайт работает против `client`), ADR-002 (нет mock-режима).
- Сверка сайта с парсером: `docs/api/web-todo-vs-parser-2026-09-11.md` (44 пункта, B1–B7).
- Установлены навыки в `.agents/skills/` (code-review-and-quality, webapp-testing,
  evals, obsidian).

## Ранее

См. `git log` — коммиты `feat: wire SPA to live FastAPI backend (/api-v2)`,
`fix: сайт перестаёт обещать то, чего бэкенд не умеет`,
`feat(products): витрина «Контент × Продукты × Продажи»`.
