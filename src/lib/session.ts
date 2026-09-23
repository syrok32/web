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
