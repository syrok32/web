/** Accept only browser-safe external HTTP(S) URLs supplied by the backend. */
export function safeExternalHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const parsed = new URL(value.trim())
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    if (parsed.username || parsed.password) return null
    return parsed.href
  } catch {
    return null
  }
}

/** Login return target: only a local authenticated route, never another origin. */
export function safeInternalReturnPath(value: unknown, fallback = '/app/dashboard'): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return fallback
  const rawPath = value.split(/[?#]/, 1)[0]
  // React Router 6 treats backslashes as separators in some navigation paths.
  // Reject raw and encoded separators before URL normalization to avoid an
  // internal-looking path becoming protocol-relative after decoding.
  if (/\\|%(?:2f|5c)/i.test(rawPath)) return fallback
  try {
    const parsed = new URL(value, 'https://smip.internal')
    if (parsed.origin !== 'https://smip.internal') return fallback
    if (!(parsed.pathname.startsWith('/app/') || parsed.pathname === '/app' || parsed.pathname === '/portal' || parsed.pathname.startsWith('/portal/'))) return fallback
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}
