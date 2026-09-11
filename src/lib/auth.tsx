// auth.tsx — mock session/auth layer.
// Holds the signed-in user (team member or creator), persists to localStorage,
// and exposes <RequireAuth> for protected routes. When the backend lands, swap
// the form handlers' apiLogin() calls for real endpoints — this context stays.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { setToken } from '@/lib/session'
import { apiLogout } from '@/api/client'

// Coarse auth role drives routing (cabinet vs creator portal). The domain role
// (owner/curator/creator) carries permissions/labels in the UI.
export type AuthRole = 'team' | 'creator'
export type TeamRole = 'owner' | 'manager' | 'curator'

export interface SessionUser {
  /** backend user id (uuid). Present once signed in against the real API. */
  id?: string
  name: string
  email: string
  role: AuthRole
  /** domain role within the workspace (team members only) */
  teamRole?: TeamRole
  workspace?: string
  handle?: string
  /** owning curator id (OpenAPI: user.curator_id) — for creator/curator scoping */
  curatorId?: string
  title?: string
  /** админ платформы (ADR-004): видит все воркспейсы */
  isSuperuser?: boolean
}

interface AuthValue {
  user: SessionUser | null
  isAuthenticated: boolean
  login: (u: SessionUser) => void
  loginDemo: () => void
  logout: () => void
}

const STORAGE_KEY = 'smip-session-v1'
const AuthContext = createContext<AuthValue | null>(null)

function readSession(): SessionUser | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v ? (JSON.parse(v) as SessionUser) : null
  } catch {
    return null
  }
}

export const DEMO_TEAM_USER: SessionUser = {
  name: 'Анна Краснова',
  email: 'anna@seasilk.ru',
  role: 'team',
  teamRole: 'owner',
  workspace: 'SeaSilk Content',
  title: 'Владелец',
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(readSession)

  useEffect(() => {
    try {
      if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
      else localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore */
    }
  }, [user])

  const login = useCallback((u: SessionUser) => setUser(u), [])
  const loginDemo = useCallback(() => setUser(DEMO_TEAM_USER), [])
  const logout = useCallback(() => {
    // F16: ревокация refresh-сессии на бэкенде; локально выходим сразу, сеть не блокирует.
    // apiLogout читает bearer синхронно до первого await, поэтому вызывается до setToken(null).
    void apiLogout().catch(() => {})
    setToken(null)
    setUser(null)
  }, [])

  const value = useMemo<AuthValue>(
    () => ({ user, isAuthenticated: !!user, login, loginDemo, logout }),
    [user, login, loginDemo, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>')
  return ctx
}

/** Guards a route: bounces unauthenticated users to /login, remembering intent. */
/**
 * Доступ к экрану по роли (ADR-004). Креатора уводит в портал, сотрудника без нужной роли —
 * на дашборд. Это только UX: настоящие права проверяет бэкенд.
 */
export function RequireRole({ roles, children }: { roles: TeamRole[]; children: ReactNode }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'creator') return <Navigate to="/portal" replace />
  if (!user.teamRole || !roles.includes(user.teamRole)) return <Navigate to="/app/dashboard" replace />
  return <>{children}</>
}

/** Консоль платформы — только админ (users.is_superuser); права проверяет и бэкенд (SuperuserDep). */
export function RequireSuperuser({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (!user.isSuperuser) return <Navigate to={user.role === 'creator' ? '/portal' : '/app/dashboard'} replace />
  return <>{children}</>
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  const loc = useLocation()
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  }
  return <>{children}</>
}
