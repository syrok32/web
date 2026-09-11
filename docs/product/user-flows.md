# Пользовательские сценарии

Подробные описания экранов — в [`../pages/`](../pages/):
[добавление креатора](../pages/01-add-creator.md) · [креаторы](../pages/02-creators.md) ·
[карточка креатора](../pages/03-creator-card.md) · [ролики](../pages/04-videos.md) ·
[дашборд](../pages/05-dashboard.md).

## Основные сценарии

1. **Первый запуск.** `/signup` → `/verify-email` → `/onboarding` (ссылки на креатора)
   → `/app/creators/add` → `/app/creators/add/parsing` → `/app/dashboard`.
2. **Добавить креатора.** `/app/creators/add`: имя (опц.), ссылки, теги, дата бэкфилла,
   WB-артикулы → `POST /creators` + `POST /creators/{id}/accounts` + `PATCH /bloggers/{id}/parsing`.
3. **Посмотреть креатора.** `/app/creators` → строка → `/app/profile/:id`: KPI по площадкам,
   ролики, история обновлений, запуск парсинга вручную.
4. **Пригласить менеджера.** `/app/team` → инвайт → менеджер открывает `/join?t=…`.
5. **Дать доступ креатору.** `/app/creators/access` → ссылка портала → креатор открывает
   `/portal?t=…` (сейчас ссылка генерируется на клиенте, см. F17).
6. **Продукты × контент.** `/app/products`, `/app/analytics/products`, `/app/products/:id`
   (экраны готовы, ждут B3).

Что в этих сценариях сейчас не работает по-настоящему — в
[`../api/web-todo-vs-parser-2026-09-11.md`](../api/web-todo-vs-parser-2026-09-11.md).
