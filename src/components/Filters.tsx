// Filters.tsx — soft-pill filter bar + dropdowns + filtering helpers.
// Ported from dark-filters.jsx.

import { useState } from 'react'
import type { Creator, Platform, Video } from '@/data/types'
import { store } from '@/data/store'
import { Ic, Plat, PLAT_MAP } from './ui'

export type Opt = [string, string]

// ── option sets ─────────────────────────────────────────────────────────────
export const FB_PLATFORM: Opt[] = [
  ['all', 'Все площадки'], ['TT', 'TikTok'], ['YT', 'YouTube'], ['IG', 'Instagram'], ['VK', 'VK Видео'], ['TH', 'Threads'], ['LK', 'Likee'], ['DZ', 'Дзен'],
]
export const FB_PARSE: Opt[] = [
  ['all', 'Любой статус'], ['ok', 'Активен'], ['parsing', 'Парсинг'], ['partial', 'Частично'], ['error', 'Ошибка'],
]
// «Всё время» обязателен: лента открывается на 30 днях, и без этого пункта до
// роликов старше месяца нельзя было добраться вообще — «Сбросить» период не
// снимает, а самый широкий вариант был «прошлый месяц».
export const FB_PERIOD: Opt[] = [
  ['today', 'Сегодня'], ['yesterday', 'Вчера'], ['7', '7 дней'], ['30', '30 дней'], ['prev-month', 'Прошлый месяц'],
  ['all', 'Всё время'],
]

const FB_DOT: Record<string, string> = {
  ok: 'var(--good)', parsing: 'var(--accent-2)', partial: 'var(--warn)', error: 'var(--bad)',
}
const FB_ICON: Record<string, string> = {
  Период: 'calendar', Площадка: 'grid', Площадки: 'grid', Статус: 'filter',
  Теги: 'bookmark', Куратор: 'users', Креатор: 'user', Сортировка: 'sort',
}

export function fbCuratorOpts(): Opt[] {
  const set: string[] = []
  store.getCreators().forEach((c) => {
    if (c.curator && !set.includes(c.curator)) set.push(c.curator)
  })
  return [['all', 'Все кураторы'], ...set.map((n): Opt => [n, n])]
}
export function fbCreatorOpts(): Opt[] {
  return [['all', 'Все креаторы'], ...store.getCreators().map((c): Opt => [c.name, c.name])]
}

/** Unique tags across all creators for the tags filter dropdown. */
export function fbTagOpts(): Opt[] {
  const set: string[] = []
  store.getCreators().forEach((c) => c.tags.forEach((t) => { if (!set.includes(t)) set.push(t) }))
  return [['all', 'Все теги'], ...set.sort().map((t): Opt => [t, t])]
}

const fbCreator = (v: Video) => store.getCreators().find((c) => c.name === v.a)
const fbER = (s: string) => parseFloat(String(s).replace('%', '').replace(',', '.')) || 0

// ── filter records ──────────────────────────────────────────────────────────
export interface VideoFilter {
  platform?: string
  creator?: string
  parse?: string
  curator?: string
  tag?: string
  q?: string
}
export interface CreatorFilter {
  platform?: string
  curator?: string
  parse?: string
  tag?: string
  q?: string
}

export function filterVideos(list: Video[], f: VideoFilter, sort?: string): Video[] {
  let r = list.filter((v) => {
    if (f.platform && f.platform !== 'all' && v.pl !== f.platform) return false
    if (f.creator && f.creator !== 'all' && v.a !== f.creator) return false
    if (f.parse && f.parse !== 'all' && v.status !== f.parse) return false
    const cr = fbCreator(v)
    if (f.curator && f.curator !== 'all' && (!cr || cr.curator !== f.curator)) return false
    if (f.tag && f.tag !== 'all' && (!cr || !cr.tags.includes(f.tag))) return false
    if (f.q) {
      const n = f.q.toLowerCase().trim()
      if (!(
        v.ti.toLowerCase().includes(n) ||
        v.a.toLowerCase().includes(n) ||
        (v.pl ? PLAT_MAP[v.pl].name.toLowerCase().includes(n) : false) ||
        (v.description?.toLowerCase().includes(n) ?? false) ||
        (v.art?.toLowerCase().includes(n) ?? false)
      )) return false
    }
    return true
  })
  const by: Record<string, (a: Video, b: Video) => number> = {
    views: (a, b) => (b.views ?? Number.NEGATIVE_INFINITY) - (a.views ?? Number.NEGATIVE_INFINITY),
    likes: (a, b) => b.likes - a.likes,
    shares: (a, b) => b.shares - a.shares,
    comments: (a, b) => b.comments - a.comments,
    er: (a, b) => fbER(b.er) - fbER(a.er),
  }
  if (sort && by[sort]) r = [...r].sort(by[sort])
  return r
}

export function filterCreators(list: Creator[], f: CreatorFilter, sort?: string): Creator[] {
  let r = list.filter((c) => {
    if (f.platform && f.platform !== 'all' && !c.plats.includes(f.platform as Platform)) return false
    if (f.curator && f.curator !== 'all' && c.curator !== f.curator) return false
    if (f.parse && f.parse !== 'all' && c.status !== f.parse) return false
    if (f.tag && f.tag !== 'all' && !c.tags.includes(f.tag)) return false
    if (f.q) {
      const n = f.q.toLowerCase().trim()
      const tagStr = c.tags.join(' ').toLowerCase()
      if (!(c.name.toLowerCase().includes(n) || c.h.toLowerCase().includes(n) || tagStr.includes(n)))
        return false
    }
    return true
  })
  const by: Record<string, (a: Creator, b: Creator) => number> = {
    followers: (a, b) => b.followers - a.followers,
    views: (a, b) => b.views - a.views,
    videos: (a, b) => b.videos - a.videos,
    er: (a, b) => fbER(b.er) - fbER(a.er),
    today: (a, b) => b.today - a.today,
  }
  if (sort && by[sort]) r = [...r].sort(by[sort])
  return r
}

// ── one dropdown filter ─────────────────────────────────────────────────────
export interface FilterControl {
  label: string
  value: string
  options: Opt[]
  onChange: (v: string) => void
  icon?: string
  alignRight?: boolean
}
interface FilterDropProps extends FilterControl {
  open: string | null
  setOpen: (v: string | null) => void
}

export function FilterDrop({ label, value, options, onChange, open, setOpen, icon, alignRight }: FilterDropProps) {
  const cur = options.find((o) => o[0] === value)
  const active = value != null && value !== 'all'
  const id = label || icon + ':drop'
  const ic = icon || FB_ICON[label] || 'filter'
  return (
    <div style={{ position: 'relative' }}>
      <button className={'fpill' + (active ? ' on' : '')} onClick={() => setOpen(open === id ? null : id)}>
        <span className="fp-ic">
          <Ic n={ic} size={13} />
        </span>
        {label && <span className="fp-label">{label}</span>}
        {active && cur && <span className="fp-val">{cur[1]}</span>}
        <span className="fp-chev">
          <Ic n="chevDn" size={11} />
        </span>
      </button>
      {open === id && (
        <div className={'fpop' + (alignRight ? ' right' : '')}>
          {options.map(([v, l]) => (
            <button
              key={v}
              className={'fopt' + (v === value ? ' sel' : '')}
              onClick={() => {
                onChange(v)
                setOpen(null)
              }}
            >
              {FB_DOT[v] && <span className="fo-dot" style={{ background: FB_DOT[v] }} />}
              <span>{l}</span>
              {v === value && (
                <span className="fo-check">
                  <Ic n="check" size={13} />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── multi-select platform pill ──────────────────────────────────────────────
export function PlatformPill({
  value,
  onChange,
  open,
  setOpen,
  alignRight,
}: {
  value: Platform[]
  onChange: (v: Platform[]) => void
  open: string | null
  setOpen: (v: string | null) => void
  alignRight?: boolean
}) {
  const id = 'platmulti'
  const all: Platform[] = ['TT', 'YT', 'IG', 'VK', 'TH', 'LK', 'DZ']
  const sel = value && value.length ? value : all
  const isAll = sel.length === all.length
  const toggle = (p: Platform) => {
    if (isAll) {
      onChange([p])
      return
    }
    const next = sel.includes(p) ? sel.filter((x) => x !== p) : [...sel, p]
    onChange(next.length === 0 ? all : next)
  }
  return (
    <div style={{ position: 'relative' }}>
      <button className={'fpill' + (!isAll ? ' on' : '')} onClick={() => setOpen(open === id ? null : id)}>
        <span className="fp-ic">
          <Ic n="grid" size={13} />
        </span>
        <span className="fp-label">Площадки</span>
        <span className="fp-count">{isAll ? 'все' : sel.length}</span>
        <span className="fp-chev">
          <Ic n="chevDn" size={11} />
        </span>
      </button>
      {open === id && (
        <div className={'fpop' + (alignRight ? ' right' : '')} style={{ minWidth: 220 }}>
          <button className={'fopt' + (isAll ? ' sel' : '')} onClick={() => onChange(all)}>
            <span style={{ display: 'inline-flex', width: 16 }}>
              <Ic n="grid" size={13} />
            </span>
            <span>Все площадки</span>
            {isAll && (
              <span className="fo-check">
                <Ic n="check" size={13} />
              </span>
            )}
          </button>
          <div className="fpop-sec">Выбрать площадки</div>
          {all.map((p) => {
            const on = !isAll && sel.includes(p)
            return (
              <button key={p} className={'fopt' + (on ? ' sel' : '')} onClick={() => toggle(p)}>
                <Plat p={p} />
                <span>{PLAT_MAP[p].name}</span>
                <span className="fo-check" style={{ opacity: on ? 1 : 0.18 }}>
                  <Ic n="check" size={13} />
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── date-range picker (по образцу Метрики: режимы + пресеты + календарь) ────
export interface DateRange {
  /** ISO yyyy-mm-dd */
  from: string
  /** ISO yyyy-mm-dd */
  to: string
  /** подпись в пилле: «30 дней», «1 июл – 12 июл», «июль 2026» */
  label: string
  /** длина диапазона в днях */
  days: number
}

const isoDay = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}
const fmtDay = (d: Date) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace(/\./g, '')

/** Диапазон «последние N дней», заканчивается сегодня. */
export function makeRange(days: number, label?: string): DateRange {
  const to = new Date()
  const from = new Date()
  from.setDate(to.getDate() - (days - 1))
  return { from: isoDay(from), to: isoDay(to), label: label ?? `${days} дней`, days }
}

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const RANGE_PRESETS: Array<[number, string]> = [[7, '7 дней'], [30, '30 дней'], [90, '90 дней'], [365, '365 дней']]

export function DateRangePill({
  value,
  onChange,
  open,
  setOpen,
  alignRight,
}: {
  value: DateRange
  onChange: (r: DateRange) => void
  open: string | null
  setOpen: (v: string | null) => void
  alignRight?: boolean
}) {
  const id = 'daterange'
  const [mode, setMode] = useState<'day' | 'week' | 'month'>('day')
  // первый день отображаемого месяца
  const [view, setView] = useState(() => { const d = new Date(); d.setDate(1); return d })
  // первая граница диапазона (режим «День»)
  const [pending, setPending] = useState<string | null>(null)
  const todayIso = isoDay(new Date())

  const apply = (a: Date, b: Date, label: string) => {
    const days = Math.round((b.getTime() - a.getTime()) / 864e5) + 1
    onChange({ from: isoDay(a), to: isoDay(b), label, days })
    setPending(null)
    setOpen(null)
  }
  const pick = (d: Date) => {
    if (mode === 'week') {
      const start = new Date(d); start.setDate(d.getDate() - ((d.getDay() + 6) % 7))
      const end = new Date(start); end.setDate(start.getDate() + 6)
      apply(start, end, `${fmtDay(start)} – ${fmtDay(end)}`)
    } else if (mode === 'month') {
      const start = new Date(d.getFullYear(), d.getMonth(), 1)
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0)
      apply(start, end, start.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', ''))
    } else if (!pending) {
      setPending(isoDay(d))
    } else {
      let a = new Date(pending)
      let b = d
      if (b.getTime() < a.getTime()) [a, b] = [b, a]
      apply(a, b, `${fmtDay(a)} – ${fmtDay(b)}`)
    }
  }

  // сетка месяца: понедельник — первый день недели
  const first = new Date(view.getFullYear(), view.getMonth(), 1)
  const lead = (first.getDay() + 6) % 7
  const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()
  const cells: Array<Date | null> = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1)),
  ]
  const inRange = (d: Date) => {
    const i = isoDay(d)
    return pending ? i === pending : i >= value.from && i <= value.to
  }
  const monthTitle = view.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '')

  return (
    <div style={{ position: 'relative' }}>
      <button className={'fpill on'} onClick={() => setOpen(open === id ? null : id)}>
        <span className="fp-ic">
          <Ic n="calendar" size={13} />
        </span>
        <span className="fp-label">Период</span>
        <span className="fp-val">{value.label}</span>
        <span className="fp-chev">
          <Ic n="chevDn" size={11} />
        </span>
      </button>
      {open === id && (
        <div className={'fpop' + (alignRight ? ' right' : '')} style={{ minWidth: 292, padding: 14 }}>
          <div className="tabs" style={{ marginBottom: 10 }}>
            {([['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц']] as const).map(([m, l]) => (
              <button key={m} className={mode === m ? 'on' : ''} onClick={() => { setMode(m); setPending(null) }}>
                {l}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
            {RANGE_PRESETS.map(([n, l]) => (
              <button
                key={n}
                className="chip"
                style={{ height: 26, fontSize: 11, cursor: 'pointer', borderColor: value.label === l ? 'var(--accent)' : undefined }}
                onClick={() => { onChange(makeRange(n, l)); setPending(null); setOpen(null) }}
              >
                {l}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <button type="button" className="iconbtn" style={{ width: 26, height: 26, transform: 'rotate(180deg)' }} aria-label="Предыдущий месяц"
              onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}>
              <Ic n="chevron" size={12} />
            </button>
            <span style={{ fontSize: 13, fontWeight: 600, textTransform: 'capitalize' }}>{monthTitle}</span>
            <button type="button" className="iconbtn" style={{ width: 26, height: 26 }} aria-label="Следующий месяц"
              onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}>
              <Ic n="chevron" size={12} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, marginBottom: 4 }}>
            {WEEKDAYS.map((w, i) => (
              <span key={w} style={{ fontSize: 10, textAlign: 'center', color: i >= 5 ? 'var(--bad)' : 'var(--ink-4)', padding: '2px 0' }}>{w}</span>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2 }}>
            {cells.map((d, i) => {
              if (!d) return <span key={'e' + i} />
              const wd = (d.getDay() + 6) % 7
              const sel = inRange(d)
              const today = isoDay(d) === todayIso
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => pick(d)}
                  style={{
                    padding: '5px 0', fontSize: 12, borderRadius: 8, cursor: 'pointer',
                    border: today ? '1px solid var(--accent)' : '1px solid transparent',
                    background: sel ? 'var(--accent-soft)' : 'none',
                    color: sel ? 'var(--accent-2)' : wd >= 5 ? 'var(--bad)' : 'var(--ink-2)',
                    fontWeight: sel || today ? 600 : 400,
                  }}
                >
                  {d.getDate()}
                </button>
              )
            })}
          </div>
          {mode === 'day' && (
            <div className="muted" style={{ fontSize: 10.5, marginTop: 8 }}>
              {pending ? 'Теперь выберите конец диапазона' : 'Клик — начало диапазона, второй клик — конец'}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── multi-select tags pill (теги из реальной базы: store.getCreators()) ─────
export function TagsPill({
  value,
  onChange,
  open,
  setOpen,
  alignRight,
}: {
  /** выбранные теги; пустой массив = «все теги» */
  value: string[]
  onChange: (v: string[]) => void
  open: string | null
  setOpen: (v: string | null) => void
  alignRight?: boolean
}) {
  const id = 'tagmulti'
  const all: string[] = []
  store.getCreators().forEach((c) => c.tags.forEach((t) => { if (!all.includes(t)) all.push(t) }))
  all.sort()
  const isAll = value.length === 0
  const toggle = (t: string) => {
    onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t])
  }
  return (
    <div style={{ position: 'relative' }}>
      <button className={'fpill' + (!isAll ? ' on' : '')} onClick={() => setOpen(open === id ? null : id)}>
        <span className="fp-ic">
          <Ic n="bookmark" size={13} />
        </span>
        <span className="fp-label">Теги</span>
        <span className="fp-count">{isAll ? 'все' : value.length}</span>
        <span className="fp-chev">
          <Ic n="chevDn" size={11} />
        </span>
      </button>
      {open === id && (
        <div className={'fpop' + (alignRight ? ' right' : '')} style={{ minWidth: 220 }}>
          <button className={'fopt' + (isAll ? ' sel' : '')} onClick={() => onChange([])}>
            <span style={{ display: 'inline-flex', width: 16 }}>
              <Ic n="bookmark" size={13} />
            </span>
            <span>Все теги</span>
            {isAll && (
              <span className="fo-check">
                <Ic n="check" size={13} />
              </span>
            )}
          </button>
          {all.length > 0 && <div className="fpop-sec">Выбрать теги</div>}
          {all.length === 0 && (
            <div className="muted" style={{ fontSize: 12, padding: '8px 12px' }}>
              Тегов пока нет — добавьте их креаторам.
            </div>
          )}
          {all.map((t) => {
            const on = value.includes(t)
            return (
              <button key={t} className={'fopt' + (on ? ' sel' : '')} onClick={() => toggle(t)}>
                <span>{t}</span>
                <span className="fo-check" style={{ opacity: on ? 1 : 0.18 }}>
                  <Ic n="check" size={13} />
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── filter bar ──────────────────────────────────────────────────────────────
export function FilterBar({
  q,
  onQ,
  placeholder,
  controls = [],
  sort,
  sortOptions,
  onSort,
  count,
  total,
  onReset,
}: {
  q?: string
  onQ?: (v: string) => void
  placeholder?: string
  controls?: FilterControl[]
  sort?: string
  sortOptions?: Opt[]
  onSort?: (v: string) => void
  count?: number
  total?: number
  onReset?: () => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const anyActive =
    (q && q.length) ||
    controls.some((c) => c.value && c.value !== 'all') ||
    (sort && sortOptions && sort !== sortOptions[0][0])
  return (
    <div className="filterrow">
      {open != null && <div onClick={() => setOpen(null)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 9,
          flexWrap: 'wrap',
          position: 'relative',
          zIndex: 30,
          width: '100%',
        }}
      >
        {onQ && (
          <label className="vsearch" style={{ flex: '1 1 220px', minWidth: 190, height: 38, borderRadius: 999 }}>
            <Ic n="search" size={14} />
            <input value={q} onChange={(e) => onQ(e.target.value)} placeholder={placeholder || 'Поиск…'} />
            {q && (
              <button className="vsearch-clear" onClick={() => onQ('')}>
                ×
              </button>
            )}
          </label>
        )}
        {controls.map((ctl) => (
          <FilterDrop key={ctl.label} {...ctl} open={open} setOpen={setOpen} />
        ))}
        <div style={{ flex: 1 }} />
        {count != null && (
          <span className="num muted" style={{ fontSize: 12 }}>
            {count}
            {total != null ? ' из ' + total : ''}
          </span>
        )}
        {sortOptions && onSort && (
          <FilterDrop
            label="Сортировка"
            value={sort ?? sortOptions[0][0]}
            options={sortOptions}
            onChange={onSort}
            open={open}
            setOpen={setOpen}
            icon="sort"
            alignRight
          />
        )}
        {anyActive && onReset && (
          <button className="fpill" onClick={onReset}>
            <span className="fp-ic">
              <Ic n="cross" size={11} />
            </span>
            <span className="fp-label">Сбросить</span>
          </button>
        )}
      </div>
    </div>
  )
}
