# Документация SMIP web

Структура (целевая, из `CLAUDE.md`):

| Раздел | Что там |
|---|---|
| `product/` | [vision.md](product/vision.md) — состояние и видение · [requirements.md](product/requirements.md) — требования и ограничения · [user-flows.md](product/user-flows.md) — пользовательские сценарии |
| `architecture/` | [overview.md](architecture/overview.md) — как устроена система · [api.md](architecture/api.md) — контракт с бэкендом · [data-model.md](architecture/data-model.md) — модель данных · [security.md](architecture/security.md) — auth и доступ · [decisions/](architecture/decisions/) — ADR |
| `development/` | [setup.md](development/setup.md) — запуск (бывший RUNBOOK) · [roadmap.md](development/roadmap.md) — план работ · [changelog.md](development/changelog.md) — журнал изменений |
| `api/` | `openapi.yaml`, аудиты фронт↔бэкенд↔парсер, контракты. Актуальный список работ: [web-todo-vs-parser-2026-09-11.md](api/web-todo-vs-parser-2026-09-11.md) |
| `pages/` | описания экранов кабинета |
| `superpowers/` | спеки и планы отдельных задач |
