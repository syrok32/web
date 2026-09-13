// Charts.tsx — Spark, AreaChart, DonutGauge. Ported from dark-components.jsx.

import { useMemo, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { splitUnit } from '@/lib/format'

// ── Stat — one number with a quiet, smaller unit suffix ──────────────────────
// All large figures (KPI, donut center, chart headline) render through this so
// they share Geist Mono + tabular figures and a unit at ~62% size / muted ink.
export function Stat({
  value,
  className,
  style,
  unitStyle,
  title,
}: {
  value: string | number
  className?: string
  style?: CSSProperties
  unitStyle?: CSSProperties
  /** Точное значение под курсором, когда `value` округлено (K/M) для места на карточке. */
  title?: string
}) {
  const [head, unit] = splitUnit(value as string)
  return (
    <span className={'stat' + (className ? ' ' + className : '')} style={style} title={title}>
      {head}
      {unit && (
        <span className="stat-u" style={unitStyle}>
          {unit}
        </span>
      )}
    </span>
  )
}

// ── Sparkline ───────────────────────────────────────────────────────────────
export interface SparkProps {
  data?: number[]
  w?: number
  h?: number
  color?: string
  fill?: boolean
}

export function Spark({
  data = [4, 6, 5, 8, 7, 11, 10, 13, 12, 16, 15, 18],
  w = 200,
  h = 36,
  color = 'var(--ink-2)',
  fill = false,
}: SparkProps) {
  const mx = Math.max(...data)
  const mn = Math.min(...data)
  const pts = data.map((v, i) => [
    (i / (data.length - 1)) * w,
    h - ((v - mn) / Math.max(0.0001, mx - mn)) * h * 0.85 - 4,
  ])
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none">
      {fill && <path d={d + ` L${w} ${h} L0 ${h}Z`} fill={color} opacity="0.12" />}
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

// ── Area chart (hero) ───────────────────────────────────────────────────────
let acUid = 0

/** One metric row shown in the multi-metric (DataLens-style) hover tooltip. */
export interface ChartSeries {
  name: string
  color: string
  /** Per-point values, aligned 1:1 with `data` (same length / x-axis). */
  data: number[]
  /** Formatter for this metric's value (defaults to RU-grouped full number). */
  fmt?: (v: number) => string
}

export interface AreaChartProps {
  data?: number[]
  h?: number
  color?: string
  labels?: string[]
  yFmt?: (v: number) => string
  target?: { v: number; label: string }
  compare?: number[]
  peak?: boolean
  /** Exact x label for the hover tooltip at point i (e.g. a date). */
  xLabel?: (i: number) => string
  /** When set, the hover tooltip lists every metric for the day + a sum row. */
  series?: ChartSeries[]
  /** Label for the sum row in the multi-metric tooltip (e.g. "Сумма"). */
  sumLabel?: string
}

export function AreaChart({
  data = [],
  h = 200,
  color = 'var(--accent-2)',
  labels = [],
  yFmt,
  target,
  compare,
  peak,
  xLabel,
  series,
  sumLabel = 'Сумма',
}: AreaChartProps) {
  const grpFmt = (v: number) => Math.round(v).toLocaleString('ru-RU')
  const uid = useMemo(() => 'ac' + ++acUid, [])
  const w = 1000
  const padT = 14
  const padB = 4
  const pool = [...data, ...(compare || []), ...(target ? [target.v] : [])]
  const mx = Math.max(...pool)
  const mn = Math.min(...pool)
  const ih = h - padT - padB
  const X = (i: number) => (i / (data.length - 1)) * w
  const Y = (v: number) => padT + ih - ((v - mn) / Math.max(0.0001, mx - mn)) * ih
  const curve = (arr: number[]) => {
    const p = arr.map((v, i) => [X(i), Y(v)])
    let s = `M ${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] || p[i]
      const p1 = p[i]
      const p2 = p[i + 1]
      const p3 = p[i + 2] || p2
      const c1x = p1[0] + (p2[0] - p0[0]) / 6
      const c2x = p2[0] - (p3[0] - p1[0]) / 6
      // Управляющие точки держим внутри отрезка по вертикали: без этого
      // сглаживание «перелетает» на резком выбросе и рисует просмотры ниже нуля.
      const lo = Math.min(p1[1], p2[1])
      const hi2 = Math.max(p1[1], p2[1])
      const clamp = (y: number) => Math.max(lo, Math.min(hi2, y))
      const c1y = clamp(p1[1] + (p2[1] - p0[1]) / 6)
      const c2y = clamp(p2[1] - (p3[1] - p1[1]) / 6)
      s += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
    }
    return s
  }
  const pts = data.map((v, i) => [X(i), Y(v)])
  const d = curve(data)
  const last = pts[pts.length - 1]
  const grid = [0, 0.25, 0.5, 0.75, 1]
  const dataMax = Math.max(...data)
  const peakIdx = peak ? data.indexOf(dataMax) : -1
  const hasAxis = !!yFmt

  // hover scrubbing — read the value at the nearest point under the cursor
  const [hi, setHi] = useState<number | null>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const onMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = areaRef.current
    if (!el || data.length < 2) return
    const rect = el.getBoundingClientRect()
    const frac = (e.clientX - rect.left) / rect.width
    setHi(Math.max(0, Math.min(data.length - 1, Math.round(frac * (data.length - 1)))))
  }
  const fmtY = (v: number) => (yFmt ? yFmt(v) : String(v))
  const hPct = hi != null && pts[hi] ? (pts[hi][0] / w) * 100 : 0
  const tipLeft = Math.max(9, Math.min(91, hPct)) // keep the tooltip inside the card

  return (
    <div style={{ position: 'relative', paddingLeft: hasAxis ? 44 : 0 }}>
      {hasAxis && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: padT,
            bottom: padB + (labels.length ? 21 : 0),
            width: 40,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            pointerEvents: 'none',
          }}
        >
          {[1, 0.75, 0.5, 0.25, 0].map((g, i) => (
            <span
              key={i}
              className="num"
              style={{ fontSize: 10, color: 'var(--ink-4)', lineHeight: 1, transform: 'translateY(-4px)' }}
            >
              {yFmt!(mn + (mx - mn) * g)}
            </span>
          ))}
        </div>
      )}
      <div ref={areaRef} style={{ position: 'relative', cursor: 'crosshair' }} onMouseMove={onMove} onMouseLeave={() => setHi(null)}>
        <svg
          viewBox={`0 0 ${w} ${h}`}
          width="100%"
          height={h}
          preserveAspectRatio="none"
          style={{ display: 'block', overflow: 'visible' }}
        >
          <defs>
            <linearGradient id={uid + 'f'} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.34" />
              <stop offset="55%" stopColor={color} stopOpacity="0.10" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
            <filter id={uid + 'g'} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {grid.map((g, i) => (
            <line
              key={i}
              x1="0"
              x2={w}
              y1={padT + ih * g}
              y2={padT + ih * g}
              stroke="var(--line)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {target != null && (
            <line
              x1="0"
              x2={w}
              y1={Y(target.v)}
              y2={Y(target.v)}
              stroke="var(--ink-4)"
              strokeWidth="1.5"
              strokeDasharray="5 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {compare && (
            <path
              d={curve(compare)}
              fill="none"
              stroke="var(--ink-4)"
              strokeWidth="1.75"
              strokeDasharray="2 5"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              opacity="0.8"
            />
          )}
          <path d={`${d} L ${w} ${h} L 0 ${h} Z`} fill={`url(#${uid}f)`} />
          <path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            filter={`url(#${uid}g)`}
          />
        </svg>
        {target != null && (
          <span
            style={{
              position: 'absolute',
              right: 0,
              top: (Y(target.v) / h) * 100 + '%',
              transform: 'translateY(-50%)',
              background: 'var(--surface-solid)',
              border: '1px solid var(--line-2)',
              borderRadius: 999,
              padding: '2px 9px',
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--ink-2)',
              whiteSpace: 'nowrap',
            }}
          >
            {target.label}
          </span>
        )}
        {peakIdx >= 0 && (
          <span
            style={{
              position: 'absolute',
              left: (pts[peakIdx][0] / w) * 100 + '%',
              top: (pts[peakIdx][1] / h) * 100 + '%',
              transform: 'translate(-50%,-150%)',
              background: color,
              color: '#06231D',
              borderRadius: 7,
              padding: '2px 7px',
              fontSize: 11,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
            }}
          >
            пик {yFmt ? yFmt(dataMax) : dataMax}
          </span>
        )}
        <span
          style={{
            position: 'absolute',
            left: '100%',
            top: (last[1] / h) * 100 + '%',
            transform: 'translate(-50%,-50%)',
            width: 11,
            height: 11,
            borderRadius: 999,
            background: color,
            boxShadow: `0 0 0 4px color-mix(in oklch, ${color} 22%, transparent), 0 0 16px ${color}`,
          }}
        />
        {hi != null && pts[hi] && (
          <>
            {/* vertical guide */}
            <div style={{ position: 'absolute', left: hPct + '%', top: 0, bottom: 0, width: 1, background: 'var(--line-3)', pointerEvents: 'none' }} />
            {/* previous-period marker */}
            {compare && compare[hi] != null && (
              <div
                style={{
                  position: 'absolute',
                  left: (X(hi) / w) * 100 + '%',
                  top: (Y(compare[hi]) / h) * 100 + '%',
                  transform: 'translate(-50%,-50%)',
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  background: 'var(--surface-solid)',
                  border: '2px solid var(--ink-4)',
                  pointerEvents: 'none',
                }}
              />
            )}
            {/* current-period marker */}
            <div
              style={{
                position: 'absolute',
                left: hPct + '%',
                top: (pts[hi][1] / h) * 100 + '%',
                transform: 'translate(-50%,-50%)',
                width: 11,
                height: 11,
                borderRadius: 999,
                background: color,
                border: '2px solid var(--bg)',
                boxShadow: `0 0 0 3px color-mix(in oklch, ${color} 26%, transparent)`,
                pointerEvents: 'none',
              }}
            />
            {/* tooltip pinned to the top of the plot, tracking x */}
            <div
              style={{
                position: 'absolute',
                left: tipLeft + '%',
                top: 4,
                transform: 'translateX(-50%)',
                pointerEvents: 'none',
                zIndex: 5,
                background: 'var(--surface-solid)',
                border: '1px solid var(--line-2)',
                borderRadius: 10,
                padding: '7px 11px',
                boxShadow: 'var(--shadow-pop)',
                whiteSpace: 'nowrap',
              }}
            >
              {(xLabel || labels.length > 0) && (
                <div className="muted" style={{ fontSize: 10.5, marginBottom: series ? 7 : 5, letterSpacing: '0.02em' }}>
                  {xLabel ? xLabel(hi) : labels[Math.round((hi / (data.length - 1)) * (labels.length - 1))]}
                </div>
              )}
              {series ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 196 }}>
                  {series.map((s) => (
                    <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 999, background: s.color, flex: '0 0 auto' }} />
                      <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{s.name}</span>
                      <span className="num" style={{ marginLeft: 'auto', fontSize: 12.5, fontWeight: 600 }}>
                        {(s.fmt || grpFmt)(s.data[hi] ?? 0)}
                      </span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2, paddingTop: 6, borderTop: '1px solid var(--line)' }}>
                    <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{sumLabel}</span>
                    <span className="num" style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 700 }}>
                      {grpFmt(series.reduce((acc, s) => acc + (s.data[hi] ?? 0), 0))}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 999, background: color, flex: '0 0 auto' }} />
                    <Stat value={fmtY(data[hi])} style={{ fontSize: 15, fontWeight: 600 }} />
                  </div>
                  {compare && compare[hi] != null && (
                    <div className="muted" style={{ fontSize: 11, marginTop: 5, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 0, borderTop: '2px dashed var(--ink-4)', flex: '0 0 auto' }} />
                      Прошлый · {fmtY(compare[hi])}
                      {(() => {
                        const dl = compare[hi] ? Math.round(((data[hi] - compare[hi]) / compare[hi]) * 100) : 0
                        return (
                          <span style={{ color: dl >= 0 ? 'var(--good)' : 'var(--bad)', fontWeight: 600 }}>
                            {dl >= 0 ? '↗ +' : '↘ '}
                            {dl}%
                          </span>
                        )
                      })()}
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
      {labels.length > 0 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: 10,
            fontSize: 11,
            color: 'var(--ink-4)',
          }}
        >
          {/* Подписи прореживаем: на 20+ периодах «2026-W36 2026-W37 …» слипались
              в сплошную кашу. Пустой span сохраняет равномерные промежутки, а
              первая и последняя подписи остаются всегда. */}
          {labels.map((l, i) => {
            const step = Math.max(1, Math.ceil(labels.length / 7))
            const show = i === 0 || i === labels.length - 1 || i % step === 0
            return (
              <span key={i} style={{ whiteSpace: 'nowrap' }}>
                {show ? l : ''}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Platform share colours ──────────────────────────────────────────────────
// Distinct, brand-anchored and colour-blind-safe: each platform reads as its
// own hue (no two reds). Instagram uses an SVG gradient (see <defs> below).
export const PLAT_SHARE_COLOR: Record<string, string> = {
  TT: '#25F4EE', // TikTok cyan (brand) — clearly not YouTube red
  YT: '#FF0033', // YouTube red
  IG: 'url(#ig-share-grad)', // Instagram pink→violet gradient
  VK: '#0077FF', // VK blue
  TH: '#A9A4AE', // Threads — neutral grey (brand is mono)
  LK: '#FF4F9A', // Likee pink
  DZ: '#E0A800', // Дзен — янтарный, чтобы не сливаться с серым Threads
}
// Flat fallback for legend dots / non-SVG contexts (gradients need an element).
export const PLAT_SHARE_DOT: Record<string, string> = {
  TT: '#25F4EE',
  YT: '#FF0033',
  IG: '#D62976',
  VK: '#0077FF',
  TH: '#A9A4AE',
  LK: '#FF4F9A',
  DZ: '#E0A800',
}

// ── Donut gauge (3/4-arc share chart) — segments sized by share ──────────────
export interface DonutSlice {
  name: string
  /**
   * Устойчивый ключ сегмента. Имя им быть не может: у креатора бывает две
   * площадки одной сети, и два сегмента «YouTube» давали React дубль ключа —
   * один из них мог не отрисоваться. Без `id` ключ достраивается индексом.
   */
  id?: string
  /** Stroke colour (may be a `url(#…)` gradient ref). */
  c: string
  /** Share of the whole, 0–100. Segment arc length is proportional to this. */
  pct: number
}
export interface DonutGaugeProps {
  data: DonutSlice[]
  center: ReactNode
  sub: ReactNode
  size?: number
}

export function DonutGauge({ data, center, sub, size = 200 }: DonutGaugeProps) {
  const cx = 140
  const cy = 140
  const r = 104
  const sw = 24
  const startA = 135
  const sweep = 270
  const gap = 4
  const total = data.reduce((s, d) => s + d.pct, 0) || 1
  const pol = (ang: number): [number, number] => {
    const a = (ang * Math.PI) / 180
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  }
  const arc = (a1: number, a2: number) => {
    const [x1, y1] = pol(a1)
    const [x2, y2] = pol(a2)
    const large = a2 - a1 > 180 ? 1 : 0
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
  }
  // proportional segments: each slice spans (pct/total) of the sweep, minus a gap
  let cursor = startA
  const segs = data.map((d) => {
    const span = (d.pct / total) * sweep
    const a1 = cursor + gap / 2
    const a2 = cursor + span - gap / 2
    // Локальный накопитель внутри чистого вычисления геометрии: переменная создаётся
    // заново на каждой отрисовке и наружу не видна. Правило считает её общим состоянием.
    // eslint-disable-next-line react-hooks/immutability
    cursor += span
    return { d, a1: a1, a2: Math.max(a1 + 0.5, a2) }
  })
  const ht = Math.round((size * 236) / 280)
  return (
    <div style={{ position: 'relative', width: size, flex: '0 0 auto' }}>
      <svg width={size} height={ht} viewBox="0 0 280 236" style={{ display: 'block' }}>
        <defs>
          <linearGradient id="ig-share-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FEDA75" />
            <stop offset="0.4" stopColor="#D62976" />
            <stop offset="1" stopColor="#962FBF" />
          </linearGradient>
        </defs>
        {/* faint full track so small slices still read as part of a whole */}
        <path d={arc(startA, startA + sweep)} fill="none" stroke="var(--fill-2)" strokeWidth={sw} strokeLinecap="round" />
        {segs.map(({ d, a1, a2 }, i) => (
          <path key={d.id ?? `${d.name}#${i}`} d={arc(a1, a2)} fill="none" stroke={d.c} strokeWidth={sw} strokeLinecap="round" />
        ))}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        <div style={{ textAlign: 'center', transform: 'translateY(4px)' }}>
          <Stat style={{ fontSize: size * 0.165, letterSpacing: '-0.03em', lineHeight: 1, fontWeight: 600 }} value={center as string} />
          <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>
            {sub}
          </div>
        </div>
      </div>
    </div>
  )
}
