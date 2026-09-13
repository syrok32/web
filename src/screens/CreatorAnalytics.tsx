// CreatorAnalytics.tsx — аналитика по креаторам.
// F6.8: сводные цифры, ряд по периодам и доли площадок берём из `GET /analytics/summary`
// (бэкенд считает их по скоупу роли), список — из `GET /creators`.
// Убраны блоки на выдуманных данных: «тренд» креатора приходил константой [1,1,…],
// а «рост» — всегда «+0%», поэтому и график топ-3, и спарклайны, и «Быстрее всего
// растут» показывали ровную линию, одинаковую у всех (ADR-002).

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fmt, fmtFull } from '@/lib/format'
import { getAnalyticsSummary, getCreators } from '@/api/client'
import { useApi } from '@/lib/useApi'
import { Shell, Topstrip } from '@/components/Shell'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { Av, AreaChart, DonutGauge, Ic, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT, Stat } from '@/components/ui'
import { FilterDrop, fbCuratorOpts, fbTagOpts } from '@/components/Filters'
import { DataTable, type DataColumn } from '@/components/data-table/DataTable'
import type { Creator } from '@/data/types'

const fmtEr = (s: string) => parseFloat(s.replace(',', '.').replace('%', '')) || 0
const fmtM = (n: number) => (n >= 1_000_000 ? (n / 1_000_000).toFixed(1).replace('.', ',') + 'M' : fmt(n))

// ── KPI card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, color, exact }: { label: string; value: string; sub?: string; color?: string; exact?: string }) {
  return (
    <div className="glass" style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="muted" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
      {/* exact — точная сумма под курсором: сводка по всей команде компактна («8,4M»),
          как и везде в аналитике по многим креаторам, но точное число не теряется. */}
      <Stat value={value} title={exact} style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em', color: color ?? 'inherit' }} />
      {sub && <div className="muted" style={{ fontSize: 11 }}>{sub}</div>}
    </div>
  )
}

export function AppCreatorAnalytics() {
  const navigate = useNavigate()
  const { data: creators, loading, error, reload } = useApi(getCreators, [])
  const { data: summary } = useApi(getAnalyticsSummary, [])
  // Фильтра «Период» здесь нет: /analytics/summary и /creators периода не принимают,
  // а переключатель, который ничего не меняет, хуже его отсутствия.
  const [curator, setCurator] = useState('all')
  const [tag, setTag] = useState('all')
  const [open, setOpen] = useState<string | null>(null)

  const rows = (creators ?? [])
    .filter((c) => curator === 'all' || c.curator === curator)
    .filter((c) => tag === 'all' || c.tags.includes(tag))

  const filtered = curator !== 'all' || tag !== 'all'
  // Итоги воркспейса считает бэкенд; при включённом фильтре складываем отфильтрованных,
  // чтобы цифры сверху не спорили с таблицей снизу.
  const totalViews = filtered ? rows.reduce((s, c) => s + c.views, 0) : summary?.totalViews ?? 0
  const totalVideos = filtered ? rows.reduce((s, c) => s + c.videos, 0) : summary?.totalVideos ?? 0
  const totalFollowers = rows.reduce((s, c) => s + c.followers, 0)
  const avgEr = filtered
    ? rows.length
      ? rows.reduce((s, c) => s + fmtEr(c.er), 0) / rows.length
      : 0
    : summary?.avgEr ?? 0
  const growthPct = summary?.growthPct ?? 0

  const series = summary?.series ?? []
  const hasSeries = series.length >= 2 && series.some((s) => s.views > 0)
  const platforms = summary?.platforms ?? []
  const platTotal = platforms.reduce((s, p) => s + p.views, 0)

  const isEmpty = !loading && !error && (creators?.length ?? 0) === 0

  const columns: DataColumn<Creator>[] = [
    {
      id: 'name',
      header: 'Креатор',
      accessorFn: (c: Creator) => c.name,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-3">
          <Av name={row.original.name} size={30} />
          <div className="min-w-0">
            <div className="truncate font-medium text-foreground">{row.original.name}</div>
            <div className="truncate font-mono text-xs text-muted-foreground">{row.original.h}</div>
          </div>
        </div>
      ),
      meta: { label: 'Креатор', hideable: false, className: 'min-w-56' },
    },
    {
      id: 'plats',
      header: 'Площадки',
      enableSorting: false,
      cell: ({ row }) => (
        <div style={{ display: 'flex', gap: 4 }}>
          {row.original.plats.map((p) => (
            <Plat key={p} p={p} />
          ))}
        </div>
      ),
      meta: { label: 'Площадки' },
    },
    {
      id: 'views',
      header: 'Просмотры',
      accessorFn: (c: Creator) => c.views,
      cell: ({ row }) => <span style={{ fontWeight: 600 }}>{fmtFull(row.original.views)}</span>,
      sortDescFirst: true,
      meta: { label: 'Просмотры', numeric: true },
    },
    {
      id: 'videos',
      header: 'Ролики',
      accessorFn: (c: Creator) => c.videos,
      cell: ({ row }) => <span className="muted">{fmtFull(row.original.videos)}</span>,
      sortDescFirst: true,
      meta: { label: 'Ролики', numeric: true },
    },
    {
      id: 'followers',
      header: 'Подписчики',
      accessorFn: (c: Creator) => c.followers,
      cell: ({ row }) => <span>{fmtFull(row.original.followers)}</span>,
      sortDescFirst: true,
      meta: { label: 'Подписчики', numeric: true },
    },
    {
      id: 'er',
      header: 'ER',
      accessorFn: (c: Creator) => fmtEr(c.er),
      cell: ({ row }) => (
        <span className={'chip' + (fmtEr(row.original.er) >= 5 ? ' accent' : '')} style={{ height: 20, fontSize: 11 }}>
          {row.original.er}
        </span>
      ),
      sortDescFirst: true,
      meta: { label: 'ER', numeric: true },
    },
    {
      id: 'curator',
      header: 'Куратор',
      accessorFn: (c: Creator) => c.curator,
      cell: ({ row }) => <span className="muted" style={{ fontSize: 12 }}>{row.original.curator}</span>,
      meta: { label: 'Куратор' },
    },
  ]

  return (
    <Shell active="creator-analytics">
      <Topstrip search="Поиск по аналитике…" />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <div className="upper" style={{ marginBottom: 12 }}>Аналитика · {rows.length} креаторов</div>
          <h1 className="disp" style={{ fontSize: 30 }}>Аналитика по креаторам</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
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
          {/* KPI */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14 }}>
            <KpiCard
              label="Просмотры"
              value={fmtM(totalViews)}
              exact={fmtFull(totalViews)}
              sub={growthPct !== 0 && !filtered ? `${growthPct > 0 ? '+' : ''}${growthPct}% за месяц` : 'суммарно'}
            />
            <KpiCard label="Ролики" value={fmt(totalVideos)} exact={fmtFull(totalVideos)} sub="опубликовано" />
            <KpiCard label="Подписчики" value={fmtM(totalFollowers)} exact={fmtFull(totalFollowers)} sub="суммарная аудитория" />
            <KpiCard
              label="Средний ER"
              value={avgEr.toFixed(1).replace('.', ',') + '%'}
              sub="по вовлечённости"
              color={avgEr >= 5 ? 'var(--good)' : avgEr >= 2 ? 'var(--accent-2)' : 'inherit'}
            />
          </div>

          {/* Ряд по периодам + доли площадок */}
          <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 16, alignItems: 'start' }}>
            <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '22px 28px 8px' }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>Динамика просмотров</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Просмотры пространства по периодам</div>
              </div>
              {hasSeries ? (
                <div style={{ padding: '8px 20px 22px' }}>
                  <AreaChart
                    data={series.map((s) => s.views)}
                    labels={series.map((s) => s.period)}
                    xLabel={(i) => series[i]?.period ?? ''}
                    h={190}
                    yFmt={(v) => fmt(Math.round(v))}
                    series={[
                      { name: 'Просмотры', color: 'var(--accent-2)', data: series.map((s) => s.views), fmt },
                      { name: 'Ролики', color: '#60a5fa', data: series.map((s) => s.videos), fmt },
                    ]}
                  />
                </div>
              ) : (
                <EmptyState
                  icon="chart"
                  title="Ряда пока нет"
                  desc="График появится, когда наберётся хотя бы два периода со сбором. Ряд считает бэкенд — мы его не достраиваем."
                />
              )}
            </div>

            <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '22px 24px 8px' }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>Доля площадок</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>По просмотрам · данные бэкенда</div>
              </div>
              {platforms.length === 0 ? (
                <EmptyState icon="chart" title="Площадок пока нет" desc="Подключите аккаунты креаторам — здесь появится распределение просмотров." />
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '4px 24px 24px' }}>
                  <DonutGauge
                    size={160}
                    center={fmtM(platTotal)}
                    sub="просмотров"
                    data={platforms.map((p) => ({
                      name: PLAT_MAP[p.pl]?.name ?? p.pl,
                      c: PLAT_SHARE_COLOR[p.pl] ?? 'var(--ink-4)',
                      pct: p.share,
                    }))}
                  />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {platforms.map((p) => (
                      <div key={p.pl} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 999, background: PLAT_SHARE_DOT[p.pl] ?? 'var(--ink-4)', flex: '0 0 auto' }} />
                        <Plat p={p.pl} />
                        <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{PLAT_MAP[p.pl]?.name ?? p.pl}</span>
                        <span className="num" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--ink-4)' }}>{Math.round(p.share)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Таблица креаторов */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>Топ по просмотрам</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Все {rows.length} креаторов — сортировка кликом по заголовку
              </div>
            </div>
            <DataTable
              tableId="creator-analytics"
              columns={columns}
              data={rows}
              getRowId={(c) => c.id}
              defaultSort={{ id: 'views', desc: true }}
              onRowClick={(c) => navigate('/app/profile/' + c.id)}
              noResults={
                <div className="muted" style={{ padding: '32px 24px', textAlign: 'center', fontSize: 13 }}>
                  Под выбранные фильтры никто не подошёл — сбросьте куратора или тег.
                </div>
              }
            />
          </div>
        </>
      )}
    </Shell>
  )
}
