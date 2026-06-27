export function parseWbArticles(raw: string): { valid: string[]; invalid: string[] } {
  const tokens = raw.split(/[\s,;]+/).filter(Boolean)
  const valid: string[] = []
  const invalid: string[] = []
  tokens.forEach((t) =>
    /^ww\d+$/.test(t) || /^\d{6,12}$/.test(t) ? valid.push(t) : invalid.push(t)
  )
  return { valid, invalid }
}
