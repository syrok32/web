// format.ts — shared number formatting helpers.

export type ParseState = 'ok' | 'parsing' | 'partial' | 'error' | 'queued'

/**
 * Состояние сбора площадки для значка.
 *
 * Раньше и кабинет, и портал считали его по `is_active`, то есть по тому,
 * не убрана ли площадка в архив. Только что подключённая площадка, по которой
 * сбор ни разу не проходил, получала зелёное «Обновлено»: креатору сообщали,
 * что его данные свежие, когда их не собирали вовсе.
 */
export function accountParseState(a: { status: string; parsingStatus: string }): ParseState {
  if (a.status !== 'active') return 'error'
  if (a.parsingStatus === 'parsing') return 'parsing'
  if (a.parsingStatus === 'pending') return 'queued'
  if (a.parsingStatus === 'error') return 'error'
  return 'ok'
}

/** Parse a price string to a number: "7 900 ₽" → 7900, "0 ₽" → 0. */
export function priceNum(s: string): number {
  return Number(String(s).replace(/[^\d]/g, '')) || 0
}

/** RU plural: plural(1,'креатор','креатора','креаторов') → «креатор». */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100
  const d = abs % 10
  if (abs > 10 && abs < 20) return many
  if (d === 1) return one
  if (d >= 2 && d <= 4) return few
  return many
}

/** Compact number: 1 234 → "1234", 8.4M → "8,4M" (RU decimal comma). */
export function fmt(n: number | null | undefined): string {
  if (n == null) return '—'
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace('.', ',') + 'K'
  return String(n)
}

/** Full number, no rounding, RU thousands separators: 38400000 → "38 400 000". */
export function fmtFull(n: number | null | undefined): string {
  if (n == null) return '—'
  return Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ')
}

/**
 * Split a formatted stat into its numeric head and unit tail so the unit can be
 * rendered quieter/smaller: "38,4M" → ["38,4", "M"], "7,2%" → ["7,2", "%"],
 * "+0,3 пп" → ["+0,3", " пп"], "1 248" → ["1 248", ""].
 * The head keeps digits, RU/EN decimal separators, spaces and a leading sign.
 */
export function splitUnit(s: string): [head: string, unit: string] {
  const m = String(s).match(/^([+\-−]?[\d\s .,]+)(.*)$/)
  if (!m) return [String(s), '']
  return [m[1], m[2]]
}

/**
 * Отзывчивый размер шрифта для героя-KPI, который показывает точное число
 * (fmtFull), а не «8,4M»: у длинного значения («407 207 738») ровно тот же
 * набор цифр, что и у короткого («0»), может не влезть в узкую карточку на
 * фиксированном кегле — вместо аккуратного текста получался обрез соседней
 * ячейкой. Требует `container-type: inline-size` на самой карточке (cqi
 * считается от её ширины, а не от вьюпорта), рассчитывается по факту длины
 * конкретного значения, не по «среднему» случаю.
 */
export function kpiFontSize(value: string, opts?: { max?: number; min?: number }): string {
  const max = opts?.max ?? 36
  const min = opts?.min ?? 16
  const len = value.length || 1
  return `clamp(${min}px, ${(100 / (len * 0.62)).toFixed(2)}cqi, ${max}px)`
}

/**
 * Reach formatter — keeps reference precision (30,7M · 6,66M · 980K),
 * unlike fmt() which rounds 10M+.
 */
export function fmtR(n: number): string {
  if (n >= 1e6) {
    const m = n / 1e6
    return (m >= 10 ? m.toFixed(1) : m.toFixed(2)).replace('.', ',') + 'M'
  }
  if (n >= 1e3) return Math.round(n / 1e3) + 'K'
  return String(n)
}
