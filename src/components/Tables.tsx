// Tables.tsx — "Кто отработал" (workers) + "Все ролики" (full DB). From dark-tables.jsx.

import { useState } from 'react'
// fmtFull — строки таблицы сравнивают конкретных креаторов/ролики, округление
// прятало разницу между соседними строками.
import { fmtFull } from '@/lib/format'
import { getAllVideos } from '@/api/client'
import { useApi } from '@/lib/useApi'
import { useStore } from '@/lib/useStore'
import { store } from '@/data/store'
import { ErrorState, RowsSkeleton } from '@/components/States'
import { Av, Ic, Plat, PLAT_MAP, statusChip } from './ui'

// Trend %: derived from the creator's real sparkline (first→last). With no
// sparkline movement (fresh backend) this is an honest 0 — never fabricated.
function trendPct(trend: number[]): number {
  if (trend.length < 2) return 0
  const first = trend[0]
  const last = trend[trend.length - 1]
  return first > 0 ? Math.round(((last - first) / first) * 100) : 0
}

const AGG: Array<[string, string]> = [
  ['day', 'По дням'],
  ['week', 'По неделям'],
  ['month', 'По месяцам'],
  ['period', 'Период'],
]

export function WhoWorked({ period = '30 дней' }: { period?: string }) {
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

  // Real creators from the store (empty on a fresh backend → honest empty state).
  const creators = useStore(() => store.getCreators())

  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '22px 28px 18px' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 500 }}>Кто отработал</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4, maxWidth: 480 }}>
            Активность креаторов · {period}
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
            {creators.length === 0 ? (
              <tr>
                <td colSpan={10}>
                  <div className="muted" style={{ padding: '40px 24px', textAlign: 'center', fontSize: 13 }}>
                    Пока нет креаторов — активность появится после добавления и парсинга
                  </div>
                </td>
              </tr>
            ) : (
              creators.map((c) => (
              <tr key={c.id}>
                <td>
                  <div style={{ display: 'flex', gap: 13, alignItems: 'flex-start' }}>
                    <Av name={c.name} size={36} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{c.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 2 }} className="num">
                        {c.h}
                      </div>
                      <div className="bk" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 6px', marginTop: 6 }}>
                        <span className="bkseg num">
                          {fmtFull(c.views)} · {c.videos} рол.
                        </span>
                      </div>
                    </div>
                  </div>
                </td>
                <td>
                  {/* nowrap: в узкой колонке «по месяцам» рвалось на две строки
                      и капсула распухала на две высоты. */}
                  <span className="chip accent" style={{ height: 24, fontSize: 11, whiteSpace: 'nowrap' }}>
                    {modeLabel[mode]}
                  </span>
                </td>
                <td className="r num">{c.videos}</td>
                <td className="r num" style={{ fontWeight: 600 }}>
                  {fmtFull(c.views)}
                </td>
                <td className="r num">{c.er}</td>
                <td className="r num">{fmtFull(c.comments)}</td>
                <td className="r num">{fmtFull(c.shares)}</td>
                <td>
                  <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>—</span>
                </td>
                <td className="r">
                  {c.trend.length >= 2 ? (
                    trendPill(trendPct(c.trend))
                  ) : (
                    <span className="muted" title="Снимков метрик по дням ещё нет">—</span>
                  )}
                </td>
                <td>{statusChip(c.status)}</td>
              </tr>
              ))
            )}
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
  const { data, loading, error, reload } = useApi(getAllVideos, [])
  const rows = [...(data ?? [])].sort((a, b) => {
    if (sort === 'views') return (b.views ?? Number.NEGATIVE_INFINITY) - (a.views ?? Number.NEGATIVE_INFINITY)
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

      {loading ? (
        <RowsSkeleton rows={8} />
      ) : error ? (
        <ErrorState desc="Не получилось загрузить базу роликов." onRetry={reload} />
      ) : (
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
            {rows.length === 0 ? (
              <tr>
                <td colSpan={14}>
                  <div className="muted" style={{ padding: '40px 24px', textAlign: 'center', fontSize: 13 }}>
                    Пока нет роликов — они появятся после парсинга
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((v, i) => (
              <tr key={v.ti + i}>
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
                  {v.pl ? (
                    <span className="chip" style={{ height: 24, fontSize: 11 }}>
                      <Plat p={v.pl} />
                      {PLAT_MAP[v.pl].name}
                    </span>
                  ) : (
                    <span className="muted" style={{ fontSize: 12 }} title="Площадку определить не удалось">
                      —
                    </span>
                  )}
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
                  {fmtFull(v.views)}
                </td>
                <td className="r num">{fmtFull(v.likes)}</td>
                <td className="r num">{fmtFull(v.com)}</td>
                <td className="r num">{fmtFull(v.shares)}</td>
                <td className="r num">{v.er}</td>
                <td>{statusChip(v.status)}</td>
              </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  )
}
