// toast.tsx — lightweight toast notifications. Used for action feedback
// ("Скопировано", "Сохранено", "Выгрузка готова") and for honest stubs
// (toast.soon() → "Скоро · появится с бэкендом"). Stack sits bottom-LEFT so it
// never collides with the bottom-right theme toggle.

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Ic } from '@/components/ui'

type ToastKind = 'success' | 'info' | 'error'
interface ToastItem {
  id: number
  kind: ToastKind
  msg: string
}

interface ToastApi {
  success: (msg: string) => void
  info: (msg: string) => void
  error: (msg: string) => void
  /** Honest placeholder for backend-dependent actions. */
  soon: (what?: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)
const ICON: Record<ToastKind, string> = { success: 'check', info: 'sparkle', error: 'alert' }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const seq = useRef(0)

  const push = useCallback((kind: ToastKind, msg: string) => {
    const id = ++seq.current
    setItems((list) => [...list, { id, kind, msg }])
    window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3200)
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push('success', m),
      info: (m) => push('info', m),
      error: (m) => push('error', m),
      soon: (what) => push('info', (what ? what + ' — ' : '') + 'скоро, появится с бэкендом'),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={'toast ' + t.kind}>
            <Ic n={ICON[t.kind]} size={15} />
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within <ToastProvider>')
  return ctx
}
