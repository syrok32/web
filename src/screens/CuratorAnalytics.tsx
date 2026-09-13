// CuratorAnalytics.tsx — аналитика по кураторам.
// F6.8: цифры берём из `GET /analytics/curators` (B5) — бэкенд считает их по скоупу
// роли. Раньше экран сам группировал креаторов из локального хранилища по ИМЕНИ
// куратора и рисовал «тренд», которого у API нет.

import { useState } from 'react'
import { fmtFull } from '@/lib/format'
import { useApi } from '@/lib/useApi'
import { getCreators, getCuratorAnalytics } from '@/api/client'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, Ic } from '@/components/ui'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { DataTable, type DataColumn } from '@/components/data-table/DataTable'

interface CuratorRow {
  curatorId: string
  name: string
  creators: number
  videos: number
  views: number
  er: number
}

/** «3 креатора» / «5 креаторов» — падеж по числу. */
const creatorsWord = (n: number) => {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return 'креатор'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'креатора'
  return 'креаторов'
}

function ShareBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 120 }}>
      <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--fill-2)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, borderRadius: 3, background: 'var(--accent-2)', transition: 'width 0.4s' }} />
      </div>
      <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)', minWidth: 30, textAlign: 'right' }}>{pct}%</span>
    </div>
  )
}

export function AppCuratorAnalytics() {
  const { data, loading, error, reload } = useApi(getCuratorAnalytics, [])
  // Список креаторов куратора бэкенд в этой сводке не отдаёт — берём из /creators
  // и фильтруем по curator_id (не по имени: тёзки ломали группировку).
  const { data: creators } = useApi(getCreators, [])
  const [selected, setSelected] = useState<string | null>(null)

  const rows: CuratorRow[] = [...(data ?? [])].sort((a, b) => b.views - a.views)
  const maxViews = rows[0]?.views ?? 0
  const activeId = selected ?? rows[0]?.curatorId ?? null
  const detail = rows.find((r) => r.curatorId === activeId)
  const detailCreators = (creators ?? []).filter((c) => c.curatorId === activeId)

  const columns: DataColumn<CuratorRow>[] = [
    {
      id: 'name',
      header: 'Куратор',
      accessorFn: (r: CuratorRow) => r.name,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-3">
          <Av name={row.original.name} size={30} />
          <div className="min-w-0">
            <div className="truncate font-medium text-foreground">{row.original.name}</div>
            <div className="truncate text-xs text-muted-foreground">
              {row.original.creators} {creatorsWord(row.original.creators)}
            </div>
          </div>
        </div>
      ),
      meta: { label: 'Куратор', hideable: false, className: 'min-w-56' },
    },
    {
      id: 'views',
      header: 'Просмотры',
      accessorFn: (r: CuratorRow) => r.views,
      cell: ({ row }) => <span style={{ fontWeight: 600 }}>{fmtFull(row.original.views)}</span>,
      sortDescFirst: true,
      meta: { label: 'Просмотры', numeric: true },
    },
    {
      id: 'videos',
      header: 'Ролики',
      accessorFn: (r: CuratorRow) => r.videos,
      cell: ({ row }) => <span className="muted">{fmtFull(row.original.videos)}</span>,
      sortDescFirst: true,
      meta: { label: 'Ролики', numeric: true },
    },
    {
      id: 'er',
      header: 'ER',
      accessorFn: (r: CuratorRow) => r.er,
      cell: ({ row }) => (
        <span className={'chip' + (row.original.er >= 5 ? ' accent' : '')} style={{ height: 20, fontSize: 11 }}>
          {row.original.er.toFixed(1).replace('.', ',')}%
        </span>
      ),
      sortDescFirst: true,
      meta: { label: 'ER', numeric: true },
    },
    {
      id: 'share',
      header: 'Доля',
      enableSorting: false,
      cell: ({ row }) => <ShareBar value={row.original.views} max={maxViews} />,
      meta: { label: 'Доля' },
    },
  ]

  return (
    <Shell active="curator-analytics">
      <Topstrip search="Поиск по кураторам…" />

      <div style={{ marginBottom: 8 }}>
        <div className="upper" style={{ marginBottom: 12 }}>Аналитика · {rows.length} кураторов</div>
        <h1 className="disp" style={{ fontSize: 30 }}>Аналитика по кураторам</h1>
      </div>

      {loading ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <RowsSkeleton rows={5} />
        </div>
      ) : error ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <ErrorState desc="Не получилось загрузить аналитику по кураторам." onRetry={reload} />
        </div>
      ) : rows.length === 0 ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <EmptyState
            icon="users"
            title="Кураторов пока нет"
            desc="Пригласите куратора в команду и закрепите за ним креаторов — здесь появятся его просмотры, ролики и ER."
          />
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 20, alignItems: 'start' }}>
          <DataTable
            tableId="curator-analytics"
            columns={columns}
            data={rows}
            getRowId={(r) => r.curatorId}
            defaultSort={{ id: 'views', desc: true }}
            onRowClick={(r) => setSelected(r.curatorId)}
          />

          {detail && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="glass" style={{ padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
                  <Av name={detail.name} size={40} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 16 }}>{detail.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-4)' }}>
                      {detail.creators} {creatorsWord(detail.creators)}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  {([
                    ['Просмотры', fmtFull(detail.views)],
                    ['Ролики', fmtFull(detail.videos)],
                    ['Креаторы', String(detail.creators)],
                    ['Ср. ER', detail.er.toFixed(1).replace('.', ',') + '%'],
                  ] as Array<[string, string]>).map(([l, v]) => (
                    <div key={l} style={{ background: 'var(--fill-1)', borderRadius: 10, padding: '12px 14px' }}>
                      <div className="muted" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>{l}</div>
                      <div className="disp" style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>{v}</div>
                    </div>
                  ))}
                </div>
                {/* «Тренд просмотров» убран: временного ряда по куратору API не отдаёт,
                    а рисовать его из агрегатов — выдумывать данные (ADR-002). */}
              </div>

              <div className="glass" style={{ padding: '14px 0', overflow: 'hidden' }}>
                <div style={{ padding: '0 18px 10px', fontSize: 11, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  Список креаторов
                </div>
                {detailCreators.length === 0 ? (
                  <div className="muted" style={{ fontSize: 12.5, padding: '4px 18px 8px' }}>
                    За этим куратором пока не закреплён ни один креатор.
                  </div>
                ) : (
                  detailCreators.map((c, idx) => (
                    <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 18px', borderTop: idx === 0 ? undefined : '1px solid var(--line)' }}>
                      <Av name={c.name} size={28} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-4)' }}>{c.h}</div>
                      </div>
                      <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)' }}>{fmtFull(c.views)}</span>
                    </div>
                  ))
                )}
              </div>

              {detailCreators.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 12, background: 'var(--fill-1)', border: '1px solid var(--line)' }}>
                  <span style={{ color: 'var(--accent-2)' }}><Ic n="sparkle" size={14} /></span>
                  <div style={{ fontSize: 13 }}>
                    Лучший креатор — <strong>{[...detailCreators].sort((a, b) => b.views - a.views)[0].name}</strong>
                    <span style={{ color: 'var(--ink-4)', fontSize: 12 }}>
                      {' · '}
                      {fmtFull([...detailCreators].sort((a, b) => b.views - a.views)[0].views)} просм.
                    </span>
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
