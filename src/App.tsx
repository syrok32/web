// App.tsx — SMIP router + global providers. Public routes stay open; everything
// under /app and the creator /portal is wrapped in <RequireAuth>.

import type React from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ThemeProvider, ThemeToggle } from './lib/theme'
import { AuthProvider, RequireAuth, RequirePortal, RequireRole, RequireSuperuser } from './lib/auth'
import { TooltipProvider } from './components/ui-kit/tooltip'
import { rolesForPath } from './components/app-shell/nav'
import { SessionBootstrap } from './lib/bootstrap'
import { SettingsProvider } from './lib/settings'
import { ToastProvider } from './lib/toast'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ROUTES, PRODUCT_ELEMENT, PROFILE_ELEMENT } from './routes'
import { ScreensIndex } from './screens/ScreensIndex'

function NotFound() {
  return (
    <div className="dk">
      <div className="missing">
        <div className="t">Экран не найден</div>
        <div style={{ color: 'var(--ink-3)' }}>Такого маршрута нет. Вернитесь на карту экранов.</div>
        <a href="/screens">← Карта экранов</a>
      </div>
    </div>
  )
}

const isProtected = (path: string) => path.startsWith('/app') || path === '/portal'

/** /app/* — только сотрудникам с нужной ролью (ADR-004); /portal — любому вошедшему. */
function guard(path: string, element: React.ReactNode) {
  if (!isProtected(path)) return element
  if (path.startsWith('/app/admin')) {
    return (
      <RequireAuth>
        <RequireSuperuser>{element}</RequireSuperuser>
      </RequireAuth>
    )
  }
  if (path.startsWith('/app')) {
    return (
      <RequireAuth>
        <RequireRole roles={rolesForPath(path)}>{element}</RequireRole>
      </RequireAuth>
    )
  }
  return <RequirePortal>{element}</RequirePortal>
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <SettingsProvider>
          <AuthProvider>
            <ToastProvider>
              <TooltipProvider>
              <SessionBootstrap />
              <ThemeToggle />
              <Routes>
                {ROUTES.map((r) => (
                  <Route
                    key={r.path}
                    path={r.path}
                    element={guard(r.path, r.element)}
                  />
                ))}
                <Route
                  path="/app/profile/:handle"
                  element={guard('/app/profile', PROFILE_ELEMENT)}
                />
                <Route
                  path="/app/products/:id"
                  element={guard('/app/products', PRODUCT_ELEMENT)}
                />
                <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
                <Route path="/screens" element={<ScreensIndex />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              </TooltipProvider>
            </ToastProvider>
          </AuthProvider>
        </SettingsProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
