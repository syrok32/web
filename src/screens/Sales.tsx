// Sales.tsx — WB sales funnel: content → Wildberries attribution (the moat).
// Workspace-level view tying creators' substitute articles to orders, buyouts,
// revenue, CAC/CPM and a content→sale funnel. Mock-backed via the api layer.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fmt, fmtFull } from '@/lib/format'
import { useApi } from '@/lib/useApi'
import { getWbSales } from '@/api/client'
import { useToast } from '@/lib/toast'
import { exportCsv } from '@/lib/exportCsv'
import { Shell, Topstrip } from '@/components/Shell'
import { Ic, Plat, PLAT_MAP, Stat } from '@/components/ui'
import { RowsSkeleton, EmptyState, ErrorState } from '@/components/States'

const PERIODS = ['Месяц', 'Квартал', 'Год']

function rub(n: number): string {
  return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + 'M ₽' : fmt(n) + ' ₽'
}

export function AppSales() {
  const navigate = useNavigate()
  const toast = useToast()
  const { data, loading, error, reload } = useApi(getWbSales, [])
  const [period, setPeriod] = useState(0)
  const [sort, setSort] = useState<'revenue' | 'buyouts' | 'cac' | 'views'>('revenue')

  const rows = [...(data ?? [])].sort((a, b) => (sort === 'cac' ? a.cac - b.cac : b[sort] - a[sort]))

  // funnel + KPI roll-up
  const t = (data ?? []).reduce(
    (s, r) => ({
      views: s.views + r.views,
      orders: s.orders + r.orders,
      buyouts: s.buyouts + r.buyouts,
      revenue: s.revenue + r.revenue,
      spend: s.spend + r.cac * r.buyouts,
    }),
    { views: 0, orders: 0, buyouts: 0, revenue: 0, spend: 0 },
  )
  const cvrOrder = t.views ? (t.orders / t.views) * 100 : 0 // просмотр → заказ
  const cvrBuyout = t.orders ? (t.buyouts / t.orders) * 100 : 0 // заказ → выкуп
  const cac = t.buyouts ? Math.round(t.spend / t.buyouts) : 0
  const drr = t.revenue ? (t.spend / t.revenue) * 100 : 0 // доля рекламных расходов
  const roas = t.spend ? t.revenue / t.spend : 0

  const funnel: Array<[string, number, string]> = [
    ['Просмотры', t.views, 'eye'],
    ['Заказы', t.orders, 'box'],
    ['Выкупы', t.buyouts, 'check'],
  ]
  const fmax = t.views || 1

  return (
    <Shell active="sales">
      <Topstrip
        search="Поиск по артикулам, товарам, креаторам…"
        actions={
          <button
            className="btn sm ghost"
            onClick={() => {
              exportCsv(
                'wb-sales',
                [
                  { key: 'art', label: 'Артикул' },
                  { key: 'product', label: 'Товар' },
                  { key: 'creator', label: 'Креатор' },
                  { key: 'views', label: 'Просмотры' },
                  { key: 'orders', label: 'Заказы' },
                  { key: 'buyouts', label: 'Выкупы' },
                  { key: 'revenue', label: 'Выручка' },
                  { key: 'cac', label: 'CAC' },
                  { key: 'cpm', label: 'CPM' },
                ],
                rows,
              )
              toast.success('Выгрузка готова — wb-sales.csv')
            }}
          >
            <Ic n="download" size={12} />
            Выгрузка
          </button>
        }
      />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}>
        <div>
          <div className="upper" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            Wildberries{' '}
            <span className="chip" title="Демо-данные — атрибуция продаж WB подключается в Фазе 2" style={{ height: 22, fontSize: 10.5 }}>
              <span className="dot" style={{ background: 'var(--ink-4)' }} />
              Фаза 2 · demo
            </span>
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Контент → продажи <span className="it muted">WB</span>
          </h1>
          <div className="muted" style={{ fontSize: 13, marginTop: 7 }}>
            Подменные артикулы связывают ролики с заказами и выкупами на Wildberries
          </div>
        </div>
        <div className="tabs">
          {PERIODS.map((p, i) => (
            <button key={p} className={period === i ? 'on' : ''} onClick={() => setPeriod(i)}>
              {p}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <RowsSkeleton rows={7} />
        </div>
      ) : error ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <ErrorState desc="Не получилось загрузить продажи Wildberries." onRetry={reload} />
        </div>
      ) : (data ?? []).length === 0 ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <EmptyState
            icon="box"
            title="Нет привязанных артикулов"
            desc="Привяжите подменные артикулы WB в карточках креаторов — и здесь появится воронка продаж."
            action={
              <button className="btn primary" style={{ marginTop: 6 }} onClick={() => navigate('/app/creators')}>
                <Ic n="plus" size={14} />
                К креаторам
              </button>
            }
          />
        </div>
      ) : (
        <>
          {/* KPI strip */}
          <div className="kpi" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
            {(
              [
                ['Выручка', rub(t.revenue), 'up', '+18% мес'],
                ['Выкупы', fmt(t.buyouts), 'up', '+12% мес'],
                ['Заказы', fmt(t.orders), 'up', '+9% мес'],
                ['CAC', cac.toLocaleString('ru-RU') + ' ₽', 'down', '−6% мес'],
                ['ДРР', drr.toFixed(1).replace('.', ',') + '%', 'down', 'ниже = лучше'],
                ['ROAS', roas.toFixed(1).replace('.', ',') + '×', 'up', 'на 1 ₽ рекламы'],
              ] as Array<[string, string, string, string]>
            ).map(([l, v, dir, d], i) => (
              <div className="kpi-cell" key={l} style={i === 0 ? { background: 'var(--accent-soft)' } : undefined}>
                <div className="ktop">
                  <span className="l">{l}</span>
                </div>
                <Stat className="v" value={v} style={{ fontSize: 26 }} />
                <div className="kbot">
                  <span className={'d ' + (dir === 'up' ? 'up' : 'dn')} style={{ fontSize: 11 }}>
                    {d}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Funnel */}
          <div className="glass" style={{ padding: 28 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>Воронка: контент → выкуп</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Конверсия каждого шага по всем артикулам
                </div>
              </div>
              <div style={{ display: 'flex', gap: 18 }}>
                <div style={{ textAlign: 'right' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Просмотр → заказ</div>
                  <Stat value={cvrOrder.toFixed(2).replace('.', ',') + '%'} style={{ fontSize: 18, fontWeight: 600 }} />
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Заказ → выкуп</div>
                  <Stat value={cvrBuyout.toFixed(1).replace('.', ',') + '%'} style={{ fontSize: 18, fontWeight: 600 }} />
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {funnel.map(([label, val, ic], i) => {
                const pct = (val / fmax) * 100
                return (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{ width: 120, display: 'flex', alignItems: 'center', gap: 9, flex: '0 0 auto' }}>
                      <span style={{ width: 26, height: 26, borderRadius: 8, display: 'grid', placeItems: 'center', background: 'var(--fill-2)', color: 'var(--ink-3)', flex: '0 0 auto' }}>
                        <Ic n={ic} size={13} />
                      </span>
                      <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>{label}</span>
                    </div>
                    <div style={{ flex: 1, height: 34, borderRadius: 9, background: 'var(--fill-1)', overflow: 'hidden', position: 'relative' }}>
                      <div style={{ width: Math.max(6, pct) + '%', height: '100%', borderRadius: 9, background: i === 2 ? 'var(--accent)' : 'linear-gradient(90deg, var(--accent-2), var(--accent))', opacity: i === 0 ? 0.5 : i === 1 ? 0.75 : 1, transition: 'width .4s' }} />
                    </div>
                    <Stat value={fmtFull(val)} style={{ fontSize: 14, fontWeight: 600, width: 96, textAlign: 'right' }} />
                  </div>
                )
              })}
            </div>
          </div>

          {/* Per-article table */}
          <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '22px 28px 18px' }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Артикулы · {rows.length}</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Каждый подменный артикул WB и продажи, которые принёс контент
                </div>
              </div>
              <div className="tabs">
                {(
                  [
                    ['revenue', 'Выручка'],
                    ['buyouts', 'Выкупы'],
                    ['views', 'Просмотры'],
                    ['cac', 'CAC'],
                  ] as Array<['revenue' | 'buyouts' | 'views' | 'cac', string]>
                ).map(([k, l]) => (
                  <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="dtwrap">
              <table className="dtable" style={{ minWidth: 1040 }}>
                <thead>
                  <tr>
                    <th style={{ minWidth: 220 }}>Товар</th>
                    <th>Артикул</th>
                    <th>Креатор</th>
                    <th>Площадка</th>
                    <th className="r">Просмотры</th>
                    <th className="r">Заказы</th>
                    <th className="r">Выкупы</th>
                    <th className="r">% выкупа</th>
                    <th className="r">Выручка</th>
                    <th className="r">CAC</th>
                    <th className="r">CPM</th>
                    <th className="r">MoM</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const buyPct = r.orders ? Math.round((r.buyouts / r.orders) * 100) : 0
                    return (
                      <tr key={r.art}>
                        <td>
                          <span style={{ fontSize: 13, fontWeight: 500 }}>{r.product}</span>
                        </td>
                        <td>
                          <span className="num" style={{ fontSize: 12, color: 'var(--ink-4)' }}>{r.art}</span>
                        </td>
                        <td>
                          <span style={{ fontSize: 12.5 }}>{r.creator}</span>
                        </td>
                        <td>
                          <span className="chip" style={{ height: 24, fontSize: 11 }}>
                            <Plat p={r.pl} />
                            {PLAT_MAP[r.pl].name}
                          </span>
                        </td>
                        <td className="r num">{fmt(r.views)}</td>
                        <td className="r num">{fmt(r.orders)}</td>
                        <td className="r num" style={{ fontWeight: 600 }}>{fmt(r.buyouts)}</td>
                        <td className="r">
                          <span className="chip accent" style={{ height: 20, fontSize: 10.5 }}>{buyPct}%</span>
                        </td>
                        <td className="r num" style={{ fontWeight: 600 }}>{rub(r.revenue)}</td>
                        <td className="r num">{r.cac} ₽</td>
                        <td className="r num">{r.cpm} ₽</td>
                        <td className="r num" style={{ color: r.momPct >= 0 ? 'var(--good)' : 'var(--bad)' }}>
                          {r.momPct >= 0 ? '↗ +' : '↘ '}
                          {r.momPct}%
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </Shell>
  )
}
