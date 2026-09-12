// routes.tsx — single source of truth for the SMIP screen registry.
// App.tsx turns this into <Route>s; ScreensIndex renders it as a sitemap.
//
// Screens are code-split via React.lazy: each route element is a Suspense-wrapped
// lazy component, so a visitor on the landing page never downloads the cabinet,
// analytics or billing screens. Vite emits one chunk per dynamic import (named
// exports from the same module — Auth, Account, Pay — share a single chunk).

import { lazy, Suspense } from 'react'
import type { ComponentType, ReactElement } from 'react'
import { FEATURES } from './lib/flags'

/** Minimal full-frame fallback shown while a screen chunk loads. */
function RouteFallback() {
  return (
    <div className="dk" aria-busy="true">
      <div className="missing" style={{ color: 'var(--ink-3)' }}>
        <div className="spinner" aria-hidden="true" />
        <div>Загрузка…</div>
      </div>
    </div>
  )
}

/** Wrap a dynamic import of a named export into a Suspense-bounded element. */
function lazyEl(loader: () => Promise<{ default: ComponentType }>): ReactElement {
  const C = lazy(loader)
  return (
    <Suspense fallback={<RouteFallback />}>
      <C />
    </Suspense>
  )
}

/** Pick a named export from a module and present it as React.lazy's default. */
const pick =
  <M, K extends keyof M>(loader: () => Promise<M>, key: K) =>
  () =>
    loader().then((m) => ({ default: m[key] as ComponentType }))

export interface RouteDef {
  path: string
  label: string
  section: string
  element: ReactElement
}

export const ROUTES: RouteDef[] = [
  { path: '/design-kit', label: 'Дизайн-кит', section: '00 · Система', element: lazyEl(pick(() => import('./screens/DesignKit'), 'DesignKit')) },

  { path: '/', label: 'Лендинг', section: '01 · Маркетинг', element: lazyEl(pick(() => import('./screens/Landing'), 'Landing')) },

  { path: '/login', label: 'Вход', section: '02 · Вход', element: lazyEl(pick(() => import('./screens/Auth'), 'AppLogin')) },
  { path: '/signup', label: 'Регистрация', section: '02 · Вход', element: lazyEl(pick(() => import('./screens/Auth'), 'AppSignup')) },
  { path: '/verify-email', label: 'Подтверждение email', section: '02 · Вход', element: lazyEl(pick(() => import('./screens/Auth'), 'AppVerifyEmail')) },
  { path: '/forgot-password', label: 'Сброс пароля', section: '02 · Вход', element: lazyEl(pick(() => import('./screens/Auth'), 'AppForgotPassword')) },
  { path: '/reset-password', label: 'Новый пароль', section: '02 · Вход', element: lazyEl(pick(() => import('./screens/Auth'), 'AppResetPassword')) },
  { path: '/onboarding', label: 'Онбординг', section: '02 · Вход', element: lazyEl(pick(() => import('./screens/Auth'), 'AppOnboarding')) },
  { path: '/creator-login', label: 'Вход креатора', section: '02 · Вход', element: lazyEl(pick(() => import('./screens/Auth'), 'AppCreatorLogin')) },
  { path: '/join', label: 'Присоединиться · менеджер', section: '02 · Вход', element: lazyEl(pick(() => import('./screens/Auth'), 'AppManagerJoin')) },

  { path: '/app/welcome', label: 'Начало работы', section: '03 · Кабинет', element: lazyEl(pick(() => import('./screens/Welcome'), 'AppWelcome')) },
  { path: '/app/dashboard', label: 'Дашборд', section: '03 · Кабинет', element: lazyEl(pick(() => import('./screens/Dashboard'), 'AppDashboard')) },
  { path: '/app/creators', label: 'Креаторы', section: '03 · Кабинет', element: lazyEl(pick(() => import('./screens/Creators'), 'AppCreators')) },
  { path: '/app/profile', label: 'Страница креатора', section: '03 · Кабинет', element: lazyEl(pick(() => import('./screens/Profile'), 'AppProfile')) },
  { path: '/app/videos', label: 'Лента роликов', section: '03 · Кабинет', element: lazyEl(pick(() => import('./screens/Videos'), 'AppVideos')) },

  { path: '/app/creators/add', label: 'Добавить креатора', section: '04 · Добавление', element: lazyEl(pick(() => import('./screens/AddFlow'), 'AppAddName')) },
  { path: '/app/creators/add/parsing', label: 'Парсинг запущен', section: '04 · Добавление', element: lazyEl(pick(() => import('./screens/AddFlow'), 'AppAddParsing')) },
  { path: '/app/creators/access', label: 'Доступ креатора', section: '04 · Добавление', element: lazyEl(pick(() => import('./screens/CreatorAccess'), 'AppCreatorAccess')) },

  ...(FEATURES.wb ? [{ path: '/app/sales', label: 'Продажи WB', section: '05 · Аналитика', element: lazyEl(pick(() => import('./screens/Sales'), 'AppSales')) }] : []),
  { path: '/app/datalens', label: 'DataLens', section: '05 · Аналитика', element: lazyEl(pick(() => import('./screens/DataLens'), 'AppDataLens')) },
  { path: '/app/datalens/states', label: 'DataLens · состояния', section: '05 · Аналитика', element: lazyEl(pick(() => import('./screens/DataLens'), 'AppDataLensStates')) },
  { path: '/app/states', label: 'Состояния', section: '05 · Аналитика', element: lazyEl(pick(() => import('./screens/DataLens'), 'AppStates')) },
  { path: '/app/analytics/creators', label: 'Аналитика · Креаторы', section: '05 · Аналитика', element: lazyEl(pick(() => import('./screens/CreatorAnalytics'), 'AppCreatorAnalytics')) },
  { path: '/app/analytics/curators', label: 'Аналитика · Кураторы', section: '05 · Аналитика', element: lazyEl(pick(() => import('./screens/CuratorAnalytics'), 'AppCuratorAnalytics')) },
  { path: '/app/products', label: 'Продукты', section: '05 · Аналитика', element: lazyEl(pick(() => import('./screens/Products'), 'AppProducts')) },
  { path: '/app/analytics/products', label: 'Контент × Продукты', section: '05 · Аналитика', element: lazyEl(pick(() => import('./screens/ContentProducts'), 'AppContentProducts')) },

  { path: '/portal', label: 'Кабинет креатора', section: '06 · Портал', element: lazyEl(pick(() => import('./screens/Portal'), 'CreatorPortal')) },

  { path: '/app/team', label: 'Команда', section: '07 · Аккаунт', element: lazyEl(pick(() => import('./screens/Account'), 'AppTeam')) },
  { path: '/app/billing', label: 'Оплата', section: '07 · Аккаунт', element: lazyEl(pick(() => import('./screens/Account'), 'AppBilling')) },
  { path: '/app/settings', label: 'Настройки', section: '07 · Аккаунт', element: lazyEl(pick(() => import('./screens/Account'), 'AppSettings')) },

  { path: '/app/billing/pay', label: 'Выбор тарифа', section: '08 · Оплата', element: lazyEl(pick(() => import('./screens/Pay'), 'AppPaySelect')) },
  { path: '/app/billing/pay/checkout', label: 'Оплата ЮKassa', section: '08 · Оплата', element: lazyEl(pick(() => import('./screens/Pay'), 'AppPayCheckout')) },
  { path: '/app/billing/pay/success', label: 'Оплата · успех', section: '08 · Оплата', element: lazyEl(pick(() => import('./screens/Pay'), 'AppPaySuccess')) },
  { path: '/app/billing/pay/error', label: 'Оплата · ошибка', section: '08 · Оплата', element: lazyEl(pick(() => import('./screens/Pay'), 'AppPayError')) },
  { path: '/app/billing/trial-ending', label: 'Trial заканчивается', section: '08 · Оплата', element: lazyEl(pick(() => import('./screens/Pay'), 'AppTrialEnding')) },

  { path: '/app/admin', label: 'Админ-консоль', section: '09 · Платформа', element: lazyEl(pick(() => import('./screens/Admin'), 'AppAdmin')) },
]

/** Lazy element for the parametric creator-profile route (not in the sitemap). */
export const PROFILE_ELEMENT = lazyEl(pick(() => import('./screens/Profile'), 'AppProfile'))

/**
 * Lazy element for the parametric product-card route `/app/products/:id`.
 *
 * Deliberately NOT a ROUTES entry: ScreensIndex renders every ROUTES item as a
 * literal <Link to={r.path}>, so a `:id` path would show up in the sitemap as a
 * dead card pointing at a product whose id is the string ':id' (and would inflate
 * the «N экранов» counter). Same reason PROFILE_ELEMENT lives outside ROUTES.
 *
 * Registered in App.tsx next to the profile one, mirroring the same pattern:
 *
 *   <Route path="/app/products/:id" element={<RequireAuth>{PRODUCT_ELEMENT}</RequireAuth>} />
 */
export const PRODUCT_ELEMENT = lazyEl(pick(() => import('./screens/ProductDetail'), 'AppProductDetail'))
