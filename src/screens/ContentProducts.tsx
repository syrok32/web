// ContentProducts.tsx — витрина «Контент × Продукты» (/app/analytics/products).
// Отвечает на главный вопрос заказчика: сколько роликов снято на продукт и что
// это дало в продажах. Данные — /analytics/products + /analytics/content-coverage
// через src/api/products.ts.
//
// Правила подсчёта (из спеки, соблюдаем дословно):
//   «Ролики»     — уникальные ролики: ролик с тремя продуктами считается один раз;
//   «Упоминания» — пары ролик × продукт: тот же ролик даёт +1 каждому продукту;
//   ключ строки  — пара (бренд, продукт): одинаковые названия у разных брендов
//                  НЕ складываются;
//   деление на 0 — всегда «—», никаких NaN%/Infinity.
//
// null от геттера = эндпоинта ещё нет на бэкенде → баннер «витрина не подключена»
// (честно, вместо нулей). [] = обычное пустое состояние.

import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shell, Topstrip } from '@/components/Shell'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { Ic, Stat } from '@/components/ui'
import { DateRangePill, FilterDrop, makeRange } from '@/components/Filters'
import type { DateRange, Opt } from '@/components/Filters'
import { getContentCoverage, getProductRollups } from '@/api/products'
import type { ContentCoverage, ProductRollup } from '@/api/products'
import { useApi } from '@/lib/useApi'
import { useToast } from '@/lib/toast'
import { exportCsv } from '@/lib/exportCsv'
import { fmt, fmtFull, plural } from '@/lib/format'

// ── формат ───────────────────────────────────────────────────────────────────
const NO_BRAND = 'бренд не определён'
/** Служебное значение фильтра для строк с пустым брендом. */
const NO_BRAND_KEY = '__nobrand'

const dec = (n: number, d = 2) => n.toFixed(d).replace('.', ',')
/** Отношение с честным «—» при нулевом знаменателе (никогда не NaN/Infinity). */
const ratio = (a: number, b: number): string => (b > 0 ? dec(a / b) : '—')
/** Конверсия между стадиями воронки: b=0 → «—», никогда не NaN%/Infinity%. */
const pct = (a: number, b: number): string => (b > 0 ? dec((a / b) * 100, 2) + '%' : '—')
const rub = (n: number): string =>
  n >= 1e6 ? dec(n / 1e6, 1) + 'M ₽' : n >= 1e4 ? fmt(n) + ' ₽' : fmtFull(n) + ' ₽'
const brandOf = (r: ProductRollup) => r.brand.trim()
const brandKey = (r: ProductRollup) => brandOf(r) || NO_BRAND_KEY

// ── колонки главной таблицы ──────────────────────────────────────────────────
type SortKey =
  | 'brand' | 'name' | 'videos' | 'mentions' | 'views' | 'cardOpens'
  | 'carts' | 'orders' | 'buyouts' | 'perVideo' | 'orderSum'

interface Col {
  key: SortKey
  label: string
  /** числовая колонка → выравнивание вправо и сортировка по убыванию по первому клику */
  num: boolean
  hint?: string
  width?: number
}

const COLS: Col[] = [
  { key: 'brand', label: 'Бренд', num: false, width: 132 },
  { key: 'name', label: 'Продукт', num: false, width: 240 },
  {
    key: 'videos',
    label: 'Ролики',
    num: true,
    hint: 'Уникальные ролики. Ролик, в котором показано несколько продуктов, считается здесь один раз — поэтому колонка не суммируется по строкам.',
  },
  {
    key: 'mentions',
    label: 'Упоминания',
    num: true,
    hint: 'Пары «ролик × продукт». Ролик с тремя продуктами даёт +1 каждому из них, поэтому упоминаний всегда больше или столько же, сколько роликов.',
  },
  { key: 'views', label: 'Просмотры', num: true },
  { key: 'cardOpens', label: 'Переходы', num: true, hint: 'Открытий карточки WB (первая стадия воронки продаж).' },
  { key: 'carts', label: 'Корзины', num: true },
  { key: 'orders', label: 'Заказы', num: true },
  { key: 'buyouts', label: 'Выкупы', num: true },
  {
    key: 'perVideo',
    label: 'Заказов на ролик',
    num: true,
    hint: 'Заказы ÷ уникальные ролики. Если роликов нет — «—», а не ноль.',
  },
  { key: 'orderSum', label: 'Выручка ₽', num: true },
]

// Ячейки строки «Итого»: правила .dtable заданы для tbody, у tfoot их нет.
const TF: CSSProperties = { padding: '13px 16px', borderTop: '1px solid var(--line-2)' }
const TFR: CSSProperties = { ...TF, textAlign: 'right', whiteSpace: 'nowrap' }

/** Значение строки для сортировки по колонке. */
function sortVal(r: ProductRollup, k: SortKey): number | string {
  switch (k) {
    case 'brand':
      // строки без бренда всегда в конце по возрастанию
      return brandOf(r).toLowerCase() || 'яяяяя'
    case 'name':
      return r.name.toLowerCase()
    case 'perVideo':
      return r.videos > 0 ? r.orders / r.videos : -1
    default:
      return r[k]
  }
}

// ── заголовок-кнопка сортировки ──────────────────────────────────────────────
function Th({
  col,
  sort,
  dir,
  onSort,
}: {
  col: Col
  sort: SortKey
  dir: 'asc' | 'desc'
  onSort: (k: SortKey) => void
}) {
  const active = sort === col.key
  return (
    <th
      className={col.num ? 'r' : undefined}
      style={col.width ? { minWidth: col.width } : undefined}
      aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSort(col.key)}
        title={col.hint ? col.hint : `Сортировать по «${col.label}»`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: col.num ? 'flex-end' : 'flex-start',
          gap: 5,
          width: '100%',
          background: 'none',
          border: 'none',
          padding: 0,
          font: 'inherit',
          letterSpacing: 'inherit',
          textTransform: 'inherit',
          color: active ? 'var(--ink-2)' : 'inherit',
          cursor: 'pointer',
        }}
      >
        <span
          style={
            col.hint
              ? { borderBottom: '1px dotted var(--line-3)', paddingBottom: 1 }
              : undefined
          }
        >
          {col.label}
        </span>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            opacity: active ? 1 : 0.22,
            transform: active && dir === 'asc' ? 'rotate(180deg)' : undefined,
            transition: 'transform .12s, opacity .12s',
          }}
        >
          <Ic n="chevDn" size={9} />
        </span>
      </button>
    </th>
  )
}

// ── блок покрытия ────────────────────────────────────────────────────────────
function CoverageBlock({ c, onOpenProducts }: { c: ContentCoverage; onOpenProducts: () => void }) {
  const total = Math.max(0, c.totalVideos)
  const linked = Math.min(Math.max(0, c.withArticles), total)
  const orphan = Math.max(0, total - linked)
  const pct = total > 0 ? (linked / total) * 100 : null
  const cells: Array<[string, string, string | null, string | undefined]> = [
    ['Всего роликов', fmtFull(total), null, 'Все распознанные ролики за период — с артикулами и без.'],
    [
      'С артикулами продуктов',
      fmtFull(linked),
      // Не «из них»: подменные считаются по всему контенту, независимо от
      // справочника, поэтому их бывает больше, чем привязанных роликов.
      c.withSubstitution > 0 ? `с подменным (ww…) всего: ${fmtFull(c.withSubstitution)}` : null,
      'Ролики, чьи артикулы заведены в справочнике продуктов. Только они попадают в таблицу ниже.',
    ],
    [
      'Без привязки',
      fmtFull(orphan),
      orphan > 0 ? 'не попадают в разрезы по продуктам' : 'все ролики привязаны',
      'Артикул из ролика не найден в справочнике продуктов — такой ролик не учитывается ни в одной строке таблицы.',
    ],
  ]

  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '22px 24px 16px' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 24, height: 24, borderRadius: 8, display: 'grid', placeItems: 'center', background: 'var(--fill-2)', color: 'var(--ink-3)' }}>
              <Ic n="link" size={12} />
            </span>
            Покрытие контента
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6, maxWidth: '62ch' }}>
            Ролики без привязки к артикулам не попадают в разрезы по продуктам ниже — их метрики
            нигде не учитываются, пока артикул не заведён в справочнике.
          </div>
        </div>
        {orphan > 0 && (
          <button className="btn sm ghost" onClick={onOpenProducts} style={{ flex: '0 0 auto' }}>
            <Ic n="box" size={12} />
            Справочник продуктов
          </button>
        )}
      </div>

      <div className="mgrid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', borderRadius: 0 }}>
        {cells.map(([l, v, d, hint], i) => (
          <div className="mcell" key={l} title={hint}>
            <div className="l">{l}</div>
            <Stat className="v" value={v} style={{ fontSize: 30 }} />
            {d && (
              <div className="d" style={i === 2 && orphan > 0 ? { color: 'var(--warn)' } : undefined}>
                {d}
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{ padding: '18px 24px 22px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 9 }}>
          <span style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>Покрытие роликов артикулами</span>
          <Stat
            value={pct == null ? '—' : dec(pct, 1) + '%'}
            style={{ fontSize: 15, fontWeight: 600, color: pct == null ? 'var(--ink-4)' : pct >= 80 ? 'var(--good)' : pct >= 50 ? 'var(--accent-2)' : 'var(--warn)' }}
          />
        </div>
        <div
          style={{ height: 10, borderRadius: 999, background: 'var(--fill-1)', overflow: 'hidden' }}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct == null ? undefined : Math.round(pct)}
          aria-label="Доля роликов с артикулами продуктов"
        >
          <div
            style={{
              width: (pct ?? 0) + '%',
              height: '100%',
              borderRadius: 999,
              background: 'linear-gradient(90deg, var(--accent-2), var(--accent))',
              transition: 'width .4s',
            }}
          />
        </div>
        <div className="muted" style={{ fontSize: 11.5, marginTop: 9 }}>
          {total === 0
            ? 'За период нет распознанных роликов.'
            : orphan > 0
              ? `${fmtFull(orphan)} ${plural(orphan, 'ролик', 'ролика', 'роликов')} без артикула — чтобы они попали в таблицу, заведите их артикулы в справочнике продуктов.`
              : 'Все ролики периода привязаны к продуктам.'}
        </div>
      </div>
    </div>
  )
}

// ── воронка WB: переходы → корзина → заказ → выкуп ──────────────────────────
// Тот же смысл, что у карточек «Конверсия в корзину / Конверсия корзина-заказ
// / % выкупа» в референсном дашборде: не просто сырые числа, а сразу видно,
// на какой стадии воронка теряет больше всего.
function WbFunnelBlock({ t }: { t: { cardOpens: number; carts: number; orders: number; buyouts: number } }) {
  const cells: Array<[string, string, string]> = [
    ['Переходов', fmtFull(t.cardOpens), 'Открытий карточки WB за период'],
    ['В корзину', fmtFull(t.carts), `${pct(t.carts, t.cardOpens)} от переходов`],
    ['Заказов', fmtFull(t.orders), `${pct(t.orders, t.carts)} от корзин`],
    ['Выкуплено', fmtFull(t.buyouts), `${pct(t.buyouts, t.orders)} от заказов`],
  ]
  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ padding: '22px 24px 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 24, height: 24, borderRadius: 8, display: 'grid', placeItems: 'center', background: 'var(--fill-2)', color: 'var(--ink-3)' }}>
          <Ic n="layers" size={12} />
        </span>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Воронка Wildberries</div>
      </div>
      <div className="mgrid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', borderRadius: 0 }}>
        {cells.map(([l, v, d]) => (
          <div className="mcell" key={l}>
            <div className="l">{l}</div>
            <Stat className="v" value={v} style={{ fontSize: 26 }} />
            <div className="d muted">{d}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── инсайты: только на реальных данных ───────────────────────────────────────
interface Insight {
  id: string
  productId: string
  text: string
  note: string
  tone: string
}

const median = (nums: number[]): number => {
  if (nums.length === 0) return 0
  const s = [...nums].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** «{Продукт}: {N} роликов → {M} заказов» — бренд подставляем, если брендов больше одного. */
function line(r: ProductRollup, multiBrand: boolean): string {
  const head = multiBrand && brandOf(r) ? `${brandOf(r)} · ${r.name}` : r.name
  return (
    `${head}: ${fmtFull(r.videos)} ${plural(r.videos, 'ролик', 'ролика', 'роликов')}` +
    ` → ${fmtFull(r.orders)} ${plural(r.orders, 'заказ', 'заказа', 'заказов')}`
  )
}

function buildInsights(rows: ProductRollup[], multiBrand: boolean): Insight[] {
  const filmed = rows.filter((r) => r.videos > 0)
  const totalOrders = rows.reduce((s, r) => s + r.orders, 0)
  // Без съёмок и без заказов сравнивать нечего — блок не рендерим.
  if (filmed.length < 2 || totalOrders <= 0) return []

  const per = (r: ProductRollup) => r.orders / r.videos
  const medVideos = median(filmed.map((r) => r.videos))
  const heavy = filmed.filter((r) => r.videos >= medVideos)
  const light = filmed.filter((r) => r.videos < medVideos)

  const worst = [...heavy].sort((a, b) => per(a) - per(b))[0]
  const best = [...(light.length ? light : filmed)].sort((a, b) => per(b) - per(a))[0]
  const silent = rows.filter((r) => r.videos === 0 && r.orders > 0).sort((a, b) => b.orders - a.orders)[0]
  const mostFilmed = [...filmed].sort((a, b) => b.videos - a.videos)[0]

  const out: Insight[] = []
  const push = (r: ProductRollup | undefined, id: string, note: string, tone: string) => {
    if (!r || out.some((i) => i.productId === r.productId) || out.length >= 3) return
    out.push({ id, productId: r.productId, text: line(r, multiBrand), note, tone })
  }

  if (worst && best && per(worst) < per(best)) {
    push(worst, 'low', `${ratio(worst.orders, worst.videos)} заказа на ролик — контента много, отдача низкая`, 'var(--warn)')
    push(best, 'high', `${ratio(best.orders, best.videos)} заказа на ролик — снимают мало, а отдача выше`, 'var(--good)')
  }
  push(silent, 'silent', 'продаётся вообще без роликов — контент под него не снимают', 'var(--accent-2)')
  push(mostFilmed, 'most', `${ratio(mostFilmed?.orders ?? 0, mostFilmed?.videos ?? 0)} заказа на ролик — самый снимаемый продукт периода`, 'var(--ink-4)')
  return out.slice(0, 3)
}

// ── «витрина не подключена» ──────────────────────────────────────────────────
function NotConnected({ endpoints, onRetry }: { endpoints: string[]; onRetry: () => void }) {
  return (
    <EmptyState
      icon="layers"
      title="Витрина не подключена"
      desc={
        <>
          Бэкенд ещё не отдаёт {plural(endpoints.length, 'роут', 'роута', 'роутов')}{' '}
          {endpoints.map((e, i) => (
            <span key={e}>
              {i > 0 && ', '}
              <span className="num" style={{ color: 'var(--ink-2)' }}>{e}</span>
            </span>
          ))}
          . Числа появятся сразу после подключения — выдумывать их мы не будем.
        </>
      }
      action={
        <button className="btn primary" style={{ marginTop: 6 }} onClick={onRetry}>
          <Ic n="refresh" size={13} />
          Проверить снова
        </button>
      }
    />
  )
}

// ── экран ────────────────────────────────────────────────────────────────────
export function AppContentProducts() {
  const navigate = useNavigate()
  const toast = useToast()
  const [range, setRange] = useState<DateRange>(() => makeRange(30))
  const [brand, setBrand] = useState('all')
  const [open, setOpen] = useState<string | null>(null)
  const [sort, setSort] = useState<SortKey>('orders')
  const [dir, setDir] = useState<'asc' | 'desc'>('desc')

  const {
    data: rollups,
    loading,
    error,
    reload,
  } = useApi(() => getProductRollups({ from: range.from, to: range.to }), [range.from, range.to])
  const {
    data: coverage,
    loading: covLoading,
    error: covError,
    reload: covReload,
  } = useApi(() => getContentCoverage({ from: range.from, to: range.to }), [range.from, range.to])

  const all = useMemo(() => rollups?.rows ?? [], [rollups])
  // Продажи WB — отдельный источник. Пока его нет, колонки продаж показывают
  // прочерк: ноль здесь означал бы «ничего не заказали», а это неправда.
  const salesOn = rollups?.salesConnected === true
  /** Значение колонки продаж: число, когда источник есть, иначе честный прочерк. */
  const sales = (value: string | number) => (salesOn ? value : '—')

  // Бренды собираем из ответа: фильтр применяем на клиенте, чтобы список
  // вариантов не схлопывался до одного выбранного бренда.
  const brandOpts = useMemo<Opt[]>(() => {
    const seen = new Map<string, string>()
    for (const r of all) seen.set(brandKey(r), brandOf(r) || NO_BRAND)
    const list = [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], 'ru'))
    return [['all', 'Все бренды'], ...list.map(([v, l]): Opt => [v, l])]
  }, [all])

  // Если выбранный бренд исчез из данных (сменился период) — не показываем пустоту.
  const brandSel = brandOpts.some(([v]) => v === brand) ? brand : 'all'
  const multiBrand = brandOpts.length > 2

  const filtered = useMemo(
    () => (brandSel === 'all' ? all : all.filter((r) => brandKey(r) === brandSel)),
    [all, brandSel],
  )

  const rows = useMemo(() => {
    const list = [...filtered]
    list.sort((a, b) => {
      const av = sortVal(a, sort)
      const bv = sortVal(b, sort)
      let c =
        typeof av === 'string' && typeof bv === 'string'
          ? av.localeCompare(bv, 'ru')
          : Number(av) - Number(bv)
      if (c === 0) c = a.name.localeCompare(b.name, 'ru')
      return dir === 'asc' ? c : -c
    })
    return list
  }, [filtered, sort, dir])

  // Инсайты построены на заказах: без источника продаж их не из чего строить.
  const insights = useMemo(() => (salesOn ? buildInsights(filtered, multiBrand) : []), [filtered, multiBrand, salesOn])

  // Суммы: складываем только то, что складывается. «Ролики» — уникальные, их
  // сумма по строкам была бы двойным счётом, поэтому в итогах стоит «—».
  const totals = useMemo(
    () =>
      rows.reduce(
        (s, r) => ({
          mentions: s.mentions + r.mentions,
          views: s.views + r.views,
          cardOpens: s.cardOpens + r.cardOpens,
          carts: s.carts + r.carts,
          orders: s.orders + r.orders,
          buyouts: s.buyouts + r.buyouts,
          orderSum: s.orderSum + r.orderSum,
        }),
        { mentions: 0, views: 0, cardOpens: 0, carts: 0, orders: 0, buyouts: 0, orderSum: 0 },
      ),
    [rows],
  )

  const toggleSort = (k: SortKey) => {
    if (k === sort) {
      setDir((d) => (d === 'asc' ? 'desc' : 'asc'))
      return
    }
    setSort(k)
    setDir(COLS.find((c) => c.key === k)?.num ? 'desc' : 'asc')
  }

  const notConnected = !loading && !error && rollups === null
  const covNotConnected = !covLoading && !covError && coverage === null
  const bothOff = notConnected && covNotConnected
  const isEmpty = !loading && !error && rollups != null && rollups.rows.length === 0

  const onExport = () => {
    if (rows.length === 0) return
    exportCsv(
      'content-products',
      [
        { key: 'brand', label: 'Бренд' },
        { key: 'name', label: 'Продукт' },
        { key: 'videos', label: 'Ролики (уникальные)' },
        { key: 'mentions', label: 'Упоминания (ролик × продукт)' },
        { key: 'views', label: 'Просмотры' },
        { key: 'cardOpens', label: 'Переходы' },
        { key: 'carts', label: 'Корзины' },
        { key: 'orders', label: 'Заказы' },
        { key: 'buyouts', label: 'Выкупы' },
        { key: 'perVideo', label: 'Заказов на ролик' },
        { key: 'orderSum', label: 'Выручка, ₽' },
      ],
      rows.map((r) => ({
        brand: brandOf(r) || NO_BRAND,
        name: r.name,
        videos: r.videos,
        mentions: r.mentions,
        views: r.views,
        cardOpens: salesOn ? r.cardOpens : '',
        carts: salesOn ? r.carts : '',
        orders: salesOn ? r.orders : '',
        buyouts: salesOn ? r.buyouts : '',
        perVideo: salesOn ? ratio(r.orders, r.videos) : '',
        orderSum: salesOn ? r.orderSum : '',
      })),
    )
    toast.success('Выгрузка готова — content-products.csv')
  }

  return (
    <Shell active="product-analytics">
      <Topstrip
        search="Поиск по продуктам, брендам, артикулам…"
        actions={
          <>
            <button className="btn sm ghost" onClick={() => navigate('/app/products')}>
              <Ic n="box" size={12} />
              Продукты
            </button>
            <button className="btn sm ghost" onClick={onExport} disabled={rows.length === 0}>
              <Ic n="download" size={12} />
              Выгрузка
            </button>
          </>
        }
      />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}>
        <div>
          <div className="upper" style={{ marginBottom: 12 }}>
            Аналитика · {range.label}
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Контент <span className="muted">×</span> Продукты
          </h1>
          <div className="muted" style={{ fontSize: 13, marginTop: 7 }}>
            Сколько роликов снято на продукт и что это дало в продажах
          </div>
        </div>
        {!loading && !error && rollups != null && rollups.rows.length > 0 && (
          <div className="muted num" style={{ fontSize: 12 }}>
            {rows.length}
            {rows.length !== all.length ? ' из ' + all.length : ''}{' '}
            {plural(rows.length, 'продукт', 'продукта', 'продуктов')}
          </div>
        )}
      </div>

      <div className="filterrow">
        {open != null && <div onClick={() => setOpen(null)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', position: 'relative', zIndex: 30, width: '100%' }}>
          <DateRangePill value={range} onChange={setRange} open={open} setOpen={setOpen} />
          <FilterDrop
            label="Бренд"
            value={brandSel}
            options={brandOpts}
            onChange={setBrand}
            open={open}
            setOpen={setOpen}
            icon="bookmark"
          />
          <div className="spacer" />
          {brandSel !== 'all' && (
            <button className="fpill" onClick={() => setBrand('all')}>
              <span className="fp-ic">
                <Ic n="cross" size={11} />
              </span>
              <span className="fp-label">Сбросить</span>
            </button>
          )}
        </div>
      </div>

      {bothOff ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <NotConnected
            endpoints={['/analytics/products', '/analytics/content-coverage']}
            onRetry={() => {
              reload()
              covReload()
            }}
          />
        </div>
      ) : (
        <>
          {/* ── Покрытие ─────────────────────────────────────────────────── */}
          {covLoading ? (
            // Место под готовый блок покрытия резервируем заранее: иначе
            // карточка вырастает при загрузке и толкает таблицу вниз.
            <div className="glass" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14, minHeight: 328 }}>
              <div className="sk" style={{ width: 200, height: 14 }} />
              <div style={{ display: 'flex', gap: 14 }}>
                {[0, 1, 2].map((i) => (
                  <div key={i} className="sk" style={{ flex: 1, height: 74 }} />
                ))}
              </div>
              <div className="sk" style={{ height: 10, borderRadius: 999 }} />
            </div>
          ) : covError ? (
            <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
              <ErrorState
                title="Покрытие не загрузилось"
                desc="Не получилось получить долю роликов с артикулами продуктов."
                onRetry={covReload}
              />
            </div>
          ) : coverage == null ? (
            <div className="glass" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 24, height: 24, borderRadius: 8, display: 'grid', placeItems: 'center', background: 'var(--fill-2)', color: 'var(--ink-4)', flex: '0 0 auto' }}>
                <Ic n="link" size={12} />
              </span>
              <span className="muted" style={{ fontSize: 12.5 }}>
                Блок покрытия не подключён: бэкенд пока не отдаёт{' '}
                <span className="num" style={{ color: 'var(--ink-2)' }}>/analytics/content-coverage</span>. Сколько
                роликов осталось без артикулов — покажем, когда роут заработает.
              </span>
              <button className="btn sm ghost" style={{ marginLeft: 'auto', flex: '0 0 auto' }} onClick={covReload}>
                <Ic n="refresh" size={12} />
                Проверить
              </button>
            </div>
          ) : (
            <CoverageBlock c={coverage} onOpenProducts={() => navigate('/app/products')} />
          )}

          {/* ── Воронка WB ───────────────────────────────────────────────── */}
          {salesOn && rows.length > 0 && <WbFunnelBlock t={totals} />}

          {/* ── Инсайты ──────────────────────────────────────────────────── */}
          {insights.length > 0 && (
            <div className="glass" style={{ padding: '20px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 13 }}>
                <span style={{ width: 24, height: 24, borderRadius: 8, display: 'grid', placeItems: 'center', background: 'var(--accent-soft)', color: 'var(--accent-2)' }}>
                  <Ic n="sparkle" size={12} />
                </span>
                <div style={{ fontSize: 14, fontWeight: 600 }}>Что видно в цифрах</div>
                <div className="muted" style={{ fontSize: 11.5 }}>
                  Сравнение продуктов за период · {range.label}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {insights.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() => navigate('/app/products/' + i.productId)}
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: 10,
                      width: '100%',
                      textAlign: 'left',
                      background: 'none',
                      border: 'none',
                      borderRadius: 9,
                      padding: '7px 9px',
                      margin: '0 -9px',
                      cursor: 'pointer',
                      font: 'inherit',
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: 999, background: i.tone, flex: '0 0 auto', transform: 'translateY(-1px)' }} />
                    <span style={{ fontSize: 13, color: 'var(--ink)' }}>{i.text}</span>
                    <span className="muted" style={{ fontSize: 12 }}>— {i.note}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── Главная таблица ──────────────────────────────────────────── */}
          <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
            {loading ? (
              <RowsSkeleton rows={7} />
            ) : error ? (
              <ErrorState desc="Не получилось загрузить разрез по продуктам." onRetry={reload} />
            ) : notConnected ? (
              <NotConnected endpoints={['/analytics/products']} onRetry={reload} />
            ) : isEmpty ? (
              <EmptyState
                icon="box"
                title="Пока нет данных по продуктам"
                desc="Данные появятся, когда парсер разберёт ролики с артикулами, а сами артикулы будут заведены в справочнике продуктов."
                action={
                  <button className="btn primary" style={{ marginTop: 6 }} onClick={() => navigate('/app/products')}>
                    <Ic n="plus" size={14} />
                    Справочник продуктов
                  </button>
                }
              />
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '22px 24px 18px' }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>Продукты · {rows.length}</div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 5, maxWidth: '72ch' }}>
                      Строка — пара «бренд + продукт»: одинаковые названия у разных брендов не
                      складываются. Клик по строке открывает карточку продукта.
                    </div>
                  </div>
                </div>
                <div className="dtwrap">
                  <table className="dtable" style={{ minWidth: 1280 }}>
                    <thead>
                      <tr>
                        {COLS.map((c) => (
                          <Th key={c.key} col={c} sort={sort} dir={dir} onSort={toggleSort} />
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => {
                        const go = () => navigate('/app/products/' + r.productId)
                        const noBrand = brandOf(r) === ''
                        return (
                          <tr
                            key={r.productId}
                            data-href
                            tabIndex={0}
                            style={{ cursor: 'pointer' }}
                            onClick={go}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                go()
                              }
                            }}
                          >
                            <td>
                              {noBrand ? (
                                <span className="muted" style={{ fontSize: 12 }} title="У продукта нет обычной карточки — только подменный артикул">
                                  {NO_BRAND}
                                </span>
                              ) : (
                                <span className="chip" style={{ height: 22, fontSize: 11 }}>{brandOf(r)}</span>
                              )}
                            </td>
                            <td>
                              <span style={{ fontSize: 13, fontWeight: 500 }}>{r.name}</span>
                            </td>
                            <td className="r num">{fmtFull(r.videos)}</td>
                            <td className="r num muted">{fmtFull(r.mentions)}</td>
                            <td className="r num">{fmtFull(r.views)}</td>
                            <td className="r num">{sales(fmtFull(r.cardOpens))}</td>
                            <td className="r num">{sales(fmtFull(r.carts))}</td>
                            <td className="r num" style={{ fontWeight: 600 }}>{sales(fmtFull(r.orders))}</td>
                            <td className="r num">{sales(fmtFull(r.buyouts))}</td>
                            <td className="r">
                              {salesOn && r.videos > 0 ? (
                                <span className={'chip' + (r.orders / r.videos >= 1 ? ' accent' : '')} style={{ height: 22, fontSize: 11 }}>
                                  {ratio(r.orders, r.videos)}
                                </span>
                              ) : (
                                <span
                                  className="muted"
                                  title={salesOn ? 'Роликов на продукт нет — считать нечего' : 'Продажи Wildberries не подключены'}
                                >
                                  —
                                </span>
                              )}
                            </td>
                            <td className="r num" style={{ fontWeight: 600 }}>{sales(rub(r.orderSum))}</td>
                          </tr>
                        )
                      })}
                      {rows.length === 0 && (
                        <tr>
                          <td colSpan={COLS.length}>
                            <div className="muted" style={{ padding: '36px 24px', textAlign: 'center', fontSize: 13 }}>
                              Под выбранный бренд ничего нет — сбросьте фильтр
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                    {rows.length > 0 && (
                      <tfoot>
                        {/* .dtable раскрашивает только tbody, поэтому у итогов свои паддинги */}
                        <tr style={{ background: 'var(--fill-1)' }}>
                          <td style={TF}>
                            <span className="upper" style={{ fontSize: 10 }}>Итого</span>
                          </td>
                          <td style={TF}>
                            <span className="muted" style={{ fontSize: 12 }}>
                              {rows.length} {plural(rows.length, 'продукт', 'продукта', 'продуктов')}
                            </span>
                          </td>
                          <td
                            className="muted"
                            style={TFR}
                            title="Уникальные ролики не суммируются по строкам: один ролик может относиться сразу к нескольким продуктам"
                          >
                            —
                          </td>
                          <td className="num" style={TFR}>{fmtFull(totals.mentions)}</td>
                          <td className="num" style={TFR}>{fmtFull(totals.views)}</td>
                          <td className="num" style={TFR}>{sales(fmtFull(totals.cardOpens))}</td>
                          <td className="num" style={TFR}>{sales(fmtFull(totals.carts))}</td>
                          <td className="num" style={{ ...TFR, fontWeight: 600 }}>{sales(fmtFull(totals.orders))}</td>
                          <td className="num" style={TFR}>{sales(fmtFull(totals.buyouts))}</td>
                          <td
                            className="muted"
                            style={TFR}
                            title="Считается по каждому продукту отдельно — общего значения у колонки нет"
                          >
                            —
                          </td>
                          <td className="num" style={{ ...TFR, fontWeight: 600 }}>{sales(rub(totals.orderSum))}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
                <div className="muted" style={{ fontSize: 11.5, padding: '14px 24px 18px', borderTop: '1px solid var(--line)' }}>
                  «Ролики» — уникальные ролики: ролик, в котором показано несколько продуктов,
                  считается один раз. «Упоминания» — пары ролик × продукт: тот же ролик даёт +1
                  каждому продукту, поэтому упоминаний всегда не меньше, чем роликов.
                </div>
              </>
            )}
          </div>
        </>
      )}
    </Shell>
  )
}
