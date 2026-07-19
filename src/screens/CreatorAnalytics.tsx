// CreatorAnalytics.tsx — creator-level analytics: KPIs, trends, ER leaderboard, platform breakdown.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fmt } from '@/lib/format'
import { getCreators } from '@/api/client'
import { useApi } from '@/lib/useApi'
import { Shell, Topstrip } from '@/components/Shell'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { Av, AreaChart, DonutGauge, Ic, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT, Spark, Stat } from '@/components/ui'
import { FB_PERIOD, FilterDrop, fbCuratorOpts, fbTagOpts } from '@/components/Filters'
import type { Platform } from '@/data/types'

const fmtEr = (s: string) => parseFloat(s.replace(',', '.').replace('%', '')) || 0
const avg = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0

// ── KPI card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="glass" style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="muted" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
      <Stat value={value} style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em', color: color ?? 'inherit' }} />
      {sub && <div className="muted" style={{ fontSize: 11 }}>{sub}</div>}
    </div>
  )
}

export function AppCreatorAnalytics() {
  const navigate = useNavigate()
  const { data: creators, loading, error, reload } = useApi(getCreators, [])
  const [period, setPeriod] = useState('30')
  const [curator, setCurator] = useState('all')
  const [tag, setTag] = useState('all')
  const [open, setOpen] = useState<string | null>(null)

  const rows = (creators ?? [])
    .filter((c) => curator === 'all' || c.curator === curator)
    .filter((c) => tag === 'all' || c.tags.includes(tag))

  const totalViews = rows.reduce((s, c) => s + c.views, 0)
  const totalVideos = rows.reduce((s, c) => s + c.videos, 0)
  const totalFollowers = rows.reduce((s, c) => s + c.followers, 0)
  const avgEr = rows.length ? avg(rows.map((c) => fmtEr(c.er))) : 0

  // Top 5 by views for leaderboard
  const byViews = [...rows].sort((a, b) => b.views - a.views)
  const top5 = byViews.slice(0, 5)

  // Top 3 for the multi-series area chart
  const top3 = byViews.slice(0, 3)
  const trendLen = Math.max(...top3.map((c) => c.trend.length), 8)
  const SERIES_COLORS = ['var(--accent-2)', '#60a5fa', '#f472b6']

  // Platform breakdown: aggregate views by platform
  const platViews: Partial<Record<Platform, number>> = {}
  for (const c of rows) {
    for (const p of c.plats) {
      platViews[p] = (platViews[p] ?? 0) + c.views / c.plats.length
    }
  }
  const platEntries = (Object.entries(platViews) as [Platform, number][])
    .sort((a, b) => b[1] - a[1])
  const platTotal = platEntries.reduce((s, [, v]) => s + v, 0) || 1

  // Growth leaders
  const growthRows = [...rows]
    .filter((c) => c.growthPct && c.growthPct !== '—')
    .sort((a, b) => {
      const av2 = parseFloat(a.growthPct.replace('+', '').replace('%', ''))
      const bv = parseFloat(b.growthPct.replace('+', '').replace('%', ''))
      return bv - av2
    })
    .slice(0, 5)

  const isEmpty = !loading && !error && (creators?.length ?? 0) === 0

  return (
    <Shell active="creator-analytics">
      <Topstrip search="Поиск по аналитике…" />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <div className="upper" style={{ marginBottom: 12 }}>Аналитика · {rows.length} креаторов</div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Аналитика по креаторам
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <FilterDrop label="Период" value={period} options={FB_PERIOD} onChange={setPeriod} open={open} setOpen={setOpen} />
          <FilterDrop label="Куратор" value={curator} options={fbCuratorOpts()} onChange={setCurator} open={open} setOpen={setOpen} />
          <FilterDrop label="Теги" value={tag} options={fbTagOpts()} onChange={setTag} open={open} setOpen={setOpen} />
        </div>
      </div>

      {loading ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <RowsSkeleton rows={6} />
        </div>
      ) : error ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <ErrorState desc="Не получилось загрузить аналитику по креаторам." onRetry={reload} />
        </div>
      ) : isEmpty ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <EmptyState
            icon="chart"
            title="Пока нет данных для аналитики"
            desc="Добавьте креаторов — и здесь появятся просмотры, ER и динамика по площадкам."
            action={
              <button className="btn primary" style={{ marginTop: 6 }} onClick={() => navigate('/app/creators/add')}>
                <Ic n="plus" size={14} />
                Добавить креатора
              </button>
            }
          />
        </div>
      ) : (
        <>
      {/* KPI row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        <KpiCard label="Просмотры" value={totalViews >= 1_000_000 ? (totalViews / 1_000_000).toFixed(1).replace('.', ',') + 'M' : fmt(totalViews)} sub="суммарно по всем" />
        <KpiCard label="Ролики" value={fmt(totalVideos)} sub="опубликовано" />
        <KpiCard label="Подписчики" value={totalFollowers >= 1_000_000 ? (totalFollowers / 1_000_000).toFixed(1).replace('.', ',') + 'M' : fmt(totalFollowers)} sub="суммарная аудитория" />
        <KpiCard label="Средний ER" value={avgEr.toFixed(1).replace('.', ',') + '%'} sub="по вовлечённости" color={avgEr >= 5 ? 'var(--good)' : avgEr >= 2 ? 'var(--accent-2)' : 'inherit'} />
      </div>

      {/* Trend chart + Platform gauge */}
      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 16, alignItems: 'start' }}>
        <div className="glass" style={{ padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>Динамика просмотров</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Топ-3 креатора по просмотрам</div>
            </div>
            <div style={{ display: 'flex', gap: 16 }}>
              {top3.map((c, i) => (
                <div key={c.h} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: SERIES_COLORS[i], flex: '0 0 auto' }} />
                  <span style={{ fontSize: 11, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>{c.name.split(' ')[0]}</span>
                </div>
              ))}
            </div>
          </div>
          {top3.length >= 2 ? (
            <AreaChart
              data={top3[0].trend}
              h={180}
              color={SERIES_COLORS[0]}
              series={top3.map((c, i) => ({
                name: c.name,
                color: SERIES_COLORS[i],
                data: c.trend,
              }))}
              sumLabel="Сумма"
              yFmt={(v) => fmt(Math.round(v))}
            />
          ) : (
            <AreaChart data={top3[0]?.trend ?? []} h={180} color={SERIES_COLORS[0]} yFmt={(v) => fmt(Math.round(v))} />
          )}
        </div>

        {/* Platform distribution */}
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '22px 24px 8px' }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Доля площадок</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>По количеству просмотров</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '4px 24px 24px' }}>
            <DonutGauge
              size={160}
              center={rows.length.toString()}
              sub="креаторов"
              data={platEntries.map(([p, v]) => ({ name: PLAT_MAP[p]?.name ?? p, c: PLAT_SHARE_COLOR[p] ?? 'var(--ink-4)', pct: (v / platTotal) * 100 }))}
            />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {platEntries.map(([p, v]) => (
                <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: PLAT_SHARE_DOT[p] ?? 'var(--ink-4)', flex: '0 0 auto' }} />
                  <Plat p={p} />
                  <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{PLAT_MAP[p]?.name ?? p}</span>
                  <span className="num" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--ink-4)' }}>{Math.round((v / platTotal) * 100)}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Leaderboard + Growth leaders */}
      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 16, alignItems: 'start' }}>

        {/* Top by views */}
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '22px 28px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>Топ по просмотрам</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Все {rows.length} креаторов, сортировка по просмотрам</div>
            </div>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ width: 32, paddingLeft: 20 }}>#</th>
                <th>Креатор</th>
                <th>Площадки</th>
                <th className="right">Просмотры</th>
                <th className="right">Ролики</th>
                <th className="right">ER</th>
                <th style={{ width: 90 }}>Тренд</th>
              </tr>
            </thead>
            <tbody>
              {byViews.map((c, i) => (
                <tr key={c.id} data-href onClick={() => navigate('/app/profile/' + c.id)}>
                  <td style={{ paddingLeft: 20 }}>
                    <span className="num muted" style={{ fontSize: 12 }}>{i + 1}</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Av name={c.name} size={28} />
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>{c.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-4)' }}>{c.h}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {c.plats.map((p) => <Plat key={p} p={p} />)}
                    </div>
                  </td>
                  <td className="num right" style={{ fontWeight: 600 }}>{fmt(c.views)}</td>
                  <td className="num right muted">{c.videos}</td>
                  <td className="right">
                    <span className={`chip ${fmtEr(c.er) >= 5 ? 'accent' : ''}`} style={{ height: 20, fontSize: 11 }}>{c.er}</span>
                  </td>
                  <td>
                    <Spark data={c.trend} w={80} h={28} color="var(--accent-2)" fill />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Growth leaders */}
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '22px 24px 16px' }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Быстрее всего растут</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>По росту подписчиков</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', padding: '0 0 12px' }}>
            {(growthRows.length > 0 ? growthRows : byViews.slice(0, 5)).map((c, i) => (
              <button
                key={c.h}
                type="button"
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 24px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', width: '100%', borderBottom: i < 4 ? '1px solid var(--line)' : 'none' }}
                onClick={() => navigate('/app/profile/' + c.id)}
              >
                <span className="num muted" style={{ fontSize: 11, width: 16, flex: '0 0 auto' }}>{i + 1}</span>
                <Av name={c.name} size={30} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-4)' }}>{c.h}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="num" style={{ fontSize: 13, fontWeight: 600, color: c.growthPct?.startsWith('+') ? 'var(--good)' : 'var(--bad)' }}>
                    {c.growthPct}
                  </div>
                  <div className="muted" style={{ fontSize: 10 }}>{fmt(c.followers)} подп.</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
        </>
      )}
    </Shell>
  )
}
