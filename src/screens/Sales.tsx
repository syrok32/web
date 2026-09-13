// Sales.tsx — «Продажи WB»: реальная воронка Wildberries на витрине
// product_sales_daily (card_opens → carts → orders → buyouts) плюс деньги
// (order_sum / buyout_sum) в разрезе продуктов.
//
// Данные только настоящие — getProductRollups / getProductDaily:
//   null    → эндпоинта ещё нет  → баннер «витрина продаж не подключена»;
//   []      → эндпоинт есть, за период пусто → обычное пустое состояние;
//   ошибка  → ErrorState / плашка «Не удалось загрузить» + «Повторить»,
//             никогда не выдаём её за «нет данных».
// Демо-цифры и мок WB_SALES с этого экрана убраны полностью.

import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { fmt, fmtFull, plural } from '@/lib/format'
import { useApi } from '@/lib/useApi'
import { getProductDaily, getProductRollups } from '@/api/products'
import type { ProductDailyRow, ProductRollup } from '@/api/products'
import { useToast } from '@/lib/toast'
import { exportCsv } from '@/lib/exportCsv'
import { Shell, Topstrip } from '@/components/Shell'
import { AreaChart, Ic, Stat } from '@/components/ui'
import { DateRangePill, FilterDrop, makeRange } from '@/components/Filters'
import type { DateRange, Opt } from '@/components/Filters'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'

/** Пустой бренд — это индикатор, а не ошибка: артикул есть, карточки нет. */
const NO_BRAND = 'Бренд не определён'

type Totals = Pick<ProductRollup, 'cardOpens' | 'carts' | 'orders' | 'buyouts' | 'orderSum' | 'buyoutSum'>
type SortKey = 'orderSum' | 'buyoutSum' | 'orders' | 'buyouts' | 'cardOpens'
type MetricKey = 'orders' | 'buyouts' | 'videos' | 'mentions'

const SORTS: Array<[SortKey, string]> = [
  ['orderSum', 'Выручка'],
  ['buyoutSum', 'Выкуплено ₽'],
  ['orders', 'Заказы'],
  ['buyouts', 'Выкупы'],
  ['cardOpens', 'Открытия'],
]

const METRICS: Array<[MetricKey, string, string]> = [
  ['orders', 'Заказы', 'var(--accent-2)'],
  ['buyouts', 'Выкупы', 'var(--good)'],
  ['videos', 'Ролики', 'var(--ink-2)'],
  ['mentions', 'Упоминания', 'var(--ink-3)'],
]

/** id открытых выпадашек строки фильтров (у FilterDrop id = label). */
const FILTERROW_IDS = ['daterange', 'Бренд']

const brandOf = (r: ProductRollup): string => r.brand.trim() || NO_BRAND

/** Конверсия шага. Нулевой знаменатель → «—», никогда NaN%/Infinity. */
function conv(num: number, den: number): string {
  if (!den) return '—'
  const p = (num / den) * 100
  return (p >= 10 ? p.toFixed(1) : p.toFixed(2)).replace('.', ',') + '%'
}

/** Компактные рубли: 1,2M ₽ · 340K ₽ · 990 ₽. */
function rub(n: number): string {
  return fmt(Math.round(n)) + ' ₽'
}

/** Точные рубли для title/выгрузки: 1 240 500 ₽. */
function rubFull(n: number): string {
  return fmtFull(n) + ' ₽'
}

/** Средний чек. Нулевой знаменатель → «—». */
function avgRub(sum: number, n: number): string {
  return n ? rub(sum / n) : '—'
}

/** tfoot не наследует padding/выравнивание от `.dtable tbody td` — задаём руками. */
const FOOT_TD: CSSProperties = {
  padding: '13px 16px',
  borderTop: '1px solid var(--line-2)',
  textAlign: 'right',
  whiteSpace: 'nowrap',
}

/** «2026-07-01» → «1 июл». Кривую дату не выдумываем — показываем как есть. */
function dayLabel(iso: string): string {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace(/\./g, '')
}

// ── баннер «эндпоинта ещё нет» ──────────────────────────────────────────────
function NotConnected({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="glass" style={{ padding: 28, display: 'flex', gap: 18, alignItems: 'flex-start' }}>
      <span
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          display: 'grid',
          placeItems: 'center',
          background: 'var(--fill-2)',
          color: 'var(--warn)',
          flex: '0 0 auto',
        }}
      >
        <Ic n="alert" size={20} />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 600 }}>Витрина продаж не подключена</div>
        <div className="muted" style={{ fontSize: 13, marginTop: 7, maxWidth: '72ch', lineHeight: 1.6 }}>
          Продажи Wildberries в кабинет пока не приезжают, поэтому чисел здесь нет — и выдумывать их экран не
          будет. Витрина контента уже работает: ролики, упоминания и покрытие продуктов считаются на экране{' '}
          <span className="num">Контент × Продукты</span>. Для воронки не хватает одного — ключа поставщика
          Wildberries в интеграциях: без него никто не отдаёт открытия карточки, корзины, заказы и выкупы.
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 15, flexWrap: 'wrap' }}>
          {['WB Supplier API key', 'sales_connected: false'].map((c) => (
            <span key={c} className="chip" style={{ height: 25, fontSize: 11 }}>
              <span className="dot" style={{ background: 'var(--warn)' }} />
              <span className="num">{c}</span>
            </span>
          ))}
        </div>
        <button className="btn sm ghost" style={{ marginTop: 17 }} onClick={onRetry}>
          <Ic n="refresh" size={12} />
          Проверить снова
        </button>
      </div>
    </div>
  )
}

export function AppSales() {
  const toast = useToast()
  const [range, setRange] = useState<DateRange>(() => makeRange(30))
  const [open, setOpen] = useState<string | null>(null)
  const [brand, setBrand] = useState('all')
  const [sort, setSort] = useState<SortKey>('orderSum')
  const [pick, setPick] = useState('')
  const [metric, setMetric] = useState<MetricKey>('orders')
  /** id строки под клавиатурным фокусом — рисуем видимое кольцо (у <tr> нет своего). */
  const [focusRow, setFocusRow] = useState<string | null>(null)

  // Свод по продуктам за период. null = эндпоинта ещё нет.
  const { data, loading, error, reload } = useApi(
    () => getProductRollups({ from: range.from, to: range.to }),
    [range.from, range.to],
  )
  // Продажи WB — отдельный источник: контентная витрина может быть подключена,
  // а продаж не быть вовсе. Нули в такой ситуации показывать нельзя.
  const notConnected = data == null || !data.salesConnected
  const list = useMemo(() => data?.rows ?? [], [data])

  const brandOpts: Opt[] = useMemo(() => {
    const uniq = Array.from(new Set(list.map(brandOf))).sort((a, b) => a.localeCompare(b, 'ru'))
    return [['all', 'Все бренды'] as Opt, ...uniq.map((b): Opt => [b, b])]
  }, [list])

  // Ключ агрегации — пара (бренд, продукт); строки витрины уже приходят в этом
  // разрезе, поэтому здесь только фильтр по бренду и сортировка.
  const rows = useMemo(
    () => list.filter((r) => brand === 'all' || brandOf(r) === brand).sort((a, b) => b[sort] - a[sort]),
    [list, brand, sort],
  )

  const t = rows.reduce<Totals>(
    (s, r) => ({
      cardOpens: s.cardOpens + r.cardOpens,
      carts: s.carts + r.carts,
      orders: s.orders + r.orders,
      buyouts: s.buyouts + r.buyouts,
      orderSum: s.orderSum + r.orderSum,
      buyoutSum: s.buyoutSum + r.buyoutSum,
    }),
    { cardOpens: 0, carts: 0, orders: 0, buyouts: 0, orderSum: 0, buyoutSum: 0 },
  )

  // Дневная динамика — только по одному продукту (гранулярность витрины).
  const selId = rows.some((r) => r.productId === pick) ? pick : rows[0]?.productId ?? ''
  const sel = rows.find((r) => r.productId === selId)
  const {
    data: dailyRaw,
    loading: dailyLoading,
    error: dailyError,
    reload: dailyReload,
  } = useApi(
    () =>
      selId
        ? getProductDaily(selId, { from: range.from, to: range.to })
        : Promise.resolve<ProductDailyRow[] | null>([]),
    [selId, range.from, range.to],
  )
  // Реальная ошибка ≠ «нет данных» и ≠ «не подключено». useApi при ошибке
  // сохраняет прошлый data, поэтому гасим его явно — иначе покажем чужие цифры.
  const daily = dailyError ? [] : dailyRaw ?? []
  const dailyOff = !dailyError && dailyRaw === null
  /** Итог за период показываем только когда данные реально приехали. */
  const dailyReady = !dailyLoading && !dailyError && !dailyOff

  const funnel: Array<[label: string, value: number, icon: string, field: string]> = [
    ['Открытия карточки', t.cardOpens, 'eye', 'card_opens'],
    ['Корзины', t.carts, 'inbox', 'carts'],
    ['Заказы', t.orders, 'box', 'orders'],
    ['Выкупы', t.buyouts, 'check', 'buyouts'],
  ]
  const fmax = Math.max(...funnel.map(([, v]) => v), 1)
  const totalRate = conv(t.buyouts, t.orders)

  const kpis: Array<[string, string, string, string]> = [
    ['Выручка · заказы', rub(t.orderSum), rubFull(t.orderSum), 'order_sum'],
    ['Выкуплено ₽', rub(t.buyoutSum), rubFull(t.buyoutSum), 'buyout_sum'],
    ['Средний чек заказа', avgRub(t.orderSum, t.orders), 'Сумма заказов / число заказов', 'order_sum / orders'],
    ['Средний чек выкупа', avgRub(t.buyoutSum, t.buyouts), 'Сумма выкупов / число выкупов', 'buyout_sum / buyouts'],
    ['% выкупа · шт', totalRate, 'Выкупы / заказы, штуки', 'buyouts / orders'],
    ['% выкупа · ₽', conv(t.buyoutSum, t.orderSum), 'Выкуплено ₽ / выручка ₽', 'buyout_sum / order_sum'],
  ]

  // Список для выбора продукта: топ-50 по текущей сортировке + сам выбранный,
  // если он ушёл ниже (иначе пилл покажет пустое значение).
  const productOpts: Opt[] = (() => {
    const top = rows.slice(0, 50)
    if (sel && !top.includes(sel)) top.unshift(sel)
    return top.map((r): Opt => [r.productId, r.name || 'без названия'])
  })()

  const dailyMetric = METRICS.find(([k]) => k === metric) ?? METRICS[0]
  const dailySeries = daily.map((d) => d[metric])
  const dailyTotal = dailySeries.reduce((s, v) => s + v, 0)
  const chartLabels =
    daily.length > 1
      ? [0, Math.floor((daily.length - 1) / 3), Math.floor(((daily.length - 1) * 2) / 3), daily.length - 1]
          .filter((v, i, a) => a.indexOf(v) === i)
          .map((i) => dayLabel(daily[i].date))
      : []

  const exportRows = rows.map((r) => ({
    brand: brandOf(r),
    name: r.name || '—',
    cardOpens: r.cardOpens,
    carts: r.carts,
    orders: r.orders,
    buyouts: r.buyouts,
    orderSum: r.orderSum,
    buyoutSum: r.buyoutSum,
    buyoutRate: conv(r.buyouts, r.orders),
  }))

  return (
    <Shell active="sales">
      <Topstrip
        search="Поиск по продуктам, брендам, артикулам…"
        actions={
          rows.length > 0 ? (
            <button
              className="btn sm ghost"
              onClick={() => {
                exportCsv(
                  `wb-sales-${range.from}_${range.to}`,
                  [
                    { key: 'brand', label: 'Бренд' },
                    { key: 'name', label: 'Продукт' },
                    { key: 'cardOpens', label: 'Открытия карточки' },
                    { key: 'carts', label: 'Корзины' },
                    { key: 'orders', label: 'Заказы' },
                    { key: 'buyouts', label: 'Выкупы' },
                    { key: 'orderSum', label: 'Выручка, ₽' },
                    { key: 'buyoutSum', label: 'Выкуплено, ₽' },
                    { key: 'buyoutRate', label: '% выкупа' },
                  ],
                  exportRows,
                )
                toast.success('Выгрузка готова — wb-sales.csv')
              }}
            >
              <Ic n="download" size={12} />
              Выгрузка
            </button>
          ) : undefined
        }
      />

      <div className="screen-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}>
        <div>
          <div className="upper" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            Wildberries
            {notConnected && (
              <span className="chip" title="Эндпоинт витрины продаж ещё не отвечает" style={{ height: 22, fontSize: 10.5 }}>
                <span className="dot" style={{ background: 'var(--warn)' }} />
                не подключено
              </span>
            )}
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Продажи <span className="it muted">WB</span>
          </h1>
          <div className="muted" style={{ fontSize: 13, marginTop: 7, maxWidth: '64ch', lineHeight: 1.5 }}>
            Открытия карточки → корзины → заказы → выкупы по витрине <span className="num">product_sales_daily</span>.
            Разрез — пара (бренд, продукт): одинаковые названия у разных брендов не складываются.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn sm ghost" onClick={reload}>
            <Ic n="refresh" size={12} />
            Обновить
          </button>
        </div>
      </div>

      <div className="filterrow">
        {/* Ловушка клика «мимо» — только для пиллов самой строки фильтров: карточка
            графика лежит в .glass (backdrop-filter = своя stacking-context), и общий
            fixed-оверлей перекрыл бы её выпадашку. */}
        {open != null && FILTERROW_IDS.includes(open) && (
          <div onClick={() => setOpen(null)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', position: 'relative', zIndex: 30, width: '100%' }}>
          <DateRangePill value={range} onChange={setRange} open={open} setOpen={setOpen} />
          {brandOpts.length > 1 && (
            <FilterDrop label="Бренд" value={brand} options={brandOpts} onChange={setBrand} open={open} setOpen={setOpen} icon="layers" />
          )}
          <div className="spacer" />
          <span className="muted" style={{ fontSize: 11.5 }}>
            {dayLabel(range.from)} — {dayLabel(range.to)} · {range.days} {plural(range.days, 'день', 'дня', 'дней')}
          </span>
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
      ) : notConnected ? (
        <NotConnected onRetry={reload} />
      ) : list.length === 0 ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <EmptyState
            icon="box"
            title="Данных о продажах пока нет"
            desc="За выбранный период витрина не вернула ни одной строки: продаж не было либо выгрузка Wildberries ещё не доехала."
            action={
              <button className="btn primary" style={{ marginTop: 6 }} onClick={() => setRange(makeRange(90, '90 дней'))}>
                <Ic n="calendar" size={13} />
                Посмотреть за 90 дней
              </button>
            }
          />
        </div>
      ) : rows.length === 0 ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <EmptyState
            icon="filter"
            title="По этому бренду продаж нет"
            desc={`За период «${range.label}» у бренда «${brand}» нет ни заказов, ни выкупов.`}
            action={
              <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={() => setBrand('all')}>
                <Ic n="cross" size={12} />
                Сбросить бренд
              </button>
            }
          />
        </div>
      ) : (
        <>
          {/* Деньги: суммы и средние чеки — всё считается из order_sum / buyout_sum */}
          <div className="kpi" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
            {kpis.map(([l, v, tip, formula], i) => (
              <div className="kpi-cell" key={l} style={i === 0 ? { background: 'var(--accent-soft)' } : undefined}>
                <div className="ktop">
                  <span className="l">{l}</span>
                </div>
                {/* tip — точная сумма (rubFull), а не только название поля формулы */}
                <Stat className="v" value={v} title={tip} style={{ fontSize: 26 }} />
                <div className="kbot">
                  <span className="d" title={tip}>
                    {formula}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Воронка WB */}
          <div className="glass" style={{ padding: 28 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>Воронка Wildberries</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Конверсия каждого шага · {rows.length} {plural(rows.length, 'продукт', 'продукта', 'продуктов')} ·{' '}
                  {range.label}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="muted" style={{ fontSize: 11 }}>
                  Открытие → выкуп
                </div>
                <Stat value={conv(t.buyouts, t.cardOpens)} style={{ fontSize: 18, fontWeight: 600 }} />
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {funnel.map(([label, val, ic, field], i) => {
                const prev = i > 0 ? funnel[i - 1][1] : 0
                const step = i > 0 ? conv(val, prev) : null
                return (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{ width: 186, display: 'flex', alignItems: 'center', gap: 9, flex: '0 0 auto' }}>
                      <span
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 8,
                          display: 'grid',
                          placeItems: 'center',
                          background: 'var(--fill-2)',
                          color: 'var(--ink-3)',
                          flex: '0 0 auto',
                        }}
                      >
                        <Ic n={ic} size={13} />
                      </span>
                      <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }} title={field}>
                        {label}
                      </span>
                    </div>
                    <div style={{ flex: 1, height: 34, borderRadius: 9, background: 'var(--fill-1)', overflow: 'hidden', position: 'relative' }}>
                      <div
                        style={{
                          width: Math.max(val > 0 ? 6 : 0, (val / fmax) * 100) + '%',
                          height: '100%',
                          borderRadius: 9,
                          background: i === 3 ? 'var(--accent)' : 'linear-gradient(90deg, var(--accent-2), var(--accent))',
                          opacity: 0.5 + i * 0.17,
                          transition: 'width .4s',
                        }}
                      />
                    </div>
                    <Stat value={fmtFull(val)} style={{ fontSize: 14, fontWeight: 600, width: 108, textAlign: 'right' }} />
                    <span style={{ width: 74, textAlign: 'right', flex: '0 0 auto' }}>
                      {step && (
                        <span
                          className={'chip' + (step === '—' ? ' muted' : ' accent')}
                          style={{ height: 20, fontSize: 10.5 }}
                          title={`Конверсия из шага «${funnel[i - 1][0]}»`}
                        >
                          {step}
                        </span>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Дневная динамика по выбранному продукту */}
          <div className="glass" style={{ padding: 28 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 600 }}>Дневная динамика</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  {sel ? (
                    <>
                      {brandOf(sel) === NO_BRAND ? 'без бренда' : brandOf(sel)} · {sel.name || 'без названия'}
                      {dailyReady && (
                        <>
                          {' · за период '}
                          <span className="num">{fmtFull(dailyTotal)}</span> {dailyMetric[1].toLowerCase()}
                        </>
                      )}
                    </>
                  ) : (
                    'Выберите продукт'
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
                <FilterDrop
                  label="Продукт"
                  value={selId}
                  options={productOpts}
                  onChange={setPick}
                  open={open}
                  setOpen={setOpen}
                  icon="box"
                  alignRight
                />
                <div className="tabs">
                  {METRICS.map(([k, l]) => (
                    <button key={k} className={metric === k ? 'on' : ''} onClick={() => setMetric(k)}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {dailyLoading ? (
              <div className="sk" style={{ height: 220, borderRadius: 12 }} />
            ) : dailyError ? (
              /* Компактная плашка вместо пустого графика: запрос упал, данных нет вообще. */
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 13,
                  padding: '17px 18px',
                  borderRadius: 12,
                  border: '1px solid var(--line-2)',
                  background: 'var(--fill-1)',
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    display: 'grid',
                    placeItems: 'center',
                    background: 'var(--fill-2)',
                    color: 'var(--bad)',
                    flex: '0 0 auto',
                  }}
                >
                  <Ic n="alert" size={15} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>Не удалось загрузить динамику</div>
                  {dailyError.message && (
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 3, overflowWrap: 'anywhere' }}>
                      {dailyError.message}
                    </div>
                  )}
                </div>
                <button className="btn sm ghost" onClick={dailyReload}>
                  <Ic n="refresh" size={12} />
                  Повторить
                </button>
              </div>
            ) : dailyOff ? (
              <div className="muted" style={{ fontSize: 13, padding: '30px 0', textAlign: 'center', lineHeight: 1.6 }}>
                Дневная динамика не подключена — нужен роут <span className="num">GET /analytics/products/daily</span>.
              </div>
            ) : daily.length === 0 ? (
              <div className="muted" style={{ fontSize: 13, padding: '30px 0', textAlign: 'center' }}>
                Нет данных за период.
              </div>
            ) : daily.length < 2 ? (
              <div className="muted" style={{ fontSize: 13, padding: '30px 0', textAlign: 'center' }}>
                За период меньше двух дней с данными — график построить не из чего.
              </div>
            ) : (
              <>
                <AreaChart
                  data={dailySeries}
                  h={220}
                  color={dailyMetric[2]}
                  labels={chartLabels}
                  yFmt={(v) => fmtFull(v)}
                  xLabel={(i) => dayLabel(daily[i].date)}
                  peak={dailyTotal > 0}
                />
                <div className="muted" style={{ fontSize: 11.5, marginTop: 14 }}>
                  Витрина отдаёт по дням только штуки — суммы в ₽ доступны в своде за период выше. «Ролики» — уникальные
                  ролики, «упоминания» — пары ролик × продукт.
                </div>
              </>
            )}
          </div>

          {/* Свод по продуктам */}
          <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '22px 28px 18px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 500 }}>
                  Продукты · {rows.length}
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Клик или Enter по строке — дневная динамика по продукту
                </div>
              </div>
              <div className="tabs">
                {SORTS.map(([k, l]) => (
                  <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="dtwrap">
              <table className="dtable" style={{ minWidth: 1060 }}>
                <thead>
                  <tr>
                    <th style={{ minWidth: 150 }}>Бренд</th>
                    <th style={{ minWidth: 220 }}>Продукт</th>
                    <th className="r" title="card_opens">Открытия</th>
                    <th className="r" title="carts">Корзины</th>
                    <th className="r" title="orders">Заказы</th>
                    <th className="r" title="buyouts">Выкупы</th>
                    <th className="r" title="order_sum">Выручка</th>
                    <th className="r" title="buyout_sum">Выкуплено ₽</th>
                    <th className="r" title="buyouts / orders">% выкупа</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const b = brandOf(r)
                    const rate = conv(r.buyouts, r.orders)
                    const label = r.name || 'без названия'
                    const focused = focusRow === r.productId
                    return (
                      <tr
                        key={r.productId}
                        data-href
                        tabIndex={0}
                        role="button"
                        aria-label={
                          `Показать дневную динамику по продукту «${label}»` + (b === NO_BRAND ? '' : `, бренд ${b}`)
                        }
                        aria-pressed={r.productId === selId}
                        onClick={() => setPick(r.productId)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setPick(r.productId)
                          }
                        }}
                        onFocus={() => setFocusRow(r.productId)}
                        onBlur={() => setFocusRow((id) => (id === r.productId ? null : id))}
                        style={{
                          cursor: 'pointer',
                          background: r.productId === selId ? 'var(--fill-1)' : undefined,
                          outline: focused ? '2px solid var(--accent)' : undefined,
                          outlineOffset: focused ? -2 : undefined,
                        }}
                        title="Показать дневную динамику по этому продукту"
                      >
                        <td>
                          {b === NO_BRAND ? (
                            <span className="chip muted" style={{ height: 22, fontSize: 10.5 }}>
                              бренд не определён
                            </span>
                          ) : (
                            <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>{b}</span>
                          )}
                        </td>
                        <td>
                          <span style={{ fontSize: 13, fontWeight: 500 }}>{r.name || 'без названия'}</span>
                        </td>
                        <td className="r num">{fmtFull(r.cardOpens)}</td>
                        <td className="r num">{fmtFull(r.carts)}</td>
                        <td className="r num">{fmtFull(r.orders)}</td>
                        <td className="r num" style={{ fontWeight: 600 }}>
                          {fmtFull(r.buyouts)}
                        </td>
                        <td className="r num" style={{ fontWeight: 600 }} title={rubFull(r.orderSum)}>
                          {rub(r.orderSum)}
                        </td>
                        <td className="r num" title={rubFull(r.buyoutSum)}>
                          {rub(r.buyoutSum)}
                        </td>
                        <td className="r">
                          <span className={'chip' + (rate === '—' ? ' muted' : ' accent')} style={{ height: 20, fontSize: 10.5 }}>
                            {rate}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2} style={{ ...FOOT_TD, textAlign: 'left', fontSize: 12, color: 'var(--ink-3)' }}>
                      Итого · {rows.length} {plural(rows.length, 'продукт', 'продукта', 'продуктов')}
                    </td>
                    <td className="num" style={FOOT_TD}>{fmtFull(t.cardOpens)}</td>
                    <td className="num" style={FOOT_TD}>{fmtFull(t.carts)}</td>
                    <td className="num" style={FOOT_TD}>{fmtFull(t.orders)}</td>
                    <td className="num" style={{ ...FOOT_TD, fontWeight: 600 }}>{fmtFull(t.buyouts)}</td>
                    <td className="num" style={{ ...FOOT_TD, fontWeight: 600 }} title={rubFull(t.orderSum)}>
                      {rub(t.orderSum)}
                    </td>
                    <td className="num" style={FOOT_TD} title={rubFull(t.buyoutSum)}>
                      {rub(t.buyoutSum)}
                    </td>
                    <td style={FOOT_TD}>
                      <span className={'chip' + (totalRate === '—' ? ' muted' : ' accent')} style={{ height: 20, fontSize: 10.5 }}>
                        {totalRate}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </Shell>
  )
}
