# Web Phase 4 — auth/session TDD evidence

Дата: 2026-09-24. Источник требований: ADR-020 и согласованный план устойчивого
парсинга/кабинета креатора.

## Пользовательские гарантии

- После reload пользователь видит нейтральную проверку сессии, а затем профиль
  и роль, заново полученные через refresh-cookie и `/me`.
- Access-token, пользователь и роль не сохраняются в browser storage.
- Параллельные `401` в одной вкладке используют один refresh; Web Locks
  сериализует refresh между вкладками.
- Logout синхронно очищает память и workspace cache даже при зависшем запросе,
  а другим вкладкам
  только событие, без токена или профиля.
- Creator допускается только в `/portal`; staff-маршруты используют актуальную
  серверную роль. Локального demo-входа нет.

## RED → GREEN

| Поведение | RED | GREEN |
|---|---|---|
| Auth bootstrap и guards | Первый `npm test -- --reporter=verbose` зависал после первого auth-теста из-за незакрытого/небраузерного `BroadcastChannel` и некорректного тестового redirect-графа | `src/lib/auth.test.tsx`: 8 tests passed |
| Login против запоздалого bootstrap | `npx vitest run src/lib/auth.test.tsx -t "stale bootstrap"` терял вошедшего пользователя и показывал `anonymous` | Session revision отклоняет устаревший bootstrap; reproducer проходит |
| Account switch / stale bootstrap | Deferred refresh мог перезаписать token нового login, а старый request — повторно заполнить store | Session epoch, общий refresh lock и store guards сохраняют только новую сессию |
| Cross-tab fallback | Одинаковый timeout позволял вкладкам одновременно вращать cookie, а ожидание refresh внутри уже взятого Web Lock могло дать deadlock | Web Lock не ждёт себя; fallback использует lease с heartbeat и peer signal |
| Unit/e2e discovery | `npm test` ошибочно подхватывал четыре Playwright suite | Vitest ограничен `src/**/*.test.{ts,tsx}`; 27 tests passed |

## Спецификация тестов

| Гарантия | Тест | Тип | Результат |
|---|---|---|---|
| Token остаётся только в памяти и очистка уведомляет подписчиков | `src/lib/session.test.ts` | unit | PASS |
| Bootstrap, role guards, creator portal, logout broadcast и login race | `src/lib/auth.test.tsx` | component/RTL | PASS |
| Single-flight `401`, один retry, role refresh, login race, Web Lock/fallback, cache isolation и logout | `src/api/client.auth.test.ts` | integration с mocked fetch | PASS |

## Финальные проверки

- `npm run test:coverage`: 27 passed; statements/lines 86.07%, branches 80.35%,
  functions 94.44%.
- `npm run lint`: PASS.
- `npm run typecheck`: PASS.
- `npm run build`: PASS. Vite сохраняет известное предупреждение CSS minifier
  про Playwright-подобный selector; его исправление относится к Phase 8.
- `npm audit fix` применил доступные non-breaking обновления. Остались восемь
  advisory в Vite/Vitest/React Router toolchain; предлагаемые npm исправления
  требуют breaking major upgrades и вынесены из Phase 4.

Live backend/provider вызовы и Playwright E2E в этой фазе не выполнялись.
