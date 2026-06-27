// exportCsv.ts — build a CSV from rows and trigger a client-side download.
// Used by every Экспорт / Выгрузка / «Все счета» / PDF→CSV action.

export interface CsvColumn<T> {
  key: keyof T & string
  label: string
}

function esc(value: unknown): string {
  const s = value == null ? '' : String(value)
  return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

export function exportCsv<T extends object>(filename: string, columns: CsvColumn<T>[], rows: readonly T[]): void {
  const head = columns.map((c) => esc(c.label)).join(';')
  const body = rows.map((r) => columns.map((c) => esc(r[c.key])).join(';')).join('\n')
  const csv = '﻿' + head + '\n' + body // BOM so Excel reads UTF-8
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : filename + '.csv'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
