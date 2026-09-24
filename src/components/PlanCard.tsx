// PlanCard.tsx — план/KPI креатора (F45): статус по темпу месяца, не «план минус
// факт» — 3 число с 10% выполненного плана это норма, а не отставание, потому
// что и времени прошло 10%. См. docs/superpowers/specs/2026-09-13-creator-plan-kpi-design.md.

import type { ReactNode } from 'react'
import type { PlanProgressMetric, PlanStatus, PlanZone } from '@/api/plan'
import { fmtFull } from '@/lib/format'

const ZONE_LOOK: Record<PlanZone, { bg: string; fg: string; label: string }> = {
  green: { bg: 'rgba(91,227,166,0.14)', fg: 'var(--good)', label: 'идёт по плану' },
  yellow: { bg: 'rgba(242,201,76,0.16)', fg: '#c99a1f', label: 'небольшое отставание' },
  red: { bg: 'rgba(255,94,94,0.12)', fg: 'var(--bad)', label: 'отстаёт от плана' },
  no_data: { bg: 'var(--fill-2)', fg: 'var(--ink-3)', label: 'нет данных' },
}

const METRIC_LABEL: Record<PlanProgressMetric, string> = {
  views: 'Просмотры', videos: 'Ролики', clicks: 'Клики', cart: 'Корзины',
  orders: 'Заказы', buyouts: 'Выкупы', sales: 'Продажи', reach: 'Охват',
}

/** «сентябрь 2026» из «2026-09-01». */
function monthLabel(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})/)
  if (!m) return iso
  const names = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
  return `${names[Number(m[2]) - 1]} ${m[1]}`
}

export function PlanStatusCard({
  status,
  title = 'План',
  actions,
  children,
}: {
  status: PlanStatus
  title?: string
  actions?: ReactNode
  children?: ReactNode
}) {
  const zone = ZONE_LOOK[status.zone]
  const pct = status.progressPct === null ? null : Math.min(status.progressPct, 999)

  return (
    <div className="glass phase8-kpi-card" style={{ padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 500 }}>{title}</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{monthLabel(status.planMonth)}</div>
        </div>
        {actions}
      </div>

      {status.noPlan || !status.category ? (
        <div className="muted" style={{ fontSize: 12.5, marginTop: 16, padding: '14px 16px', border: '1px dashed var(--line-3)', borderRadius: 12 }}>
          На этот месяц план не назначен.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 16 }}>
            <span
              className="chip"
              style={{ height: 26, fontSize: 11.5, background: zone.bg, color: zone.fg, border: 'none', fontWeight: 600 }}
            >
              {zone.label}
            </span>
            <span className="muted" style={{ fontSize: 12 }}>{status.category.name}</span>
          </div>

          <div style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <span className="muted" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {status.progressMetric ? METRIC_LABEL[status.progressMetric] : ''}
              </span>
              <span className="num" style={{ fontSize: 13, fontWeight: 600 }}>
                {status.actualValue === null ? '—' : fmtFull(status.actualValue)}
                {status.planValue !== null && <span className="muted" style={{ fontWeight: 400 }}> / {fmtFull(status.planValue)}</span>}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`Выполнение плана: ${status.progressMetric ? METRIC_LABEL[status.progressMetric] : 'метрика'}`}
              aria-valuemin={0}
              aria-valuemax={100}
              {...(pct === null ? {} : { 'aria-valuenow': Math.min(pct, 100) })}
              style={{ height: 8, borderRadius: 999, background: 'var(--fill-2)', overflow: 'hidden', position: 'relative' }}
            >
              {pct !== null && <div
                style={{
                  height: '100%',
                  width: `${Math.min(pct, 100)}%`,
                  borderRadius: 999,
                  background: zone.fg,
                  transition: 'width .4s',
                }}
              />}
              {/* Ожидаемый темп — тонкая метка на шкале: показывает, где «норма» сегодня. */}
              <div
                title={`Ожидаемый темп на сегодня: ${status.expectedPacePct.toFixed(0)}%`}
                style={{
                  position: 'absolute',
                  left: `${Math.min(status.expectedPacePct, 100)}%`,
                  top: -2,
                  bottom: -2,
                  width: 2,
                  background: 'var(--ink)',
                  opacity: 0.35,
                }}
              />
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>
              {pct !== null ? `${pct.toFixed(0)}% плана` : 'нет данных'} · день {status.planDay} из {status.daysInMonth}
            </div>
          </div>
        </>
      )}
      {children}
    </div>
  )
}
