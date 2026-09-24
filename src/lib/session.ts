// Access credentials are deliberately process-memory only (ADR-020). A reload
// restores the session from the HttpOnly refresh cookie; browser storage never
// receives a bearer token or a user/role snapshot.

import type { SessionUser } from '@/lib/auth'
import { store } from '@/data/store'

type SessionListener = (token: string | null) => void
type SessionUserListener = (user: SessionUser) => void

let accessToken: string | null = null
let sessionEpoch = 0
const listeners = new Set<SessionListener>()
const userListeners = new Set<SessionUserListener>()
const LEGACY_STORAGE_KEYS = ['smip-token-v1', 'smip-session-v1'] as const
const LOGOUT_BLOCK_KEY = 'smip-logout-pending-v1'
let memoryLogoutBlock = false

function clearLegacyStorage(): void {
  if (typeof localStorage === 'undefined') return
  try {
    for (const key of LEGACY_STORAGE_KEYS) localStorage.removeItem(key)
  } catch {
    // Storage can be unavailable in privacy modes; auth never depends on it.
  }
}

clearLegacyStorage()

export function getToken(): string | null {
  return accessToken
}

export function setToken(token: string | null): void {
  accessToken = token
  for (const listener of listeners) listener(token)
}

export function getSessionEpoch(): number {
  return sessionEpoch
}

export function startSession(token: string): void {
  unblockSessionRestore()
  sessionEpoch += 1
  store.clearSessionData()
  setToken(token)
}

export function setTokenIfSessionCurrent(token: string, expectedEpoch: number): boolean {
  if (sessionEpoch !== expectedEpoch) return false
  setToken(token)
  return true
}

export function clearSession(): void {
  sessionEpoch += 1
  clearLegacyStorage()
  store.clearSessionData()
  setToken(null)
}

/**
 * A logout request clears the access token immediately, but its refresh cookie
 * can only be revoked by the server. This non-secret tombstone prevents a
 * failed request from silently restoring that cookie on reload.
 */
export function blockSessionRestore(): void {
  memoryLogoutBlock = true
  try {
    localStorage.setItem(LOGOUT_BLOCK_KEY, '1')
  } catch {
    // The in-memory block remains fail-closed when storage is unavailable.
  }
  clearSession()
}

export function unblockSessionRestore(): void {
  memoryLogoutBlock = false
  try {
    localStorage.removeItem(LOGOUT_BLOCK_KEY)
  } catch {
    // Nothing else is persisted; a successful explicit login still unblocks memory.
  }
}

export function isSessionRestoreBlocked(): boolean {
  if (memoryLogoutBlock) return true
  try {
    return localStorage.getItem(LOGOUT_BLOCK_KEY) === '1'
  } catch {
    // With an unreadable durable tombstone we cannot prove that the refresh
    // cookie was revoked, so automatic restore must remain fail-closed.
    return true
  }
}

export function subscribeSession(listener: SessionListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function publishSessionUser(user: SessionUser): void {
  for (const listener of userListeners) listener(user)
}

export function subscribeSessionUser(listener: SessionUserListener): () => void {
  userListeners.add(listener)
  return () => userListeners.delete(listener)
}
