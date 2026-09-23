// ProductDetail.tsx — карточка продукта (/app/products/:id).
//
// Отвечает на главный вопрос витрины: «сколько про продукт сняли — и сколько
// он продал». Воронка ведёт от контента к выкупу: ролики → упоминания →
// просмотры → открытия карточки → корзины → заказы → выкупы.
//
// Правила подсчёта соблюдаются дословно (см. спеку 2026-07-22):
//   • «Ролики»     — уникальные ролики (COUNT DISTINCT link): ролик с тремя
//                    продуктами считается один раз;
//   • «Упоминания» — пара ролик × продукт: тот же ролик даёт +1 каждому продукту;
//   • ключ агрегации — (бренд, продукт), одинаковые названия у разных брендов
//                    не складываются;
//   • подменный артикул начинается на «ww», пустой бренд → «бренд не определён»;
//   • конверсия при нулевом знаменателе — «—», никогда NaN%/Infinity.
//
// Данных нет → честное пустое состояние. Эндпоинта нет (геттер вернул null) →
// баннер «витрина не подключена». Числа не выдумываем ни при каких условиях.

import { useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Shell, Topstrip } from '@/components/Shell'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { DateRangePill, makeRange } from '@/components/Filters'
import type { DateRange } from '@/components/Filters'
import { AreaChart, Av, Ic, Plat, PLAT_MAP, Stat } from '@/components/ui'
import { useApi } from '@/lib/useApi'
import { fmt, fmtFull, plural } from '@/lib/format'
import { exportCsv } from '@/lib/exportCsv'
import { useToast } from '@/lib/toast'
import { safeExternalHttpUrl } from '@/lib/safe-url'
import { getProduct, getProductDaily, getProductRollups, getProductVideos } from '@/api/products'
import type { ProductRollup, ProductVideoRow } from '@/api/products'
import type { Platform } from '@/data/types'

// ── форматтеры ───────────────────────────────────────────────────────────────

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

/** Где описан контракт витрины — показываем в состоянии «продукт недоступен». */
const CONTRACT_DOC = 'docs/api/product-analytics-contract.md'

/**
 * Кнопка внутри `<th>`: та же типографика, что у заголовка колонки (font,
 * letter-spacing и text-transform наследуются), но доступна с клавиатуры.
 * Выравнивание задаёт сам `<th>` (`.dtable thead th.r { text-align: right }`).
 */
const SORT_BTN: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  background: 'none',
  border: 'none',
  padding: 0,
  font: 'inherit',
  letterSpacing: 'inherit',
  textTransform: 'inherit',
  color: 'inherit',
  cursor: 'pointer',
  userSelect: 'none',
  whiteSpace: 'nowrap',
}

/** ISO yyyy-mm-dd → «12 июл». Некорректную строку возвращаем как есть. */
function fmtDay(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return iso
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

/** ISO yyyy-mm-dd → «12.07.26» (моноширинная колонка даты). */
function fmtDot(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return iso
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`
}

/** Деньги: 1 240 000 → «1,2M ₽», 8 400 → «8 400 ₽». */
function rub(n: number): string {
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + 'M ₽'
  return fmtFull(n) + ' ₽'
}

/**
 * Конверсия шага к предыдущему. Знаменатель 0 → «—» (никогда NaN%/Infinity).
 * Рост (упоминаний больше роликов, просмотров больше упоминаний) честно
 * показываем множителем «×N», падение — процентом.
 */
/**
 * Процент с адаптивной точностью. Важно: маленькая, но НЕнулевая конверсия
 * (просмотры → заказы это доли процента) не должна округляться до «0,00%» —
 * иначе живая метрика читается как ноль. Ниже 0,01% показываем «<0,01%».
 * NaN/Infinity (битые числа из витрины) — «—», а не «NaN%».
 */
function fmtPct(p: number): string {
  if (!Number.isFinite(p)) return '—'
  if (p > 0 && p < 0.01) return '<0,01%'
  const digits = p >= 10 ? 1 : p >= 1 ? 2 : 3
  return p.toFixed(digits).replace('.', ',') + '%'
}

function convLabel(cur: number, prev: number): string {
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) return '—'
  const r = cur / prev
  if (r >= 1) return '×' + (r >= 10 ? fmtFull(Math.round(r)) : r.toFixed(1).replace('.', ','))
  return fmtPct(r * 100)
}

/** Процент для заголовочных конверсий: 0 в знаменателе → «—». */
function pctLabel(cur: number, prev: number): string {
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) return '—'
  return fmtPct((cur / prev) * 100)
}

// ── общие блоки ──────────────────────────────────────────────────────────────

/**
 * Баннер «эндпоинта ещё нет» — не нули, а честное объяснение.
 * `nested` — когда баннер стоит внутри уже существующей glass-карточки.
 */
function NotWired({ what, nested }: { what: string; nested?: boolean }) {
  return (
    <div
      className={nested ? undefined : 'glass'}
      style={{
        padding: '18px 22px',
        display: 'flex',
        gap: 13,
        alignItems: 'flex-start',
        ...(nested
          ? { border: '1px dashed var(--line-3)', borderRadius: 12, background: 'var(--fill-1)' }
          : { borderColor: 'var(--line-3)' }),
      }}
    >
      <span
        style={{
          width: 28,
          height: 28,
          borderRadius: 9,
          display: 'grid',
          placeItems: 'center',
          background: 'var(--fill-2)',
          color: 'var(--warn)',
          flex: '0 0 auto',
        }}
      >
        <Ic n="alert" size={15} />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600 }}>Витрина не подключена</div>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 4, maxWidth: '68ch', lineHeight: 1.55 }}>
          {what} появится, когда бэкенд отдаст витрину продуктов. Пока эндпоинта нет — и мы не показываем
          вместо него нули.
        </div>
      </div>
    </div>
  )
}

/** Заголовок секции внутри карточки. */
function CardHead({ title, desc, right }: { title: string; desc?: string; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>{title}</div>
        {desc && (
          <div className="muted" style={{ fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
            {desc}
          </div>
        )}
      </div>
      {right}
    </div>
  )
}

// ── воронка ──────────────────────────────────────────────────────────────────

interface Step {
  l: string
  ic: string
  v: number
  hint: string
  /** База для длины полосы — максимум внутри своей группы (контент / продажи). */
  base: number
}

function Funnel({ r, salesOn }: { r: ProductRollup; salesOn: boolean }) {
  // Полосы меряем внутри своей группы: контент и продажи — величины разного
  // порядка, общая шкала сплющила бы «ролики» в ноль.
  const contentBase = Math.max(r.videos, r.mentions, r.views)
  const salesBase = Math.max(r.cardOpens, r.carts, r.orders, r.buyouts)

  const steps: Step[] = [
    { l: 'Ролики', ic: 'video', v: r.videos, hint: 'уникальных', base: contentBase },
    { l: 'Упоминания', ic: 'layers', v: r.mentions, hint: 'ролик × продукт', base: contentBase },
    { l: 'Просмотры', ic: 'eye', v: r.views, hint: 'по роликам с продуктом', base: contentBase },
    { l: 'Открытия карточки', ic: 'grid', v: r.cardOpens, hint: 'карточка WB', base: salesBase },
    { l: 'Корзины', ic: 'inbox', v: r.carts, hint: 'добавлений в корзину', base: salesBase },
    { l: 'Заказы', ic: 'box', v: r.orders, hint: rub(r.orderSum), base: salesBase },
    { l: 'Выкупы', ic: 'check', v: r.buyouts, hint: rub(r.buyoutSum), base: salesBase },
  ]

  return (
    <div className="glass" style={{ padding: 28 }}>
      <CardHead
        title="Воронка: контент → выкуп"
        desc="Ролик считается один раз, даже если в нём несколько продуктов. Упоминание — это пара «ролик × продукт»."
        right={
          <div style={{ display: 'flex', gap: 22, rowGap: 12, flexWrap: 'wrap', justifyContent: 'flex-end', flex: '0 0 auto' }}>
            {(
              [
                // Без источника продаж ни одной конверсии нет.
                ['Переходы → корзина', salesOn ? pctLabel(r.carts, r.cardOpens) : '—', 'Конверсия открытия карточки в корзину'],
                ['Корзина → заказ', salesOn ? pctLabel(r.orders, r.carts) : '—', 'Конверсия корзины в заказ'],
                ['Ролик → заказ', salesOn ? pctLabel(r.orders, r.videos) : '—', 'Сколько заказов приносит один ролик'],
                ['Просмотр → заказ', salesOn ? pctLabel(r.orders, r.views) : '—', 'Конверсия просмотра в заказ'],
                ['Заказ → выкуп', salesOn ? pctLabel(r.buyouts, r.orders) : '—', 'Доля выкупленных заказов'],
              ] as Array<[string, string, string]>
            ).map(([l, v, t]) => (
              <div key={l} style={{ textAlign: 'right' }} title={t}>
                <div className="muted" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                  {l}
                </div>
                <Stat value={v} style={{ fontSize: 18, fontWeight: 600 }} />
              </div>
            ))}
          </div>
        }
      />

      {/* подписи групп: слева объём контента, справа воронка Wildberries */}
      <div style={{ display: 'grid', gridTemplateColumns: '3fr 4fr', gap: 1, margin: '22px 0 9px' }}>
        <div className="upper" style={{ fontSize: 10.5 }}>
          Контент
        </div>
        <div className="upper" style={{ fontSize: 10.5 }}>
          Wildberries · продажи{salesOn ? '' : ' — не подключены'}
        </div>
      </div>

      <div className="mgrid" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
        {steps.map((s, i) => {
          const prev = i === 0 ? 0 : steps[i - 1].v
          const pct = s.base > 0 ? Math.max(3, (s.v / s.base) * 100) : 0
          const sales = i >= 3
          // Шаги продаж без источника показывают прочерк: ноль читался бы как
          // «карточку не открыли ни разу», а мы этого попросту не знаем.
          const unknown = sales && !salesOn
          return (
            <div className="mcell" key={s.l} style={{ gap: 9, padding: '18px 16px' }}>
              <div className="l" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Ic n={s.ic} size={12} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.l}</span>
              </div>
              <Stat className="v" value={unknown ? '—' : fmtFull(s.v)} style={{ fontSize: 24 }} />
              <div style={{ height: 5, borderRadius: 999, background: 'var(--fill-1)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: (unknown ? 0 : pct) + '%',
                    height: '100%',
                    borderRadius: 999,
                    background: sales ? 'var(--accent)' : 'var(--accent-2)',
                    opacity: sales ? 1 : 0.7,
                    transition: 'width .45s ease',
                  }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                {i === 0 ? (
                  <span className="d muted" style={{ fontSize: 11 }}>
                    база воронки
                  </span>
                ) : unknown ? (
                  <span className="d muted" style={{ fontSize: 11 }}>
                    нет источника
                  </span>
                ) : (
                  <>
                    <span className="d num" style={{ fontSize: 12, color: 'var(--ink-2)', fontWeight: 600 }}>
                      {convLabel(s.v, prev)}
                    </span>
                    <span className="muted" style={{ fontSize: 10.5 }}>
                      к пред. шагу
                    </span>
                  </>
                )}
              </div>
              <div className="muted" style={{ fontSize: 10.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {unknown ? 'ключ поставщика WB не подключён' : s.hint}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── экран ────────────────────────────────────────────────────────────────────

type VSort = 'date' | 'views' | 'likes' | 'comments' | 'shares'

export function AppProductDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [range, setRange] = useState<DateRange>(() => makeRange(30))
  const [open, setOpen] = useState<string | null>(null)
  const [vsort, setVsort] = useState<VSort>('date')
  const [vdir, setVdir] = useState<'asc' | 'desc'>('desc')

  const prodQ = useApi(() => getProduct(id), [id])
  const rollQ = useApi(() => getProductRollups({ from: range.from, to: range.to }), [range.from, range.to])
  const dailyQ = useApi(() => getProductDaily(id, { from: range.from, to: range.to }), [id, range.from, range.to])
  const vidQ = useApi(() => getProductVideos(id, { from: range.from, to: range.to }), [id, range.from, range.to])

  const reloadAll = () => {
    prodQ.reload()
    rollQ.reload()
    dailyQ.reload()
    vidQ.reload()
  }

  // ── состояния верхнего уровня: карточка продукта ──────────────────────────
  if (prodQ.loading) {
    return (
      <Shell active="products">
        <Topstrip search="Поиск по продуктам, артикулам, роликам…" />
        {/* Скелетон повторяет форму карточки: шапка, воронка, графики. Один
            общий блок на семь строк подменялся страницей втрое выше, и при
            загрузке всё подпрыгивало. */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="glass" style={{ padding: 0, overflow: 'hidden', minHeight: 174 }}>
            <RowsSkeleton rows={2} />
          </div>
          <div className="glass" style={{ padding: 0, overflow: 'hidden', minHeight: 288 }}>
            <RowsSkeleton rows={3} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16, alignItems: 'start' }}>
            <div className="glass" style={{ padding: 0, overflow: 'hidden', minHeight: 300 }}>
              <RowsSkeleton rows={4} />
            </div>
            <div className="glass" style={{ padding: 0, overflow: 'hidden', minHeight: 170 }}>
              <RowsSkeleton rows={2} />
            </div>
          </div>
        </div>
      </Shell>
    )
  }

  if (prodQ.error) {
    return (
      <Shell active="products">
        <Topstrip search="Поиск по продуктам, артикулам, роликам…" />
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <ErrorState desc="Не получилось загрузить карточку продукта." onRetry={prodQ.reload} />
        </div>
      </Shell>
    )
  }

  // getProduct() отдаёт null и когда роут витрины ещё не выкачен (404/405/501),
  // и когда продукта с таким id просто нет — по ответу эти случаи неразличимы.
  // Поэтому не утверждаем ни один из них, а называем оба.
  const product = prodQ.data
  if (!product) {
    return (
      <Shell active="products">
        <Topstrip search="Поиск по продуктам, артикулам, роликам…" />
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <EmptyState
            icon="alert"
            title="Продукт недоступен"
            desc={
              <>
                Либо витрина продуктов ещё не подключена на бэкенде, либо продукта с таким адресом не
                существует. Различить это по ответу нельзя, а выдумывать числа мы не будем — контракт
                эндпоинтов:{' '}
                <span className="num" style={{ color: 'var(--ink-3)' }}>
                  {CONTRACT_DOC}
                </span>
              </>
            }
            action={
              <button className="btn primary" style={{ marginTop: 6 }} onClick={() => navigate('/app/products')}>
                <Ic n="arrowL" size={13} />К продуктам
              </button>
            }
          />
        </div>
      </Shell>
    )
  }

  // ── данные периода ───────────────────────────────────────────────────────
  const brandLabel = product.brand.trim() || 'бренд не определён'
  const brandUnknown = !product.brand.trim()
  const subs = product.articles.filter((a) => a.articleType === 'substitution')
  const parents = product.articles.filter((a) => a.articleType === 'parent')
  const parentArt = product.parentArticle.trim() || parents[0]?.art || ''

  const rollup = rollQ.data == null ? null : rollQ.data.rows.find((r) => r.productId === product.id)
  // Продажи WB — отдельный источник: без него правая половина карточки рисует прочерк.
  const salesOn = rollQ.data?.salesConnected === true

  const daily = dailyQ.data
  const dailyRows = daily ?? []
  const canChart = dailyRows.length >= 2
  const videosSeries = dailyRows.map((d) => d.videos)
  const ordersSeries = dailyRows.map((d) => d.orders)
  const chartLabels = canChart
    ? [fmtDay(dailyRows[0].date), fmtDay(dailyRows[Math.floor((dailyRows.length - 1) / 2)].date), fmtDay(dailyRows[dailyRows.length - 1].date)]
    : []

  const videos = vidQ.data
  const videoRows: ProductVideoRow[] = videos ?? []

  // топ креаторов по продукту: ролики + просмотры, сортировка по просмотрам
  const byCreator = new Map<string, { name: string; videos: number; views: number; plats: Platform[] }>()
  for (const v of videoRows) {
    const key = v.creator || '—'
    const cur = byCreator.get(key) ?? { name: key, videos: 0, views: 0, plats: [] }
    cur.videos += 1
    cur.views += v.views
    if (v.platform && !cur.plats.includes(v.platform)) cur.plats.push(v.platform)
    byCreator.set(key, cur)
  }
  const topCreators = [...byCreator.values()].sort((a, b) => b.views - a.views).slice(0, 5)
  const topViewsMax = topCreators[0]?.views || 1

  const sortedVideos = [...videoRows].sort((a, b) => {
    const c = vsort === 'date' ? a.date.localeCompare(b.date) : a[vsort] - b[vsort]
    return vdir === 'desc' ? -c : c
  })
  const toggleSort = (f: VSort) => {
    if (vsort === f) setVdir((d) => (d === 'desc' ? 'asc' : 'desc'))
    else {
      setVsort(f)
      setVdir('desc')
    }
  }
  const arrow = (f: VSort) => (vsort === f ? (vdir === 'desc' ? ' ↓' : ' ↑') : '')

  /**
   * Заголовок сортируемой колонки: `aria-sort` на `<th>` (скринридер читает
   * направление), клик и Enter/Space — на семантической кнопке внутри.
   */
  const sortTh = (f: VSort, label: string, right?: boolean) => (
    <th className={right ? 'r' : undefined} aria-sort={vsort === f ? (vdir === 'desc' ? 'descending' : 'ascending') : 'none'}>
      <button type="button" style={SORT_BTN} onClick={() => toggleSort(f)} title={`Сортировать по «${label}»`}>
        {label}
        {arrow(f)}
      </button>
    </th>
  )

  const exportVideos = () => {
    if (videoRows.length === 0) {
      toast.info('Выгружать нечего — за период нет роликов')
      return
    }
    exportCsv(
      'product-videos',
      [
        { key: 'date', label: 'Дата' },
        { key: 'creator', label: 'Креатор' },
        { key: 'platform', label: 'Площадка' },
        { key: 'views', label: 'Просмотры' },
        { key: 'likes', label: 'Лайки' },
        { key: 'comments', label: 'Комментарии' },
        { key: 'shares', label: 'Репосты' },
        { key: 'link', label: 'Ссылка' },
      ],
      sortedVideos,
    )
    toast.success('Выгрузка готова — product-videos.csv')
  }

  return (
    <Shell active="products">
      <Topstrip
        search="Поиск по продуктам, артикулам, роликам…"
        actions={
          <>
            <button className="btn sm ghost" onClick={exportVideos}>
              <Ic n="download" size={12} />
              Выгрузка
            </button>
            <button className="btn sm ghost" onClick={reloadAll}>
              <Ic n="refresh" size={12} />
              Обновить
            </button>
          </>
        }
      />

      {/* хлебные крошки */}
      <div style={{ fontSize: 12, color: 'var(--ink-4)', display: 'flex', gap: 8, alignItems: 'center' }}>
        <button
          type="button"
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--ink-4)', fontSize: 12 }}
          onClick={() => navigate('/app/products')}
        >
          Продукты
        </button>
        <Ic n="chevron" size={11} />
        <span style={{ color: 'var(--ink-2)' }}>{product.name}</span>
      </div>

      {/* ── шапка ────────────────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 30 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 24 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <span
                className={'chip' + (brandUnknown ? '' : ' solid')}
                style={{ height: 24, fontSize: 11, color: brandUnknown ? 'var(--ink-4)' : 'var(--ink-2)' }}
                title={brandUnknown ? 'В справочнике у продукта не указан бренд — это индикатор, а не ошибка' : 'Бренд'}
              >
                {brandUnknown && <Ic n="alert" size={11} />}
                {brandLabel}
              </span>
              <span className="muted" style={{ fontSize: 11.5 }}>
                Ключ агрегации — пара «бренд × продукт»
              </span>
            </div>

            <h1 className="disp" style={{ fontSize: 32, lineHeight: 1.05 }}>
              {product.name}
            </h1>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 16 }}>
              {parentArt ? (
                <>
                  <span className="chip solid num" style={{ height: 28, fontSize: 12 }} title="Обычный (родительский) артикул">
                    <Ic n="box" size={11} />
                    {parentArt}
                  </span>
                  {/* Остальные обычные артикулы: у продукта их бывает до четырёх,
                      и раньше все, кроме первого, на карточке просто пропадали. */}
                  {parents
                    .filter((a) => a.art !== parentArt)
                    .map((a) => (
                      <span key={a.id} className="chip num" style={{ height: 28, fontSize: 12 }} title="Обычный артикул продукта">
                        {a.art}
                      </span>
                    ))}
                </>
              ) : (
                <span className="chip" style={{ height: 28, fontSize: 11.5, color: 'var(--ink-4)' }} title="У продукта нет обычной карточки — только подменные артикулы">
                  <Ic n="alert" size={11} />
                  обычного артикула нет
                </span>
              )}
              {subs.map((a) => (
                <span key={a.id} className="chip accent num" style={{ height: 28, fontSize: 12 }} title="Подменный артикул (начинается на «ww»)">
                  {a.art}
                </span>
              ))}
              {subs.length === 0 && parentArt && (
                <span className="muted" style={{ fontSize: 11.5 }}>
                  подменных артикулов нет
                </span>
              )}
            </div>
          </div>

          <div style={{ flex: '0 0 auto', position: 'relative' }}>
            {open != null && <div onClick={() => setOpen(null)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />}
            <DateRangePill value={range} onChange={setRange} open={open} setOpen={setOpen} alignRight />
          </div>
        </div>
      </div>

      {/* ── воронка ──────────────────────────────────────────────────────── */}
      {rollQ.loading ? (
        // Высота под готовую воронку: без неё блок был вдвое ниже скелетона,
        // и при подгрузке вся страница подпрыгивала.
        <div className="glass" style={{ padding: 0, overflow: 'hidden', minHeight: 288 }}>
          <RowsSkeleton rows={3} />
        </div>
      ) : rollQ.error ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <ErrorState desc="Не получилось загрузить метрики продукта." onRetry={rollQ.reload} />
        </div>
      ) : rollQ.data === null ? (
        <NotWired what="Воронка «контент → выкуп»" />
      ) : rollup ? (
        <Funnel r={rollup} salesOn={salesOn} />
      ) : (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <EmptyState
            icon="chart"
            title="За период нет данных"
            desc={`С ${fmtDay(range.from)} по ${fmtDay(range.to)} по этому продукту не было ни роликов, ни продаж. Выберите другой период.`}
          />
        </div>
      )}

      {/* ── график + топ креаторов ───────────────────────────────────────── */}
      {/* stretch: «Топ креаторов» обрывался на 170 px рядом с графиком на 300 —
          ряд читался как незаконченный. */}
      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 16, alignItems: 'stretch' }}>
        {/* Ролики и заказы по дням */}
        <div className="glass" style={{ padding: 28 }}>
          <CardHead
            title="Ролики и заказы по дням"
            desc="Две серии на общей оси времени: сколько сняли и сколько заказали. Шкала у каждой своя — ролики и заказы меряются в разных величинах."
            right={
              <div style={{ display: 'flex', gap: 14, flex: '0 0 auto' }}>
                {(
                  [
                    ['Ролики', 'var(--accent-2)'],
                    ['Заказы', 'var(--accent)'],
                  ] as Array<[string, string]>
                ).map(([l, c]) => (
                  <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 999, background: c, flex: '0 0 auto' }} />
                    <span style={{ fontSize: 11, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>{l}</span>
                  </span>
                ))}
              </div>
            }
          />

          {dailyQ.loading ? (
            <div style={{ marginTop: 18 }}>
              <RowsSkeleton rows={3} />
            </div>
          ) : dailyQ.error ? (
            <div style={{ marginTop: 8 }}>
              <ErrorState desc="Не получилось загрузить дневную динамику." onRetry={dailyQ.reload} />
            </div>
          ) : daily === null ? (
            <div style={{ marginTop: 18 }}>
              <NotWired what="Дневная динамика «ролики и заказы»" nested />
            </div>
          ) : !canChart ? (
            <div style={{ marginTop: 6 }}>
              <EmptyState
                icon="chart"
                title={dailyRows.length === 0 ? 'Данных за период нет' : 'Для графика мало точек'}
                desc={
                  dailyRows.length === 0
                    ? 'За выбранный период по продукту нет ни роликов, ни заказов.'
                    : 'Нужно минимум два дня с данными — сейчас есть только один. Расширьте период.'
                }
              />
            </div>
          ) : (
            <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div className="upper" style={{ fontSize: 10, marginBottom: 8 }}>
                  Ролики · {fmtFull(videosSeries.reduce((s, v) => s + v, 0))} за период
                </div>
                <AreaChart
                  data={videosSeries}
                  h={110}
                  color="var(--accent-2)"
                  yFmt={(v) => fmt(Math.round(v))}
                  xLabel={(i) => fmtDay(dailyRows[i]?.date ?? '')}
                />
              </div>
              {/* График заказов рисуем только при живом источнике: плоская линия
                  по нулям читалась бы как «продаж не было», а их просто неоткуда взять. */}
              {salesOn ? (
                <div>
                  <div className="upper" style={{ fontSize: 10, marginBottom: 8 }}>
                    Заказы · {fmtFull(ordersSeries.reduce((s, v) => s + v, 0))} за период
                  </div>
                  <AreaChart
                    data={ordersSeries}
                    h={110}
                    color="var(--accent)"
                    yFmt={(v) => fmt(Math.round(v))}
                    labels={chartLabels}
                    xLabel={(i) => fmtDay(dailyRows[i]?.date ?? '')}
                  />
                </div>
              ) : (
                <div className="muted" style={{ fontSize: 12 }}>
                  Заказы Wildberries не подключены — на графике только контент.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Топ креаторов */}
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '24px 24px 16px' }}>
            <CardHead title="Топ креаторов по продукту" desc="Кто снимает про продукт и сколько это даёт просмотров" />
          </div>

          {vidQ.loading ? (
            <RowsSkeleton rows={5} />
          ) : vidQ.error ? (
            <ErrorState desc="Не получилось загрузить ролики продукта." onRetry={vidQ.reload} />
          ) : videos === null ? (
            <div style={{ padding: '0 24px 24px' }}>
              <NotWired what="Список креаторов по продукту" nested />
            </div>
          ) : topCreators.length === 0 ? (
            <EmptyState
              icon="users"
              title="Пока никто не снимал"
              desc="За выбранный период про этот продукт не вышло ни одного ролика."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', padding: '0 0 14px' }}>
              {topCreators.map((c, i) => (
                <div
                  key={c.name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '11px 24px',
                    borderBottom: i < topCreators.length - 1 ? '1px solid var(--line)' : 'none',
                  }}
                >
                  <span className="num muted" style={{ fontSize: 11, width: 14, flex: '0 0 auto' }}>
                    {i + 1}
                  </span>
                  <Av name={c.name} size={30} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {c.name}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                      {c.plats.map((p) => (
                        <Plat key={p} p={p} />
                      ))}
                      <span className="muted" style={{ fontSize: 11 }}>
                        {c.videos} {plural(c.videos, 'ролик', 'ролика', 'роликов')}
                      </span>
                    </div>
                    <div style={{ height: 3, borderRadius: 999, background: 'var(--fill-1)', overflow: 'hidden', marginTop: 7 }}>
                      <div
                        style={{
                          width: Math.max(3, (c.views / topViewsMax) * 100) + '%',
                          height: '100%',
                          borderRadius: 999,
                          background: 'var(--accent-2)',
                        }}
                      />
                    </div>
                  </div>
                  <div className="num" style={{ fontSize: 13, fontWeight: 600, flex: '0 0 auto' }}>
                    {fmtFull(c.views)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── список роликов ───────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '22px 28px 18px' }}>
          <CardHead
            title={`Ролики с продуктом${videos && videoRows.length ? ' · ' + videoRows.length : ''}`}
            desc="Каждая строка — один ролик, в котором упомянут этот продукт. Клик по «Открыть» ведёт на площадку."
          />
        </div>

        {vidQ.loading ? (
          <RowsSkeleton rows={6} />
        ) : vidQ.error ? (
          <ErrorState desc="Не получилось загрузить ролики продукта." onRetry={vidQ.reload} />
        ) : videos === null ? (
          <div style={{ padding: '0 28px 26px' }}>
            <NotWired what="Список роликов с упоминанием продукта" nested />
          </div>
        ) : sortedVideos.length === 0 ? (
          <EmptyState
            icon="video"
            title="Роликов за период нет"
            desc="Данные появятся после парсинга роликов, в которых указан артикул этого продукта."
          />
        ) : (
          <div className="dtwrap">
            <table className="dtable" style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  {sortTh('date', 'Дата')}
                  <th>Площадка</th>
                  <th style={{ minWidth: 180 }}>Креатор</th>
                  {sortTh('views', 'Просмотры', true)}
                  {sortTh('likes', 'Лайки', true)}
                  {sortTh('comments', 'Комментарии', true)}
                  {sortTh('shares', 'Репосты', true)}
                  <th style={{ width: 110 }} />
                </tr>
              </thead>
              <tbody>
                {sortedVideos.map((v, i) => {
                  const safeLink = safeExternalHttpUrl(v.link)
                  return <tr key={v.link + '·' + i}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                        {fmtDot(v.date)}
                      </span>
                    </td>
                    <td>
                      <span className="chip" style={{ height: 24, fontSize: 11 }}>
                        {v.platform ? (
                          <>
                            <Plat p={v.platform} />
                            {PLAT_MAP[v.platform]?.name ?? v.platform}
                          </>
                        ) : (
                          // Площадка не определилась — честное «—», а не выдуманный бейдж.
                          <span className="muted">—</span>
                        )}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                        <Av name={v.creator} size={26} />
                        <span style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {v.creator}
                        </span>
                      </div>
                    </td>
                    <td className="r num" style={{ fontWeight: 600 }}>
                      {fmtFull(v.views)}
                    </td>
                    <td className="r num">{fmtFull(v.likes)}</td>
                    <td className="r num">{fmtFull(v.comments)}</td>
                    <td className="r num">{fmtFull(v.shares)}</td>
                    <td className="r">
                      {safeLink ? (
                        <a
                          className="btn sm ghost"
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={safeLink}
                          style={{ height: 28, fontSize: 11, gap: 5, textDecoration: 'none', whiteSpace: 'nowrap' }}
                        >
                          Открыть
                          <Ic n="arrow" size={10} />
                        </a>
                      ) : (
                        <span className="btn sm ghost" aria-disabled="true" title="Безопасная ссылка не предоставлена" style={{ opacity: 0.45, cursor: 'not-allowed' }}>
                          Недоступно
                        </span>
                      )}
                    </td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Shell>
  )
}
