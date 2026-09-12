// schedule.ts — общие подписи расписания сбора (F4.3, ADR-008).
// Дни недели нумеруются как в API: 1 = понедельник … 7 = воскресенье.

import type { Schedule } from '@/data/types'

export const DAY_LABELS: Array<[number, string]> = [
  [1, 'Пн'],
  [2, 'Вт'],
  [3, 'Ср'],
  [4, 'Чт'],
  [5, 'Пт'],
  [6, 'Сб'],
  [7, 'Вс'],
]

const dayLabel = (day: number) => DAY_LABELS.find(([d]) => d === day)?.[1] ?? String(day)

/** «2026-09-13T03:00:00Z» → «13.09 в 06:00» в часовом поясе браузера. */
export function fmtNextRun(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} в ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Короткая подпись правила: «каждый день в 06:00», «Пн, Ср в 09:30», «выключен». */
export function scheduleSummary(s: Schedule | null | undefined): string {
  if (!s || !s.enabled) return 'выключен'
  if (s.frequency === 'manual') return 'только вручную'
  if (s.frequency === 'weekly') {
    const days = s.days.length ? s.days.map(dayLabel).join(', ') : 'дни не выбраны'
    return `${days} в ${s.time}`
  }
  return `каждый день в ${s.time}`
}
