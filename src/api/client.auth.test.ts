import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiLogin, apiLogout, apiRestoreSession, getCreators, http } from './client'
import { clearSession, getToken, isSessionRestoreBlocked, setToken, subscribeSessionUser, unblockSessionRestore } from '@/lib/session'
import { store } from '@/data/store'

const authUser = (role: 'owner' | 'manager' | 'curator' | 'creator') => ({
  id: `${role}-1`,
  email: `${role}@example.test`,
  role,
  workspace_name: 'Workspace',
  display_name: role,
  curator_id: null,
  tags: [],
  is_active: true,
  created_at: '2026-09-23T00:00:00Z',
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
})

describe('authenticated client session flow', () => {
  beforeEach(() => {
    localStorage.clear()
    unblockSessionRestore()
    clearSession()
  })

  it('single-flights concurrent 401 refreshes and retries each request once', async () => {
    setToken('expired-token')
    let protectedCalls = 0
    let refreshCalls = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1
        return json({ access_token: 'fresh-token', user: authUser('owner') })
      }
      protectedCalls += 1
      return protectedCalls <= 2 ? json({ detail: 'expired' }, 401) : json({ ok: true })
    })
    vi.stubGlobal('fetch', fetchMock)

    const [first, second] = await Promise.all([
      http<{ ok: boolean }>('/protected/one'),
      http<{ ok: boolean }>('/protected/two'),
    ])

    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    expect(refreshCalls).toBe(1)
    expect(protectedCalls).toBe(4)
    expect(getToken()).toBe('fresh-token')
  })

  it('does not refresh a forbidden request', async () => {
    setToken('valid-token')
    const fetchMock = vi.fn(async () => json({ detail: 'forbidden' }, 403))
    vi.stubGlobal('fetch', fetchMock)

    await expect(http('/owner-only')).rejects.toMatchObject({ status: 403 })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(getToken()).toBe('valid-token')
  })

  it('ends the session when the single retried request is still unauthorized', async () => {
    setToken('expired-token')
    let refreshCalls = 0
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1
        return json({ access_token: 'replacement-token', user: authUser('owner') })
      }
      return json({ detail: 'still unauthorized' }, 401)
    }))

    await expect(http('/protected')).rejects.toMatchObject({ status: 401 })

    expect(refreshCalls).toBe(1)
    expect(getToken()).toBeNull()
  })

  it('publishes the server role returned by a successful refresh', async () => {
    setToken('expired-token')
    let protectedCalls = 0
    let refreshedUser: { teamRole?: string } | undefined
    const unsubscribe = subscribeSessionUser((user) => { refreshedUser = user })
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/refresh')) {
        return json({ access_token: 'fresh-token', user: authUser('curator') })
      }
      protectedCalls += 1
      return protectedCalls === 1 ? json({ detail: 'expired' }, 401) : json({ ok: true })
    }))

    await http('/protected')

    expect(refreshedUser).toMatchObject({ role: 'team', teamRole: 'curator' })
    unsubscribe()
  })

  it('restores via the cookie and trusts the current /me role', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/refresh')) {
        return json({ access_token: 'fresh-token', user: authUser('owner') })
      }
      if (url.endsWith('/me')) return json(authUser('curator'))
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const restored = await apiRestoreSession()

    expect(restored).toMatchObject({ role: 'team', teamRole: 'curator' })
    expect(getToken()).toBe('fresh-token')
  })

  it('does not let a stale bootstrap refresh replace a completed login token', async () => {
    let resolveRefresh!: (response: Response) => void
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/refresh')) {
        return new Promise<Response>((resolve) => { resolveRefresh = resolve })
      }
      if (url.endsWith('/auth/login')) {
        return Promise.resolve(json({ access_token: 'new-account-token', user: authUser('manager') }))
      }
      if (url.endsWith('/me')) return Promise.resolve(json(authUser('owner')))
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const bootstrap = apiRestoreSession()
    await vi.waitFor(() => expect(resolveRefresh).toBeTypeOf('function'))
    const login = apiLogin('manager@example.test', 'password')
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/auth/login'))).toBe(false)
    resolveRefresh(json({ access_token: 'old-account-token', user: authUser('owner') }))

    await login
    await expect(bootstrap).resolves.toBeNull()
    expect(getToken()).toBe('new-account-token')
  })

  it('does not repopulate the store from a request started by the previous session', async () => {
    setToken('workspace-a-token')
    let resolveCreators!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { resolveCreators = resolve })))

    const oldRequest = getCreators()
    await vi.waitFor(() => expect(resolveCreators).toBeTypeOf('function'))
    clearSession()
    resolveCreators(json({
      total: 1,
      items: [{
        id: 'creator-a',
        display_name: 'Workspace A creator',
        curator_id: null,
        curator_name: null,
        tags: [],
        platforms: [],
        accounts_count: 0,
        is_active: true,
        created_at: '2026-09-23T00:00:00Z',
      }],
    }))

    await expect(oldRequest).resolves.toHaveLength(1)
    expect(store.getCreators()).toEqual([])
  })

  it('uses the named Web Lock when the browser provides it', async () => {
    const request = vi.fn(async (_name: string, callback: () => Promise<unknown>) => callback())
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } })
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      return url.endsWith('/auth/refresh')
        ? json({ access_token: 'fresh-token', user: authUser('owner') })
        : json(authUser('owner'))
    }))

    await apiRestoreSession()

    expect(request).toHaveBeenCalledWith('smip-auth-refresh', expect.any(Function))
    Reflect.deleteProperty(navigator, 'locks')
  })

  it('does not await a later refresh while already holding the auth Web Lock', async () => {
    let releaseBlocker!: () => void
    let tail: Promise<unknown> = new Promise<void>((resolve) => { releaseBlocker = resolve })
    const request = vi.fn(<T,>(_name: string, callback: () => Promise<T>): Promise<T> => {
      const result = tail.then(callback)
      tail = result.then(() => undefined, () => undefined)
      return result
    })
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } })
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/login')) {
        return json({ access_token: 'login-token', user: authUser('manager') })
      }
      if (url.endsWith('/auth/refresh')) {
        return json({ access_token: 'refresh-token', user: authUser('manager') })
      }
      return json(authUser('manager'))
    }))

    const login = apiLogin('manager@example.test', 'password')
    const restore = apiRestoreSession()
    releaseBlocker()

    await expect(Promise.race([
      login,
      new Promise((_, reject) => window.setTimeout(() => reject(new Error('auth lock deadlock')), 250)),
    ])).resolves.toMatchObject({ teamRole: 'manager' })
    await expect(restore).resolves.toBeNull()
    expect(getToken()).toBe('refresh-token')
    expect(request).toHaveBeenCalledTimes(2)
    Reflect.deleteProperty(navigator, 'locks')
  })

  it('waits for a bounded peer signal before refreshing without Web Locks', async () => {
    Reflect.deleteProperty(navigator, 'locks')
    vi.useFakeTimers()
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      return url.endsWith('/auth/refresh')
        ? json({ access_token: 'fresh-token', user: authUser('owner') })
        : json(authUser('owner'))
    })
    vi.stubGlobal('fetch', fetchMock)

    const restore = apiRestoreSession()
    expect(fetchMock).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(75)

    await expect(restore).resolves.toMatchObject({ teamRole: 'owner' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('waits behind another tab lease before rotating the cookie', async () => {
    Reflect.deleteProperty(navigator, 'locks')
    localStorage.setItem('smip-auth-refresh-lease', JSON.stringify({
      owner: 'other-tab',
      expiresAt: Date.now() + 30_000,
    }))
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      return url.endsWith('/auth/refresh')
        ? json({ access_token: 'fresh-token', user: authUser('owner') })
        : json(authUser('owner'))
    })
    vi.stubGlobal('fetch', fetchMock)

    const restore = apiRestoreSession()
    await new Promise((resolve) => window.setTimeout(resolve, 25))
    expect(fetchMock).not.toHaveBeenCalled()

    const otherTab = new window.BroadcastChannel('smip-auth')
    localStorage.removeItem('smip-auth-refresh-lease')
    otherTab.postMessage({ type: 'session-refreshed' })

    await expect(restore).resolves.toMatchObject({ teamRole: 'owner' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(localStorage.getItem('smip-auth-refresh-lease')).toBeNull()
    otherTab.close()
  })

  it('blocks automatic cookie restore when server logout fails', async () => {
    setToken('secret')
    let calls = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      calls += 1
      if (calls === 1) throw new Error('offline')
      return String(input).endsWith('/auth/refresh')
        ? json({ access_token: 'restored-token', user: authUser('owner') })
        : json(authUser('owner'))
    })
    vi.stubGlobal('fetch', fetchMock)

    await apiLogout()
    const restored = await apiRestoreSession()

    expect(getToken()).toBeNull()
    expect(restored).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(isSessionRestoreBlocked()).toBe(true)
  })

  it('keeps the restore block after a rejected logout response', async () => {
    setToken('secret')
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'unavailable' }, 503)))

    await expect(apiLogout()).resolves.toBe(false)

    expect(getToken()).toBeNull()
    expect(isSessionRestoreBlocked()).toBe(true)
  })

  it('invalidates memory before a slow logout request settles', async () => {
    setToken('secret')
    let resolveLogout!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { resolveLogout = resolve })))

    const logout = apiLogout()

    expect(getToken()).toBeNull()
    await vi.waitFor(() => expect(resolveLogout).toBeTypeOf('function'))
    resolveLogout(new Response(null, { status: 204 }))
    await logout
    expect(isSessionRestoreBlocked()).toBe(false)
  })

  it('sends the current bearer on logout and broadcasts no session data', async () => {
    setToken('secret')
    const messages: unknown[] = []
    const observer = new window.BroadcastChannel('smip-auth')
    observer.onmessage = (event) => messages.push(event.data)
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)

    await apiLogout()

    expect(fetchMock).toHaveBeenCalledWith('/api-v2/auth/logout', expect.objectContaining({
      credentials: 'include',
      headers: { Authorization: 'Bearer secret' },
    }))
    expect(messages).toEqual([{ type: 'logout' }])
    expect(isSessionRestoreBlocked()).toBe(false)
    expect(JSON.stringify(messages)).not.toContain('secret')
    observer.close()
  })
})
