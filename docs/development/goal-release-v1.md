# Goal: релиз v1 — сайт + client + parser (автономный цикл)

## Цель

Выполнить `docs/development/release-v1-plan.md` фаза за фазой (порядок в конце плана), в трёх
репозиториях на ветках `feat/release-v1`. Одна итерация цикла = один пункт плана до зелёной
проверки и коммита. Не останавливаться, пока в текущей фазе есть выполнимые пункты.

## Сначала прочитай (каждую итерацию — только нужное)

1. `CLAUDE.md` (web) и `AGENTS.md` (parser) — правила.
2. `docs/development/release-v1-plan.md` — статусы; взять первый ☐ в текущей фазе.
3. ADR-003…006 в `docs/architecture/decisions/`.
4. Для client — `docs/ARCHITECTURE.md`, `docs/RABBITMQ_CONTRACTS.md`, `docs/ROLE_MATRIX.md`;
   для parser — `docs/RABBITMQ_CONTRACT.md`, `docs/PARSING_CAPABILITIES.md`.
5. Для переноса логики — старый продукт `/Users/step/PycharmProjects/parsersocialmedia-develop/app`
   (только читать).

## Правила

- **Без push**, только локальные коммиты. Один пункт = один коммит в каждом затронутом репо,
  сообщение `feat|fix(<область>): F<N.M> — <что>` + trailer из системного напоминания.
- `.env` не читать и не печатать; значения секретов не выводить. Конфигурация — через
  `env_file` и переменные-имена.
- БД: только новые миграции Alembic / ClickHouse; существующие тома не удалять.
- Контракт RabbitMQ: только аддитивные опциональные поля; менять оба репо в одном пункте.
- web: ADR-002 (никаких выдуманных данных), ADR-005 (стек); новые зависимости — только те,
  что в ADR-005.
- Не трогать `PycharmProjects/*` (только чтение).

## Проверка пункта

- parser: `poetry run ruff check app tests && poetry run pytest -q -p no:cacheprovider --no-cov`
- client: `poetry run ruff check app tests && poetry run pytest -q -p no:cacheprovider --no-cov`
- web: `npm run typecheck && npm run build`; для экранов — Playwright-скриншот живого стека.
- Для F1.6 и всех пунктов, меняющих поток данных, — сквозной прогон на запущенных контейнерах.
- Пометить пункт в плане (✅ дата / ⛔ причина / ⚠ что не вышло) и добавить строку в
  `docs/development/changelog.md`.

## Остановка

- Фаза закрыта → отчёт по формату `CLAUDE.md` и переход к следующей.
- 3 неудачи подряд на пункте → ⚠, следующий пункт.
- Нужны реальные ключи площадок, оплата, push, удаление данных → остановиться и спросить.
