// routes.tsx — single source of truth for the SMIP screen registry.
// App.tsx turns this into <Route>s; ScreensIndex renders it as a sitemap.

import type { ReactElement } from 'react'
import { FEATURES } from './lib/flags'
import { Landing } from './screens/Landing'
import { DesignKit } from './screens/DesignKit'
import { AppLogin, AppSignup, AppOnboarding, AppCreatorLogin, AppManagerJoin, AppVerifyEmail } from './screens/Auth'
import { AppDashboard } from './screens/Dashboard'
import { AppCreators } from './screens/Creators'
import { AppProfile } from './screens/Profile'
import { AppVideos } from './screens/Videos'
import { AppSales } from './screens/Sales'
import { AppAddName, AppAddParsing } from './screens/AddFlow'
import { AppCreatorAccess } from './screens/CreatorAccess'
import { AppDataLens, AppDataLensStates, AppStates } from './screens/DataLens'
import { AppCreatorAnalytics } from './screens/CreatorAnalytics'
import { AppCuratorAnalytics } from './screens/CuratorAnalytics'
import { AppWelcome } from './screens/Welcome'
import { AppTeam, AppBilling, AppSettings } from './screens/Account'
import { AppPaySelect, AppPayCheckout, AppPaySuccess, AppPayError, AppTrialEnding } from './screens/Pay'
import { CreatorPortal } from './screens/Portal'

export interface RouteDef {
  path: string
  label: string
  section: string
  element: ReactElement
}

export const ROUTES: RouteDef[] = [
  { path: '/design-kit', label: 'Дизайн-кит', section: '00 · Система', element: <DesignKit /> },

  { path: '/', label: 'Лендинг', section: '01 · Маркетинг', element: <Landing /> },

  { path: '/login', label: 'Вход', section: '02 · Вход', element: <AppLogin /> },
  { path: '/signup', label: 'Регистрация', section: '02 · Вход', element: <AppSignup /> },
  { path: '/verify-email', label: 'Подтверждение email', section: '02 · Вход', element: <AppVerifyEmail /> },
  { path: '/onboarding', label: 'Онбординг', section: '02 · Вход', element: <AppOnboarding /> },
  { path: '/creator-login', label: 'Вход креатора', section: '02 · Вход', element: <AppCreatorLogin /> },
  { path: '/join', label: 'Присоединиться · менеджер', section: '02 · Вход', element: <AppManagerJoin /> },

  { path: '/app/welcome', label: 'Начало работы', section: '03 · Кабинет', element: <AppWelcome /> },
  { path: '/app/dashboard', label: 'Дашборд', section: '03 · Кабинет', element: <AppDashboard /> },
  { path: '/app/creators', label: 'Креаторы', section: '03 · Кабинет', element: <AppCreators /> },
  { path: '/app/profile', label: 'Страница креатора', section: '03 · Кабинет', element: <AppProfile /> },
  { path: '/app/videos', label: 'Лента роликов', section: '03 · Кабинет', element: <AppVideos /> },

  { path: '/app/creators/add', label: 'Добавить креатора', section: '04 · Добавление', element: <AppAddName /> },
  { path: '/app/creators/add/parsing', label: 'Парсинг запущен', section: '04 · Добавление', element: <AppAddParsing /> },
  { path: '/app/creators/access', label: 'Доступ креатора', section: '04 · Добавление', element: <AppCreatorAccess /> },

  ...(FEATURES.wb ? [{ path: '/app/sales', label: 'Продажи WB', section: '05 · Аналитика', element: <AppSales /> }] : []),
  { path: '/app/datalens', label: 'DataLens', section: '05 · Аналитика', element: <AppDataLens /> },
  { path: '/app/datalens/states', label: 'DataLens · состояния', section: '05 · Аналитика', element: <AppDataLensStates /> },
  { path: '/app/states', label: 'Состояния', section: '05 · Аналитика', element: <AppStates /> },
  { path: '/app/analytics/creators', label: 'Аналитика · Креаторы', section: '05 · Аналитика', element: <AppCreatorAnalytics /> },
  { path: '/app/analytics/curators', label: 'Аналитика · Кураторы', section: '05 · Аналитика', element: <AppCuratorAnalytics /> },

  { path: '/portal', label: 'Кабинет креатора', section: '06 · Портал', element: <CreatorPortal /> },

  { path: '/app/team', label: 'Команда', section: '07 · Аккаунт', element: <AppTeam /> },
  { path: '/app/billing', label: 'Оплата', section: '07 · Аккаунт', element: <AppBilling /> },
  { path: '/app/settings', label: 'Настройки', section: '07 · Аккаунт', element: <AppSettings /> },

  { path: '/app/billing/pay', label: 'Выбор тарифа', section: '08 · Оплата', element: <AppPaySelect /> },
  { path: '/app/billing/pay/checkout', label: 'Оплата ЮKassa', section: '08 · Оплата', element: <AppPayCheckout /> },
  { path: '/app/billing/pay/success', label: 'Оплата · успех', section: '08 · Оплата', element: <AppPaySuccess /> },
  { path: '/app/billing/pay/error', label: 'Оплата · ошибка', section: '08 · Оплата', element: <AppPayError /> },
  { path: '/app/billing/trial-ending', label: 'Trial заканчивается', section: '08 · Оплата', element: <AppTrialEnding /> },
]
