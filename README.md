# SMIP — Frontend

Производственный фронтенд для **SMIP** — аналитического SaaS для контент-команд и
контент-ферм: креаторы → площадки → ролики → social-метрики → план/факт
(и зарезервированный слой Wildberries-воронки).

Это реализация дизайна **`SMIP - hi-fi v3`** (handoff из Claude Design) на боевом
стеке. Бэкенд пишется отдельно — фронт уже готов к подключению через типизированный
слой `src/api`.

## Стек

- **React 18** + **TypeScript** (strict)
- **Vite 5** — дев-сервер и сборка
- **React Router 6** — реальные URL-маршруты
- Дизайн-система — 4 CSS-файла из прототипа, перенесённые **без изменений**
  (`src/styles/dark.css`, `dark2.css`, `dark-cabinet.css`, `refine.css`)
- Шрифты Geist / Geist Mono / Instrument Serif (Google Fonts)
- Без UI-библиотек: вся система компонентов своя, пиксель-в-пиксель к макету

## Запуск

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc --noEmit + vite build → dist/
npm run preview    # предпросмотр прод-сборки
npm run typecheck  # только проверка типов
```

## Карта экранов

Открой **`/screens`** — это интерактивная карта всех 28 экранов (как `index.html`
в прототипе). Основные маршруты:

| Зона | Маршруты |
|------|----------|
| Маркетинг | `/` (лендинг), `/design-kit` |
| Вход | `/login`, `/signup`, `/onboarding`, `/creator-login` |
| Кабинет | `/app/dashboard`, `/app/creators`, `/app/profile/:handle`, `/app/videos` |
| Добавление | `/app/creators/add` → `/platforms` → `/team` → `/check` → `/parsing`, `/app/creators/access` |
| Аналитика | `/app/datalens`, `/app/datalens/states`, `/app/states` |
| Портал креатора | `/portal` |
| Аккаунт | `/app/team`, `/app/billing`, `/app/settings` |
| Оплата (ЮKassa) | `/app/billing/pay` → `/checkout` → `/success` · `/error`, `/app/billing/trial-ending` |

Навигация связана по-настоящему: сайдбар, логотип, CTA на лендинге, шаги
добавления креатора, флоу оплаты — всё кликается.

## Структура

```
src/
  main.tsx              точка входа (BrowserRouter + импорт CSS)
  App.tsx               роутер
  routes.tsx            реестр экранов (один источник истины)
  styles/               дизайн-система (4 файла прототипа + base.css)
  lib/
    theme.tsx           ThemeProvider + переключатель светлая/тёмная
    format.ts           форматирование чисел и план/факт-хелперы
    css.ts              sx() — типобезопасные CSS-переменные в inline-стилях
  data/
    types.ts            доменная модель (DTO-формы под бэкенд)
    mock.ts             фикстуры (RU-креаторы, ролики, команда, тарифы…)
    index.ts            барель данных
  api/
    client.ts           СЛОЙ БЭКЕНДА (см. ниже)
  components/
    ui/                 примитивы: Icon, Platform, Avatar, Brand, Charts, Status
    Shell.tsx           каркас кабинета + портала (сайдбар, топстрип)
    Filters.tsx         фильтры (FilterBar, дропдауны, helpers)
    PlanFact.tsx        план/факт (чипы, бары, карточка пространства)
    Mvp.tsx             Telegram-канал, доступ креатора, бэкфилл, Google Sheets
    Tiers.tsx           тарифные карточки + DataLens add-on
    Tables.tsx          «Кто отработал» / «Все ролики»
    Illustration.tsx    пазл-иллюстрация + брендовый фон с пиксель-звёздами
  screens/              28 экранов (по файлу на зону)
```

## Подключение бэкенда

Весь доступ к данным проходит через **`src/api/client.ts`**. Сейчас функции
возвращают локальные фикстуры из `src/data/mock.ts`, но формы данных уже совпадают
с DTO из `SMIP_SITE_BLUEPRINT_V1` (`DashboardSummaryDTO`, `CreatorListDTO`,
`VideoFeedDTO` и т.д.).

Чтобы перейти на реальный API — замените тела функций на вызовы `http()`:

```ts
// было (мок):
export const getCreators = () => mock(CREATORS)

// станет (реальный BFF):
export const getCreators = () => http<Creator[]>('/creators')
```

Сигнатуры и типы не меняются — экраны продолжат работать. Базовый URL берётся из
`VITE_API_BASE` (по умолчанию `/api`).

> Сейчас экраны для скорости и наглядности читают фикстуры напрямую из `@/data`.
> При интеграции переведите их на `api`-функции (через `useEffect`/React Query/SWR)
> и добавьте состояния загрузки — каркасы (skeleton/empty/error) уже есть на
> экране `/app/states`.

## Темизация

Светлая/тёмная тема переключается плавающей кнопкой (правый верх) и сохраняется в
`localStorage`. Классы `theme-light` / `theme-dark` вешаются на `<html>` —
дизайн-система полностью построена на CSS-переменных, так что тему наследует всё.

## Заметки по переносу

- Дизайн воссоздан **пиксель-в-пиксель**: CSS взят из прототипа дословно, а
  React-компоненты переписаны на TypeScript с явными типами вместо
  `window`-глобалей и Babel-in-browser.
- Числа — `Geist Mono` с табличными цифрами; никаких фото — только текстовые
  карточки и аватары-инициалы (принципы дизайн-кита).
- Telegram — это канал доставки доступа/уведомлений, **не** парс-площадка
  (парсятся TikTok, YouTube, Instagram, VK, Threads).
