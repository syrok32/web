// pdf.ts — minimal client-side PDF generator (no deps). Builds a valid
// single-page A4 PDF from a list of text lines and triggers a download.
// Mock invoices use this so the "PDF" button produces a real file, mirroring
// the CSV export. Cyrillic uses WinAnsi-safe transliteration for the built-in
// Helvetica font (a full embedded font is overkill for a mock receipt).

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
}
function ascii(s: string): string {
  return s
    .split('')
    .map((ch) => {
      const lower = ch.toLowerCase()
      const t = TRANSLIT[lower]
      if (t === undefined) return ch === '₽' ? 'RUB' : ch
      return ch === lower ? t : t.toUpperCase()
    })
    .join('')
    .replace(/[()\\]/g, ' ') // escape PDF string delimiters
}

/** Build a one-page PDF (A4, Helvetica) from text lines and download it. */
export function downloadTextPdf(filename: string, title: string, lines: string[]): void {
  const esc = (s: string) => ascii(s)
  let y = 800
  const content: string[] = []
  content.push('BT', '/F1 18 Tf', `60 ${y} Td`, `(${esc(title)}) Tj`, 'ET')
  y -= 40
  for (const line of lines) {
    content.push('BT', '/F1 11 Tf', `60 ${y} Td`, `(${esc(line)}) Tj`, 'ET')
    y -= 20
  }
  const stream = content.join('\n')

  const objs: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objs.forEach((body, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  offsets.forEach((off) => {
    pdf += String(off).padStart(10, '0') + ' 00000 n \n'
  })
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`

  const blob = new Blob([pdf], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
