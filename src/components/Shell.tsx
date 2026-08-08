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
import { QuotaGauge } from './Mvp'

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
  const { values } = useSettings()
  const { user } = useAuth()
  const creatorCount = useStore(() => store.getCreators().length)
  const videoCount = useStore(() => store.getVideos().length)
  const navCounts: Record<string, number> = { creators: creatorCount, videos: videoCount }
  return (
    <div className="dk">
      <div className="app">
        <aside className="sidebar">
          <Link to="/" className="sb-logo" aria-label="На главную">
            <div className="sb-mark">
              <SmipLogo size={28} />
            </div>
            <div>
              <div className="sb-name">
                <SmipWord height={15} />
              </div>
              <div style={{ fontSize: 10, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.1em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 150 }}>
                {values.workspaceName}
              </div>
            </div>
          </Link>
          {NAV.map((g) => (
            <div className="sb-group" key={g.gp}>
              <div className="sb-label">{g.gp}</div>
              {g.items.map((it) => {
                const n = navCounts[it.id]
                const badge = n && n > 0 ? String(n) : it.c
                return (
                  <Link key={it.id} to={NAV_ROUTES[it.id] ?? '/app/dashboard'} className={'sb-item' + (active === it.id ? ' active' : '')}>
                    <Ic n={it.ic} />
                    <span>{it.l}</span>
                    {badge && <span className="cnt">{badge}</span>}
                  </Link>
                )
              })}
            </div>
          ))}
          <div className="sb-group">
            <div className="sb-label">Скоро</div>
            {!FEATURES.wb && (
              <div className="sb-item locked" title="Скоро — слой Wildberries: подменные артикулы → заказы, выкупы, CAC/CPM">
                <Ic n="box" />
                <span>Wildberries</span>
                <span className="soon">soon</span>
              </div>
            )}
            {!FEATURES.ai && (
              <div className="sb-item locked" title="Скоро — AI-разбор роликов: hook/CTA, viral score, идеи">
                <Ic n="sparkle" />
                <span>AI-разбор</span>
                <span className="soon">soon</span>
              </div>
            )}
            <div className="sb-item locked" title="Скоро — режим продюсера: разбор сценариев и идей">
              <Ic n="folder" />
              <span>Продюсер</span>
              <span className="soon">soon</span>
            </div>
          </div>
          {user?.role === 'team' && <QuotaGauge />}
          <div className="sb-foot">
            <UserMenu fallback={{ name: 'Анна Краснова', email: 'anna@seasilk.ru', role: 'team', teamRole: 'owner', workspace: 'SeaSilk Content', title: 'Владелец' }} />
          </div>
        </aside>
        <main className={mainClass}>{children}</main>
      </div>
    </div>
  )
}

export function Topstrip({
  search = 'Поиск креаторов, роликов, площадок…',
  actions,
  sync = 'Синхронизировано 4 мин назад',
}: {
  search?: string
  actions?: ReactNode
  sync?: string
}) {
  const navigate = useNavigate()
  const toast = useToast()
  const [q, setQ] = useState('')
  return (
    <div className="topstrip">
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
      <span className="chip">
        <Ic n="refresh" size={11} />
        {sync}
      </span>
      {actions}
      <button className="iconbtn" style={{ cursor: 'pointer' }} onClick={() => toast.info('3 новых уведомления')} aria-label="Уведомления">
        <Ic n="bell" />
        <span className="dot">3</span>
      </button>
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
