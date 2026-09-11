# Changelog

Формат: дата · что изменилось · где. Новые записи сверху.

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
