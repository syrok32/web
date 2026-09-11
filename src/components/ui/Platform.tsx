// Platform.tsx — real brand glyphs + colour map for each social platform.
// Ported from dark-components.jsx.

import type { ReactNode } from 'react'
import type { PlatformOrChannel } from '@/data/types'

type GlyphFn = (s: number) => ReactNode

export const PLAT_GLYPH: Record<string, GlyphFn> = {
  YT: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#fff">
      <path d="M21.6 7.2a2.5 2.5 0 0 0-1.77-1.77C18.25 5 12 5 12 5s-6.25 0-7.83.43A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.77 1.77C5.75 19 12 19 12 19s6.25 0 7.83-.43a2.5 2.5 0 0 0 1.77-1.77A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z" />
    </svg>
  ),
  TT: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#fff">
      <path d="M16.6 5.8a4.3 4.3 0 0 1-2.5-3.8h-3v12.1a2.6 2.6 0 1 1-2.6-2.6c.27 0 .53.04.78.12V8.5a5.7 5.7 0 0 0-.78-.06A5.6 5.6 0 1 0 14.1 14V8.3a7.3 7.3 0 0 0 4.3 1.4V6.6a4.3 4.3 0 0 1-1.8-.8z" />
    </svg>
  ),
  IG: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1.2" fill="#fff" stroke="none" />
    </svg>
  ),
  VK: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#fff">
      <path d="M13.2 17c-5.06 0-7.94-3.47-8.06-9.24h2.54c.08 4.24 1.95 6.03 3.43 6.4V7.76h2.39v3.66c1.46-.16 3-1.82 3.5-3.66h2.39a7.06 7.06 0 0 1-3.23 4.62c1.77.86 2.93 2.45 3.5 4.62h-2.63c-.45-1.6-1.4-2.84-3.03-3.03V17z" />
    </svg>
  ),
  TG: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#fff">
      <path d="M21.5 4.3 3.3 11.3c-1 .4-1 1.4-.2 1.7l4.6 1.4 1.8 5.6c.2.6.4.6.8.6l2.5-2.3 4.5 3.3c.8.4 1.4.2 1.6-.8l2.9-13.6c.3-1.2-.5-1.8-1.8-1.5zM8.5 14l9-5.6c.4-.3.8-.1.5.2l-7.3 6.6-.3 3z" />
    </svg>
  ),
  LK: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#fff">
      <path d="M12 20.5 4.2 12.9a4.9 4.9 0 0 1 0-7 4.9 4.9 0 0 1 6.9 0l.9.9.9-.9a4.9 4.9 0 0 1 6.9 7z" />
    </svg>
  ),
  DZ: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#fff">
      <path d="M12 2c.2 5.4 4.6 9.8 10 10-5.4.2-9.8 4.6-10 10-.2-5.4-4.6-9.8-10-10 5.4-.2 9.8-4.6 10-10z" />
    </svg>
  ),
  TH: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#fff">
      <path d="M16.5 11.4c-.1-.05-.2-.1-.3-.14-.18-3.2-1.95-5.04-4.9-5.06-1.8-.01-3.3.75-4.2 2.18l1.64 1.12c.68-1.02 1.73-1.24 2.55-1.24 1.5.01 2.42.85 2.66 2.4-.66-.11-1.36-.14-2.1-.09-2.45.14-4.03 1.57-3.92 3.56.06 1.01.56 1.88 1.42 2.45.72.48 1.65.71 2.62.66 1.27-.07 2.27-.56 2.96-1.45.53-.68.86-1.55 1.01-2.66.6.36 1.05.84 1.3 1.42.42 1 .45 2.64-.89 3.98-1.17 1.17-2.58 1.68-4.71 1.69-2.37-.02-4.16-.78-5.32-2.26C5.5 16.31 4.95 14.4 4.93 12c.02-2.4.57-4.31 1.65-5.68C7.74 4.84 9.53 4.08 11.9 4.06c2.39.02 4.2.78 5.39 2.27.58.73 1.02 1.65 1.31 2.74l1.92-.51c-.35-1.34-.9-2.5-1.65-3.44C17.33 3.18 14.94 2.13 11.9 2.11h-.01c-3.03.02-5.39 1.07-7.01 3.13C3.43 7.07 2.74 9.34 2.72 12v.01c.02 2.66.71 4.93 2.16 6.76 1.62 2.06 3.98 3.11 7.01 3.13h.01c2.7-.02 4.6-.73 6.16-2.3 2.05-2.04 1.99-4.6 1.31-6.17-.48-1.13-1.4-2.05-2.88-2.96zm-4.65 5.5c-1.07.06-2.18-.42-2.24-1.48-.04-.78.56-1.65 2.3-1.75.2-.01.4-.02.59-.02.63 0 1.22.06 1.76.18-.2 2.5-1.38 3-2.41 3.07z" />
    </svg>
  ),
}

export const PLAT_MAP: Record<string, { bg: string; name: string }> = {
  YT: { bg: '#FF0033', name: 'YouTube' },
  TT: { bg: '#000', name: 'TikTok' },
  IG: { bg: 'linear-gradient(135deg,#FEDA75,#FA7E1E 28%,#D62976 58%,#962FBF 80%,#4F5BD5)', name: 'Instagram' },
  VK: { bg: '#0077FF', name: 'VK Видео' },
  TG: { bg: 'linear-gradient(135deg,#2AABEE,#229ED9)', name: 'Telegram' },
  TH: { bg: '#000', name: 'Threads' },
  LK: { bg: 'linear-gradient(135deg,#FF4F9A,#FF8A3D)', name: 'Likee' },
  DZ: { bg: '#1B1B1F', name: 'Дзен' },
}

export interface PlatProps {
  /** null — площадку определить не удалось; рисуем «—», а не выдуманный бейдж. */
  p: PlatformOrChannel | string | null
  lg?: boolean
}

/** Имя площадки для текста; при неизвестной/отсутствующей — честное «—». */
export function platName(p: string | null | undefined): string {
  return (p && PLAT_MAP[p]?.name) || p || '—'
}

export function Plat({ p, lg }: PlatProps) {
  // Подставлять площадку по умолчанию нельзя: бейдж TikTok на ролике YouTube —
  // это враньё в интерфейсе. Нет данных — показываем прочерк.
  if (!p) {
    return (
      <span className="muted" title="Площадку определить не удалось">
        —
      </span>
    )
  }
  const it = PLAT_MAP[p] ?? { bg: '#444', name: p }
  const g = PLAT_GLYPH[p]
  const s = lg ? 16 : 12
  return (
    <span className={'plat' + (lg ? ' lg' : '')} style={{ background: it.bg }}>
      {g ? g(s) : p}
    </span>
  )
}
