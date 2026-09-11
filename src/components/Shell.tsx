// Shell.tsx — cabinet app shell (sidebar + main) and the creator-portal shell.
// Sidebar nav is wired to routes; the user block opens a real logout menu.

import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import type { SessionUser } from '@/lib/auth'
import { useToast } from '@/lib/toast'
import { useSettings } from '@/lib/settings'
import { FEATURES } from '@/lib/flags'
import { useStore } from '@/lib/useStore'
import { store } from '@/data/store'
import { Av, Ic, SmipLogo, SmipWord } from './ui'
import { SidebarProvider, SidebarTrigger } from './ui-kit/sidebar'
import { AppSidebar } from './app-shell/AppSidebar'

interface NavItem {
  id: string
  ic: string
  l: string
  c?: string
}
interface NavGroup {
  gp: string
  items: NavItem[]
}

export const NAV: NavGroup[] = [
  {
    gp: 'Рабочая область',
    items: [
      { id: 'welcome', ic: 'sparkle', l: 'Начало работы' },
      { id: 'dashboard', ic: 'home', l: 'Дашборд' },
      { id: 'creators', ic: 'users', l: 'Креаторы' },
      { id: 'videos', ic: 'video', l: 'Ролики' },
    ],
  },
  {
    gp: 'Аналитика',
    items: [
      ...(FEATURES.wb ? [{ id: 'sales', ic: 'box', l: 'Продажи WB' }] : []),
      { id: 'analytics', ic: 'chart', l: 'DataLens' },
      { id: 'creator-analytics', ic: 'users', l: 'Креаторы' },
      { id: 'curator-analytics', ic: 'target', l: 'Кураторы' },
      { id: 'products', ic: 'box', l: 'Продукты' },
      { id: 'product-analytics', ic: 'grid', l: 'Контент × Продукты' },
    ],
  },
  {
    gp: 'Аккаунт',
    items: [
      { id: 'team', ic: 'user', l: 'Команда' },
      { id: 'billing', ic: 'sparkle', l: 'Оплата' },
      { id: 'settings', ic: 'settings', l: 'Настройки' },
    ],
  },
]

const NAV_ROUTES: Record<string, string> = {
  welcome: '/app/welcome',
  dashboard: '/app/dashboard',
  creators: '/app/creators',
  videos: '/app/videos',
  sales: '/app/sales',
  analytics: '/app/datalens',
  'creator-analytics': '/app/analytics/creators',
  'curator-analytics': '/app/analytics/curators',
  // active-ключи для новых экранов: Products.tsx и ProductDetail.tsx → 'products',
  // ContentProducts.tsx → 'product-analytics' (в паре с creator-/curator-analytics).
  products: '/app/products',
  'product-analytics': '/app/analytics/products',
  team: '/app/team',
  billing: '/app/billing',
  settings: '/app/settings',
}

/** Sidebar user card + logout menu, used by both shells. */
function UserMenu({ fallback }: { fallback: SessionUser }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const u = user ?? fallback

  const onLogout = () => {
    logout()
    navigate('/')
  }

  return (
    <div style={{ position: 'relative' }}>
      {open && <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />}
      <button className="sb-user" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
        <Av name={u.name} size={32} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 500 }}>{u.name}</div>
          <div style={{ fontSize: 11, color: 'var(--ink-4)' }}>{u.handle ?? u.title ?? u.workspace ?? u.email}</div>
        </div>
        <div style={{ marginLeft: 'auto', color: 'var(--ink-4)' }}>
          <Ic n={open ? 'chevDn' : 'chevron'} size={14} />
        </div>
      </button>
      {open && (
        <div className="sb-menu" role="menu">
          <div className="sb-menu-head">
            <div style={{ fontSize: 12, fontWeight: 500 }}>{u.workspace ?? 'SMIP'}</div>
            <div className="num" style={{ fontSize: 11, color: 'var(--ink-4)', marginTop: 2 }}>
              {u.email}
            </div>
          </div>
          <div style={{ height: 1, background: 'var(--line)', margin: '4px 0' }} />
          <button className="sb-menu-item" onClick={() => navigate('/app/settings')}>
            <Ic n="settings" size={14} />
            Настройки
          </button>
          <button className="sb-menu-item danger" onClick={onLogout}>
            <Ic n="arrowL" size={14} />
            Выйти
          </button>
        </div>
      )}
    </div>
  )
}

export function Shell({
  active = 'dashboard',
  children,
  mainClass = '',
}: {
  active?: string
  children: ReactNode
  mainClass?: string
}) {
  // Каркас v2 (ADR-005): shadcn Sidebar + старая рабочая область внутри .dk .app,
  // чтобы экраны на старом CSS продолжали работать до своей миграции.
  return (
    <div className="dk">
      <SidebarProvider>
        <AppSidebar active={active} />
        <div data-slot="sidebar-inset" className="relative flex min-w-0 w-full flex-1 flex-col">
          <div className="app app-v2">
            <main className={mainClass}>{children}</main>
          </div>
        </div>
      </SidebarProvider>
    </div>
  )
}

export function Topstrip({
  search = 'Поиск креаторов, роликов, площадок…',
  actions,
  sync,
}: {
  search?: string
  actions?: ReactNode
  /** реальная метка синхронизации из API; без неё чип не показывается (ADR-002) */
  sync?: string
}) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  // Реальная дата последних данных из /me; без неё чип не показываем (ADR-002).
  const lastParsedAt = useStore(() => store.getLastParsedAt())
  const syncLabel = sync ?? (lastParsedAt ? `Данные на ${lastParsedAt.split('-').reverse().join('.')}` : undefined)
  return (
    <div className="topstrip">
      <SidebarTrigger className="-ml-1 shrink-0" aria-label="Свернуть или развернуть меню (Ctrl/⌘+B)" />
      <label className="search">
        <Ic n="search" size={14} />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && q.trim()) navigate('/app/creators')
          }}
          placeholder={search}
          style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: 'var(--ink)', font: 'inherit', fontSize: 13 }}
        />
      </label>
      <div className="spacer" />
      {syncLabel && (
        <span className="chip" title="Последний сбор данных по вашим креаторам">
          <Ic n="refresh" size={11} />
          {syncLabel}
        </span>
      )}
      {actions}
    </div>
  )
}

// ── Creator portal shell (lighter, friendlier) ──────────────────────────────
const PORTAL_NAV: NavItem[] = [
  { id: 'home', ic: 'home', l: 'Главная' },
  { id: 'links', ic: 'link', l: 'Мои ссылки' },
  { id: 'stats', ic: 'chart', l: 'Мои метрики' },
  { id: 'plan', ic: 'target', l: 'План/факт' },
]

export function PortalShell({ active, children }: { active: string; children: ReactNode }) {
  const navigate = useNavigate()
  // the portal is a single page; nav items scroll to their section (real action,
  // no toast). 'home' has no section → scroll to top of the work area.
  const go = (id: string) => {
    const el = document.getElementById('portal-' + id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    else navigate('/portal')
  }
  return (
    <div className="dk portal">
      <div className="app">
        <aside className="sidebar">
          <div className="sb-logo" style={{ cursor: 'pointer' }} onClick={() => navigate('/')}>
            <div className="sb-mark">
              <SmipLogo size={28} />
            </div>
            <div>
              <div className="sb-name">
                <SmipWord height={15} />
              </div>
              <div style={{ fontSize: 10, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                Кабинет креатора
              </div>
            </div>
          </div>
          <div className="sb-group">
            <div className="sb-label">Креатор</div>
            {PORTAL_NAV.map((it) => (
              <button
                key={it.id}
                className={'sb-item' + (active === it.id ? ' active' : '')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', width: '100%', textAlign: 'left' }}
                onClick={() => go(it.id)}
              >
                <Ic n={it.ic} />
                <span>{it.l}</span>
                {it.c && <span className="cnt">{it.c}</span>}
              </button>
            ))}
          </div>
          <div className="sb-foot">
            <UserMenu fallback={{ name: 'Дима Лосев', email: 'dimaloseff@smip', role: 'creator', handle: '@dimaloseff' }} />
          </div>
        </aside>
        <main>{children}</main>
      </div>
    </div>
  )
}
