// Status.tsx — parse-status pills, status chips, and the image-free VideoMini card.
// Ported from dark-components.jsx + dark-data.jsx.

import type { ParseState } from '@/lib/format'
import { fmt, fmtFull } from '@/lib/format'
import type { Video } from '@/data/types'
import { Ic } from './Icon'
import { Plat, PLAT_MAP } from './Platform'

// ── Parse status pill ───────────────────────────────────────────────────────
export function ParseStatus({ s, t }: { s: ParseState | string; t?: string }) {
  const map: Record<string, { c: string; txt: string }> = {
    ok: { c: 'ok', txt: t || 'Обновлено' },
    parsing: { c: 'parsing', txt: t || 'Парсинг…' },
    partial: { c: 'partial', txt: t || 'Частично' },
    error: { c: 'error', txt: t || 'Ошибка' },
    queued: { c: 'queued', txt: t || 'В очереди' },
  }
  const m = map[s] ?? map.ok
  return (
    <span className={'ps ' + m.c}>
      <span className="dot" />
      {m.txt}
    </span>
  )
}

// ── Status chip (creator / worker tables) ───────────────────────────────────
export function statusChip(s: string) {
  if (s === 'ok')
    return (
      <span className="chip good">
        <span className="dot" />
        Активен
      </span>
    )
  if (s === 'parsing')
    return (
      <span className="chip">
        <span className="ring" style={{ width: 11, height: 11 }} />
        Парсинг
      </span>
    )
  if (s === 'partial')
    return (
      <span className="chip" style={{ color: '#FFC85A' }}>
        <span className="dot" />
        Частично
      </span>
    )
  if (s === 'error')
    return (
      <span className="chip bad">
        <span className="dot" />
        Ошибка
      </span>
    )
  return <span className="chip muted">—</span>
}

// ── VideoMini (image-free video card — used everywhere) ─────────────────────
export function VideoMini({ v }: { v: Video }) {
  return (
    <div className="vmini">
      <div className="vmini-top">
        <span className="vmini-plat">
          {v.pl ? (
            <>
              <Plat p={v.pl} />
              {PLAT_MAP[v.pl].name}
            </>
          ) : (
            <span className="muted" title="Площадку определить не удалось">—</span>
          )}
        </span>
        <span className="vmini-dur num">{v.dur}</span>
      </div>
      <div className="vmini-title">{v.ti}</div>
      <div className="vmini-by">
        {v.a} · {v.d}
      </div>
      <div className="vmini-foot">
        {/* Три метрики в одну строку узкой карточки — компактно, как везде в
            чартах/визуальных элементах; точное число доступно под курсором. */}
        <span className="num" title={fmtFull(v.views) + ' просмотров'}>
          <Ic n="eye" size={11} /> {fmt(v.views)}
        </span>
        <span className="num" title={fmtFull(v.likes) + ' лайков'}>
          <Ic n="heart" size={11} /> {fmt(v.likes)}
        </span>
        <span className="num" title={fmtFull(v.shares) + ' репостов'}>
          <Ic n="share" size={11} /> {fmt(v.shares)}
        </span>
        <span className="chip accent" style={{ height: 18, fontSize: 10, marginLeft: 'auto' }}>
          {v.er}
        </span>
      </div>
    </div>
  )
}
