// States.tsx — reusable loading / empty / error blocks built on the design
// system's .sk (skeleton), .state-block and .state-ico classes.

import type { ReactNode } from 'react'
import { Ic } from './ui'

export function RowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div className="sk" style={{ width: 34, height: 34, borderRadius: 999 }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="sk" style={{ width: '40%', height: 12 }} />
            <div className="sk" style={{ width: '24%', height: 10 }} />
          </div>
          <div className="sk" style={{ width: 60, height: 12 }} />
          <div className="sk" style={{ width: 80, height: 24, borderRadius: 999 }} />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({
  icon = 'inbox',
  title,
  desc,
  action,
}: {
  icon?: string
  title: string
  desc?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="state-block">
      <div className="state-ico">
        <Ic n={icon} size={28} />
      </div>
      <div className="disp" style={{ fontSize: 24 }}>
        {title}
      </div>
      {desc && (
        <div className="muted" style={{ fontSize: 13, maxWidth: '38ch' }}>
          {desc}
        </div>
      )}
      {action}
    </div>
  )
}

export function ErrorState({ title = 'Не удалось загрузить данные', desc, onRetry }: { title?: string; desc?: ReactNode; onRetry?: () => void }) {
  return (
    <div className="state-block">
      <div className="state-ico bad">
        <Ic n="alert" size={28} />
      </div>
      <div className="disp" style={{ fontSize: 24 }}>
        {title}
      </div>
      {desc && (
        <div className="muted" style={{ fontSize: 13, maxWidth: '40ch' }}>
          {desc}
        </div>
      )}
      {onRetry && (
        <button className="btn primary" style={{ marginTop: 6 }} onClick={onRetry}>
          <Ic n="refresh" size={13} />
          Повторить
        </button>
      )}
    </div>
  )
}
