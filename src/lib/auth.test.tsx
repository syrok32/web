import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/api/client', () => ({
  apiLogout: vi.fn(async () => undefined),
  apiRestoreSession: vi.fn(),
}))

import { apiRestoreSession } from '@/api/client'
import { publishSessionUser } from './session'
import { AuthProvider, canStartParsing, RequireAuth, RequirePortal, RequireRole, useAuth } from './auth'

const owner = {
  id: 'owner-1',
  name: 'Owner',
  email: 'owner@example.test',
  role: 'team' as const,
  teamRole: 'owner' as const,
}

describe('AuthProvider and guards', () => {
  beforeEach(() => vi.mocked(apiRestoreSession).mockReset())

  it('shows a neutral checking state before refresh bootstrap resolves', async () => {
    vi.mocked(apiRestoreSession).mockResolvedValue(null)

    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <AuthProvider>
          <Routes>
            <Route path="/app/dashboard" element={<RequireAuth><div>private</div></RequireAuth>} />
            <Route path="/login" element={<Location />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(screen.getByRole('status')).toHaveTextContent('Проверяем сессию')
    expect(screen.queryByText('private')).not.toBeInTheDocument()
    expect(await screen.findByTestId('location')).toHaveTextContent('/login')
  })

  it('keeps staff out of the creator portal', async () => {
    vi.mocked(apiRestoreSession).mockResolvedValue(owner)
    render(
      <MemoryRouter initialEntries={['/portal']}>
        <AuthProvider>
          <Routes>
            <Route path="/portal" element={<RequirePortal><div>portal</div></RequirePortal>} />
            <Route path="/app/dashboard" element={<Location />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByTestId('location')).toHaveTextContent('/app/dashboard')
    expect(screen.queryByText('portal')).not.toBeInTheDocument()
  })

  it('lets a creator use the portal and keeps the creator out of staff routes', async () => {
    vi.mocked(apiRestoreSession).mockResolvedValue({ ...owner, role: 'creator', teamRole: undefined })

    const { unmount } = render(
      <MemoryRouter initialEntries={['/portal']}>
        <AuthProvider><RequirePortal><div>creator portal</div></RequirePortal></AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('creator portal')).toBeInTheDocument()
    unmount()

    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <AuthProvider>
          <Routes>
            <Route path="/app/dashboard" element={<RequireRole roles={['owner', 'manager', 'curator']}><div>staff dashboard</div></RequireRole>} />
            <Route path="/portal" element={<div>creator redirect</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('creator redirect')).toBeInTheDocument()
    expect(screen.queryByText('staff dashboard')).not.toBeInTheDocument()
  })

  it('uses the current server role when guarding staff screens', async () => {
    vi.mocked(apiRestoreSession).mockResolvedValue({ ...owner, teamRole: 'curator' })
    render(
      <MemoryRouter initialEntries={['/app/team']}>
        <AuthProvider>
          <Routes>
            <Route path="/app/team" element={<RequireRole roles={['owner']}><div>owners only</div></RequireRole>} />
            <Route path="/app/dashboard" element={<div>staff redirect</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('staff redirect')).toBeInTheDocument()
    expect(screen.queryByText('owners only')).not.toBeInTheDocument()
  })

  it('becomes anonymous when bootstrap cannot restore the cookie session', async () => {
    vi.mocked(apiRestoreSession).mockResolvedValue(null)
    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <AuthProvider>
          <Routes>
            <Route path="/app/dashboard" element={<RequireAuth><div>private</div></RequireAuth>} />
            <Route path="/login" element={<Location />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'))
    expect(screen.queryByText('private')).not.toBeInTheDocument()
  })

  it('invalidates the React session when the in-memory token is cleared', async () => {
    vi.mocked(apiRestoreSession).mockResolvedValue(owner)
    render(
      <MemoryRouter>
        <AuthProvider><SessionProbe /></AuthProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Owner')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'clear session' }))
    expect(await screen.findByText('anonymous')).toBeInTheDocument()
  })

  it('invalidates the React session on a logout from another tab', async () => {
    vi.mocked(apiRestoreSession).mockResolvedValue(owner)
    render(
      <MemoryRouter>
        <AuthProvider><SessionProbe /></AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Owner')).toBeInTheDocument()

    const otherTab = new window.BroadcastChannel('smip-auth')
    await act(async () => otherTab.postMessage({ type: 'logout' }))

    expect(screen.getByText('anonymous')).toBeInTheDocument()
    otherTab.close()
  })

  it('does not let a stale bootstrap overwrite a completed login', async () => {
    vi.mocked(apiRestoreSession).mockResolvedValue(null)
    render(
      <MemoryRouter>
        <AuthProvider><LoginProbe /></AuthProvider>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'login now' }))
    expect(screen.getByText('Owner')).toBeInTheDocument()
    await act(async () => undefined)
    expect(screen.getByText('Owner')).toBeInTheDocument()
  })

  it('applies a server role change published by a normal token refresh', async () => {
    vi.mocked(apiRestoreSession).mockResolvedValue(owner)
    render(
      <MemoryRouter>
        <AuthProvider><RoleProbe /></AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('owner')).toBeInTheDocument()

    await act(async () => publishSessionUser({ ...owner, teamRole: 'curator' }))

    expect(screen.getByText('curator')).toBeInTheDocument()
  })
})

describe('paid parsing permissions', () => {
  it('allows only workspace owners and managers to start paid parsing', () => {
    expect(canStartParsing('owner')).toBe(true)
    expect(canStartParsing('manager')).toBe(true)
    expect(canStartParsing('curator')).toBe(false)
    expect(canStartParsing(undefined)).toBe(false)
  })
})

function Location() {
  return <span data-testid="location">{useLocation().pathname}</span>
}

function SessionProbe() {
  const { user } = useAuth()
  return (
    <>
      <span>{user?.name ?? 'anonymous'}</span>
      <button type="button" onClick={() => import('./session').then(({ clearSession }) => clearSession())}>
        clear session
      </button>
    </>
  )
}

function LoginProbe() {
  const { login, user } = useAuth()
  return (
    <>
      <span>{user?.name ?? 'anonymous'}</span>
      <button type="button" onClick={() => login(owner)}>login now</button>
    </>
  )
}

function RoleProbe() {
  const { user } = useAuth()
  return <span>{user?.teamRole ?? user?.role ?? 'anonymous'}</span>
}
