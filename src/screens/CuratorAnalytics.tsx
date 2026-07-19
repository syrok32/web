// CuratorAnalytics.tsx — per-curator analytics: aggregated views, ER, creator lists, detail panel.

import { useState } from 'react'
import { fmt } from '@/lib/format'
import { store } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, Ic, Spark, Stat } from '@/components/ui'
import { EmptyState } from '@/components/States'
import type { Creator } from '@/data/types'

// ── Derived type ──────────────────────────────────────────────────────────────
interface CuratorRow {
  name: string
  creators: Creator[]
  views: number
  videos: number
  followers: number
  er: number
  trend: number[]
  topCreator: Creator
}

function sumTrends(arrs: number[][]): number[] {
  const len = Math.max(...arrs.map((a) => a.length), 0)
  if (!len) return []
  return Array.from({ length: len }, (_, i) => arrs.reduce((s, a) => s + (a[i] ?? 0), 0))
}

function avgEr(creators: Creator[]): number {
  const vals = creators.map((c) => parseFloat(c.er.replace(',', '.').replace('%', ''))).filter((n) => !isNaN(n))
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
}

function useCuratorStats(): CuratorRow[] {
  const creators = useStore(() => store.getCreators())
  const grouped = new Map<string, Creator[]>()
  for (const c of creators) {
    const key = c.curator ?? 'Без куратора'
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(c)
  }
  return [...grouped.entries()]
    .map(([name, cs]) => ({
      name,
      creators: cs,
      views: cs.reduce((s, c) => s + c.views, 0),
      videos: cs.reduce((s, c) => s + c.videos, 0),
      followers: cs.reduce((s, c) => s + c.followers, 0),
      er: avgEr(cs),
      trend: sumTrends(cs.map((c) => c.trend)),
      topCreator: [...cs].sort((a, b) => b.views - a.views)[0],
    }))
    .sort((a, b) => b.views - a.views)
}

// ── MiniBar ────────────────────────────────────────────────────────────────────
function MiniBar({ value, max, color = 'var(--accent-2)' }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--surface-2)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, borderRadius: 3, background: color, transition: 'width 0.4s' }} />
      </div>
      <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)', minWidth: 30, textAlign: 'right' }}>{pct}%</span>
    </div>
  )
}

// ── Main screen ────────────────────────────────────────────────────────────────
export function AppCuratorAnalytics() {
  const rows = useCuratorStats()
  const [selected, setSelected] = useState<string | null>(null)
  // Fall back to the top-ranked curator until the user picks one — data hydrates
  // asynchronously, so the initial render may be empty before rows arrive.
  const activeName = selected ?? rows[0]?.name ?? null
  const maxViews = rows[0]?.views ?? 1
  const detail = rows.find((r) => r.name === activeName)

  return (
    <Shell active="curator-analytics">
      <Topstrip search="Поиск по кураторам…" />

      <div style={{ marginBottom: 24 }}>
        <div className="upper" style={{ marginBottom: 12 }}>Аналитика · {rows.length} кураторов</div>
        <h1 className="disp" style={{ fontSize: 30 }}>Аналитика по кураторам</h1>
      </div>

      {rows.length === 0 ? (
        <div className="glass" style={{ padding: 0 }}>
          <EmptyState title="Нет данных по кураторам" desc="Данные появятся после добавления креаторов с назначенным куратором." />
        </div>
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 24, alignItems: 'start' }}>
        {/* ── Ranking table ── */}
        <div className="glass" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)', fontSize: 11 }}>
                <th style={{ padding: '10px 18px', textAlign: 'left', fontWeight: 500 }}>#</th>
                <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 500 }}>Куратор</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 500 }}>Просмотры</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 500 }}>Ролики</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 500 }}>ER</th>
                <th style={{ padding: '10px 18px', textAlign: 'left', fontWeight: 500, minWidth: 140 }}>Доля</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr
                  key={r.name}
                  onClick={() => setSelected(r.name)}
                  style={{ borderBottom: '1px solid var(--line)', cursor: 'pointer', background: activeName === r.name ? 'var(--surface-2)' : undefined, transition: 'background 0.15s' }}
                >
                  <td style={{ padding: '12px 18px', color: 'var(--ink-4)' }}>{i + 1}</td>
                  <td style={{ padding: '12px 12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Av name={r.name} size={30} />
                      <div>
                        <div style={{ fontWeight: 500 }}>{r.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-4)' }}>{r.creators.length} креатор{r.creators.length === 1 ? '' : r.creators.length < 5 ? 'а' : 'ов'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="num r" style={{ padding: '12px 12px' }}><Stat value={fmt(r.views)} /></td>
                  <td className="num r" style={{ padding: '12px 12px', color: 'var(--ink-3)' }}>{r.videos}</td>
                  <td className="num r" style={{ padding: '12px 12px' }}>
                    <span style={{ display: 'inline-block', padding: '2px 7px', borderRadius: 6, background: r.er >= 5 ? 'var(--green-soft)' : 'var(--surface-2)', color: r.er >= 5 ? 'var(--green)' : 'var(--ink-3)', fontSize: 12, fontWeight: 600 }}>
                      {r.er.toFixed(1)}%
                    </span>
                  </td>
                  <td style={{ padding: '12px 18px' }}><MiniBar value={r.views} max={maxViews} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* ── Detail panel ── */}
        {detail && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* KPI */}
            <div className="glass" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
                <Av name={detail.name} size={40} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 16 }}>{detail.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-4)' }}>{detail.creators.length} креатор{detail.creators.length === 1 ? '' : detail.creators.length < 5 ? 'а' : 'ов'}</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {([
                  ['Просмотры', fmt(detail.views)],
                  ['Ролики', String(detail.videos)],
                  ['Подписчики', fmt(detail.followers)],
                  ['Avg ER', detail.er.toFixed(1) + '%'],
                ] as [string, string][]).map(([l, v]) => (
                  <div key={l} style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '12px 14px' }}>
                    <div className="muted" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>{l}</div>
                    <div className="disp" style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Trend */}
            <div className="glass" style={{ padding: 20 }}>
              <div className="upper" style={{ fontSize: 11, marginBottom: 12 }}>Тренд просмотров</div>
              {(() => {
                const max = Math.max(...detail.trend, 1)
                const normalized = detail.trend.map(v => Math.round((v / max) * 100))
                return <Spark data={normalized} h={52} color="var(--accent-2)" />
              })()}
            </div>

            {/* Creator list */}
            <div className="glass" style={{ padding: '14px 0', overflow: 'hidden' }}>
              <div style={{ padding: '0 18px 10px', fontSize: 11, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Список креаторов</div>
              {detail.creators.map((c, idx) => (
                <div key={c.h} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 18px', borderTop: idx === 0 ? undefined : '1px solid var(--line)' }}>
                  <Av name={c.name} size={28} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-4)' }}>{c.h}</div>
                  </div>
                  <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)' }}>{fmt(c.views)}</span>
                </div>
              ))}
            </div>

            {/* Top creator callout */}
            {detail.topCreator && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 12, background: 'var(--accent-soft)', border: '1px solid var(--accent-border)' }}>
                <span style={{ color: 'var(--accent-2)' }}><Ic n="sparkle" size={14} /></span>
                <div style={{ fontSize: 13 }}>
                  Лучший креатор — <strong>{detail.topCreator.name}</strong>
                  <span style={{ color: 'var(--ink-4)', fontSize: 12 }}> · {fmt(detail.topCreator.views)} просм.</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      )}
    </Shell>
  )
}
