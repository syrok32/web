// theme.tsx — light/dark theme context + floating toggle.
// Applies `theme-light` / `theme-dark` on <html> (the design system keys every
// token off these classes) and persists the choice, matching the prototype.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

const STORAGE_KEY = 'smip-theme-v2'

interface ThemeValue {
  light: boolean
  toggle: () => void
  setLight: (v: boolean) => void
}

const ThemeContext = createContext<ThemeValue | null>(null)

function readInitial(): boolean {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === null ? true : v === 'light'
  } catch {
    return true
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [light, setLight] = useState<boolean>(readInitial)

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('theme-light', light)
    root.classList.toggle('theme-dark', !light)
    try {
      localStorage.setItem(STORAGE_KEY, light ? 'light' : 'dark')
    } catch {
      /* ignore */
    }
  }, [light])

  const toggle = useCallback(() => setLight((v) => !v), [])
  const value = useMemo<ThemeValue>(() => ({ light, toggle, setLight }), [light, toggle])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>')
  return ctx
}

/** Floating light/dark switch, fixed top-right (as in the v3 canvas). */
export function ThemeToggle() {
  const { light, toggle } = useTheme()
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      title={light ? 'Тёмная тема' : 'Светлая тема'}
      aria-label={light ? 'Включить тёмную тему' : 'Включить светлую тему'}
    >
      <span>{light ? 'Светлая' : 'Тёмная'}</span>
      <span className="tt-track">
        <span className="tt-knob">{light ? '☀' : '☾'}</span>
      </span>
    </button>
  )
}
