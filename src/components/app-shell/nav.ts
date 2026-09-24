// nav.ts — меню кабинета по ролям (ADR-004). Пункты только для существующих маршрутов:
// экран, которого нет, в меню не попадает (ADR-002).
import type { LucideIcon } from 'lucide-react'
import {
  Bot,
  ChartColumn,
  Clapperboard,
  CreditCard,
  LayoutDashboard,
  LayoutGrid,
  Package,
  Settings,
  Sparkles,
  Target,
  UserCog,
  Users,
  UsersRound,
} from 'lucide-react'
import { FEATURES } from '@/lib/flags'
import type { SessionUser, TeamRole } from '@/lib/auth'

export interface NavItem {
  /** совпадает с `active` у экранов (Shell active="…") */
  id: string
  to: string
  label: string
  icon: LucideIcon
  roles: TeamRole[]
  /** счётчик из store */
  count?: 'creators' | 'videos'
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

const STAFF: TeamRole[] = ['owner', 'manager', 'curator']
const LEADS: TeamRole[] = ['owner', 'manager']

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Работа',
    items: [
      { id: 'welcome', to: '/app/welcome', label: 'Начало работы', icon: Sparkles, roles: STAFF },
      { id: 'dashboard', to: '/app/dashboard', label: 'Дашборд', icon: LayoutDashboard, roles: STAFF },
      { id: 'creators', to: '/app/creators', label: 'Креаторы', icon: Users, roles: STAFF, count: 'creators' },
      { id: 'videos', to: '/app/videos', label: 'Ролики', icon: Clapperboard, roles: STAFF, count: 'videos' },
    ],
  },
  {
    label: 'Аналитика',
    items: [
      { id: 'creator-analytics', to: '/app/analytics/creators', label: 'По креаторам', icon: UsersRound, roles: STAFF },
      { id: 'curator-analytics', to: '/app/analytics/curators', label: 'По кураторам', icon: Target, roles: LEADS },
      { id: 'products', to: '/app/products', label: 'Продукты', icon: Package, roles: LEADS },
      { id: 'product-analytics', to: '/app/analytics/products', label: 'Контент × Продукты', icon: LayoutGrid, roles: LEADS },
      ...(FEATURES.wb
        ? [{ id: 'sales', to: '/app/sales', label: 'Продажи WB', icon: Package, roles: LEADS }]
        : []),
      { id: 'analytics', to: '/app/datalens', label: 'DataLens', icon: ChartColumn, roles: LEADS },
    ],
  },
  {
    label: 'Управление',
    items: [
      { id: 'team', to: '/app/team', label: 'Команда', icon: UserCog, roles: LEADS },
      { id: 'billing', to: '/app/billing', label: 'Оплата', icon: CreditCard, roles: ['owner'] },
      { id: 'settings', to: '/app/settings', label: 'Настройки', icon: Settings, roles: STAFF },
    ],
  },
]

/** Будущие разделы — показываются приглушённо, без ссылки. */
export const SOON_ITEMS: Array<{ label: string; icon: LucideIcon; hint: string }> = [
  ...(!FEATURES.wb ? [{ label: 'Wildberries', icon: Package, hint: 'Подменные артикулы → заказы и выкупы' }] : []),
  ...(!FEATURES.ai ? [{ label: 'AI-разбор', icon: Bot, hint: 'Hook/CTA, идеи для роликов' }] : []),
]

/** Группы меню, видимые пользователю (пустые группы убираются). */
export function navForUser(user: SessionUser | null): NavGroup[] {
  const role = user?.teamRole
  if (!role) return []
  return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((it) => it.roles.includes(role)) })).filter(
    (g) => g.items.length > 0,
  )
}

/** Роли, которым открыт маршрут кабинета; по умолчанию — все сотрудники. */
export function rolesForPath(path: string): TeamRole[] {
  if (path === '/app/creators/add' || path.startsWith('/app/creators/add/')) return LEADS
  for (const g of NAV_GROUPS) for (const it of g.items) if (path === it.to || path.startsWith(it.to + '/')) return it.roles
  if (path.startsWith('/app/billing')) return ['owner']
  return STAFF
}
