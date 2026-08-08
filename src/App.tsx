// App.tsx — SMIP router + global providers. Public routes stay open; everything
// under /app and the creator /portal is wrapped in <RequireAuth>.

import { Navigate, Route, Routes } from 'react-router-dom'
import { ThemeProvider, ThemeToggle } from './lib/theme'
import { AuthProvider, RequireAuth } from './lib/auth'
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

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <SettingsProvider>
          <AuthProvider>
            <ToastProvider>
              <SessionBootstrap />
              <ThemeToggle />
              <Routes>
                {ROUTES.map((r) => (
                  <Route
                    key={r.path}
                    path={r.path}
                    element={isProtected(r.path) ? <RequireAuth>{r.element}</RequireAuth> : r.element}
                  />
                ))}
                <Route
                  path="/app/profile/:handle"
                  element={<RequireAuth>{PROFILE_ELEMENT}</RequireAuth>}
                />
                <Route
                  path="/app/products/:id"
                  element={<RequireAuth>{PRODUCT_ELEMENT}</RequireAuth>}
                />
                <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
                <Route path="/screens" element={<ScreensIndex />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </ToastProvider>
          </AuthProvider>
        </SettingsProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
