// Dashboard.tsx — cabinet home. Ported from dark-app1.jsx (AppDashboard + PlatformGauge + TopByDay).

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sx } from '@/lib/css'
import { fmt, fmtFull, plural } from '@/lib/format'
import { useStore } from '@/lib/useStore'
import { useApi } from '@/lib/useApi'
import { store } from '@/data/store'
import { getAnalyticsSummary, getVideos } from '@/api/client'
import { useAuth } from '@/lib/auth'
import { useToast } from '@/lib/toast'
import { exportCsv } from '@/lib/exportCsv'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, AreaChart, DonutGauge, Ic, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT, Spark, Stat } from '@/components/ui'
import {
  DateRangePill,
  FilterDrop,
  PlatformPill,
  TagsPill,
  fbCuratorOpts,
  makeRange,
} from '@/components/Filters'
import type { DateRange } from '@/components/Filters'
import { WhoWorked } from '@/components/Tables'
import type { Creator, Platform, Video } from '@/data/types'


/** Подпись дня для оси: «2 сен» вместо сырого «2026-09-02». */
const dayLabel = (iso: string): string =>
  new Date(iso + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace(/\./g, '')

/**
 * Сплошная ось дней за период: API отдаёт только дни, в которые был контент,
 * поэтому день без роликов надо дорисовать нулём. Иначе один день с данными
 * рисовался как пустой график рядом с непустым итогом — экран спорил сам с собой.
 */
function denseDays(
  series: Array<{ period: string; views: number; videos: number }>,
  days: number,
): Array<{ iso: string; label: string; views: number; videos: number }> {
  const byDay = new Map(series.map((s) => [s.period.slice(0, 10), s]))
  const today = new Date()
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today)
    d.setDate(today.getDate() - (days - 1 - i))
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const hit = byDay.get(iso)
    return { iso, label: dayLabel(iso), views: hit?.views ?? 0, videos: hit?.videos ?? 0 }
  })
}

/** ISO-8601 week number of the year for `d` (weeks start Monday). */
function isoWeek(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7) + 3)
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4))
  firstThursday.setUTCDate(firstThursday.getUTCDate() - ((firstThursday.getUTCDay() + 6) % 7) + 3)
  return 1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * 864e5))
}

function PlatformGauge({ plats, periodLabel, share }: { plats: Platform[]; periodLabel: string; share: Array<[Platform, number]> }) {
  const rows = share.filter(([p]) => plats.includes(p))
  const sum = rows.reduce((s, [, v]) => s + v, 0)
  const total = sum || 1
  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '22px 28px 4px' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Доля площадок</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Доля просмотров по подключённым площадкам · {periodLabel}
          </div>
        </div>
      </div>
      {share.length === 0 ? (
        <div className="muted" style={{ fontSize: 13, padding: '28px', textAlign: 'center' }}>
          Подключённые площадки появятся после добавления креаторов с аккаунтами.
        </div>
      ) : rows.length === 0 ? (
        <div className="muted" style={{ fontSize: 13, padding: '28px', textAlign: 'center' }}>
          Выберите хотя бы одну площадку в фильтре «Площадки».
        </div>
      ) : (
        // flex: 1 — содержимое занимает высоту карточки, а не липнет к шапке,
        // оставляя пустую полосу снизу, когда соседняя карточка выше.
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 28, padding: '4px 28px 26px' }}>
          <DonutGauge
            size={244}
            center={fmt(sum)}
            sub="Просмотров всего"
            data={rows.map(([p, v]) => ({ name: PLAT_MAP[p].name, c: PLAT_SHARE_COLOR[p], pct: (v / total) * 100 }))}
          />
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '18px 28px' }}>
            {rows.map(([p, v]) => (
              <div key={p}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 999, background: PLAT_SHARE_DOT[p], flex: '0 0 auto' }} />
                  <span style={{ fontSize: 12, color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{PLAT_MAP[p].name}</span>
                  <span className="num" style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--ink-4)' }}>{Math.round((v / total) * 100)}%</span>
                </div>
                {/* Ряд площадок — построчное сравнение, как в таблице: точное число. */}
                <Stat value={fmtFull(v)} style={{ fontSize: 26, marginTop: 8, display: 'block' }} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function TopByDay({
  plats,
  curator,
  tags,
  videos,
  creators,
  series,
}: {
  plats: Platform[]
  curator: string
  tags: string[]
  videos: Video[]
  creators: Creator[]
  series: Array<{ period: string; views: number; videos: number }>
}) {
  // Последние семь дней подряд, включая дни без роликов: пропуск дня в полосе
  // читался бы как «этого дня не было».
  const days = denseDays(series, 7).map((d) => ({ label: d.label, v: d.views }))
  const maxV = days.length ? Math.max(...days.map((d) => d.v)) : 0
  const peakIdx = maxV > 0 ? days.findIndex((d) => d.v === maxV) : -1
  const [sel, setSel] = useState<number | null>(null)
  const selIdx = sel != null && sel < days.length ? sel : peakIdx >= 0 ? peakIdx : 0

  // No per-day per-item breakdown exists on the API, so the lists show the real
  // current top by real views (honest) rather than fabricated per-day figures.
  const vids = videos
    .filter((vd) => vd.pl !== null && plats.includes(vd.pl))
    .sort((a, b) => (b.views ?? Number.NEGATIVE_INFINITY) - (a.views ?? Number.NEGATIVE_INFINITY))
    .slice(0, 5)
  const crs = creators
    .filter((c) => c.plats.some((p) => plats.includes(p)) && (curator === 'all' || c.curator === curator) && (tags.length === 0 || c.tags.some((t) => tags.includes(t))))
    .sort((a, b) => b.views - a.views)
    .slice(0, 5)

  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '22px 28px 0' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Разбор по дням</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Просмотры по дням · текущий топ роликов и креаторов
          </div>
        </div>
        {peakIdx >= 0 && days[peakIdx] && (
          <span className="chip accent" style={{ height: 28 }}>
            <Ic n="sparkle" size={11} />
            Пик · {days[peakIdx].label}
          </span>
        )}
      </div>

      {days.length === 0 || maxV === 0 ? (
        // Семь нулей подряд и пустая шкала выглядели как поломка. Пишем прямо:
        // за эту неделю роликов не было, данные есть в другом периоде.
        <div className="muted" style={{ fontSize: 13, padding: '24px 28px 26px' }}>
          За последние семь дней роликов не было — смотрите график выше за весь период.
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, padding: '18px 28px 22px' }}>
          {days.map((x, i) => {
            const on = i === selIdx
            const spike = i === peakIdx
            return (
              <button
                key={i}
                onClick={() => setSel(i)}
                style={{ flex: 1, background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7 }}
              >
                <Stat
                  value={fmt(x.v)}
                  style={{ fontSize: 12, fontWeight: 600, color: on ? 'var(--ink)' : spike ? 'var(--accent-2)' : 'var(--ink-3)' }}
                  unitStyle={{ color: 'var(--ink-4)' }}
                />
                <div style={{ position: 'relative', width: '100%', height: 76, display: 'flex', alignItems: 'flex-end' }}>
                  <div
                    style={{
                      width: '100%',
                      height: (maxV ? (x.v / maxV) * 100 : 0) + '%',
                      borderRadius: 8,
                      background: on ? 'var(--accent)' : spike ? 'var(--accent-soft)' : 'var(--fill-2)',
                      border: on ? 'none' : '1px solid var(--line)',
                      transition: 'all .18s',
                    }}
                  />
                  {spike && !on && (
                    <span style={{ position: 'absolute', top: -16, left: '50%', transform: 'translateX(-50%)', fontSize: 11, color: 'var(--accent-2)' }}>↑</span>
                  )}
                </div>
                <span style={{ fontSize: 11, fontWeight: on ? 600 : 400, color: on ? 'var(--ink)' : 'var(--ink-4)', whiteSpace: 'nowrap' }}>
                  {x.label}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', borderTop: '1px solid var(--line)' }}>
        <div style={{ borderRight: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '18px 24px 10px' }}>
            <div className="upper" style={{ fontSize: 11 }}>
              Топ роликов
            </div>
            <div className="muted" style={{ fontSize: 11 }}>
              {vids.some((video) => video.views == null) ? '—' : fmt(vids.reduce((sum, video) => sum + (video.views ?? 0), 0))} просмотров
            </div>
          </div>
          {vids.length === 0 ? (
            <div className="muted" style={{ fontSize: 12, padding: '4px 24px 18px' }}>Нет роликов.</div>
          ) : (
            vids.map((vd, i) => (
              <div key={vd.ti + i} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '11px 24px', borderTop: i ? '1px solid var(--line)' : 'none' }}>
                <span className="num" style={{ width: 14, fontSize: 12, color: i === 0 ? 'var(--accent-2)' : 'var(--ink-4)', flex: '0 0 auto', fontWeight: 600 }}>
                  {i + 1}
                </span>
                <div style={{ width: 38, height: 38, borderRadius: 9, flex: '0 0 auto', display: 'grid', placeItems: 'center', background: 'var(--fill-2)', border: '1px solid var(--line)' }}>
                  <Plat p={vd.pl} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{vd.ti}</div>
                  <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                    {vd.a} · ER {vd.er}
                  </div>
                </div>
                <div className="num" style={{ fontSize: 14, fontWeight: 600, flex: '0 0 auto' }}>
                  {fmtFull(vd.views)}
                </div>
              </div>
            ))
          )}
        </div>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '18px 24px 10px' }}>
            <div className="upper" style={{ fontSize: 11 }}>
              Топ креаторов
            </div>
          </div>
          {crs.length === 0 ? (
            <div className="muted" style={{ fontSize: 12, padding: '4px 24px 18px' }}>Нет креаторов.</div>
          ) : (
            crs.map((c, i) => (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 24px', borderTop: i ? '1px solid var(--line)' : 'none' }}>
                <span className="num" style={{ width: 14, fontSize: 12, color: i === 0 ? 'var(--accent-2)' : 'var(--ink-4)', flex: '0 0 auto', fontWeight: 600 }}>
                  {i + 1}
                </span>
                <Av name={c.name} size={34} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
                  <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                    {c.plats.map((p) => (
                      <Plat key={p} p={p} />
                    ))}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flex: '0 0 auto' }}>
                  <div className="num" style={{ fontSize: 14, fontWeight: 600 }}>
                    {fmtFull(c.views)}
                  </div>
                  {/* Рост по креатору API не отдаёт — пустое значение не рисуем (ADR-002) */}
                  {c.growthPct && (
                    <div className="num" style={{ fontSize: 11, color: /^[-−]/.test(c.growthPct.trim()) ? 'var(--bad)' : 'var(--good)', marginTop: 2 }}>
                      {c.growthPct}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export function AppDashboard() {
  const navigate = useNavigate()
  const toast = useToast()
  const { user } = useAuth()
  const scopedToMe = user?.teamRole === 'manager' || user?.teamRole === 'curator'
  // Live data: creators from the reactive store, content + analytics via the api layer.
  const creators = useStore(() => store.getCreators())
  const { data: videosData, reload: reloadVideos } = useApi(getVideos, [])
  const videos = videosData ?? []
  const { data: summary, reload: reloadSummary } = useApi(getAnalyticsSummary, [])
  const [range, setRange] = useState<DateRange>(() => makeRange(30))
  const [plats, setPlats] = useState<Platform[]>(['TT', 'YT', 'IG', 'VK', 'TH', 'LK', 'DZ'])
  const [tags, setTags] = useState<string[]>([])
  const [curator, setCurator] = useState('all')
  const [sort, setSort] = useState('views')
  const [open, setOpen] = useState<string | null>(null)

  // Real analytics series (views/videos per period). Empty on a fresh workspace.
  const series = summary?.series ?? []
  const viewsSeries = series.map((s) => s.views)
  const videosSeries = series.map((s) => s.videos)

  // Real engagement + audience totals summed across creators (0 on empty).
  const totalFollowers = creators.reduce((s, c) => s + c.followers, 0)
  const totalLikes = creators.reduce((s, c) => s + c.likes, 0)
  const totalComments = creators.reduce((s, c) => s + c.comments, 0)
  const totalShares = creators.reduce((s, c) => s + c.shares, 0)
  const newToday = creators.reduce((s, c) => s + (c.today || 0), 0)
  const needsAttention = creators.filter((c) => c.status === 'error').length

  // Real, localized date + reporting week derived from the current date.
  const now = new Date()
  const dateLabel = now
    .toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .replace(/ г\.$/, '')
  const firstName = (user?.name ?? '').trim().split(/\s+/)[0]
  // Приветствие по времени суток (утро 5–11, день 12–17, вечер 18–22, ночь 23–4)
  const hour = now.getHours()
  const greeting = hour >= 5 && hour < 12 ? 'Доброе утро' : hour >= 12 && hour < 18 ? 'Добрый день' : hour >= 18 && hour < 23 ? 'Добрый вечер' : 'Доброй ночи'
  const weekNum = isoWeek(now)
  const monday = new Date(now)
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  const weekRange = `${monday.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })} – ${sunday.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}`

  // Доля площадок: только реально подключённые площадки воркспейса (из
  // аккаунтов креаторов); значения — из /analytics/summary, нули пока пусто.
  const activePlats = Array.from(new Set(creators.flatMap((c) => c.plats)))
  const gaugeShare: Array<[Platform, number]> =
    summary && summary.platforms.length > 0
      ? summary.platforms.map((p): [Platform, number] => [p.pl, p.views])
      : activePlats.map((p): [Platform, number] => [p, 0])

  // График «Рост просмотров»: всегда рисуем по дням — реальная серия в окне
  // выбранного периода, а без данных — честная нулевая линия с датами.
  const windowed = denseDays(series, Math.min(Math.max(range.days, 7), 31))
  const hasSeries = windowed.some((d) => d.views > 0)
  const chartData = windowed.map((d) => d.views)

  // Total views = sum of selected platform shares (consistent with PlatformGauge)
  const totalViews = gaugeShare.filter(([p]) => plats.includes(p)).reduce((s, [, v]) => s + v, 0)
  // Точное число, как у соседних KPI (подписчики/лайки/комментарии/репосты
  // ниже уже fmtFull) — раньше здесь стоял fmt(), и «Просмотры» были единственной
  // округлённой карточкой в этом ряду без видимой причины.
  const totalViewsFmt = fmtFull(totalViews)

  // Summary-driven KPI values (fresh workspace → zeros).
  const totalVideosFmt = fmtFull(summary?.totalVideos ?? 0)
  const avgErFmt = (summary?.avgEr ?? 0).toFixed(1).replace('.', ',') + '%'
  const growthPct = summary?.growthPct ?? 0
  const growthLabel = (growthPct >= 0 ? '+' : '') + growthPct + '%'

  return (
    <Shell active="dashboard">
      <Topstrip
        actions={
          <>
            <button className="btn sm ghost" onClick={() => toast.info(`Отчётная неделя ${weekNum} · ${weekRange}`)}>
              <Ic n="clock" size={12} />
              Неделя {weekNum}
            </button>
            <button className="btn sm primary" onClick={() => navigate('/app/creators/add')}>
              <Ic n="plus" size={12} />
              Добавить креатора
            </button>
          </>
        }
      />

      <div className="screen-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}>
        <div>
          <div className="upper" style={{ marginBottom: 9 }}>
            Дашборд · {dateLabel}
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            {greeting}{firstName && <>, <span className="it">{firstName}</span></>}
          </h1>
          <div className="muted" style={{ fontSize: 14, marginTop: 7, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--accent-2)', fontWeight: 500 }}>{creators.length} {plural(creators.length, 'креатор', 'креатора', 'креаторов')}</span> в работе
            {/* Менеджер и куратор видят только закреплённых за ними (ADR-004).
                Без оговорки «0 креаторов в работе» читалось как «в пространстве
                пусто», хотя у команды креаторы есть. */}
            {scopedToMe && <span style={{ color: 'var(--ink-4)' }}>· за вами</span>}
            {newToday > 0 && (
              <>
                <span style={{ color: 'var(--ink-5)' }}>·</span> {newToday} новых роликов за сегодня
              </>
            )}
            {needsAttention > 0 && (
              <>
                <span style={{ color: 'var(--ink-5)' }}>·</span>
                <span style={{ color: 'var(--warn)', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Ic n="alert" size={12} />{needsAttention} требует внимания
                </span>
              </>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn sm ghost"
            onClick={() => {
              reloadVideos()
              reloadSummary()
              toast.success('Данные обновлены')
            }}
          >
            <Ic n="refresh" size={12} />
            Обновить
          </button>
          <button
            className="btn sm ghost"
            onClick={() => {
              exportCsv(
                'dashboard-creators',
                [
                  { key: 'name', label: 'Креатор' },
                  { key: 'followers', label: 'Подписчики' },
                  { key: 'views', label: 'Просмотры' },
                  { key: 'er', label: 'ER' },
                ],
                creators,
              )
              toast.success('Экспорт готов — dashboard-creators.csv')
            }}
          >
            <Ic n="download" size={12} />
            Экспорт
          </button>
        </div>
      </div>

      <div className="filterrow">
        {open != null && <div onClick={() => setOpen(null)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', position: 'relative', zIndex: 30, width: '100%' }}>
          <DateRangePill value={range} onChange={setRange} open={open} setOpen={setOpen} />
          <PlatformPill value={plats} onChange={setPlats} open={open} setOpen={setOpen} />
          <TagsPill value={tags} onChange={setTags} open={open} setOpen={setOpen} />
          <div className="frow-sep" />
          <FilterDrop label="Куратор" value={curator} options={fbCuratorOpts()} onChange={setCurator} open={open} setOpen={setOpen} />
          <div className="spacer" />
          <FilterDrop
            label="Сортировка"
            value={sort}
            options={[['views', 'Просмотры'], ['growth', 'Рост'], ['new', 'Новизна'], ['er', 'ER']]}
            onChange={setSort}
            open={open}
            setOpen={setOpen}
            icon="sort"
            alignRight
          />
        </div>
      </div>

      <div className="kgroups">
        <div className="kgroup" style={sx({ '--kg': 'var(--accent-2)', '--kg-soft': 'var(--accent-soft)', '--kg-line': 'var(--accent)' })}>
          <div className="kg-top">
            <span className="kg-ic">
              <Ic n="video" size={13} />
            </span>
            <span className="kg-title">Контент</span>
            {newToday > 0 && <span className="kg-pill">+{newToday} сегодня</span>}
          </div>
          <div className="kg-hero">
            <div>
              <div className="kh-lab">Ролики · всего</div>
              <div className="kh-v">{totalVideosFmt}</div>
            </div>
            <div className="kh-spark">
              {videosSeries.length > 1 && <Spark data={videosSeries} h={40} color="var(--accent-2)" fill />}
            </div>
          </div>
          <div className="kg-sub">
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Креаторы
              </span>
              <span className="ks-v">{creators.length}</span>
            </div>
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Новые сегодня
              </span>
              {/* Счётчика «за сегодня» в API нет (Creator.today не заполняется):
                  ноль здесь читался как «сегодня ничего не вышло» — это не факт, а
                  отсутствие данных, поэтому прочерк (ADR-002). */}
              <span className="ks-v" title={newToday > 0 ? undefined : 'Счётчик новых роликов за сегодня API пока не отдаёт'}>
                {newToday > 0 ? newToday : '—'}
              </span>
            </div>
          </div>
        </div>

        <div className="kgroup" style={sx({ '--kg': 'var(--lav-2)', '--kg-soft': 'var(--lav-soft)', '--kg-line': 'var(--lav-line)' })}>
          <div className="kg-top">
            <span className="kg-ic">
              <Ic n="eye" size={13} />
            </span>
            <span className="kg-title">Просмотры</span>
            {growthPct !== 0 && <span className="kg-pill">{growthLabel} мес</span>}
          </div>
          <div className="kg-hero">
            <div>
              <div className="kh-lab">Просмотры · {range.label}</div>
              <div className="kh-v">{totalViewsFmt}</div>
              {growthPct !== 0 && <div className="kh-d up">↗ {growthLabel} за месяц</div>}
            </div>
            <div className="kh-spark">
              {viewsSeries.length > 1 && <Spark data={viewsSeries} h={40} color="var(--lav-2)" fill />}
            </div>
          </div>
          <div className="kg-sub">
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Подписчики
              </span>
              <span className="ks-v">{fmtFull(totalFollowers)}</span>
            </div>
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Ср. ER
              </span>
              <span className="ks-v">{avgErFmt}</span>
            </div>
          </div>
        </div>

        <div className="kgroup" style={sx({ '--kg': 'var(--warn)', '--kg-soft': 'var(--warn-soft)', '--kg-line': 'var(--warn)' })}>
          <div className="kg-top">
            <span className="kg-ic">
              <Ic n="heart" size={13} />
            </span>
            <span className="kg-title">Вовлечение</span>
          </div>
          <div className="kg-hero">
            <div>
              <div className="kh-lab">Лайки · всего</div>
              <div className="kh-v">{fmtFull(totalLikes)}</div>
            </div>
            <div className="kh-spark" />
          </div>
          <div className="kg-sub">
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Комментарии
              </span>
              <span className="ks-v">{fmtFull(totalComments)}</span>
            </div>
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Репосты
              </span>
              <span className="ks-v">{fmtFull(totalShares)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* stretch, а не start: карточки в ряду были разной высоты (477 и 304),
          и правая обрывалась ступенькой посреди ряда. */}
      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 16, alignItems: 'stretch' }}>
      <div className="glass" style={{ padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Рост просмотров</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              Просмотры по дням · {range.label}
            </div>
          </div>
          {/* Табы «Подписчики / ER» вернутся, когда /analytics/summary отдаст эти серии (B6) */}
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
          <Stat value={totalViewsFmt} style={{ fontSize: 52, lineHeight: 1 }} unitStyle={{ fontSize: '0.5em' }} />
          {growthPct !== 0 && (
            <span className="trend-pill" style={{ background: 'var(--fill-2)', color: 'var(--ink-2)', height: 26, fontSize: 12 }}>
              ↗ {growthLabel} за месяц
            </span>
          )}
        </div>
        <div style={{ marginTop: 24 }}>
          <AreaChart
            data={chartData}
            h={208}
            yFmt={(v) => fmt(v)}
            labels={[windowed[0].label, windowed[windowed.length - 1].label]}
            xLabel={(i) => windowed[i]?.label ?? ''}
          />
        </div>
        {hasSeries && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 22, marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)', fontSize: 12, color: 'var(--ink-3)', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 22, height: 0, borderTop: '2px solid var(--accent-2)' }} />
              Текущий период
            </span>
          </div>
        )}
      </div>

      <PlatformGauge plats={plats} periodLabel={range.label} share={gaugeShare} />
      </div>

      <TopByDay plats={plats} curator={curator} tags={tags} videos={videos} creators={creators} series={series} />

      <WhoWorked period={range.label} />
    </Shell>
  )
}
