# ADR-020 — Access token и роль только в памяти web-приложения

Дата: 2026-09-23 · Статус: **принято владельцем продукта**

## Контекст

Backend уже выдаёт короткоживущий access JWT и вращает refresh token в
HttpOnly cookie. `web` сейчас сохраняет access token и сериализованного
пользователя/роль в `localStorage`, затем считает это состояние достаточным
для protected routes. Это увеличивает последствия XSS и позволяет UI до
первого API-вызова доверять устаревшей роли.

## Проблема

Нужно переживать reload без хранения bearer token в доступном JavaScript
persistent storage, всегда получать актуальные роли с backend и не отзывать
refresh family из-за одновременного refresh в нескольких вкладках.

## Варианты

1. Оставить access token и user snapshot в `localStorage`.
2. Хранить access token только в памяти, восстанавливать сессию через
   HttpOnly refresh-cookie.
3. Перенести access token в отдельную HttpOnly cookie и сделать все API calls
   cookie-authenticated.

## Решение

Выбран вариант 2. Он использует существующий bearer API и refresh rotation,
не требует переводить все endpoints на cookie auth и убирает долгоживущий
секрет из persistent browser storage. Вариант 3 потребовал бы CSRF-защиты
для всех mutating endpoints, а не только для refresh/logout.

### Bootstrap и состояния

- Access token, user и role существуют только в памяти текущей вкладки.
  `localStorage`, `sessionStorage`, IndexedDB и Cache Storage их не содержат.
- При старте `AuthProvider` имеет состояние `checking`, вызывает
  `POST /auth/refresh` с cookie, затем использует возвращённые access token и
  user либо переходит в `anonymous`. До завершения проверки protected route
  показывает нейтральный loader и не редиректит на `/login`.
- После refresh выполняется `/me`, если auth response не содержит полный
  актуальный профиль. Route decisions принимаются только по этому server
  snapshot; persisted role отсутствует.
- Login/register/invite accept кладут новый access token и user только в
  memory store. Demo-login удаляется из product flow.

### Refresh и несколько вкладок

- В одной вкладке действует single-flight: все запросы, получившие `401`, ждут
  один refresh promise, затем каждый повторяется не более одного раза.
- Между вкладками refresh сериализуется через Web Locks API с именем
  `smip-auth-refresh`. Вкладка после получения lock использует актуальную
  cookie, которую мог обновить предыдущий holder.
- `BroadcastChannel('smip-auth')` передаёт только события `session-refreshed`
  и `logout`; токены и профиль через него не передаются. После чужого refresh
  вкладка без access token выполняет свой refresh уже после lock.
- Если Web Locks недоступен, приложение не делает параллельные speculative
  refresh: вкладка ждёт broadcast с bounded timeout и затем выполняет один
  запрос. Backend сохраняет reuse detection; ослаблять её ради клиента нельзя.

### Logout и ошибки

- `POST /auth/logout` выполняется с refresh cookie и CSRF/Origin проверкой,
  отзывает текущую refresh family. Локальная память очищается в `finally`,
  затем отправляется broadcast logout.
- `401` после единственного retry завершает сессию. `403` не запускает refresh:
  это отказ доступа, который UI показывает без подмены на logout.
- Смена/деактивация роли на сервере применяется при следующем `/me` или refresh;
  backend остаётся единственной security boundary независимо от UI.

### Cookie и CSRF

- Refresh cookie: `HttpOnly`, `Secure` в production, ограниченный `Path`,
  согласованный `SameSite`; raw refresh token не возвращается в JSON.
- `/auth/refresh` и `/auth/logout` проверяют `Origin` по frontend allowlist и
  отклоняют cross-site запрос. CORS не разрешает credentialed wildcard origin.
- Access JWT передаётся только `Authorization: Bearer` и не пишется в логи,
  analytics, error reports или URL.

## Публичный контракт

- `POST /auth/login`, `/auth/register`, `/team/invites/accept` и
  `/auth/refresh` возвращают единый `AuthResponse { access_token, token_type,
  user }`, refresh token — только cookie.
- `POST /auth/logout` идемпотентен: повтор после отзыва также завершает
  локальный logout без утечки состояния сессии.
- `GET /me` возвращает текущие `role`, `is_superuser`, workspace и профиль,
  достаточные для навигации; frontend не восстанавливает их из cache.

## Последствия и компромиссы

- Reload всегда требует один backend round-trip и краткое `checking` state.
- Каждая вкладка имеет свой access token, но общую rotating cookie; поэтому
  межвкладочная сериализация — часть корректности, а не оптимизация.
- XSS всё ещё может украсть токен из памяти активной вкладки. Решение уменьшает
  время и поверхность экспозиции, но не заменяет CSP, безопасный rendering и
  запрет непроверенного HTML.

## Проверка решения

- Unit tests memory store, bootstrap states и single-flight retry.
- Browser tests: reload восстанавливает сессию; browser storage не содержит
  token/user/role; две вкладки одновременно получают `401` без family revoke.
- Security tests: cookie flags, Origin/CORS, refresh reuse, logout broadcast,
  server-side role downgrade и отсутствие token в URL/log payload.
- Creator не может открыть staff route, а staff — creator portal только на
  основании свежего server user.

## Что может потребовать пересмотра позднее

- Полный cookie-auth API, если продукт откажется от Bearer clients.
- Поддержка браузеров без Web Locks, если fallback покажет реальные гонки.
- Отдельная политика «доверенное устройство» с более длинным refresh TTL.
