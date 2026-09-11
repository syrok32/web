# Безопасность и доступ

## Аутентификация

- JWT access-токен (Bearer) хранится в `localStorage['smip-token-v1']`
  (`src/lib/session.ts`). Refresh — httpOnly cookie, ротация на бэкенде.
- `http()` в `src/api/client.ts`: на 401 один раз пробует `POST /auth/refresh`, при
  повторном 401 чистит сессию и уводит на `/login`.
- Сотрудник или креатор приходит по инвайту: `/join?t=` → `POST /team/invites/accept` (задаёт пароль;
  email должен совпасть с инвайтом). Дальше вход по email и паролю (`/login`, для креатора `/creator-login`).
- Сырые токены инвайтов бэкенд в логи не пишет; отзыв — по id инвайта.

## Роли

`owner | manager | curator` видят кабинет `/app/*` (меню и доступ к маршрутам — `src/components/app-shell/nav.ts`,
`RequireRole`); `creator` — только `/portal`. Это UX: настоящие права и скоуп данных проверяет бэкенд
(`access_scope.py`, объект вне скоупа → 404).

## Что важно не сломать

- Секреты и адреса — только через env (`VITE_API_BASE`), в коде их нет.
- Токен в `localStorage` уязвим к XSS → не вставлять `dangerouslySetInnerHTML` с
  пользовательским содержимым; описания роликов рендерятся как текст.
- Ссылки на внешние площадки — `rel="noopener noreferrer"`.

## Открытые вопросы

- Верификация email: экран `/verify-email` есть, эндпоинта повторной отправки нет (F21).
- Восстановление пароля и OAuth (Яндекс ID) — не реализованы (F40).
