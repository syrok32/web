# 02. Вход, сессия и роли

Как человек попадает в кабинет SMIP, как живёт его сессия, какую роль он получает
и что эта роль разрешает видеть и делать — по коду `web` и `client`.

Проверено: 25.09.2026 по коду web 40fddfa, client d392279, parser d7d865f.

Связанные документы: [ADR-004 «Иерархия ролей»](../architecture/decisions/ADR-004-role-hierarchy.md),
[ADR-013 «Предпросмотр приглашения»](../architecture/decisions/ADR-013-predprosmotr-priglasheniya.md),
[ADR-020 «Сессия только в памяти»](../architecture/decisions/ADR-020-memory-only-web-session.md),
`client:docs/ROLE_MATRIX.md`, экраны [09-login](../pages/09-login.md) … [17-welcome](../pages/17-welcome.md),
[27-portal](../pages/27-portal.md).

Термины, которые встретятся ниже:

- **access token** — короткоживущий JWT (подписанный сервером токен; по умолчанию 15 минут,
  `client:app/config/settings.py:111`). Передаётся в заголовке `Authorization: Bearer …`.
- **refresh token** — длинная случайная строка (по умолчанию 37 дней, `settings.py:112`), живёт
  только в HttpOnly-cookie (JavaScript её не видит). Меняется на новую при каждом обновлении —
  это называется **ротацией**.
- **семейство refresh (family)** — цепочка refresh-сессий, выросшая из одного входа
  (`refresh_sessions.family_id`). Отзыв семейства = выход на всех устройствах этой цепочки.
- **скоуп (scope)** — множество креаторов, которых видит пользователь по своей роли.
- **IDOR** (Insecure Direct Object Reference) — доступ к чужому объекту подстановкой его id в URL.

---

## 1. Пути в кабинет

Общая картина: все маршруты `web` описаны в `web:src/routes.tsx:48-94`; `web:src/App.tsx:29-49`
решает, какие из них защищены. Всё, что не начинается с `/app` и не равно `/portal`, — публичное.

| Экран | Бэкенд | Статус |
| --- | --- | --- |
| `/signup` | `POST /auth/register` | рабочий |
| `/verify-email` | — | **заглушка**: бэкенда подтверждения email нет, письмо не отправляется |
| `/login` | `POST /auth/login` | рабочий |
| `/forgot-password` | `POST /auth/password/forgot` | рабочий (письмо — только если настроен SMTP) |
| `/reset-password` | `POST /auth/password/reset` | **ссылка из письма не открывает форму** (см. 1.4) |
| `/onboarding` | — | локальный экран, ничего не создаёт |
| `/join` | `POST /team/invites/accept` | рабочий |
| `/creator-login` | `POST /auth/login` | рабочий (тот же вход, другой текст) |
| `/portal` | `/creator/*` | рабочий, только роль `creator` |
| `/app/welcome` | нет своих вызовов | чек-лист, в него не ведёт ни один редирект |

### 1.1. Регистрация владельца (`/signup`)

**Что.** Создаёт новое пространство (workspace) и его владельца (`owner`).

**Как, по шагам.**

1. Экран `AppSignup` (`web:src/screens/Auth.tsx:180`) проверяет поля локально: название
   команды не пустое, email по регулярке, пароль ≥ 8 символов (`Auth.tsx:192-194`).
2. `apiSignup` (`web:src/api/client.ts:1623-1633`): чистит память сессии, под межвкладочной
   блокировкой шлёт `POST /api-v2/auth/register` с `{workspace_name, email, password}`.
3. Бэкенд (`client:app/api/auth/routes/registration.py:15-31`, rate limit `register`, 5 в минуту
   на IP) → `RegisterService.register_user` (`client:app/api/auth/services/registration.py:22-71`),
   всё в одной транзакции:
   - email ищется в нормализованном виде (`strip().lower()`, `client:app/db/postgres/crud/user.py:12-16`);
     занят → **409**;
   - `INSERT workspaces(name)` (`registration.py:34`);
   - `INSERT users(role='owner', workspace_id, email, password=argon2-хэш)` (`registration.py:38-45`,
     хэширование — `client:app/services/password.py:3`);
   - `UPDATE workspaces SET owner_user_id` (`registration.py:48`);
   - `INSERT user_api_tokens(purchased_remaining=500)` — стартовые 500 кредитов (`registration.py:17,50-54`);
   - `INSERT refresh_sessions(family_id=новый)` (`registration.py:55-59`);
   - `COMMIT`, затем `Set-Cookie: refresh_token=…` и ответ `AuthResponse` (`registration.py:69-71`).
4. Web кладёт access token в память (`startSession`, `web:src/lib/session.ts:43-48`), вызывает
   `login()` и переходит на `/verify-email` (`Auth.tsx:198-199`).
5. Ошибки: 409 → «Такой email уже зарегистрирован — войдите»; остальные — обобщённый текст по
   коду из `safeApiErrorMessage` (`Auth.tsx:201-207`, `web:src/lib/safe-errors.ts:34-48`).
   Сырой текст бэкенда пользователю больше не показывается.

Пример ответа (значения синтетические):

```json
{
  "access_token": "eyJhbGciOi…",
  "token_type": "bearer",
  "user": {
    "id": "4f1c…", "email": "anna@example.com", "role": "owner",
    "workspace_name": "Команда Анны", "display_name": null, "curator_id": null,
    "tags": [], "is_active": true, "is_superuser": false,
    "created_at": "2026-09-25T10:00:00+03:00"
  }
}
```

### 1.2. Подтверждение email (`/verify-email`) — заглушка

`AppVerifyEmail` (`web:src/screens/Auth.tsx:492-543`) не делает ни одного запроса. Кнопка
«Продолжить» ведёт на `/onboarding` (`Auth.tsx:518`). В `client` нет ни эндпоинта подтверждения,
ни отправки такого письма: единственная функция отправки почты — сброс пароля
(`client:app/services/email.py:9`). Текст экрана «Письмо со ссылкой для подтверждения отправлено»
поэтому неверен (записано в расхождения).

### 1.3. Вход (`/login`)

1. `AppLogin` (`web:src/screens/Auth.tsx:24-50`) — локальная валидация, затем `apiLogin`
   (`web:src/api/client.ts:1614-1621`).
2. `POST /auth/login` (`client:app/api/auth/routes/session.py:20-36`, rate limit 10/мин на IP) →
   `SessionService.login` (`client:app/api/auth/services/session.py:38-64`):
   - `SELECT users WHERE email = lower(email)`; нет пользователя, `is_active = false`, нет пароля
     (креатор, созданный без email) или пароль не совпал → **401 «Invalid email or password»** —
     один текст на все случаи (`session.py:47-51`);
   - воркспейс заблокирован админом → **403 «Workspace disabled»** (`session.py:53-54`);
   - `INSERT refresh_sessions` с новым `family_id`, `COMMIT`, `Set-Cookie`.
3. Web: `startSession(token)`, `login(user)`, переход на `location.state.from` или
   `/app/dashboard` (`Auth.tsx:28,44-45`). `from` пропускается через `safeInternalReturnPath`
   (`web:src/lib/safe-url.ts:15-27`): разрешены только `/app…` и `/portal…`, чтобы нельзя было
   увести пользователя на чужой сайт после входа.
4. Ошибка — единый текст «Не удалось войти. Попробуйте ещё раз.» (`Auth.tsx:46-47`). В том числе
   при 403 заблокированного воркспейса: пользователь не узнаёт причину.
5. Если прошлый выход не подтвердил сервер, на экране баннер «Сервер не подтвердил выход…» с
   кнопкой повтора (`Auth.tsx:68-80`), см. раздел 2.6.

Креатор, вошедший через `/login`, попадает на `/app/dashboard`, и охрана `RequireRole` сразу
перенаправляет его на `/portal` (`web:src/lib/auth.tsx:132`).

### 1.4. Забыли пароль и сброс

1. `/forgot-password` → `requestPasswordReset` (`web:src/api/client.ts:1605-1607`) →
   `POST /auth/password/forgot` (`client:app/api/auth/routes/password_reset.py:14-28`, 5/мин на IP).
2. `PasswordResetService.request_password_reset` (`client:app/api/auth/services/password_reset.py:24-48`):
   если пользователь существует и активен — `UPDATE users SET reset_password_token_hash = sha256(токен),
   reset_password_expires_at = now + 30 мин` (`settings.py:104`), письмо уходит фоновой задачей.
   Ответ всегда **204**, даже для несуществующего email, — чтобы форму нельзя было использовать для
   перебора адресов.
3. Письмо не уходит вовсе, если не задан `EMAIL_SMTP_HOST` — только предупреждение в лог
   (`client:app/services/email.py:10-12`).
4. **Ссылка в письме:** `EMAIL_PASSWORD_RESET_URL?token=<токен>` (`email.py:14`). Экран
   `/reset-password` читает параметр **`t`**, а не `token` (`web:src/screens/Auth.tsx:651`).
   Итог: открыв ссылку из письма, пользователь видит «Ссылка неполная — откройте её из письма
   целиком» (`Auth.tsx:687-697`) и сменить пароль не может. Это дефект, не исправлен
   (записано в расхождения). Вручную работает ссылка вида `/reset-password?t=<токен>`.
5. `POST /auth/password/reset` (`password_reset.py:31-41`) → `reset_password`
   (`services/password_reset.py:50-66`): атомарный `UPDATE users SET password=…,
   reset_password_token_hash=NULL … WHERE hash=… AND expires_at >= now RETURNING id`
   (`client:app/db/postgres/crud/user.py:86-105`) — токен одноразовый. Затем отзываются **все**
   refresh-сессии пользователя (`services/password_reset.py:61-63`). Неверный/просроченный токен → 400.
6. Web после успеха: тост и переход на `/login` (`Auth.tsx:665-667`).

Риск: уже выданные access-токены (до 15 минут) после сброса пароля продолжают работать —
`current_user` проверяет активность пользователя, но не момент смены пароля
(`client:app/api/dependencies.py:71-98`).

### 1.5. Онбординг (`/onboarding`)

`AppOnboarding` (`web:src/screens/Auth.tsx:316-398`) — публичный экран без запросов: распознаёт
ссылки локально (`parseLinks`), кнопка «Продолжить» кладёт ссылку в черновик стора и ведёт на
`/app/creators/add` (`Auth.tsx:388`), «Пропустить» — на `/app/dashboard` (`Auth.tsx:343`).
`/app/creators/add` открыт только owner и manager (`web:src/components/app-shell/nav.ts:91`), так
что для владельца, только что зарегистрировавшегося, путь рабочий.

### 1.6. Приглашение в команду и `/join`

**Кто кого может пригласить** (`client:app/api/team/service.py:166-170`):

| Приглашающий | Может пригласить |
| --- | --- |
| owner | manager, curator, creator |
| manager | curator, creator |
| curator | creator |
| creator | никого (роут закрыт `StaffUserDep`) |

Owner пригласить нельзя: схема принимает только `manager | curator | creator`
(`client:app/api/team/schemas.py:11`).

**Создание приглашения.**

1. Экран `/app/team` (`AppTeam`, `web:src/screens/Account.tsx:346`) → `createInvite`
   (`web:src/api/client.ts:1299-1311`) → `POST /team/invites` с заголовком `Idempotency-Key`
   (`client:app/api/team/routes.py:109-141`, заголовок обязателен — `routes.py:120`).
   Существующему креатору без email доступ выдаётся через `POST /creators/{id}/invite`
   (`client:app/api/creators/routes.py:376-405`; во web — `inviteCreatorToPortal`,
   `client.ts:1233-1244`, экран `/app/creators/access`).
2. `create_invite` (`client:app/api/team/service.py:278-377`):
   - проверка матрицы ролей (`service.py:295`), иначе **403**;
   - **Idempotency-Key** (ключ идемпотентности — клиент присылает уникальную строку, и повтор
     запроса с тем же ключом не создаёт второе приглашение). Ищется существующий инвайт с тем же
     ключом в воркспейсе (`service.py:307-319`). Повтор отдаёт тот же токен, но только автору и
     только при совпадении «отпечатка» тела запроса (sha256 от роли, email, срока, куратора, тегов;
     `service.py:88-107`). Чужой автор или другое тело → одинаковый **409**, до проверки срока —
     снаружи нельзя узнать, жив ли чужой инвайт (`service.py:110-126`);
   - email уже зарегистрирован в любом воркспейсе → **409** (`service.py:321-324`);
   - для креатора определяется куратор: curator — всегда он сам, manager без `curator_id` — сам,
     иначе только свой куратор; owner — любой сотрудник или никто (`service.py:184-193`);
   - `INSERT team_invites(token_hash=sha256, encrypted_token=Fernet(…), idempotency_key,
     idempotency_fingerprint, role, email, curator_user_id, tags, target_user_id, expires_at)`
     (`service.py:337-352`). Уникальность `(workspace_id, idempotency_key)` —
     `client:app/db/postgres/models/team_invite.py:13`. Сырой токен хранится только
     зашифрованным, чтобы его можно было отдать при повторе.
   - Ответ содержит `token` и `url = FRONTEND_BASE_URL/join?t=…&r=<роль>&w=<пространство>`
     (`service.py:45-54`).
3. **Письмо не отправляется.** Ссылку сотрудник копирует из интерфейса и передаёт сам.
4. Web не использует `url` бэкенда: `inviteUrl` пересобирает ссылку как
   `window.location.origin + /join?t=…` (`web:src/api/client.ts:1268-1273`), чтобы ссылка работала
   на любом стенде. При этом **теряются `r` и `w`** — предпросмотр ADR-013 на ссылках,
   скопированных из интерфейса, не срабатывает, экран `/join` показывает нейтральный текст.
5. Web генерирует новый `Idempotency-Key` (`crypto.randomUUID()`) на каждый вызов
   (`client.ts:1307`) и сам запрос не повторяет. Защита идемпотентности поэтому работает только
   для повторов на уровне сети/прокси; двойной клик создаёт два инвайта.

**Принятие (`/join?t=…`).**

1. `AppManagerJoin` (`web:src/screens/Auth.tsx:752-800`) читает `t`, а `r` и `w` — только для
   текста (ADR-013, `Auth.tsx:769-775`). Поля: имя, email, пароль.
2. `apiManagerJoin` (`web:src/api/client.ts:1663-1675`) → `POST /team/invites/accept`
   (`client:app/api/team/routes.py:170-194`, 5/мин на IP, без авторизации).
3. `accept_invite` (`client:app/api/team/service.py:482-520`), одна транзакция:
   - `SELECT team_invites WHERE token_hash = sha256(t) FOR UPDATE` (блокировка строки, чтобы два
     одновременных accept не прошли оба);
   - нет инвайта → 404; использован, отозван или истёк → 400 (`service.py:129-141`);
   - email не совпал с инвайтом → 400 (`service.py:495-496`);
   - обычный инвайт: `INSERT users(role из инвайта)` + `INSERT user_profiles(display_name,
     curator_user_id, tags, manager_user_id)` (`service.py:401-432`). Куратор, приглашённый
     менеджером, сразу закрепляется за ним (`service.py:196-208`);
   - инвайт на существующего креатора (`target_user_id`): `UPDATE users SET email, password` у того
     же `user_id` — вся история креатора сохраняется (`service.py:435-467`);
   - `UPDATE team_invites SET used_at`, `INSERT refresh_sessions`, `Set-Cookie`, `AuthResponse`
     (`service.py:470-479,513-514`).
4. Web: `login()`, переход `creator → /portal`, остальные → `/app/dashboard` (`Auth.tsx:786-788`).
   Любая ошибка — один текст «Не удалось зарегистрироваться. Ссылка могла истечь.».

Замечание: accept не проверяет, активен ли воркспейс. Сессия выдаётся, но первый же API-вызов
получит 403 «Workspace disabled».

### 1.7. Вход креатора (`/creator-login`) и портал (`/portal`)

- `/creator-login` (`AppCreatorLogin`, `web:src/screens/Auth.tsx:401-488`) — тот же
  `POST /auth/login` (`apiCreatorLogin` просто вызывает `apiLogin`, `client.ts:1636-1638`). Отличия:
  текст, различение 401 («Неверный email или пароль») и редирект по роли (`Auth.tsx:420-422`).
  Входа по коду (`/portal/token-login` из `openapi.yaml`) нет.
- На экран не ведёт ни одна ссылка в интерфейсе — только прямой URL.
- Подсказка «Откройте ссылку-приглашение из письма менеджера» (`Auth.tsx:472`) неточна: писем с
  приглашениями система не шлёт (см. 1.6).
- `/portal` охраняет `RequirePortal` (`web:src/lib/auth.tsx:137-143`): без сессии → `/login`,
  сотрудник → `/app/dashboard`. Данные портала идут только через `/creator/*`
  (`CreatorUserDep`): профиль, свои аккаунты, результаты, история, план и KPI без денег.

### 1.8. `/app/welcome`

Чек-лист «Начало работы» (`web:src/screens/Welcome.tsx:19`), пункт меню для owner/manager/curator
(`nav.ts:45`). Ни регистрация, ни вход, ни `/join` сюда не ведут: после регистрации путь —
`/verify-email` → `/onboarding`, после входа — `/app/dashboard`. Открыть можно только из меню.
Своих API-вызовов нет; «Добавьте первого креатора» отмечается по стору, который заполняет
`SessionBootstrap` (`web:src/lib/bootstrap.tsx:21`).

---

## 2. Сессия (ADR-020)

### 2.1. Где что хранится

**Что.** Access token, пользователь и роль живут только в памяти вкладки.

**Зачем.** Токен в `localStorage` доступен любому внедрённому скрипту (XSS) и переживает закрытие
браузера; роль из кэша могла устареть.

**Как.**

| Данные | Где | Ссылка |
| --- | --- | --- |
| access token | переменная модуля `accessToken` | `web:src/lib/session.ts:11,30-37` |
| пользователь и роль | React-состояние `AuthProvider` | `web:src/lib/auth.tsx:38-39` |
| refresh token | cookie `refresh_token`, HttpOnly | `client:app/api/auth/services/refresh_tokens.py:44-53` |
| признак «выход не подтверждён» | `localStorage['smip-logout-pending-v1'] = '1'` (не секрет) | `session.ts:16,68-76` |
| межвкладочная «аренда» refresh (только без Web Locks) | `localStorage['smip-auth-refresh-lease']` (id вкладки и срок) | `web:src/api/client.ts:183-249` |

Старые ключи `smip-token-v1` и `smip-session-v1` удаляются при загрузке (`session.ts:15,19-28`).
При смене сессии стор очищается от данных прошлого воркспейса (`session.ts:43-61`), а ответы на
запросы, начатые в прошлой сессии, отбрасываются по счётчику `sessionEpoch`.

**Риски.** XSS всё ещё может прочитать токен из памяти активной вкладки; решение сокращает
окно, а не закрывает класс атак. Если браузер блокирует cookie, после перезагрузки придётся
входить заново.

### 2.2. Cookie

`set_refresh_cookie` (`client:app/api/auth/services/refresh_tokens.py:44-53`):

| Флаг | Значение |
| --- | --- |
| `HttpOnly` | да |
| `Secure` | везде, кроме `ENV` = `tests`/`local`/`dev` (`refresh_tokens.py:39-41`, `settings.py:12`) |
| `SameSite` | `lax` |
| `Path` | `<PATH_PREFIX>/auth`, т. е. `/api-v2/auth` — cookie уходит только на auth-роуты (`refresh_tokens.py:34-36`) |
| `Max-Age` | `API_JWT_REFRESH_TOKEN_EXPIRE_DAYS` × сутки (37 дней по умолчанию) |

В базе хранится только `sha256` токена (`refresh_sessions.token_hash`, уникальный индекс,
`client:app/db/postgres/models/refresh_session.py:20`).

### 2.3. Bootstrap при загрузке и `/me`

1. `AuthProvider` стартует в состоянии `checking` (`web:src/lib/auth.tsx:39`); защищённые экраны
   показывают «Проверяем сессию…», а не редиректят на `/login` (`auth.tsx:114-126`).
2. `apiRestoreSession` (`web:src/api/client.ts:1564-1582`): если стоит признак неподтверждённого
   выхода — сразу `anonymous`; иначе `POST /auth/refresh` (с cookie), затем `GET /me`. Роль для
   охраны маршрутов берётся из ответа `/me`, а не из кэша.
3. Успех → `authenticated`; любая ошибка → `anonymous` → охрана ведёт на `/login`.
4. `SessionBootstrap` (`web:src/lib/bootstrap.tsx:11-32`) после входа догружает: `/me/quota`
   (только owner), `/creators` и расписание (сотрудники), `/me` для даты последних данных.

`GET /me` (`client:app/api/me/routes.py:16-25`, `client:app/api/me/service.py:31-53`) отдаёт роль,
`is_superuser`, название воркспейса, профиль, `last_parsed_at` и квоты воркспейса.

Сервер не доверяет роли из JWT: в токене есть `user_id`, `email`, `role`
(`client:app/services/jwt.py:38-42`), но `current_user` на каждый запрос читает пользователя из БД
по `user_id` (`client:app/api/dependencies.py:83`). Понижение роли действует сразу.

```mermaid
sequenceDiagram
    autonumber
    participant B as Вкладка (web)
    participant L as Web Lock smip-auth-refresh
    participant A as client /api-v2
    participant P as PostgreSQL
    B->>B: AuthProvider: status=checking
    B->>B: isSessionRestoreBlocked()? нет
    B->>L: request('smip-auth-refresh')
    L-->>B: блокировка получена
    B->>A: POST /auth/refresh (cookie refresh_token, Origin)
    A->>A: Origin в AUTH_TRUSTED_ORIGINS? иначе 403
    A->>P: SELECT refresh_sessions WHERE token_hash=… FOR UPDATE
    alt уже ротирован (повторное использование)
        A->>P: UPDATE … SET revoked_at WHERE family_id=…
        A-->>B: 401 + Set-Cookie очистка
        B->>B: status=anonymous → /login
    else активен
        A->>P: SELECT users (is_active, workspace.is_active)
        A->>P: INSERT refresh_sessions (тот же family_id)
        A->>P: UPDATE старой: rotated_at, replaced_by_session_id
        A-->>B: 200 AuthResponse + Set-Cookie новый refresh
        B->>B: token в память, broadcast 'session-refreshed'
        B->>L: освобождение блокировки
        B->>A: GET /me (Bearer)
        A-->>B: роль, is_superuser, workspace
        B->>B: status=authenticated, охрана по роли из /me
    end
```

### 2.4. Обновление токена: single-flight и Web Locks

**Что.** Когда access token истёк, запрос получает 401, и клиент один раз обновляет сессию.

**Зачем.** Refresh-токен ротируется, а сервер при повторном использовании старого токена
отзывает всё семейство (`client:app/api/auth/services/session.py:99-110`). Два параллельных refresh
с одной cookie — и пользователь разлогинен везде. Поэтому сериализация — вопрос корректности.

**Как.**

- `authedFetch` (`web:src/api/client.ts:123-138`): на 401 **только если токен был отправлен**
  вызывает `refreshAccessToken`, повторяет запрос один раз (`allowRefresh=false`); второй 401 →
  `forceLogout` (очистка памяти + broadcast `logout`, `client.ts:310-313`).
- Внутри вкладки — single-flight: все одновременные 401 ждут один общий `refreshPromise`
  (`client.ts:298-303`).
- Между вкладками — `navigator.locks.request('smip-auth-refresh', …)` (`client.ts:257-259`).
  Вкладка, получившая блокировку после соседки, уже отправит новую cookie.
- Без Web Locks — «аренда» в `localStorage` на 30 секунд с продлением каждые 5 секунд и ожиданием
  сигнала соседки (`client.ts:183-249,260-266`). Если `localStorage` недоступен, refresh не
  выполняется вовсе (`client.ts:206-212,261`) — безопасно, но сессию придётся восстанавливать входом.
- `BroadcastChannel('smip-auth')` передаёт только `{type: 'session-refreshed' | 'logout'}` без
  токенов (`client.ts:142-147`). Вкладка без токена, услышав `session-refreshed`, сама делает
  restore (`web:src/lib/auth.tsx:72-89`).
- Вход, регистрация, accept и logout тоже выполняются под той же блокировкой
  (`coordinatedAuthMutation`, `client.ts:269-283`), чтобы не пересечься с чужим refresh.

**Риски.** Двухвкладочный сценарий в браузерных e2e не автоматизирован — только unit-тесты с
подменой `navigator.locks` (`web:src/api/client.auth.test.ts:176,192,226,246`).

### 2.5. Rate limit refresh

`POST /auth/refresh` — 30 запросов в минуту на IP (`client:app/api/auth/routes/session.py:43`,
`settings.py:283`). Превышение → 429 с `Retry-After`; web трактует это как неуспешный refresh
(`requestRefresh` возвращает `null`, `client.ts:153`) — после повтора запроса пользователь будет
разлогинен. Для офиса за одним NAT с десятками вкладок это реальный риск.

### 2.6. Logout и отзыв семейства

1. `logout()` в `AuthProvider` → `apiLogout` (`web:src/api/client.ts:1645-1661`):
   - сначала `blockSessionRestore()` — ставит признак в `localStorage` и чистит память
     (`web:src/lib/session.ts:68-76`);
   - broadcast `logout` — остальные вкладки тоже чистят память (`auth.tsx:76`);
   - `POST /auth/logout` под Web Lock.
2. Сервер (`client:app/api/auth/routes/session.py:57-70`): проверка Origin, затем
   `UPDATE refresh_sessions SET revoked_at WHERE family_id = …` и очистка cookie
   (`client:app/api/auth/services/session.py:186-203`). Повторный logout идемпотентен.
3. Если сервер ответил не 2xx или сеть упала — признак остаётся, автоматический restore
   заблокирован, на `/login` баннер «Сервер не подтвердил выход» с кнопкой повтора
   (`web:src/screens/Auth.tsx:68-80`). Так украденная, но не отозванная cookie не «воскресит»
   сессию при следующей загрузке. Явный вход снимает признак (`session.ts:43-45`).

### 2.7. Проверка Origin (защита от CSRF)

**Что.** `/auth/refresh` и `/auth/logout` авторизуются cookie, поэтому их может вызвать чужой сайт
(CSRF — подделка межсайтового запроса). Защита — точная проверка заголовка `Origin`.

**Как.** `validate_cookie_request_origin` (`client:app/api/auth/services/csrf.py:24-33`) нормализует
`Origin` и требует точного совпадения со списком `AUTH_TRUSTED_ORIGINS` (по умолчанию =
`CORS_ALLOW_ORIGINS`, `client:app/config/settings.py:65-68`). Нет Origin или чужой → **403**.
`*` в обоих списках запрещён валидатором (`settings.py:43-55`); в production-проверке нужны явные
https-origin (`settings.py:374-377`). CORS разрешает credentials только перечисленным origin
(`client:app/__main__.py:48-54`). Остальные эндпоинты авторизуются Bearer-заголовком, который
браузер сам не подставит, поэтому CSRF к ним не применим.

**Ловушка для локальной разработки (по коду, вживую не проверено).** Vite отдаёт SPA на
`http://localhost:5173` (`web:vite.config.ts:15`), прокси `changeOrigin: true` меняет `Host`, но не
`Origin`. В `client/.env.example` `AUTH_TRUSTED_ORIGINS=http://localhost:3000`. Значит, с дефолтным
окружением refresh и logout локально получат 403 — reload будет выкидывать на `/login`. Нужно
добавить `http://localhost:5173` в `AUTH_TRUSTED_ORIGINS`.

### 2.8. Ошибки 401/403: что видит пользователь

| Ситуация | Сервер | Web | Пользователь видит |
| --- | --- | --- | --- |
| Истёк access token | 401 | один refresh + повтор | ничего, запрос проходит |
| Refresh не удался (cookie нет, отозвана, истекла, повторно использована) | 401 + очистка cookie (`session.py:25-33`) | `forceLogout` | переход на `/login` |
| Пользователь деактивирован | 401 «Invalid user or user is inactive» (`dependencies.py:85-90`) | refresh → 401 → logout | `/login`, вход — «Не удалось войти» |
| Воркспейс заблокирован | 403 «Workspace disabled» (`dependencies.py:92-96`, `session.py:130-131`) | 403 не запускает refresh (`client.auth.test.ts:57`) | на экранах «Недостаточно прав для этого действия»; после reload — `/login` и общий текст ошибки |
| Роль не подходит к роуту | 403 «Insufficient permissions» (`dependencies.py:113-124`) | без refresh | «Недостаточно прав для этого действия» (`safe-errors.ts:42`) |
| Объект вне скоупа или чужой воркспейс | 404 | — | «Запрошенные данные не найдены» |
| Чужой Origin на refresh/logout | 403 | refresh неуспешен | `/login` |
| Rate limit | 429 + `Retry-After` | — | «Слишком много запросов. Повторите позже» |

Охрана маршрутов на web (`web:src/lib/auth.tsx:118-151`) — это удобство, а не защита: граница
безопасности — только сервер.

---

## 3. Роли

### 3.1. Иерархия (ADR-004)

```
админ платформы (users.is_superuser, вне иерархии воркспейса)
owner ── manager ── curator ── creator
```

| Роль | Хранится | Связи |
| --- | --- | --- |
| админ платформы | `users.is_superuser = true` (`client:app/db/postgres/models/user.py:36`) | выдаётся только из консоли: `python -m app.cli.make_superuser <email>` |
| owner | `users.role = 'owner'`, `workspaces.owner_user_id` | один на воркспейс по регистрации |
| manager | `users.role = 'manager'` | к нему закрепляются кураторы |
| curator | `users.role = 'curator'` | `user_profiles.manager_user_id` → менеджер |
| creator | `users.role = 'creator'` | `user_profiles.curator_user_id` → куратор; может не иметь email и пароля |

CHECK `ck_users_role` допускает ровно четыре роли (`user.py:15`, `client:app/config/constants.py:10-14`).

### 3.2. Как сервер определяет роль

Зависимости FastAPI (функции, которые FastAPI выполняет до обработчика) в
`client:app/api/dependencies.py`:

| Зависимость | Роли | Строка |
| --- | --- | --- |
| `CurrentUserDep` | любой активный пользователь с активным воркспейсом | `:71-98,139` |
| `WorkspaceIdDep` | нужен `workspace_id`, иначе 403 | `:101-110,151` |
| `StaffUserDep` | owner, manager, curator | `:145-148` |
| `OwnerOrManagerUserDep` | owner, manager | `:140-143` |
| `OwnerUserDep` | owner | `:149` |
| `CreatorUserDep` | creator | `:150` |
| `SuperuserDep` | `is_superuser = true`, роль любая | `:127-134,153` |
| `VerifyDep` | сервисный `X-Admin-Key`, не JWT | `:60-68,152` |

Суперпользователь проходит проверку блокировки воркспейса (`client:app/services/workspace_access.py:14-17`).

### 3.3. Скоуп креаторов

Одна функция `visible_creator_ids(user)` (`client:app/services/access_scope.py:46-70`) возвращает
подзапрос id видимых креаторов:

| Роль | Видит |
| --- | --- |
| owner | всех (`None` — без ограничения) |
| manager | креаторов, чей куратор — он сам или его куратор (`user_profiles.manager_user_id = manager`) |
| curator | креаторов с `curator_user_id = curator` |
| creator | только себя |
| иное / без воркспейса | никого |

Условие в SQL — `creator_scope_condition` (`access_scope.py:73-76`). Правила назначения куратора —
`can_assign_curator` (`access_scope.py:87-103`), нарушение → 422. Объект вне скоупа отвечает **404**,
как объект чужого воркспейса, — существование не раскрывается.

Пример (синтетика): менеджер `m1`, его куратор `c1`, креаторы `k1` (куратор `c1`), `k2` (куратор
`m1`), `k3` (куратор `c2`, не его). `GET /creators` у `m1` вернёт `k1`, `k2`; `GET /creators/k3` → 404.

### 3.4. Сокрытие денег в KPI

`include_money = role in {owner, manager}` (`client:app/api/plan/service.py:258,631`). Для
curator и creator из ответа убираются `kpi_tiers`, фикс, бонусы и `assignment_settings`
(`plan/service.py:53-67,178-192`), а роуты отдают `response_model_exclude_none=True`
(`client:app/api/plan/routes.py:136,162`), поэтому полей нет даже в JSON. Сводка по всему
воркспейсу `GET /workspace/creator-kpi` — только owner/manager (`plan/routes.py:184-195`).

### 3.5. Матрица «роль × экран»

Источник: `web:src/routes.tsx:48-94`, `web:src/components/app-shell/nav.ts:41-95`, охрана —
`web:src/App.tsx:32-49`. `rolesForPath` берёт роли пункта меню, чей путь совпадает или является
префиксом, `/app/creators/add*` — отдельно owner/manager, остальные `/app/*` — все сотрудники.

«да» — открыт; «→ X» — охрана перенаправит; «нет в меню» — открывается прямым URL.

| Экран | owner | manager | curator | creator | Примечание |
| --- | --- | --- | --- | --- | --- |
| `/`, `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, `/onboarding`, `/creator-login`, `/join` | да | да | да | да | публичные, без сессии |
| `/app/welcome` | да | да | да | → `/portal` | |
| `/app/dashboard` | да | да | да | → `/portal` | manager/curator — только свой скоуп |
| `/app/creators`, `/app/creators/access` | да | да | да | → `/portal` | `access` нет в меню |
| `/app/creators/add`, `/add/parsing` | да | да | → `/app/dashboard` | → `/portal` | запуск парсинга — только leads |
| `/app/profile/:handle` | да | да | да | → `/portal` | кнопки парсинга скрыты у curator (`canStartParsing`, `web:src/lib/auth.tsx:12`) |
| `/app/videos` | да | да | да | → `/portal` | |
| `/app/analytics/creators` | да | да | да | → `/portal` | |
| `/app/analytics/curators` | да | да | → `/app/dashboard` | → `/portal` | |
| `/app/products`, `/app/products/:id`, `/app/analytics/products` | да | да | → `/app/dashboard` | → `/portal` | сервер пускает curator (`StaffUserDep`) |
| `/app/datalens`, `/app/datalens/states` | да | да | → `/app/dashboard` | → `/portal` | сервер `/analytics/summary` пускает curator |
| `/app/states` | да | да | да | → `/portal` | нет в меню |
| `/app/sales` | — | — | — | — | маршрута нет, `FEATURES.wb = false` (`routes.tsx:72`) |
| `/app/team` | да | да | → `/app/dashboard` | → `/portal` | manager видит, но не удаляет |
| `/app/settings` | да | да | да | → `/portal` | у curator редактирование WB и расписания скрыто |
| `/app/billing`, `/app/billing/pay*`, `/trial-ending` | да | → `/app/dashboard` | → `/app/dashboard` | → `/portal` | оплата — UI без бэкенда |
| `/app/admin` | только если `is_superuser` | то же | то же | то же | `RequireSuperuser` |
| `/portal` | → `/app/dashboard` | → `/app/dashboard` | → `/app/dashboard` | да | `RequirePortal` |

### 3.6. Матрица «роль × данные» (по серверу)

| Данные / действие | owner | manager | curator | creator | Где решается |
| --- | --- | --- | --- | --- | --- |
| Креаторы, аккаунты, контент, история | все | скоуп | скоуп | только свои через `/creator/*` | `access_scope.py:46-70` |
| Создать креатора без email | да | да (куратор — он или его кураторы) | да (куратор — он сам) | нет | `creators/routes.py:87-97`; web даёт только leads |
| Запустить платный парсинг `POST /parsing-jobs` | да | да (скоуп) | **нет, 403** | нет | `client:app/api/parsing_jobs/routes.py:32` |
| Список задач парсинга | все | скоуп | скоуп | нет | `parsing_jobs/routes.py:58,83` |
| Деньги KPI (фикс, бонус, ставки) | да | да (скоуп) | нет | нет | `plan/service.py:258,631` |
| Сводный KPI воркспейса | да | да (скоуп) | нет | нет | `plan/routes.py:195` |
| План/категории: править | да | да | только чтение | свой план и KPI без денег | `plan/routes.py:60,73,109,126,170` |
| Ключ WB: статус | да | да | да | нет | `client:app/api/wb/routes.py:13` |
| Ключ WB: задать, удалить, синк | да | да | нет | нет | `wb/routes.py:23,31,43` |
| Продажи WB в списке товаров | весь воркспейс | весь воркспейс | весь воркспейс | нет | **F01 открыт**: не фильтруется скоупом |
| Товары `/products` (CRUD) | да | да | да | нет | `products/routes.py:24-105`; назначения — в пределах скоупа (F02), каскад при PATCH/DELETE — В-14 не реализован |
| Чужие креаторы | — | 404 | 404 | 404 | `access_scope.py` |
| Название воркспейса `PATCH /me` | да | нет | нет | нет | `me/routes.py:36` |
| Ключевые слова воркспейса | да | да | нет | нет | `content_keys/routes.py:30,46,68` |
| Расписание воркспейса: смотреть / менять | да / да | да / да | да / нет | нет | `schedules/routes.py:18,28` |
| Расписание аккаунта: менять | да | да | нет | нет | `schedules/routes.py:50,61` |
| Баланс `GET /me/quota` | да | нет | нет | нет | `me/routes.py:63` |
| Оплата | эндпоинтов нет | — | — | — | UI-заглушка |
| Команда: список участников | да | да | нет | нет | `team/routes.py:34` |
| Команда: закрепить куратора, удалить участника | да | нет | нет | нет | `team/routes.py:51,77` |
| Инвайты: список | все | все | только свои | нет | `team/service.py:268-275` |
| Инвайты: создать | manager, curator, creator | curator, creator | creator | нет | `team/service.py:166-170` |
| Инвайты: отозвать | любой | свои | свои | нет | `team/service.py:180-181`, чужой → 404 |
| `/admin/*` | только `is_superuser` | то же | то же | то же | `admin/routes.py:35-113` |

Сверка с `client:docs/ROLE_MATRIX.md`: совпадает по скоупу, команде, инвайтам и `/admin/*`.
Расходится: в строке `/parsing-jobs` куратору указан «scope», а создание задачи ему закрыто;
в матрице нет строк про WB, товары, план/KPI и расписания. ADR-004 тоже пишет, что куратор
«запускает парсинг», — это устарело (см. расхождения).

---

## 4. Защиты

| Угроза | Защита | Ссылка |
| --- | --- | --- |
| CSRF на cookie-роутах | точный `Origin` из allowlist; `SameSite=Lax`; узкий `Path` | `csrf.py:24-33`, `refresh_tokens.py:44-53` |
| Кража refresh token | в БД только sha256; ротация; повторное использование → отзыв семейства | `session.py:99-110` |
| Перебор паролей и токенов | in-memory sliding window по `(IP, роут)`: login 10, register 5, forgot 5, reset 5, invite accept 5, refresh 30, parsing job 20 — в минуту | `client:app/api/rate_limit.py:17-35`, `settings.py:270-289` |
| Перебор email | одинаковые 401 при входе, 204 при forgot | `session.py:47-51`, `services/password_reset.py:46-48` |
| IDOR между воркспейсами и ролями | всё фильтруется по `workspace_id` и скоупу, ответ 404 | `access_scope.py`, тест `tests/integration/test_security_and_kpi_boundaries.py:33` |
| Утечка токена приглашения | хэш + шифрованная копия; повтор — только автору; сырой токен не пишется в лог | `team/service.py:57-79,119-126`, `team/routes.py:183` |
| Open redirect после входа | `safeInternalReturnPath` | `web:src/lib/safe-url.ts:15-27` |

Ограничения rate limit: счётчик живёт в памяти процесса, при `APP_WORKERS=N` фактический предел
до N раз выше; за прокси без `--proxy-headers` все запросы придут с одного IP
(`settings.py:271-275`). В `ENV=tests` лимит выключен; в production выключить нельзя
(`settings.py:383-384`).

**Деактивация пользователя.** Удаление участника командой (`DELETE /team/members/{id}`) — это
`is_active = false` (`client:app/db/postgres/crud/workspace_scoped.py:60-62`); то же делает админ
через `PATCH /admin/users/{id}` (`client:app/api/admin/service.py:62-70`). Refresh-сессии при этом
явно не отзываются, но эффект немедленный:

- любой запрос с живым access token → 401, потому что `current_user` читает `is_active` из БД
  (`dependencies.py:85-90`);
- попытка refresh → отзыв семейства и 401 (`session.py:122-136`);
- вход → 401 с тем же текстом, что и неверный пароль.

У удалённого менеджера кураторы открепляются (`team/service.py:259-261`). Owner не может удалить
себя (403), суперпользователь — снять с себя права или деактивироваться (422).

**Блокировка воркспейса** (`PATCH /admin/workspaces/{id}`): все не-суперпользователи получают 403
«Workspace disabled» на API, login и refresh; cookie при этом не очищается.

---

## 5. Как проверить

Web (прогнано 25.09.2026: 4 файла, 32 теста, все прошли):

```bash
npx vitest run src/lib/auth.test.tsx src/lib/session.test.ts \
  src/api/client.auth.test.ts src/components/app-shell/nav.test.ts
```

| Файл | Что закрепляет |
| --- | --- |
| `web:src/lib/auth.test.tsx:22-177` | состояние `checking`, охрана портала и staff-экранов по роли с сервера, logout из другой вкладки, гонка bootstrap и входа, `canStartParsing` |
| `web:src/lib/session.test.ts:6-80` | токен только в памяти, удаление старых ключей, очистка стора, признак выхода, fail-closed без storage |
| `web:src/api/client.auth.test.ts:23-338` | single-flight 401, 403 без refresh, Web Lock, fallback-аренда, logout-блокировка |
| `web:src/components/app-shell/nav.test.ts:4` | `/app/creators/add` и парсинг — только leads |
| `web:e2e/offline-phase9.spec.ts:121` | reload через refresh, logout, редиректы охраны (на подменённом бэкенде) |
| `web:e2e/offline-phase10.spec.ts:19,94,116` | неподтверждённый logout, куратор без денег и без запуска парсинга |

Client (в этой сессии не запускались; команда — `python -m pytest` из worktree `client`, env из
`.env.example`):

| Файл | Что закрепляет |
| --- | --- |
| `client:tests/test_services/test_auth_session_security.py:87-321` | Origin allowlist, запрет `*`, флаги cookie, роль из БД на каждый запрос, деактивация, одинаковая ошибка входа, reuse → отзыв семейства, logout отзывает семейство |
| `client:tests/test_services/test_security.py:54-139` | sliding window, 429 + Retry-After, какие роуты под лимитом |
| `client:tests/test_services/test_role_dependencies.py:45-100` | куратор вне staff-роутов, креатор на staff-роутах → 403 |
| `client:tests/test_services/test_access_scope.py:206-481` | скоуп по ролям, 404 вне скоупа, правила куратора |
| `client:tests/test_team/test_service.py:22-904` | матрица инвайтов, идемпотентность, повтор только автору, accept, закрепление куратора |
| `client:tests/test_services/test_password_reset.py:12-33` | одноразовый токен, отзыв сессий |
| `client:tests/integration/test_auth_session_flow.py:12` | регистрация → вход → ротация → CSRF → logout (нужен Postgres) |
| `client:tests/integration/test_security_and_kpi_boundaries.py:33,91` | IDOR между воркспейсами, деньги KPI по ролям (нужен Postgres) |

Ручная проверка на стенде:

1. Войти, перезагрузить страницу — в DevTools → Application → Local Storage не должно быть токена
   или роли; в Cookies — `refresh_token` с HttpOnly и Path `/api-v2/auth`.
2. Открыть две вкладки, подождать 15+ минут, одновременно кликнуть в обеих — обе должны остаться
   в сессии.
3. `curl -i -X POST http://localhost:8000/api-v2/auth/refresh -H 'Origin: https://evil.example'
   --cookie 'refresh_token=x'` → 403.
4. Деактивировать пользователя в `/app/admin` — его вкладка при следующем запросе уходит на `/login`.

Не проверено: двухвкладочный сценарий в реальном браузере; работа refresh на стенде с
дефолтными `AUTH_TRUSTED_ORIGINS` и Vite на 5173; доставка писем сброса (нужен SMTP).
