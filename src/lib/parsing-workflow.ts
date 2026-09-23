import type { Platform } from '@/data/types'

export const MAX_TARGET_URLS = 20

const PLATFORM_HOSTS: Record<Platform, readonly string[]> = {
  TT: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
  YT: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
  IG: ['instagram.com', 'www.instagram.com'],
  VK: ['vk.com', 'www.vk.com', 'vk.ru', 'www.vk.ru'],
  TH: ['threads.net', 'www.threads.net'],
  LK: ['likee.video', 'www.likee.video', 'l.likee.video'],
  DZ: ['dzen.ru', 'www.dzen.ru', 'zen.yandex.ru'],
}

export function platformForUrl(value: string): Platform | null {
  let parsed: URL
  try {
    parsed = new URL(value.trim())
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
  if (parsed.username || parsed.password || parsed.port) return null
  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '')
  for (const [platform, hosts] of Object.entries(PLATFORM_HOSTS) as Array<[Platform, readonly string[]]>) {
    if (hosts.includes(hostname)) return platform
  }
  return null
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
    if (parsed.username || parsed.password) throw new Error('URL не должен содержать учётные данные')
    if (parsed.port) throw new Error('URL не должен содержать нестандартный порт')
    const detected = platformForUrl(parsed.toString())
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
  if (error.status === 402) return 'Недостаточно кредитов для запуска парсинга'
  if (error.status === 403) return 'Недостаточно прав для этого действия'
  if (error.status === 409) return 'Обнаружен конфликт запуска. Обновите данные и повторите'
  if (error.status && error.status >= 500) return 'Ошибка сервера. Попробуйте повторить позже'
  return error.message || 'Не удалось выполнить операцию'
}

export const isTerminalParsingJob = (status: ParsingJobStatusValue): boolean =>
  status === 'completed' || status === 'partial' || status === 'failed' || status === 'cancelled' || status === 'insufficient_credits'
