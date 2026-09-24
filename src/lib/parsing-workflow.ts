import type { Platform } from '@/data/types'
import { safeApiErrorMessage } from '@/lib/safe-errors'

export const MAX_TARGET_URLS = 20

export const PLATFORM_HOSTS: Record<Platform, readonly string[]> = {
  TT: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
  YT: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
  IG: ['instagram.com', 'www.instagram.com'],
  VK: ['vk.com', 'www.vk.com', 'vk.ru', 'www.vk.ru'],
  TH: ['threads.net', 'www.threads.net', 'threads.com', 'www.threads.com'],
  LK: ['likee.video', 'www.likee.video', 'l.likee.video'],
  DZ: ['dzen.ru', 'www.dzen.ru', 'zen.yandex.ru'],
}

const YOUTUBE_NON_PROFILE_PATHS = new Set(['embed', 'live', 'playlist', 'results', 'shorts', 'watch'])
const INSTAGRAM_NON_PROFILE_PATHS = new Set(['accounts', 'direct', 'explore', 'p', 'reel', 'reels', 'stories', 'tv'])
const VK_SECTION_PATHS = new Set(['clips', 'video', 'audio', 'wall', 'photo', 'im', 'feed'])
const DZEN_NON_CHANNEL_PATHS = new Set(['a', 'b', 'video', 'shorts', 'news', 'articles', 'search', 'suite', 'feed', 'topic', 't'])
const DZEN_CHANNEL_ID = /^[0-9a-f]{24}$/i
const VK_CONTENT_ID = /^(?:album|article|clip|market|photo|podcast|story|topic|video|wall)-?\d+_\d+(?:_[a-z\d]+)?$/i
const VK_SECTION_CONTENT_ID = /^-?\d+_\d+(?:_[a-z\d]+)?$/i

const rawAuthority = (value: string): string | null =>
  /^[a-z][a-z\d+.-]*:\/\/([^/?#]*)/i.exec(value.trim())?.[1] ?? null

const rawPathname = (value: string): string | null =>
  /^[a-z][a-z\d+.-]*:\/\/[^/?#]*([^?#]*)/i.exec(value.trim())?.[1] ?? null

function safeHttpUrl(value: string): URL | null {
  const trimmed = value.trim()
  if ([...trimmed].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) return null
  const authority = rawAuthority(trimmed)
  if (!authority) return null
  if (authority.includes('@')) return null
  const hostAndPort = authority.slice(authority.lastIndexOf('@') + 1)
  // URL normalizes explicit :80/:443 to an empty `port`, so reject the raw
  // authority before parsing as well as non-default ports after parsing.
  if (/:\d*$/.test(hostAndPort)) return null
  try {
    const parsed = new URL(trimmed)
    if (!['https:', 'http:'].includes(parsed.protocol)) return null
    if (parsed.username || parsed.password || parsed.port) return null
    return parsed
  } catch {
    return null
  }
}

function platformForExactHost(hostname: string, table: Record<Platform, readonly string[]>): Platform | null {
  const normalized = hostname.toLowerCase()
  for (const [platform, hosts] of Object.entries(table) as Array<[Platform, readonly string[]]>) {
    if (hosts.includes(normalized)) return platform
  }
  return null
}

export function platformForUrl(value: string): Platform | null {
  const parsed = safeHttpUrl(value)
  return parsed ? platformForExactHost(parsed.hostname, PLATFORM_HOSTS) : null
}

/** Detect only supported profile/channel URLs; content links belong to target_urls. */
export function profilePlatformForUrl(value: string): Platform | null {
  const unnormalizedPath = rawPathname(value)
  if (unnormalizedPath === null) return null
  for (const segment of unnormalizedPath.split('/')) {
    let decodedSegment: string
    try {
      decodedSegment = decodeURIComponent(segment)
    } catch {
      return null
    }
    if (decodedSegment === '.' || decodedSegment === '..') return null
  }
  const parsed = safeHttpUrl(value)
  if (!parsed) return null
  const rawPath = value.trim().split(/[?#]/, 1)[0]
  const foldedPath = parsed.pathname.toLowerCase()
  // WHATWG URL parsing normalizes raw backslashes and preserves encoded path
  // separators. Reject both before checking account path shapes so content
  // paths cannot be smuggled into a single apparent username segment.
  if (rawPath.includes('\\') || foldedPath.includes('%2f') || foldedPath.includes('%5c')) return null
  let decodedPath: string
  try {
    decodedPath = decodeURIComponent(parsed.pathname)
  } catch {
    return null
  }
  if ([...decodedPath].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) return null
  const platform = platformForExactHost(parsed.hostname, PLATFORM_HOSTS)
  if (!platform) return null
  const parts = decodedPath.split('/').filter(Boolean)
  if (parts.length === 0) return null
  const first = parts[0].toLowerCase()

  const hostname = parsed.hostname.toLowerCase()
  if (platform === 'TT') {
    if (!['tiktok.com', 'www.tiktok.com'].includes(hostname)) return null
    return parts.length === 1 && first.startsWith('@') && first.length > 1 ? platform : null
  }
  if (platform === 'TH') {
    return parts.length === 1 && first.startsWith('@') && first.length > 1 ? platform : null
  }
  if (platform === 'YT') {
    if (hostname === 'youtu.be') return null
    if (YOUTUBE_NON_PROFILE_PATHS.has(first)) return null
    if (['channel', 'c', 'user'].includes(first)) {
      return parts.length === 2 && parts[1].length > 0 ? platform : null
    }
    return parts.length === 1 && first.startsWith('@') && first.length > 1 ? platform : null
  }
  if (platform === 'IG') {
    return parts.length === 1 && !INSTAGRAM_NON_PROFILE_PATHS.has(first) ? platform : null
  }
  if (platform === 'VK') {
    if (VK_CONTENT_ID.test(first) || ['away.php', 'share.php'].includes(first)) return null
    if (!VK_SECTION_PATHS.has(first)) return parts.length === 1 ? platform : null
    const sectionProfile = parts[1]?.replace(/^@/, '') ?? ''
    return parts.length === 2
      && sectionProfile.length > 0
      && !VK_SECTION_CONTENT_ID.test(sectionProfile)
      && !VK_CONTENT_ID.test(sectionProfile)
      ? platform
      : null
  }
  if (platform === 'LK') {
    if (hostname === 'l.likee.video') return null
    return parts.length === 1 && first.startsWith('@') && first.length > 1 ? platform : null
  }
  if (platform === 'DZ') {
    const dzenParts = first === 'media' && parts.length > 1 ? parts.slice(1) : parts
    const channel = dzenParts[0]?.toLowerCase()
    if (!channel || channel === 'media') return null
    if (channel === 'id') return dzenParts[1] && DZEN_CHANNEL_ID.test(dzenParts[1]) ? platform : null
    return DZEN_NON_CHANNEL_PATHS.has(channel) ? null : platform
  }
  return platform
}

export function validateTargetUrls(platform: Platform, values: readonly string[]): string[] {
  if (values.length > MAX_TARGET_URLS) throw new Error(`Можно указать не более ${MAX_TARGET_URLS} ссылок`)
  const normalized: string[] = []
  for (const raw of values) {
    const value = raw.trim()
    if (!value) continue
    let parsed: URL
    try {
      parsed = new URL(value)
    } catch {
      throw new Error(`Некорректный URL: ${value}`)
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Ссылки должны использовать http или https')
    }
    const authority = rawAuthority(value)
    if (parsed.username || parsed.password || authority?.includes('@')) throw new Error('URL не должен содержать учётные данные')
    const hostAndPort = authority?.slice((authority.lastIndexOf('@') ?? -1) + 1) ?? ''
    if (parsed.port || /:\d*$/.test(hostAndPort)) throw new Error('URL не должен содержать нестандартный порт')
    const detected = platformForUrl(value)
    if (!detected) throw new Error(`Hostname ссылки не поддерживается: ${parsed.hostname}`)
    if (detected !== platform) throw new Error(`Ссылка не соответствует площадке аккаунта (${platform})`)
    parsed.hash = ''
    const clean = parsed.toString()
    if (!normalized.includes(clean)) normalized.push(clean)
  }
  if (normalized.length > MAX_TARGET_URLS) throw new Error(`Можно указать не более ${MAX_TARGET_URLS} ссылок`)
  return normalized
}

export type ParsingJobStatusValue =
  | 'queued'
  | 'running'
  | 'completed'
  | 'partial'
  | 'failed'
  | 'cancelled'
  | 'insufficient_credits'

export interface ParsingIssue {
  scope: string
  target: string | null
  code: string
  message: string
  retryable: boolean
}

export interface ParsingJob {
  id: string
  accountId: string
  status: ParsingJobStatusValue
  discovered: number | null
  new: number | null
  updated: number | null
  skipped: number | null
  failed: number | null
  charged: number | null
  finishReason: string | null
  truncated: boolean
  targetUrls: string[]
  issues: ParsingIssue[]
}

export function parsingJobProgress(job: Pick<ParsingJob, 'status' | 'discovered' | 'new' | 'updated' | 'skipped'> & Partial<ParsingJob>): number {
  if (job.status === 'completed') return 100
  if (!job.discovered || job.discovered <= 0) return 0
  const processed = (job.new ?? 0) + (job.updated ?? 0) + (job.skipped ?? 0)
  return Math.max(0, Math.min(99, Math.round((processed / job.discovered) * 100)))
}

export function parsingErrorMessage(error: { status?: number; message?: string }): string {
  return safeApiErrorMessage(error)
}

export const isTerminalParsingJob = (status: ParsingJobStatusValue): boolean =>
  status === 'completed' || status === 'partial' || status === 'failed' || status === 'cancelled' || status === 'insufficient_credits'
