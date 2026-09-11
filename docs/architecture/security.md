# Безопасность и доступ

## Аутентификация

- JWT access-токен (Bearer) хранится в `localStorage['smip-token-v1']`
  (`src/lib/session.ts`). Refresh — httpOnly cookie, ротация на бэкенде.
- `http()` в `src/api/client.ts`: на 401 один раз пробует `POST /auth/refresh`, при
  повторном 401 чистит сессию и уводит на `/login`.
- Креатор входит по одноразовой токен-ссылке: `POST /portal/token-login`.
- Менеджер — по инвайту: `POST /team/join` с токеном из URL.

## Роли

`owner | manager` видят кабинет `/app/*`; `creator` — только `/portal`. Роутинг
защищён `RequireAuth` в `src/App.tsx`; серверная проверка ролей — на бэкенде.

## Что важно не сломать

- Секреты и адреса — только через env (`VITE_API_BASE`), в коде их нет.
- Токен в `localStorage` уязвим к XSS → не вставлять `dangerouslySetInnerHTML` с
  пользовательским содержимым; описания роликов рендерятся как текст.
- Ссылки на внешние площадки — `rel="noopener noreferrer"`.

## Открытые вопросы

- Верификация email: экран `/verify-email` есть, эндпоинта повторной отправки нет (F21).
- Восстановление пароля и OAuth (Яндекс ID) — не реализованы (F40).
