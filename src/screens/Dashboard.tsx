// Dashboard.tsx — cabinet home. Ported from dark-app1.jsx (AppDashboard + PlatformGauge + TopByDay).

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sx } from '@/lib/css'
import { fmt } from '@/lib/format'
import { CREATORS, VIDEOS } from '@/data'
import { useToast } from '@/lib/toast'
import { exportCsv } from '@/lib/exportCsv'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, AreaChart, DonutGauge, Ic, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT, Spark, Stat } from '@/components/ui'
import {
  FB_PARSE,
  FB_PERIOD,
  FilterDrop,
  PlatformPill,
  fbCuratorOpts,
  fbTagOpts,
} from '@/components/Filters'
import { WhoWorked } from '@/components/Tables'
import type { Platform } from '@/data/types'

// share of total views per platform — sums to 39.2M / 100%
const GAUGE_SHARE: Array<[Platform, number]> = [
  ['TT', 15.7],
  ['YT', 13.1],
  ['IG', 6.9],
  ['VK', 2.2],
  ['TH', 0.5],
  ['PI', 0.8],
]

const PERIOD_LABEL: Record<string, string> = { '7': '7 дней', '30': '30 дней', '90': '90 дней' }
const periodLabel = (p: string) => PERIOD_LABEL[p] ?? `${p} дней`
const fmtM = (v: number) => v.toFixed(1).replace('.', ',') + 'M'

function PlatformGauge({ plats, period }: { plats: Platform[]; period: string }) {
  const rows = GAUGE_SHARE.filter(([p]) => plats.includes(p))
  const total = rows.reduce((s, [, v]) => s + v, 0) || 1
  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '22px 28px 4px' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Доля площадок</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Доля просмотров по площадкам · {periodLabel(period)}
          </div>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="muted" style={{ fontSize: 13, padding: '28px', textAlign: 'center' }}>
          Выберите хотя бы одну площадку в фильтре «Площадки».
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: '4px 28px 26px' }}>
          <DonutGauge
            size={244}
            center={fmtM(total)}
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
                <Stat value={fmtM(v)} style={{ fontSize: 26, marginTop: 8, display: 'block' }} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function TopByDay({ plats, curator }: { plats: Platform[]; curator: string }) {
  const DAYS = [
    { d: '28', m: 'мая', v: 4.2 },
    { d: '29', m: 'мая', v: 5.1 },
    { d: '30', m: 'мая', v: 4.8 },
    { d: '31', m: 'мая', v: 6.0 },
    { d: '1', m: 'июн', v: 5.6 },
    { d: '2', m: 'июн', v: 9.4, spike: true },
    { d: '3', m: 'июн', v: 6.8 },
  ]
  const [sel, setSel] = useState(5)
  const day = DAYS[sel]
  const maxV = Math.max(...DAYS.map((x) => x.v))
  const w = (s: number, i: number) => 0.55 + (((s * 7 + i * 13 + 3) % 11) / 11) * 1.1
  const fac = day.v / 5.2

  const vidsBase = VIDEOS.filter((vd) => plats.includes(vd.pl))
  const crsBase = CREATORS.filter((c) => c.plats.some((p) => plats.includes(p)) && (curator === 'all' || c.curator === curator))
  const vids = vidsBase.map((vd, i) => ({ ...vd, dv: Math.round((vd.views * w(sel, i) * fac * 0.2) / 1000) * 1000 }))
    .sort((a, b) => b.dv - a.dv)
    .slice(0, 5)
  const crs = crsBase.map((c, i) => {
    const ww = w(sel, i + 2)
    return { ...c, dv: Math.round((c.views * ww * fac * 0.055) / 1000) * 1000, dl: Math.round((ww - 1) * 38) }
  })
    .sort((a, b) => b.dv - a.dv)
    .slice(0, 5)

  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '22px 28px 0' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Разбор по дню</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Выберите день — топ роликов и креаторов пересчитается под него
          </div>
        </div>
        <span className="chip accent" style={{ height: 28 }}>
          <Ic n="sparkle" size={11} />
          Всплеск · 2 июня
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, padding: '18px 28px 22px' }}>
        {DAYS.map((x, i) => {
          const on = i === sel
          return (
            <button
              key={i}
              onClick={() => setSel(i)}
              style={{ flex: 1, background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7 }}
            >
              <Stat
                value={x.v.toFixed(1).replace('.', ',') + 'М'}
                style={{ fontSize: 12, fontWeight: 600, color: on ? 'var(--ink)' : x.spike ? 'var(--accent-2)' : 'var(--ink-3)' }}
                unitStyle={{ color: 'var(--ink-4)' }}
              />
              <div style={{ position: 'relative', width: '100%', height: 76, display: 'flex', alignItems: 'flex-end' }}>
                <div
                  style={{
                    width: '100%',
                    height: (x.v / maxV) * 100 + '%',
                    borderRadius: 8,
                    background: on ? 'var(--accent)' : x.spike ? 'var(--accent-soft)' : 'var(--fill-2)',
                    border: on ? 'none' : '1px solid var(--line)',
                    transition: 'all .18s',
                  }}
                />
                {x.spike && !on && (
                  <span style={{ position: 'absolute', top: -16, left: '50%', transform: 'translateX(-50%)', fontSize: 11, color: 'var(--accent-2)' }}>↑</span>
                )}
              </div>
              <span style={{ fontSize: 11, fontWeight: on ? 600 : 400, color: on ? 'var(--ink)' : 'var(--ink-4)', whiteSpace: 'nowrap' }}>
                {x.d} {x.m}
              </span>
            </button>
          )
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', borderTop: '1px solid var(--line)' }}>
        <div style={{ borderRight: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '18px 24px 10px' }}>
            <div className="upper" style={{ fontSize: 11 }}>
              Топ роликов · {day.d} {day.m}
            </div>
            <div className="muted" style={{ fontSize: 11 }}>
              {fmt(vids.reduce((s, v) => s + v.dv, 0))} просмотров
            </div>
          </div>
          {vids.map((vd, i) => (
            <div key={vd.ti} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '11px 24px', borderTop: i ? '1px solid var(--line)' : 'none' }}>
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
                {fmt(vd.dv)}
              </div>
            </div>
          ))}
        </div>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '18px 24px 10px' }}>
            <div className="upper" style={{ fontSize: 11 }}>
              Топ креаторов · {day.d} {day.m}
            </div>
          </div>
          {crs.map((c, i) => (
            <div key={c.h} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 24px', borderTop: i ? '1px solid var(--line)' : 'none' }}>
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
                  {fmt(c.dv)}
                </div>
                <div className="num" style={{ fontSize: 11, color: c.dl >= 0 ? 'var(--good)' : 'var(--bad)', marginTop: 2 }}>
                  {c.dl >= 0 ? '↗ +' : '↘ '}
                  {c.dl}%
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function AppDashboard() {
  const navigate = useNavigate()
  const toast = useToast()
  const [period, setPeriod] = useState('30')
  const [plats, setPlats] = useState<Platform[]>(['TT', 'YT', 'IG', 'VK', 'TH', 'PI'])
  const [tag, setTag] = useState('all')
  const [curator, setCurator] = useState('all')
  const [parse, setParse] = useState('all')
  const [sort, setSort] = useState('views')
  const [open, setOpen] = useState<string | null>(null)
  const [metric, setMetric] = useState<'views' | 'followers' | 'er'>('views')

  // Daily views trend (chart line) + derived per-day metrics for the hover tooltip.
  const REACH_TREND = [4, 5, 4, 6, 7, 6, 9, 11, 10, 13, 12, 15, 18, 17, 20, 22, 21, 25, 28, 27, 32, 34, 38, 41, 42, 46, 48, 52, 56, 58]
  const metricSeries = [
    { name: 'Просмотры', color: 'var(--accent-2)', data: REACH_TREND.map((v) => v * 660000) },
    { name: 'Лайки', color: 'var(--warn)', data: REACH_TREND.map((v) => Math.round(v * 4300)) },
    { name: 'Репосты', color: 'var(--lav-2)', data: REACH_TREND.map((v) => Math.round(v * 1900)) },
    { name: 'Комментарии', color: 'var(--good)', data: REACH_TREND.map((v) => Math.round(v * 120)) },
    { name: 'Кол-во видео', color: 'var(--bad)', data: REACH_TREND.map((v) => Math.round(120 + v * 2.2)) },
  ]

  // Total views = sum of all platform shares (consistent with PlatformGauge)
  const totalViews = GAUGE_SHARE.filter(([p]) => plats.includes(p)).reduce((s, [, v]) => s + v, 0)
  const totalViewsFmt = totalViews.toFixed(1).replace('.', ',') + 'M'

  return (
    <Shell active="dashboard">
      <Topstrip
        actions={
          <>
            <button className="btn sm ghost" onClick={() => toast.info('Отчётная неделя 22 · 27 мая – 2 июня')}>
              <Ic n="clock" size={12} />
              Неделя 22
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
            Дашборд · вторник, 2 июня 2026
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Доброе утро, <span className="it">Анна</span>
          </h1>
          <div className="muted" style={{ fontSize: 14, marginTop: 7, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--accent-2)', fontWeight: 500 }}>11 новых роликов</span> за ночь
            <span style={{ color: 'var(--ink-5)' }}>·</span> 6 креаторов обновились
            <span style={{ color: 'var(--ink-5)' }}>·</span>
            <span style={{ color: 'var(--warn)', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Ic n="alert" size={12} />1 требует внимания
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn sm ghost" onClick={() => toast.success('Данные обновлены')}>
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
                CREATORS,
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
          <FilterDrop label="Период" value={period} options={FB_PERIOD} onChange={setPeriod} open={open} setOpen={setOpen} />
          <PlatformPill value={plats} onChange={setPlats} open={open} setOpen={setOpen} />
          <FilterDrop label="Теги" value={tag} options={fbTagOpts()} onChange={setTag} open={open} setOpen={setOpen} />
          <div className="frow-sep" />
          <FilterDrop label="Куратор" value={curator} options={fbCuratorOpts()} onChange={setCurator} open={open} setOpen={setOpen} />
          <FilterDrop label="Статус" value={parse} options={FB_PARSE} onChange={setParse} open={open} setOpen={setOpen} />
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
            <span className="kg-pill">+11 сегодня</span>
          </div>
          <div className="kg-hero">
            <div>
              <div className="kh-lab">Ролики · всего</div>
              <div className="kh-v">1 248</div>
              <div className="kh-d up">↗ +312 за месяц</div>
            </div>
            <div className="kh-spark">
              <Spark data={[18, 22, 20, 26, 24, 30, 28, 34, 33, 38, 42, 47]} h={40} color="var(--accent-2)" fill />
            </div>
          </div>
          <div className="kg-sub">
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Креаторы
              </span>
              <span className="ks-v">142</span>
              <span className="ks-d up">+8 нед</span>
            </div>
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Новые сегодня
              </span>
              <span className="ks-v">11</span>
              <span className="ks-d up">↗ за ночь</span>
            </div>
          </div>
        </div>

        <div className="kgroup" style={sx({ '--kg': 'var(--lav-2)', '--kg-soft': 'var(--lav-soft)', '--kg-line': 'var(--lav-line)' })}>
          <div className="kg-top">
            <span className="kg-ic">
              <Ic n="eye" size={13} />
            </span>
            <span className="kg-title">Просмотры</span>
            <span className="kg-pill">+18% мес</span>
          </div>
          <div className="kg-hero">
            <div>
              <div className="kh-lab">Просмотры · {periodLabel(period)}</div>
              <div className="kh-v">{totalViewsFmt}</div>
              <div className="kh-d up">↗ +18% за месяц</div>
            </div>
            <div className="kh-spark">
              <Spark data={[12, 14, 13, 17, 19, 18, 23, 26, 25, 31, 35, 38]} h={40} color="var(--lav-2)" fill />
            </div>
          </div>
          <div className="kg-sub">
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Подписчики
              </span>
              <span className="ks-v">14 200 000</span>
              <span className="ks-d up">+2,1% нед</span>
            </div>
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Ср. ER
              </span>
              <span className="ks-v">6,1%</span>
              <span className="ks-d up">+0,3 пп</span>
            </div>
          </div>
        </div>

        <div className="kgroup" style={sx({ '--kg': 'var(--warn)', '--kg-soft': 'var(--warn-soft)', '--kg-line': 'var(--warn)' })}>
          <div className="kg-top">
            <span className="kg-ic">
              <Ic n="heart" size={13} />
            </span>
            <span className="kg-title">Вовлечение</span>
            <span className="kg-pill">+12% мес</span>
          </div>
          <div className="kg-hero">
            <div>
              <div className="kh-lab">Лайки · 30 дней</div>
              <div className="kh-v">2 400 000</div>
              <div className="kh-d up">↗ +12% за месяц</div>
            </div>
            <div className="kh-spark">
              <Spark data={[9, 11, 10, 13, 12, 15, 14, 17, 16, 19, 21, 23]} h={40} color="var(--warn)" fill />
            </div>
          </div>
          <div className="kg-sub">
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Комментарии
              </span>
              <span className="ks-v">184 000</span>
              <span className="ks-d up">+8% мес</span>
            </div>
            <div className="kg-srow">
              <span className="ks-l">
                <span className="ks-acc" />
                Репосты
              </span>
              <span className="ks-v">96 000</span>
              <span className="ks-d up">+18% мес</span>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 16, alignItems: 'start' }}>
      <div className="glass" style={{ padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Рост просмотров</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              Все площадки · последние {periodLabel(period)}
            </div>
          </div>
          <div className="tabs">
            <button className={metric === 'views' ? 'on' : ''} onClick={() => setMetric('views')}>Просмотры</button>
            <button className={metric === 'followers' ? 'on' : ''} onClick={() => setMetric('followers')}>Подписчики</button>
            <button className={metric === 'er' ? 'on' : ''} onClick={() => setMetric('er')}>ER</button>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
          <Stat value={totalViewsFmt} style={{ fontSize: 52, lineHeight: 1 }} unitStyle={{ fontSize: '0.5em' }} />
          <span className="trend-pill" style={{ background: 'var(--fill-2)', color: 'var(--ink-2)', height: 26, fontSize: 12 }}>
            ↗ +18% за месяц
          </span>
          <span className="muted" style={{ fontSize: 12 }}>
            цель 42M · 91% выполнено
          </span>
        </div>
        <div style={{ marginTop: 24 }}>
          <AreaChart
            data={REACH_TREND}
            compare={[3, 4, 4, 5, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 23, 25, 27, 29, 31, 33, 36, 39, 42, 44]}
            target={{ v: 64, label: 'цель 42M' }}
            peak
            h={208}
            yFmt={(v) => (v * 0.66).toFixed(0) + 'M'}
            labels={['1 мая', '8', '15', '22', '29 мая']}
            xLabel={(i) => `${1 + Math.round((i / 29) * 28)} мая`}
            series={metricSeries}
            sumLabel="Сумма"
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22, marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)', fontSize: 12, color: 'var(--ink-3)', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 22, height: 0, borderTop: '2px solid var(--accent-2)' }} />
            Текущий период
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 22, height: 0, borderTop: '2px dashed var(--ink-4)' }} />
            Прошлый период · 30,7M
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 22, height: 0, borderTop: '1.5px dashed var(--ink-4)' }} />
            Цель месяца
          </span>
          <span style={{ flex: 1 }} />
          <span style={{ color: 'var(--good)', fontWeight: 600 }}>Опережаем прошлый месяц на 25%</span>
        </div>
      </div>

      <PlatformGauge plats={plats} period={period} />
      </div>

      <TopByDay plats={plats} curator={curator} />

      <WhoWorked period={period} />
    </Shell>
  )
}
