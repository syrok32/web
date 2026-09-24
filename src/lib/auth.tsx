import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { apiLogout, apiRestoreSession } from '@/api/client'
import { blockSessionRestore, getToken, subscribeSession, subscribeSessionUser } from '@/lib/session'

export type AuthRole = 'team' | 'creator'
export type TeamRole = 'owner' | 'manager' | 'curator'
export type AuthStatus = 'checking' | 'authenticated' | 'anonymous'

/** Paid parsing and recurring collection mutations are restricted server-side to workspace leads. */
export const canStartParsing = (role: TeamRole | undefined): boolean => role === 'owner' || role === 'manager'

export interface SessionUser {
  id?: string
  name: string
  email: string
  role: AuthRole
  teamRole?: TeamRole
  workspace?: string
  handle?: string
  curatorId?: string
  title?: string
  isSuperuser?: boolean
}

interface AuthValue {
  user: SessionUser | null
  status: AuthStatus
  isAuthenticated: boolean
  login: (user: SessionUser) => void
  logout: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [status, setStatus] = useState<AuthStatus>('checking')
  const sessionRevision = useRef(0)
  const bootstrapComplete = useRef(false)

  useEffect(() => {
    let active = true
    const bootstrapRevision = sessionRevision.current
    void apiRestoreSession().then((restored) => {
      if (!active || sessionRevision.current !== bootstrapRevision) return
      bootstrapComplete.current = true
      setUser(restored)
      setStatus(restored ? 'authenticated' : 'anonymous')
    })
    const unsubscribe = subscribeSession((token) => {
      if (token === null) {
        sessionRevision.current += 1
        bootstrapComplete.current = true
        setUser(null)
        setStatus('anonymous')
      }
    })
    const unsubscribeUser = subscribeSessionUser((current) => {
      if (!bootstrapComplete.current) return
      setUser(current)
      setStatus('authenticated')
    })
    return () => {
      active = false
      unsubscribe()
      unsubscribeUser()
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.BroadcastChannel === 'undefined') return
    const channel = new window.BroadcastChannel('smip-auth')
    channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === 'logout') blockSessionRestore()
      if (event.data?.type === 'session-refreshed' && getToken() === null) {
        const restoreRevision = ++sessionRevision.current
        setStatus('checking')
        void apiRestoreSession().then((restored) => {
          if (sessionRevision.current !== restoreRevision) return
          bootstrapComplete.current = true
          setUser(restored)
          setStatus(restored ? 'authenticated' : 'anonymous')
        })
      }
    }
    return () => channel.close()
  }, [])

  const login = useCallback((next: SessionUser) => {
    sessionRevision.current += 1
    setUser(next)
    setStatus('authenticated')
  }, [])
  const logout = useCallback(() => {
    sessionRevision.current += 1
    void apiLogout()
  }, [])

  const value = useMemo<AuthValue>(
    () => ({ user, status, isAuthenticated: status === 'authenticated', login, logout }),
    [user, status, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within <AuthProvider>')
  return context
}

function SessionChecking() {
  return <div role="status" className="missing">Проверяем сессию…</div>
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'checking') return <SessionChecking />
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <>{children}</>
}

export function RequireRole({ roles, children }: { roles: TeamRole[]; children: ReactNode }) {
  const { user, status } = useAuth()
  if (status === 'checking') return <SessionChecking />
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'creator') return <Navigate to="/portal" replace />
  if (!user.teamRole || !roles.includes(user.teamRole)) return <Navigate to="/app/dashboard" replace />
  return <>{children}</>
}

export function RequirePortal({ children }: { children: ReactNode }) {
  const { user, status } = useAuth()
  if (status === 'checking') return <SessionChecking />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'creator') return <Navigate to="/app/dashboard" replace />
  return <>{children}</>
}

export function RequireSuperuser({ children }: { children: ReactNode }) {
  const { user, status } = useAuth()
  if (status === 'checking') return <SessionChecking />
  if (!user) return <Navigate to="/login" replace />
  if (!user.isSuperuser) return <Navigate to={user.role === 'creator' ? '/portal' : '/app/dashboard'} replace />
  return <>{children}</>
}
