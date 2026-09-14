// Products.tsx — раздел «Продукты» (/app/products): справочник продуктов бренда
// плюс метрики витрины «Контент × Продукты × Продажи» за выбранный период.
//
// Источники: getProducts() — справочник, getProductRollups() — агрегаты витрины.
// Оба геттера отдают null, если эндпоинта ещё нет на бэкенде: тогда экран честно
// пишет «витрина не подключена» и ставит «—» вместо выдуманных нулей.
//
// Правила подсчёта (спека 2026-07-22, соблюдаем дословно):
//   «Ролики»     — уникальные ролики (ролик с тремя продуктами = 1 ролик);
//   «Упоминания» — пары ролик × продукт (тот же ролик даёт +1 каждому продукту);
//   ключ         — пара (бренд, продукт), одинаковые названия у разных брендов
//                  не складываются;
//   подменный артикул начинается на «ww», пустой бренд → «бренд не определён».

import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shell, Topstrip } from '@/components/Shell'
import { Ic } from '@/components/ui'
import { DateRangePill, FilterDrop, makeRange } from '@/components/Filters'
import type { DateRange, Opt } from '@/components/Filters'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { useApi } from '@/lib/useApi'
import { useToast } from '@/lib/toast'
import { fmt, fmtFull, plural } from '@/lib/format'
import { parseWbArticles } from '@/lib/wb'
import {
  articleType,
  createProduct,
  deleteProduct,
  getProductRollups,
  getProducts,
  updateProduct,
} from '@/api/products'
import type { Product, ProductRollup } from '@/api/products'

const NO_BRAND = 'бренд не определён'
/** Служебное значение фильтра «бренд не определён» — пустая строка не годится как ключ опции. */
const BRAND_NONE = '\u0000none'
const MAX_ARTICLES = 4
const CONTRACT_DOC = 'docs/api/product-analytics-contract.md'

const SORTS: Opt[] = [
  ['videos', 'Ролики'],
  ['mentions', 'Упоминания'],
  ['orders', 'Заказы'],
  ['buyouts', 'Выкупы'],
  ['revenue', 'Выручка'],
]

const INPUT_STYLE = {
  width: '100%',
  boxSizing: 'border-box' as const,
  padding: '12px 15px',
  borderRadius: 14,
  border: '1.5px solid var(--line-3)',
  background: 'var(--fill-1)',
  fontSize: 14,
  color: 'var(--ink)',
  outline: 'none',
}

/** Один артикул в поле формы: цифры (6–12) или ww… — те же правила, что в WB-блоке креатора. */
function artState(raw: string): 'empty' | 'ok' | 'bad' {
  const v = raw.trim()
  if (!v) return 'empty'
  const { valid, invalid } = parseWbArticles(v)
  return valid.length === 1 && invalid.length === 0 ? 'ok' : 'bad'
}

// ── Чипы артикулов в строке таблицы ──────────────────────────────────────────
function ArticleChips({ arts, max = 3 }: { arts: string[]; max?: number }) {
  if (arts.length === 0) return <span className="muted">—</span>
  const head = arts.slice(0, max)
  const rest = arts.length - head.length
  return (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
      {head.map((a) => {
        const sub = articleType(a) === 'substitution'
        return (
          <span
            key={a}
            className={sub ? 'chip accent num' : 'chip num'}
            style={{ height: 21, fontSize: 11 }}
            title={sub ? 'Подменный артикул' : 'Обычный артикул'}
          >
            {a}
          </span>
        )
      })}
      {rest > 0 && (
        <span className="chip muted" style={{ height: 21, fontSize: 11 }} title={arts.slice(max).join(', ')}>
          +{rest}
        </span>
      )}
    </div>
  )
}

/** Плашка-скелетон вместо числа: роллапы за период ещё едут, «—» ставить рано. */
function MetricSk({ w = 38 }: { w?: number }) {
  return (
    <span
      className="sk"
      aria-hidden
      style={{ display: 'inline-block', width: w, height: 12, borderRadius: 6, verticalAlign: 'middle' }}
    />
  )
}

// ── Меню строки: открыть · редактировать · удалить (с подтверждением) ─────────
function RowMenu({ onOpen, onEdit, onDelete }: { onOpen: () => void; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const close = () => {
    setOpen(false)
    setConfirm(false)
  }

  return (
    <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="iconbtn"
        style={{ width: 28, height: 28, cursor: 'pointer' }}
        aria-label="Действия с продуктом"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
          setConfirm(false)
        }}
      >
        <Ic n="dots" size={13} />
      </button>
      {open && (
        <>
          <div onClick={(e) => { e.stopPropagation(); close() }} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div className="fpop right" style={{ zIndex: 50, minWidth: 196 }} onClick={(e) => e.stopPropagation()} role="menu">
            <button className="fopt" role="menuitem" onClick={() => { close(); onOpen() }}>
              <Ic n="arrow" size={14} />
              Открыть карточку
            </button>
            <button className="fopt" role="menuitem" onClick={() => { close(); onEdit() }}>
              <Ic n="edit" size={14} />
              Редактировать
            </button>
            <button
              className="fopt"
              role="menuitem"
              style={{ color: 'var(--bad)' }}
              onClick={() => {
                if (!confirm) {
                  setConfirm(true)
                  return
                }
                close()
                onDelete()
              }}
            >
              <Ic n={confirm ? 'alert' : 'cross'} size={14} />
              {confirm ? 'Точно удалить?' : 'Удалить'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ── Баннер «эндпоинта ещё нет» ───────────────────────────────────────────────
function NotWiredBanner({ title, desc, onRetry }: { title: string; desc: string; onRetry?: () => void }) {
  return (
    <div
      className="glass"
      style={{
        padding: '18px 22px',
        display: 'flex',
        gap: 14,
        alignItems: 'flex-start',
        border: '1px solid rgba(255,180,0,0.22)',
        background: 'rgba(255,180,0,0.08)',
      }}
    >
      <span style={{ color: 'var(--warn)', display: 'inline-flex', marginTop: 2, flex: '0 0 auto' }}>
        <Ic n="alert" size={16} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--warn)' }}>{title}</div>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 5, lineHeight: 1.55 }}>
          {desc} Цифр здесь не будет, пока витрина не отдаёт данные — контракт эндпоинтов:{' '}
          <span className="num" style={{ color: 'var(--ink-3)' }}>{CONTRACT_DOC}</span>
        </div>
      </div>
      {onRetry && (
        <button className="btn sm ghost" style={{ flex: '0 0 auto' }} onClick={onRetry}>
          <Ic n="refresh" size={12} />
          Проверить снова
        </button>
      )}
    </div>
  )
}

// ── Модалка создания / редактирования продукта ───────────────────────────────
function ProductModal({
  product,
  onClose,
  onSaved,
}: {
  /** null → создание нового продукта */
  product: Product | null
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState(product?.name ?? '')
  const [arts, setArts] = useState<string[]>(() => {
    const existing = (product?.articles ?? []).map((a) => a.art)
    return existing.length > 0 ? existing.slice(0, MAX_ARTICLES) : ['']
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const trimmed = arts.map((a) => a.trim())
  const dupIndex = (i: number) => {
    const v = trimmed[i].toLowerCase()
    return v !== '' && trimmed.findIndex((x) => x.toLowerCase() === v) !== i
  }
  const valid = trimmed.filter((a, i) => artState(a) === 'ok' && !dupIndex(i))
  const hasBad = trimmed.some((a, i) => artState(a) === 'bad' || dupIndex(i))
  const nameOk = name.trim().length > 0
  const canSave = nameOk && valid.length > 0 && !hasBad && !saving

  const setArt = (i: number, v: string) => setArts((list) => list.map((x, j) => (j === i ? v : x)))
  const addArt = () => setArts((list) => (list.length < MAX_ARTICLES ? [...list, ''] : list))
  const removeArt = (i: number) => setArts((list) => (list.length > 1 ? list.filter((_, j) => j !== i) : ['']))

  const save = async () => {
    if (!canSave) return
    setSaving(true)
    try {
      if (product) {
        await updateProduct(product.id, { name: name.trim(), arts: valid })
        toast.success('Продукт обновлён')
      } else {
        await createProduct(name.trim(), valid)
        toast.success('Продукт создан')
      }
      onSaved()
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Не удалось сохранить продукт')
      setSaving(false)
    }
  }

  const previewBrand = product?.brand?.trim() ?? ''

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: 'rgba(0,0,0,0.55)',
        backdropFilter: 'blur(12px)',
      }}
      onClick={onClose}
    >
      <div
        className="glass acc-modal-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-modal-title"
        style={{
          width: 860,
          maxWidth: '94vw',
          maxHeight: '88vh',
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRadius: 26,
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && canSave) {
            e.preventDefault()
            void save()
          }
        }}
      >
        {/* header */}
        <div style={{ padding: '30px 38px 14px', position: 'relative', flex: 'none' }}>
          <button
            className="iconbtn"
            style={{ position: 'absolute', top: 26, right: 32, width: 36, height: 36 }}
            onClick={onClose}
            aria-label="Закрыть"
          >
            <Ic n="cross" size={14} />
          </button>
          <div className="upper" style={{ marginBottom: 12 }}>
            {product ? 'Продукт · редактирование' : 'Новый продукт'}
          </div>
          <h2 id="product-modal-title" className="disp" style={{ fontSize: 34, letterSpacing: '-0.02em' }}>
            {product ? product.name : 'Добавить продукт'}
          </h2>
          <div className="muted" style={{ fontSize: 13.5, marginTop: 8, maxWidth: 560 }}>
            Название и артикулы WB. Бренд подтягивается из справочника при парсинге — вручную его не задают.
          </div>
        </div>

        {/* body */}
        <div className="om-body" style={{ flex: 1, overflowY: 'auto', padding: '8px 38px 12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 28, alignItems: 'start', paddingBottom: 8 }}>
            {/* левая колонка — форма */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Название продукта</span>
                  <span className="chip accent" style={{ height: 18, fontSize: 9 }}>обязательно</span>
                </div>
                <input
                  className="add-inp"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Например: Инозитол 500 мг"
                  aria-label="Название продукта"
                  style={INPUT_STYLE}
                />
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Артикулы</span>
                  <span style={{ fontSize: 12.5, color: 'var(--ink-4)' }}>до {MAX_ARTICLES} · по одному в поле</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {arts.map((a, i) => {
                    const st = artState(a)
                    const dup = dupIndex(i)
                    const bad = st === 'bad' || dup
                    const sub = st === 'ok' && !dup && articleType(a.trim()) === 'substitution'
                    return (
                      <div key={i}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <input
                            className="add-inp num"
                            value={a}
                            onChange={(e) => setArt(i, e.target.value)}
                            placeholder={i === 0 ? '1234567890' : 'ww12345'}
                            aria-label={`Артикул ${i + 1}`}
                            aria-invalid={bad}
                            style={{
                              ...INPUT_STYLE,
                              fontFamily: 'var(--ff-mono)',
                              fontSize: 13,
                              borderColor: bad ? 'var(--bad)' : st === 'ok' ? 'var(--accent)' : 'var(--line-3)',
                            }}
                          />
                          {st === 'ok' && !dup && (
                            <span
                              className={sub ? 'chip accent' : 'chip'}
                              style={{ height: 26, fontSize: 11, flex: '0 0 auto' }}
                            >
                              {sub ? 'подменный' : 'обычный'}
                            </span>
                          )}
                          <button
                            type="button"
                            className="iconbtn"
                            style={{ width: 32, height: 32, flex: '0 0 auto', opacity: arts.length > 1 || a ? 1 : 0.4 }}
                            aria-label={`Убрать артикул ${i + 1}`}
                            onClick={() => removeArt(i)}
                          >
                            <Ic n="cross" size={12} />
                          </button>
                        </div>
                        {bad && (
                          <div style={{ fontSize: 11.5, color: 'var(--bad)', marginTop: 5 }}>
                            {dup ? 'Такой артикул уже добавлен' : 'Ожидаем 6–12 цифр или ww + цифры'}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
                {arts.length < MAX_ARTICLES && (
                  <button className="btn sm ghost" style={{ marginTop: 10 }} onClick={addArt}>
                    <Ic n="plus" size={12} />
                    Ещё артикул
                  </button>
                )}
                <div className="muted" style={{ fontSize: 11.5, marginTop: 10, lineHeight: 1.55 }}>
                  Тип определяется автоматически: артикул на «ww» — подменный, остальные — обычные.
                </div>
              </div>
            </div>

            {/* правая колонка — предпросмотр карточки */}
            <div
              style={{
                position: 'sticky',
                top: 0,
                border: '1.5px solid var(--line)',
                borderRadius: 20,
                background: 'var(--fill-1)',
                padding: '18px 18px 20px',
              }}
            >
              <div className="upper" style={{ fontSize: 10, marginBottom: 16 }}>Предпросмотр</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 14,
                    background: 'var(--accent-soft)',
                    color: 'var(--accent-2)',
                    display: 'grid',
                    placeItems: 'center',
                    flex: '0 0 auto',
                  }}
                >
                  <Ic n="box" size={18} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      lineHeight: 1.2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      color: name.trim() ? 'var(--ink)' : 'var(--ink-4)',
                    }}
                  >
                    {name.trim() || 'Название продукта'}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                    {previewBrand || 'бренд определится автоматически'}
                  </div>
                </div>
              </div>

              <div style={{ height: 1, background: 'var(--line)', margin: '16px 0 14px' }} />

              {valid.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <ArticleChips arts={valid} max={MAX_ARTICLES} />
                  <div className="muted" style={{ fontSize: 11.5 }}>
                    {valid.length} {plural(valid.length, 'артикул', 'артикула', 'артикулов')} ·{' '}
                    {valid.filter((a) => articleType(a) === 'substitution').length} подменных
                  </div>
                </div>
              ) : (
                <div className="muted" style={{ padding: '10px 4px', textAlign: 'center', fontSize: 12.5, lineHeight: 1.5 }}>
                  Добавьте артикул — он появится здесь чипом.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* footer */}
        <div
          style={{
            flex: 'none',
            borderTop: '1px solid var(--line)',
            padding: '16px 38px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <span className="muted" style={{ fontSize: 12 }}>
            {canSave
              ? `${valid.length} ${plural(valid.length, 'артикул', 'артикула', 'артикулов')} готово к сохранению`
              : !nameOk
                ? 'Заполните название'
                : 'Нужен минимум один корректный артикул'}
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn ghost" onClick={onClose}>Отмена</button>
            <button className="btn primary" disabled={!canSave} aria-disabled={!canSave} onClick={() => void save()}>
              {saving ? 'Сохраняем…' : 'Сохранить'}
              <span className="acc-nudge"><Ic n="arrow" size={14} /></span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Экран ────────────────────────────────────────────────────────────────────
export function AppProducts() {
  const navigate = useNavigate()
  const toast = useToast()
  const [range, setRange] = useState<DateRange>(() => makeRange(30))
  const [open, setOpen] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [brand, setBrand] = useState('all')
  const [sort, setSort] = useState('videos')
  const [modal, setModal] = useState<{ product: Product | null } | null>(null)

  const { data: products, loading, error, reload } = useApi(getProducts, [])
  const {
    data: rollups,
    loading: rollupsLoading,
    error: rollupsError,
    reload: reloadRollups,
  } = useApi(() => getProductRollups({ from: range.from, to: range.to }), [range.from, range.to])

  const list = useMemo(() => products ?? [], [products])
  const byId = useMemo(() => {
    const m = new Map<string, ProductRollup>()
    ;(rollups?.rows ?? []).forEach((r) => m.set(r.productId, r))
    return m
  }, [rollups])

  /** Витрина метрик не поднята (404/405/501) — баннер «не подключено». */
  const rollupsNotWired = !rollupsLoading && !rollupsError && rollups === null
  /** Реальная ошибка витрины (401/422/5xx/сеть) — честная плашка с «Повторить». */
  const rollupsFailed = !rollupsLoading && rollupsError != null
  /** Числа за период недоступны (не подключено или ошибка) — показываем «—», а не нули. */
  const statsMissing = rollupsNotWired || rollupsFailed
  /** Продажи WB — отдельный источник: без него колонки продаж рисуют прочерк. */
  const salesMissing = statsMissing || rollups?.salesConnected !== true
  /** Справочника продуктов нет вовсе — экран нельзя наполнить. */
  const catalogMissing = !loading && !error && products === null

  const brandOpts = useMemo<Opt[]>(() => {
    const names = new Set<string>()
    let hasEmpty = false
    list.forEach((p) => {
      const b = p.brand.trim()
      if (b) names.add(b)
      else hasEmpty = true
    })
    const opts: Opt[] = [['all', 'Все бренды'], ...[...names].sort((a, b) => a.localeCompare(b, 'ru')).map((b): Opt => [b, b])]
    if (hasEmpty) opts.push([BRAND_NONE, NO_BRAND])
    return opts
  }, [list])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const filtered = list.filter((p) => {
      const b = p.brand.trim()
      if (brand !== 'all' && (brand === BRAND_NONE ? b !== '' : b !== brand)) return false
      if (!needle) return true
      return (
        p.name.toLowerCase().includes(needle) ||
        b.toLowerCase().includes(needle) ||
        p.parentArticle.toLowerCase().includes(needle) ||
        p.articles.some((a) => a.art.toLowerCase().includes(needle))
      )
    })
    const metric = (p: Product): number => {
      const r = byId.get(p.id)
      if (!r) return -1
      if (sort === 'mentions') return r.mentions
      if (sort === 'orders') return r.orders
      if (sort === 'buyouts') return r.buyouts
      if (sort === 'revenue') return r.buyoutSum
      return r.videos
    }
    return [...filtered].sort((a, b) => {
      const d = metric(b) - metric(a)
      return d !== 0 ? d : a.name.localeCompare(b.name, 'ru')
    })
  }, [list, byId, q, brand, sort])

  const total = list.length
  const anyActive = q.trim() !== '' || brand !== 'all' || sort !== 'videos'
  const reset = () => {
    setQ('')
    setBrand('all')
    setSort('videos')
  }

  const remove = async (p: Product) => {
    try {
      await deleteProduct(p.id)
      toast.success(`Продукт «${p.name}» удалён`)
      reload()
      reloadRollups()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Не удалось удалить продукт')
    }
  }

  /**
   * Число метрики: скелетон, пока роллапы грузятся; «—», если витрина не отвечает
   * (не подключена или упала); 0 — честный ноль за период.
   */
  const cell = (v: number | undefined) =>
    rollupsLoading ? <MetricSk /> : statsMissing ? <span className="muted">—</span> : <>{fmtFull(v ?? 0)}</>

  /** То же для продаж: ноль здесь читался бы как «ничего не заказали». */
  const salesCell = (v: number | undefined) =>
    rollupsLoading ? (
      <MetricSk />
    ) : salesMissing ? (
      <span className="muted" title="Продажи Wildberries не подключены">
        —
      </span>
    ) : (
      <>{fmtFull(v ?? 0)}</>
    )

  return (
    <Shell active="products">
      {modal && (
        <ProductModal
          product={modal.product}
          onClose={() => setModal(null)}
          onSaved={() => {
            reload()
            reloadRollups()
          }}
        />
      )}

      <Topstrip
        search="Поиск продуктов, артикулов, брендов…"
        actions={
          <button
            className="btn sm primary"
            disabled={catalogMissing}
            aria-disabled={catalogMissing}
            title={catalogMissing ? 'Эндпоинт /products ещё не подключён' : undefined}
            onClick={() => setModal({ product: null })}
          >
            <Ic n="plus" size={12} />
            Добавить продукт
          </button>
        }
      />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <div className="upper" style={{ marginBottom: 12 }}>
            Продукты · {total} {plural(total, 'продукт', 'продукта', 'продуктов')}
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Продукты<span className="muted"> и артикулы</span>
          </h1>
        </div>
        <div className="muted" style={{ fontSize: 12, textAlign: 'right', maxWidth: '46ch', lineHeight: 1.5 }}>
          Метрики контента и продаж считаются за выбранный период по паре «бренд + продукт».
        </div>
      </div>

      <div className="filterrow">
        {open != null && <div onClick={() => setOpen(null)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', position: 'relative', zIndex: 30, width: '100%' }}>
          <DateRangePill value={range} onChange={setRange} open={open} setOpen={setOpen} />
          <label className="vsearch" style={{ flex: '1 1 220px', minWidth: 190, height: 38, borderRadius: 999 }}>
            <Ic n="search" size={14} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Поиск по названию или артикулу…"
              aria-label="Поиск продуктов"
            />
            {q && (
              <button className="vsearch-clear" onClick={() => setQ('')} aria-label="Очистить поиск">
                ×
              </button>
            )}
          </label>
          <FilterDrop
            label="Бренд"
            value={brand}
            options={brandOpts}
            onChange={setBrand}
            open={open}
            setOpen={setOpen}
            icon="box"
          />
          <div style={{ flex: 1 }} />
          {total > 0 && (
            <span className="num muted" style={{ fontSize: 12 }}>
              {rows.length} из {total}
            </span>
          )}
          <FilterDrop
            label="Сортировка"
            value={sort}
            options={SORTS}
            onChange={setSort}
            open={open}
            setOpen={setOpen}
            icon="sort"
            alignRight
          />
          {anyActive && (
            <button className="fpill" onClick={reset}>
              <span className="fp-ic"><Ic n="cross" size={11} /></span>
              <span className="fp-label">Сбросить</span>
            </button>
          )}
        </div>
      </div>

      {catalogMissing ? (
        <NotWiredBanner
          title="Витрина продуктов ещё не подключена на бэкенде"
          desc="Эндпоинты справочника продуктов (/products) и витрины (/analytics/products) пока не отвечают."
          onRetry={() => {
            reload()
            reloadRollups()
          }}
        />
      ) : (
        <>
          {!loading && !error && total > 0 && rollupsNotWired && (
            <NotWiredBanner
              title="Метрики за период ещё не подключены"
              desc="Справочник продуктов работает, а витрина /analytics/products пока не отвечает — в колонках метрик стоит «—»."
              onRetry={reloadRollups}
            />
          )}

          {!loading && !error && total > 0 && rollupsFailed && (
            <div
              className="glass"
              style={{
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                border: '1px solid rgba(255,90,90,0.24)',
                background: 'rgba(255,90,90,0.07)',
              }}
              role="alert"
            >
              <span style={{ color: 'var(--bad)', display: 'inline-flex', flex: '0 0 auto' }}>
                <Ic n="alert" size={15} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--bad)' }}>
                  Не удалось загрузить метрики за период
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 3, lineHeight: 1.5 }}>
                  Справочник продуктов на месте, поэтому таблица осталась — в колонках метрик стоит «—».
                  {rollupsError ? ` ${rollupsError.message}` : ''}
                </div>
              </div>
              <button className="btn sm ghost" style={{ marginLeft: 'auto', flex: '0 0 auto' }} onClick={reloadRollups}>
                <Ic n="refresh" size={12} />
                Повторить
              </button>
            </div>
          )}

          <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
            {loading ? (
              <RowsSkeleton rows={7} />
            ) : error ? (
              <ErrorState desc="Не получилось загрузить список продуктов." onRetry={reload} />
            ) : total === 0 ? (
              <EmptyState
                icon="box"
                title="Продуктов пока нет"
                desc="Заведите первый продукт с артикулами WB — после этого ролики начнут привязываться к нему автоматически."
                action={
                  <button className="btn primary" style={{ marginTop: 6 }} onClick={() => setModal({ product: null })}>
                    <Ic n="plus" size={14} />
                    Добавить продукт
                  </button>
                }
              />
            ) : (
              <>
                <div className="dtwrap">
                  <table className="dtable" style={{ minWidth: 1280 }}>
                    <thead>
                      <tr>
                        <th style={{ minWidth: 220 }}>Продукт</th>
                        <th style={{ minWidth: 200 }}>Артикулы</th>
                        <th className="r" title="Уникальные ролики: ролик с тремя продуктами считается один раз">Ролики</th>
                        <th className="r" title="Пары ролик × продукт: ролик с тремя продуктами даёт +1 каждому">Упоминания</th>
                        <th className="r">Просмотры</th>
                        <th className="r" title="Открытий карточки WB — первая стадия воронки продаж">Переходы</th>
                        <th className="r">Корзины</th>
                        <th className="r">Заказы</th>
                        <th className="r">Выкупы</th>
                        <th className="r" title="Сумма выкупов за период; мелким — сумма заказов">Выручка ₽</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.length === 0 ? (
                        <tr>
                          <td colSpan={11}>
                            <div className="muted" style={{ padding: '40px 24px', textAlign: 'center', fontSize: 13 }}>
                              Ничего не нашлось под фильтры — сбросьте часть условий
                            </div>
                          </td>
                        </tr>
                      ) : (
                        rows.map((p) => {
                          const r = byId.get(p.id)
                          const b = p.brand.trim() || r?.brand.trim() || ''
                          return (
                            <tr
                              key={p.id}
                              data-href
                              style={{ cursor: 'pointer' }}
                              onClick={() => navigate('/app/products/' + p.id)}
                            >
                              <td>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>{p.name}</div>
                                  <div
                                    className="muted"
                                    style={{ fontSize: 11.5, marginTop: 3, color: b ? 'var(--ink-4)' : 'var(--warn)' }}
                                  >
                                    {b || NO_BRAND}
                                  </div>
                                </div>
                              </td>
                              <td>
                                <ArticleChips arts={p.articles.map((a) => a.art)} />
                              </td>
                              <td className="r num" style={{ fontWeight: 600 }}>{cell(r?.videos)}</td>
                              <td className="r num">{cell(r?.mentions)}</td>
                              <td className="r num">
                                {rollupsLoading ? (
                                  <MetricSk w={44} />
                                ) : statsMissing ? (
                                  <span className="muted">—</span>
                                ) : (
                                  fmtFull(r?.views ?? 0)
                                )}
                              </td>
                              <td className="r num">{salesCell(r?.cardOpens)}</td>
                              <td className="r num">{salesCell(r?.carts)}</td>
                              <td className="r num">{salesCell(r?.orders)}</td>
                              <td className="r num">{salesCell(r?.buyouts)}</td>
                              <td className="r num">
                                {rollupsLoading ? (
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                                    <MetricSk w={54} />
                                    <MetricSk w={40} />
                                  </div>
                                ) : salesMissing ? (
                                  <span className="muted" title="Продажи Wildberries не подключены">
                                    —
                                  </span>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                                    <span style={{ fontWeight: 600 }} title={fmtFull(r?.buyoutSum ?? 0) + ' ₽ выкуплено'}>
                                      {fmt(r?.buyoutSum ?? 0)}
                                    </span>
                                    <span className="muted" style={{ fontSize: 10.5 }} title={fmtFull(r?.orderSum ?? 0) + ' ₽ заказано'}>
                                      заказы {fmt(r?.orderSum ?? 0)}
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td className="r">
                                <div style={{ display: 'flex', gap: 4, alignItems: 'center', justifyContent: 'flex-end' }}>
                                  <RowMenu
                                    onOpen={() => navigate('/app/products/' + p.id)}
                                    onEdit={() => setModal({ product: p })}
                                    onDelete={() => void remove(p)}
                                  />
                                  <Ic n="chevron" size={14} />
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div
                  className="muted"
                  style={{ padding: '13px 18px', fontSize: 11.5, borderTop: '1px solid var(--line)', lineHeight: 1.55 }}
                >
                  «Ролики» — уникальные ролики за период: ролик с тремя продуктами считается один раз.
                  «Упоминания» — пары ролик × продукт, тот же ролик даёт +1 каждому продукту.
                  Продукты с одинаковым названием у разных брендов не складываются.
                </div>
              </>
            )}
          </div>
        </>
      )}
    </Shell>
  )
}
