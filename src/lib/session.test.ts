import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CREATORS, VIDEOS } from '@/data'
import { store } from '@/data/store'
import { blockSessionRestore, clearSession, getToken, isSessionRestoreBlocked, setToken, startSession, subscribeSession, unblockSessionRestore } from './session'

describe('memory-only session', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    unblockSessionRestore()
    clearSession()
  })

  it('keeps the access token in memory and never writes browser storage', () => {
    setToken('secret-access-token')

    expect(getToken()).toBe('secret-access-token')
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('notifies subscribers when a session is cleared', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeSession(listener)
    setToken('token')
    clearSession()

    expect(listener).toHaveBeenLastCalledWith(null)
    unsubscribe()
  })

  it('removes legacy persisted auth artifacts during migration', () => {
    localStorage.setItem('smip-token-v1', 'legacy-token')
    localStorage.setItem('smip-session-v1', '{"role":"owner"}')

    clearSession()

    expect(localStorage.getItem('smip-token-v1')).toBeNull()
    expect(localStorage.getItem('smip-session-v1')).toBeNull()
  })

  it('purges workspace-bound data on logout and account switch', () => {
    store.setCreators(CREATORS)
    store.setVideos(VIDEOS)
    store.setLastParsedAt('2026-09-23')
    store.setQuota({ used: 1, limit: 10, pct: 10, remaining: 9, purchased: 0, pool: 10 })

    startSession('another-account-token')

    expect(store.getCreators()).toEqual([])
    expect(store.getVideos()).toEqual([])
    expect(store.getLastParsedAt()).toBeNull()
    expect(store.getQuota()).toMatchObject({ used: 0, limit: 0, remaining: 0 })
  })

  it('persists only a non-secret logout tombstone and explicit login clears it', () => {
    setToken('secret-access-token')

    blockSessionRestore()

    expect(getToken()).toBeNull()
    expect(isSessionRestoreBlocked()).toBe(true)
    expect(Object.values(localStorage)).not.toContain('secret-access-token')

    startSession('new-access-token')
    expect(isSessionRestoreBlocked()).toBe(false)
    expect(getToken()).toBe('new-access-token')
  })

  it('fails closed when browser storage cannot be read', () => {
    unblockSessionRestore()
    const getItem = vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
      throw new DOMException('storage disabled', 'SecurityError')
    })

    expect(isSessionRestoreBlocked()).toBe(true)
    getItem.mockRestore()
  })
})
