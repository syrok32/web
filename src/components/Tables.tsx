// Tables.tsx — "Кто отработал" (workers) + "Все ролики" (full DB). From dark-tables.jsx.

import { useState } from 'react'
import { fmt, fmtR } from '@/lib/format'
import type { Worker } from '@/data/types'
import { ALL_VIDEOS, WORKERS } from '@/data/mock'
import { Av, Ic, Plat, PLAT_MAP, statusChip } from './ui'

const MSHORT: Record<string, string> = { Март: 'Мар', Апрель: 'Апр', Май: 'Май', Июн: 'Июн' }

function breakdown(w: Worker, mode: string): string[] {
  const last = w.months[w.months.length - 1]
  if (mode === 'month') return w.months.map(([l, r, v]) => `${MSHORT[l] || l} ${fmtR(r)}·${v}`)
  if (mode === 'week') {
    const splits = [0.18, 0.24, 0.27, 0.31]
    const base = ['Н21', 'Н22', 'Н23', 'Н24']
    return splits.map((s, i) => `${base[i]} ${fmtR(Math.round(last[1] * s))}·${Math.max(1, Math.round(last[2] * s))}`)
  }
  if (mode === 'day') {
    const days: Array<[string, number]> = [
      ['1 июн', 0.14],
      ['2 июн', 0.41],
      ['3 июн', 0.28],
    ]
    return days.map(([l, s]) => `${l} ${fmtR(Math.round(last[1] * s))}·${Math.max(1, Math.round(last[2] * s))}`)
  }
  return [`${fmtR(w.views)} · ${w.videos} рол.`]
}

const AGG: Array<[string, string]> = [
  ['day', 'По дням'],
  ['week', 'По неделям'],
  ['month', 'По месяцам'],
  ['period', 'Период'],
]

const PERIOD_LABEL: Record<string, string> = { '7': '7 дней', '30': '30 дней', '90': '90 дней' }

export function WhoWorked({ period = '30' }: { period?: string }) {
  const [mode, setMode] = useState('month')
  const modeLabel: Record<string, string> = { day: 'по дням', week: 'по неделям', month: 'по месяцам', period: 'период' }
  const trendPill = (t: number) => (
    <span
      className="trend-pill"
      style={{
        background: t >= 0 ? 'var(--accent-soft)' : 'rgba(255,107,107,0.13)',
        color: t >= 0 ? 'var(--good)' : 'var(--bad)',
      }}
    >
      {t >= 0 ? '+' : ''}
      {t}%
    </span>
  )

  // Only show creators, not curators
  const workers = WORKERS.filter((w) => w.role === 'Креатор')

  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '22px 28px 18px' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 500 }}>Кто отработал</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4, maxWidth: 480 }}>
            Активность креаторов · {PERIOD_LABEL[period] ?? `${period} дней`}
          </div>
        </div>
        <div className="tabs">
          {AGG.map(([m, l]) => (
            <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="dtwrap">
        <table className="dtable">
          <thead>
            <tr>
              <th style={{ minWidth: 220 }}>ФИО / username</th>
              <th>Срез</th>
              <th className="r">Ролики</th>
              <th className="r">Просмотры</th>
              <th className="r">ER</th>
              <th className="r">Комментарии</th>
              <th className="r">Репосты</th>
              <th style={{ minWidth: 150 }}>Лучший ролик</th>
              <th className="r">Тренд</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            {workers.map((w) => (
              <tr key={w.u}>
                <td>
                  <div style={{ display: 'flex', gap: 13, alignItems: 'flex-start' }}>
                    <Av name={w.name} size={36} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{w.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 2 }} className="num">
                        {w.u}
                      </div>
                      <div className="bk" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 6px', marginTop: 6 }}>
                        {breakdown(w, mode).map((s, j) => (
                          <span key={j} className="bkseg num">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </td>
                <td>
                  <span className="chip accent" style={{ height: 24, fontSize: 11 }}>
                    {modeLabel[mode]}
                  </span>
                </td>
                <td className="r num">{w.videos}</td>
                <td className="r num" style={{ fontWeight: 600 }}>
                  {fmtR(w.views)}
                </td>
                <td className="r num">{w.er}</td>
                <td className="r num">{fmt(w.comments)}</td>
                <td className="r num">{fmt(w.reposts)}</td>
                <td>
                  <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{w.best}</span>
                </td>
                <td className="r">{trendPill(w.trend)}</td>
                <td>{statusChip(w.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const VSORT: Array<[string, string]> = [
  ['date', 'Дата'],
  ['views', 'Просмотры'],
  ['er', 'ER'],
  ['com', 'Комм.'],
]

export function AllVideos() {
  const [sort, setSort] = useState('date')
  const rows = [...ALL_VIDEOS].sort((a, b) => {
    if (sort === 'views') return b.views - a.views
    if (sort === 'com') return b.com - a.com
    if (sort === 'er') return parseFloat(b.er.replace(',', '.')) - parseFloat(a.er.replace(',', '.'))
    return 0
  })
  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '22px 28px 18px' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 500 }}>Все ролики</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Полная база роликов. Верхние фильтры и поиск применяются к этой таблице тоже.
          </div>
        </div>
        <div className="tabs">
          {VSORT.map(([m, l]) => (
            <button key={m} className={sort === m ? 'on' : ''} onClick={() => setSort(m)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="dtwrap">
        <table className="dtable" style={{ minWidth: 1180 }}>
          <thead>
            <tr>
              <th>Дата</th>
              <th style={{ minWidth: 150 }}>Ролик</th>
              <th>Креатор</th>
              <th>Username</th>
              <th>Платформа</th>
              <th>Артикул</th>
              <th>Продукт</th>
              <th>Куратор</th>
              <th className="r">Просмотры</th>
              <th className="r">Лайки</th>
              <th className="r">Комм.</th>
              <th className="r">Репосты</th>
              <th className="r">ER</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v, i) => (
              <tr key={v.ti}>
                <td>
                  <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>
                    {v.d}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                    <span className="vchip" style={{ background: `linear-gradient(150deg, hsl(${(i * 47) % 360} 22% 38%), #0a0a0c)` }}>
                      <Ic n="play" size={10} />
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 500 }}>{v.ti}</span>
                  </div>
                </td>
                <td>
                  <span style={{ fontSize: 12 }}>{v.by}</span>
                </td>
                <td>
                  <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                    {v.u}
                  </span>
                </td>
                <td>
                  <span className="chip" style={{ height: 24, fontSize: 11 }}>
                    <Plat p={v.pl} />
                    {PLAT_MAP[v.pl].name}
                  </span>
                </td>
                <td>
                  <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                    {v.art}
                  </span>
                </td>
                <td>
                  <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{v.prod}</span>
                </td>
                <td>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {v.cur}
                  </span>
                </td>
                <td className="r num" style={{ fontWeight: 600 }}>
                  {fmtR(v.views)}
                </td>
                <td className="r num">{fmt(v.likes)}</td>
                <td className="r num">{fmt(v.com)}</td>
                <td className="r num">{fmt(v.rep)}</td>
                <td className="r num">{v.er}</td>
                <td>{statusChip(v.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
