// CreatorAnalytics.tsx — аналитика по креаторам.
// F6.8: сводные цифры, ряд по периодам и доли площадок берём из `GET /analytics/summary`
// (бэкенд считает их по скоупу роли), список — из `GET /creators`.
// Убраны блоки на выдуманных данных: «тренд» креатора приходил константой [1,1,…],
// а «рост» — всегда «+0%», поэтому и график топ-3, и спарклайны, и «Быстрее всего
// растут» показывали ровную линию, одинаковую у всех (ADR-002).

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fmt, fmtFull } from '@/lib/format'
import { ApiError, getAnalyticsSummary, getCreator, getCreatorHistory, getCreators } from '@/api/client'
import { useApi } from '@/lib/useApi'
import { Shell, Topstrip } from '@/components/Shell'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { Av, AreaChart, DonutGauge, Ic, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT, Stat } from '@/components/ui'
import { FilterDrop, fbCuratorOpts, fbTagOpts } from '@/components/Filters'
import { DataTable, type DataColumn } from '@/components/data-table/DataTable'
import { useUrlParam } from '@/components/data-table/url-state'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui-kit/sheet'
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

/** «2026-09-10» → «10.09» для подписи оси графика в панели. */
const fmtDrillDay = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}.${m[2]}` : iso
}

// ── Боковая панель drill-down по креатору (SMI-15, ADR-015) ────────────────
// KPI — мгновенно из уже загруженной строки списка (`row`); донат и динамика —
// два точечных запроса (`GET /creators/{id}`, `/history`). Бэкенд не трогаем,
// `DataTable` не трогаем — панель просто стоит рядом со списком.
function CreatorDrilldown({ creatorId, row, onClose }: { creatorId: string; row?: Creator; onClose: () => void }) {
  const navigate = useNavigate()
  const { data: detail, loading: detailLoading, error: detailError, reload: reloadDetail } = useApi(() => getCreator(creatorId), [creatorId])
  const { data: history, loading: historyLoading, error: historyError, reload: reloadHistory } = useApi(() => getCreatorHistory(creatorId), [creatorId])

  // 404 — креатор вне скоупа роли (§6 спеки): честное «недоступен», а не пустые нули.
  const notFound = detailError instanceof ApiError && detailError.status === 404
  // Строка списка приходит мгновенно; пока список ещё грузится (например, после
  // deep link с F5), используем детальный ответ — как только он придёт.
  const kpi = row ?? detail

  const accounts = detail?.accounts ?? []
  const platTotal = accounts.reduce((s, a) => s + a.stats.views, 0)
  const donutData = accounts.map((a) => ({
    id: a.id,
    p: a.platform,
    name: PLAT_MAP[a.platform]?.name ?? a.platform,
    c: PLAT_SHARE_COLOR[a.platform] ?? 'var(--ink-4)',
    pct: platTotal > 0 ? (a.stats.views / platTotal) * 100 : 0,
  }))

  const hist = history ?? []
  const hasHistory = hist.length >= 2 && hist.some((p) => p.views > 0 || p.followers > 0)

  return (
    <Sheet
      open
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-sm">
        {notFound ? (
          <SheetHeader>
            <SheetTitle>Креатор недоступен</SheetTitle>
            <SheetDescription>Нет доступа к этому креатору, или ссылка на него устарела.</SheetDescription>
          </SheetHeader>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle className="sr-only">{kpi?.name ?? 'Креатор'}</SheetTitle>
              <SheetDescription className="sr-only">Статистика креатора: ключевые метрики, доли площадок, динамика</SheetDescription>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {kpi ? (
                  <Av name={kpi.name} size={44} />
                ) : (
                  <div className="sk" style={{ width: 44, height: 44, borderRadius: 999, flex: '0 0 auto' }} />
                )}
                <div style={{ minWidth: 0 }}>
                  {kpi ? (
                    <>
                      <div className="disp" style={{ fontSize: 18, lineHeight: 1.2 }}>{kpi.name}</div>
                      <div className="num" style={{ fontSize: 12, color: 'var(--ink-3)' }}>{kpi.h}</div>
                    </>
                  ) : (
                    <>
                      <div className="sk" style={{ width: 120, height: 14, marginBottom: 6 }} />
                      <div className="sk" style={{ width: 80, height: 11 }} />
                    </>
                  )}
                </div>
              </div>
              {kpi && kpi.plats.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                  {kpi.plats.map((p) => (
                    <span key={p} className="chip" style={{ height: 22, fontSize: 11 }}>
                      <Plat p={p} />
                      {PLAT_MAP[p]?.name ?? p}
                    </span>
                  ))}
                </div>
              )}
            </SheetHeader>

            <div style={{ padding: '0 16px 16px', display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* KPI — из строки списка, точное число в подсказке */}
              {kpi ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                  {(
                    [
                      ['Подписчики', fmtM(kpi.followers), fmtFull(kpi.followers)],
                      ['Ролики', fmt(kpi.videos), fmtFull(kpi.videos)],
                      ['Просмотры', fmtM(kpi.views), fmtFull(kpi.views)],
                      ['Лайки', fmtM(kpi.likes), fmtFull(kpi.likes)],
                      ['Комментарии', fmt(kpi.comments), fmtFull(kpi.comments)],
                      ['Репосты', fmt(kpi.shares), fmtFull(kpi.shares)],
                      ['ER', kpi.er, ''],
                    ] as Array<[string, string, string]>
                  ).map(([label, value, exact]) => (
                    <div key={label} className="glass" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div className="muted" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</div>
                      <Stat value={value} title={exact || undefined} style={{ fontSize: 18, fontWeight: 600 }} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="muted" style={{ fontSize: 12.5 }}>Загружаем показатели…</div>
              )}

              {/* Доля площадок */}
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Доля площадок</div>
                {detailLoading && !detail ? (
                  <div className="sk" style={{ width: '100%', height: 120, borderRadius: 12 }} />
                ) : detailError ? (
                  <ErrorState title="Не получилось загрузить доли" desc="Попробуйте ещё раз." onRetry={reloadDetail} />
                ) : accounts.length === 0 ? (
                  <EmptyState icon="chart" title="Площадок не подключено" desc="У креатора пока нет привязанных аккаунтов." />
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <DonutGauge size={104} center={fmtM(platTotal)} sub="просмотров" data={donutData} />
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                      {donutData.map((d) => (
                        <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 7, height: 7, borderRadius: 999, background: PLAT_SHARE_DOT[d.p] ?? 'var(--ink-4)', flex: '0 0 auto' }} />
                          <span style={{ fontSize: 11.5, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
                          <span className="num" style={{ fontSize: 11, color: 'var(--ink-4)' }}>{Math.round(d.pct)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Динамика */}
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Динамика</div>
                {historyLoading && !history ? (
                  <div className="sk" style={{ width: '100%', height: 140, borderRadius: 12 }} />
                ) : historyError ? (
                  <ErrorState title="Не получилось загрузить динамику" desc="Попробуйте ещё раз." onRetry={reloadHistory} />
                ) : !hasHistory ? (
                  <EmptyState icon="chart" title="Ряда пока нет" desc="Появится, когда наберётся хотя бы два дня наблюдений." />
                ) : (
                  <AreaChart
                    data={hist.map((p) => p.views)}
                    labels={hist.map((p) => fmtDrillDay(p.date))}
                    xLabel={(i) => hist[i]?.date ?? ''}
                    h={140}
                    yFmt={fmt}
                    series={[{ name: 'Просмотры', color: 'var(--accent-2)', data: hist.map((p) => p.views), fmt }]}
                  />
                )}
              </div>
            </div>

            <SheetFooter>
              <button type="button" className="btn sm ghost" onClick={() => navigate('/app/profile/' + creatorId)}>
                Открыть карточку
                <Ic n="arrow" size={12} />
              </button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

export function AppCreatorAnalytics() {
  const navigate = useNavigate()
  const { data: creators, loading, error, reload } = useApi(getCreators, [])
  // F10 (SMI-15): раньше отсюда брался только `data` — падение /analytics/summary
  // при живом /creators молча оставляло KPI на «?? 0» и графики пустыми (ADR-002).
  const { data: summary, error: summaryError, reload: reloadSummary } = useApi(getAnalyticsSummary, [])
  // Фильтра «Период» здесь нет: /analytics/summary и /creators периода не принимают,
  // а переключатель, который ничего не меняет, хуже его отсутствия.
  const [curator, setCurator] = useState('all')
  const [tag, setTag] = useState('all')
  const [open, setOpen] = useState<string | null>(null)
  // SMI-15 / ADR-015: id открытого в панели креатора живёт в URL — шарится
  // ссылкой и переживает F5 (спека §3, п.5). SMI-19: resetPage:false — drill-down
  // не меняет состав/порядок строк таблицы, поэтому не должен сбрасывать страницу.
  const [creatorParam, setCreatorParam] = useUrlParam('creator', '', { resetPage: false })
  const selectedId = creatorParam || null
  const selectedRow = (creators ?? []).find((c) => c.id === selectedId)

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
          {/* KPI — при !filtered посчитаны бэкендом (/analytics/summary); если он упал,
              честная ошибка вместо молчаливого «?? 0» (F10, ADR-002). При filtered
              суммы всегда свои (по rows) — сводки не касаются. */}
          {summaryError && !filtered ? (
            <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
              <ErrorState desc="Не получилось загрузить сводные показатели воркспейса." onRetry={reloadSummary} />
            </div>
          ) : (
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
          )}

          {/* Ряд по периодам + доли площадок — оба всегда из /analytics/summary
              независимо от filtered, поэтому гейт на ошибке общий (F10, ADR-002). */}
          {summaryError ? (
            <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
              <ErrorState desc="Не получилось загрузить динамику и доли площадок." onRetry={reloadSummary} />
            </div>
          ) : (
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
          )}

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
              onRowClick={(c) => setCreatorParam(c.id)}
              noResults={
                <div className="muted" style={{ padding: '32px 24px', textAlign: 'center', fontSize: 13 }}>
                  Под выбранные фильтры никто не подошёл — сбросьте куратора или тег.
                </div>
              }
            />
          </div>
        </>
      )}

      {selectedId && (
        <CreatorDrilldown creatorId={selectedId} row={selectedRow} onClose={() => setCreatorParam('')} />
      )}
    </Shell>
  )
}
