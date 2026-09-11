# Модель данных

Фронтенд собственной БД не имеет. Здесь — view-model сайта и указатель на модель бэкенда.

## Источник истины — `client`

Описание таблиц Postgres и ClickHouse: `/Users/step/Documents/client/docs/ARCHITECTURE.md`.
Ключевые сущности: `workspaces` (`is_active`), `users` (роли `owner | manager | curator | creator`,
`is_superuser`; креатор — это user с `role=creator`, email и пароль у него могут отсутствовать),
`user_profiles` (`curator_user_id` — куратор креатора, `manager_user_id` — менеджер куратора), `bloggers` (глобальный справочник `platform + username`),
`user_bloggers` (привязка аккаунта к воркспейсу и креатору, статусы), `parsing_jobs`,
`user_api_tokens` (кредиты), ClickHouse `parsed_content` / `daily_metrics`.

## View-model сайта — `src/data/types.ts`

| Тип | Что это | Откуда |
|---|---|---|
| `Creator` | человек с набором аккаунтов, теги, куратор, агрегаты (followers, views, videos, er) | `GET /creators`, `GET /creators/{id}` |
| `CreatorAccount` | один аккаунт на площадке: `platform`, `handle`, `url`, `bloggerId`, `parsingStatus`, `status`, `stats` | вложено в creator |
| `Video` | ролик: дата, ссылка, платформа, автор, просмотры/лайки/комментарии/репосты, ER | `GET /analytics/content`, `GET /creators/{id}/content` |
| `Platform` | `'TT' \| 'YT' \| 'IG' \| 'VK' \| 'TH' \| 'LK' \| 'DZ'` | константа |
| `Quota` | использовано / лимит кредитов | `GET /me/quota` |
| `Schedule` | расписание пространства (пока локальный дефолт) | `GET /workspace/schedule` (404) |
| `Product`, `ProductRollup` | продукт с артикулами, метрики контента и продаж | `src/api/products.ts` (бэкенда нет) |

Маппинг DTO → view-model живёт только в `src/api/client.ts` (`mapCreator`, `mapUser`,
`mapVideo`, …). Экраны с DTO не работают.

## Решения по модели (см. память проекта и ADR)

- Креатор = человек, у него много аккаунтов, в том числе два на одной площадке.
- Продажи WB — фаза 2; расписание — глобальное на пространство; PIN-входа нет.
