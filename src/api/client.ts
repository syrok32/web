// api/client.ts — the backend seam.
//
// Reads/writes the reactive in-memory store (data/store.ts) for mutable domain
// data (creators, videos), and the static mock fixtures for the rest, after a
// small simulated latency so the UI can exercise loading states. The app stays a
// MOCK: every export below returns store/mock data. When the FastAPI backend
// (OpenAPI v1.1.1) lands, replace the bodies with `http()` calls and screens keep
// working — the view-models already match the product model.
//
// ── DTO → view-model mapping (documented here for when the backend is wired) ──
// Base URL:   `/api-v2` (configurable via VITE_API_BASE).
// Auth paths: POST /auth/login, /auth/signup, /auth/password/forgot,
//             /auth/password/reset; creator portal via GET /portal/{token}.
// Quota:      QuotaDTO { total_remaining, monthly_allowance, monthly_remaining,
//             pct_used } → view-model { used, limit, pct } where
//             `limit = monthly_allowance`, `used = monthly_allowance - monthly_remaining`,
//             `pct = pct_used` (round). See store.getQuota().
// Schedule:   view-model `perDay` ↔ wire `limit_per_day`; `time`/`days`/`frequency`
//             map 1:1. Global (workspace-level), not per creator.
// Invite:     InviteCreated { token, url, role, expires_at } — `url` is returned
//             ONLY at creation; list endpoints omit it (Invite.url is optional).
// Creator:    identity is `id` (uuid); `curator` = curator_name, `curatorId` =
//             curator_id; aggregate metrics are derived from `accounts[]`.
// Account:    SocialAccount.status (active|error|banned) + parsing_status.

import { detectPlatform, parseLinks, store } from '@/data/store'
import type { CreatorDraft, NewCreatorInput } from '@/data/store'
import type { AccountStatus, AllVideoRow, Article, Creator, HistoryPoint, Invite, InviteRole, ParsingStatus, Platform, QuotaState, Schedule, SocialAccount, TeamMember, Video } from '@/data/types'
import type { SessionUser } from '@/lib/auth'
import type { ParseState } from '@/lib/format'
import {
  type ParsingIssue,
  type ParsingJob,
  type ParsingJobStatusValue,
  parsingErrorMessage,
  validateTargetUrls,
} from '@/lib/parsing-workflow'
import {
  clearSession,
  blockSessionRestore,
  getSessionEpoch,
  isSessionRestoreBlocked,
  getToken,
  publishSessionUser,
  setTokenIfSessionCurrent,
  startSession,
  unblockSessionRestore,
} from '@/lib/session'
import { safeAccountErrorMessage, safeApiErrorMessage, safeProviderIssueMessage } from '@/lib/safe-errors'

/** Base URL of the SMIP BFF. Configure via Vite env (VITE_API_BASE). */
export const API_BASE = import.meta.env.VITE_API_BASE ?? '/api-v2'

/** Default simulated latency (ms) for the mock so loading states are visible. */

/** One entry of a FastAPI 422 validation error (RequestValidationError). */
export interface FieldError {
  loc: (string | number)[]
  msg: string
  type: string
}

/**
 * Typed API error. Understands both FastAPI error shapes:
 *  - HTTPException:        `{ detail: string }`
 *  - RequestValidationError (422): `{ detail: FieldError[] }`
 * Not thrown by the mock path today; here for when `http()` is wired to FastAPI.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail?: string | FieldError[],
  ) {
    super(message)
    this.name = 'ApiError'
  }

  /** field name → message, for 422 validation errors (empty for other errors). */
  get fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.detail)) return {}
    const out: Record<string, string> = {}
    for (const e of this.detail) {
      const key = e.loc.length ? String(e.loc[e.loc.length - 1]) : '_'
      out[key] = e.msg
    }
    return out
  }
}

/** Parse a non-OK FastAPI response body into an ApiError. */
async function parseError(res: Response, path: string): Promise<ApiError> {
  let detail: string | FieldError[] | undefined
  let message = `SMIP API ${res.status}: ${path}`
  try {
    const body = (await res.json()) as { detail?: unknown }
    if (typeof body?.detail === 'string') {
      detail = body.detail
      message = body.detail
    } else if (Array.isArray(body?.detail)) {
      detail = body.detail as FieldError[]
      const first = detail[0]
      if (first?.msg) message = detail.map((e) => e.msg).join('; ')
    }
  } catch {
    /* non-JSON / empty body — keep the generic message */
  }
  return new ApiError(res.status, message, detail)
}

/**
 * Thin fetch wrapper around the FastAPI backend. Attaches the bearer token, and
 * on a 401 makes a single silent /auth/refresh attempt before forcing re-auth.
 * Understands FastAPI error shapes via parseError/ApiError. 204 → undefined.
 */
export async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authedFetch(path, init)
  if (res.status === 204) return undefined as T
  if (!res.ok) throw await parseError(res, path)
  return (await res.json()) as T
}

async function authedFetch(path: string, init?: RequestInit, allowRefresh = true): Promise<Response> {
  const token = getToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...init, headers })
  // Expired/invalid token: one silent refresh, then force re-auth. Only when we
  // actually sent a token — a token-less 401 (e.g. bad login) surfaces normally.
  if (res.status === 401 && token) {
    if (allowRefresh && await refreshAccessToken()) return authedFetch(path, init, false)
    forceLogout()
  }
  return res
}

let refreshPromise: Promise<AuthResponse | null> | null = null

function broadcastAuth(type: 'session-refreshed' | 'logout'): void {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel === 'undefined') return
  const channel = new window.BroadcastChannel('smip-auth')
  channel.postMessage({ type })
  channel.close()
}

async function requestRefresh(): Promise<AuthResponse | null> {
  const requestEpoch = getSessionEpoch()
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' })
    if (!res.ok) return null
    const body = (await res.json()) as AuthResponse
    if (!body.access_token) return null
    if (!setTokenIfSessionCurrent(body.access_token, requestEpoch)) return null
    publishSessionUser(mapUser(body.user))
    broadcastAuth('session-refreshed')
    return body
  } catch {
    return null
  }
}

async function waitForPeerRefresh(timeoutMs = 75): Promise<'session-refreshed' | 'logout' | null> {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel === 'undefined') return null
  return new Promise((resolve) => {
    const channel = new window.BroadcastChannel('smip-auth')
    const finish = (result: 'session-refreshed' | 'logout' | null) => {
      window.clearTimeout(timeout)
      channel.close()
      resolve(result)
    }
    const timeout = window.setTimeout(() => finish(null), timeoutMs)
    channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === 'session-refreshed' || event.data?.type === 'logout') {
        finish(event.data.type)
      }
    }
  })
}

const REFRESH_LEASE_KEY = 'smip-auth-refresh-lease'
const REFRESH_LEASE_MS = 30_000
const REFRESH_LEASE_HEARTBEAT_MS = 5_000
const REFRESH_LEASE_STABILITY_MS = 20
const refreshOwnerId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
  ? crypto.randomUUID()
  : `tab-${Date.now()}-${Math.random()}`

type RefreshLease = { owner: string; expiresAt: number }

function readRefreshLease(): RefreshLease | null {
  try {
    const raw = window.localStorage.getItem(REFRESH_LEASE_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<RefreshLease>
    return typeof value.owner === 'string' && typeof value.expiresAt === 'number'
      ? { owner: value.owner, expiresAt: value.expiresAt }
      : null
  } catch {
    return null
  }
}

async function acquireFallbackRefreshLease(): Promise<(() => void) | null> {
  if (typeof window === 'undefined') return null
  try {
    if (!window.localStorage) return null
  } catch {
    return null
  }
  for (;;) {
    const now = Date.now()
    const existing = readRefreshLease()
    if (!existing || existing.expiresAt <= now) {
      const candidate: RefreshLease = { owner: refreshOwnerId, expiresAt: now + REFRESH_LEASE_MS }
      try {
        window.localStorage.setItem(REFRESH_LEASE_KEY, JSON.stringify(candidate))
      } catch {
        return null
      }
      await new Promise((resolve) => window.setTimeout(resolve, REFRESH_LEASE_STABILITY_MS))
      if (readRefreshLease()?.owner === refreshOwnerId) {
        const heartbeat = window.setInterval(() => {
          if (readRefreshLease()?.owner !== refreshOwnerId) {
            window.clearInterval(heartbeat)
            return
          }
          try {
            window.localStorage.setItem(REFRESH_LEASE_KEY, JSON.stringify({
              owner: refreshOwnerId,
              expiresAt: Date.now() + REFRESH_LEASE_MS,
            } satisfies RefreshLease))
          } catch {
            window.clearInterval(heartbeat)
          }
        }, REFRESH_LEASE_HEARTBEAT_MS)
        return () => {
          window.clearInterval(heartbeat)
          if (readRefreshLease()?.owner === refreshOwnerId) {
            window.localStorage.removeItem(REFRESH_LEASE_KEY)
          }
        }
      }
    }
    await waitForPeerRefresh(100)
  }
}

function browserLocks(): { request<T>(name: string, callback: () => Promise<T>): Promise<T> } | undefined {
  return typeof navigator !== 'undefined'
    ? (navigator as Navigator & { locks?: { request<T>(name: string, callback: () => Promise<T>): Promise<T> } }).locks
    : undefined
}

async function coordinatedRefresh(): Promise<AuthResponse | null> {
  const locks = browserLocks()
  if (locks) return locks.request('smip-auth-refresh', requestRefresh)
  const release = await acquireFallbackRefreshLease()
  if (!release) return null
  try {
    return await requestRefresh()
  } finally {
    release()
  }
}

async function coordinatedAuthMutation<T>(operation: () => Promise<T>): Promise<T> {
  const locks = browserLocks()
  if (locks) {
    return locks.request('smip-auth-refresh', operation)
  }
  if (refreshPromise) await refreshPromise
  const release = await acquireFallbackRefreshLease()
  if (!release) throw new Error('Secure cross-tab auth coordination is unavailable')
  try {
    return await operation()
  } finally {
    release()
  }
}

async function authHttp<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...((init.headers as Record<string, string> | undefined) ?? {}),
    },
  })
  if (!res.ok) throw await parseError(res, path)
  return (await res.json()) as T
}

/** One rotating-cookie refresh per tab at a time; Web Locks serialises tabs. */
async function getRefreshResult(): Promise<AuthResponse | null> {
  if (!refreshPromise) {
    refreshPromise = coordinatedRefresh().finally(() => { refreshPromise = null })
  }
  return refreshPromise
}

async function refreshAccessToken(): Promise<boolean> {
  return (await getRefreshResult()) !== null
}

/** Clear the session and bounce to /login (once) when a token goes stale. */
function forceLogout(): void {
  clearSession()
  broadcastAuth('logout')
}

// ── DTO shapes (spine) + view-model mappers ──────────────────────────────────
interface CreatorDTO {
  id: string
  display_name: string
  curator_id: string | null
  curator_name: string | null
  tags: string[]
  platforms: Platform[]
  accounts_count: number
  is_active: boolean
  created_at: string
  /** B5: сводка по активным аккаунтам креатора (в списке и в карточке) */
  stats?: { followers: number; videos: number; views: number; likes: number; comments: number; shares: number; er: number }
  accounts_status?: { active: number; error: number; banned: number }
  parsing?: { pending: number; parsing: number; done: number; error: number }
  last_parsing_date?: string | null
  work_started_on?: string | null
}
interface AccountStatsDTO {
  views?: number
  videos?: number
  followers?: number
  likes?: number
  comments?: number
  er?: number
  trend?: number[]
}
interface AccountDTO {
  // F4.6: ошибка последней завершённой задачи парсинга (null — ошибки нет)
  last_error_code?: string | null
  last_error_message?: string | null
  id: string
  creator_id: string | null
  blogger_id: string
  platform: Platform
  username: string
  full_name: string | null
  status: AccountStatus
  is_active: boolean
  parsing_status: ParsingStatus
  last_parsing_date: string | null
  stats: AccountStatsDTO
}
interface CreatorDetailDTO extends CreatorDTO {
  accounts: AccountDTO[]
}
interface ContentDTO {
  user_blogger_id: string
  platform?: string | null
  external_content_id?: string | null
  /** Target contract field; older/current deployments may omit it. */
  content_kind?: string | null
  content_date: string
  article: string | null
  description: string
  views: number | null
  likes: number
  comments: number
  shares: number
  link: string
  parsed_at: string | null
  /** F4.1: ролик — ремикс/дуэт чужого контента, а не оригинал. */
  is_remix?: boolean | null
  discovery_source?: string | null
  collection_source?: string | null
}

export type ContentProvenanceSource = 'profile' | 'url_fallback'

/** One authoritative content snapshot returned by `GET /creators/{id}/content`. */
export interface CreatorContentItem {
  userBloggerId: string
  platform: Platform | null
  /** Raw server code remains visible when this web client cannot operate it. */
  rawPlatform: string | null
  externalContentId: string | null
  contentKind: string | null
  contentDate: string
  article: string | null
  description: string
  views: number | null
  likes: number
  comments: number
  shares: number
  link: string
  parsedAt: string | null
  isRemix: boolean
  discoverySource: ContentProvenanceSource | null
  collectionSource: ContentProvenanceSource | null
}

export interface CreatorContentPage {
  total: number
  items: CreatorContentItem[]
  limit: number
  offset: number
  hasMore: boolean
}

/** Проценты в интерфейсе — с русской запятой: «1,1%», а не «1.1%». */
const pct1 = (v: number): string => v.toFixed(1).replace('.', ',') + '%'

const erPct = (views: number, likes: number, comments: number, shares: number): string =>
  views > 0 ? pct1(((likes + comments + shares) / views) * 100) : '—'

function mapAccount(a: AccountDTO, creatorId: string): SocialAccount {
  const s = a.stats ?? {}
  return {
    id: a.id,
    bloggerId: a.blogger_id,
    creatorId: a.creator_id ?? creatorId,
    platform: a.platform,
    username: a.username,
    fullName: a.full_name ?? a.username,
    status: a.status,
    isActive: a.is_active,
    followers: s.followers ?? 0,
    parsingStatus: a.parsing_status,
    lastParsingDate: a.last_parsing_date ?? undefined,
    lastError: a.last_error_code || a.last_error_message
      ? { code: a.last_error_code ?? null, message: safeAccountErrorMessage(a.last_error_code, a.last_error_message) }
      : undefined,
    stats: {
      views: s.views ?? 0,
      videos: s.videos ?? 0,
      likes: s.likes ?? 0,
      comments: s.comments ?? 0,
      shares: 0, // BloggerStats carries no shares
      er: s.er != null ? pct1(s.er) : '—',
      trend: s.trend ?? [],
    },
  }
}

function creatorStatus(accounts: SocialAccount[], isActive: boolean): Creator['status'] {
  if (accounts.some((a) => a.parsingStatus === 'parsing' || a.parsingStatus === 'pending')) return 'parsing'
  if (accounts.some((a) => a.status === 'error' || a.parsingStatus === 'error')) return 'partial'
  return isActive ? 'ok' : 'queued'
}

const RU_TRANSLIT: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' }
/** Readable @handle fallback from a display name (transliterates Cyrillic). */
function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .split('')
    .map((ch) => (ch === ' ' ? '.' : RU_TRANSLIT[ch] ?? ch))
    .join('')
    .replace(/[^a-z0-9.]+/g, '')
    .replace(/\.+/g, '.')
    .replace(/^\.|\.$/g, '')
    .slice(0, 20)
  return s || 'creator'
}
/** Статус креатора по сводке B5 (когда аккаунтов в ответе нет — список креаторов). */
function rollupStatus(dto: CreatorDTO): ParseState {
  const p = dto.parsing
  const a = dto.accounts_status
  if (!p || !a) return dto.is_active ? 'ok' : 'error'
  const bad = a.error + a.banned + p.error
  if (p.parsing + p.pending > 0) return 'parsing'
  if (bad > 0) return p.done > 0 ? 'partial' : 'error'
  return 'ok'
}

const fmtDay = (iso: string): string => iso.split('-').reverse().join('.')

function mapCreator(dto: CreatorDTO, accountDtos?: AccountDTO[]): Creator {
  const accounts = (accountDtos ?? []).map((a) => mapAccount(a, dto.id))
  const agg = accounts.reduce(
    (acc, a) => ({
      followers: acc.followers + a.followers,
      videos: acc.videos + a.stats.videos,
      views: acc.views + a.stats.views,
      likes: acc.likes + a.stats.likes,
      comments: acc.comments + a.stats.comments,
      shares: acc.shares + a.stats.shares,
    }),
    { followers: 0, videos: 0, views: 0, likes: 0, comments: 0, shares: 0 },
  )
  // В списке аккаунтов нет — цифры и статус из сводки B5; в карточке считаем по аккаунтам.
  const roll = accounts.length === 0 && dto.stats ? dto.stats : null
  const primary = accounts[0]
  const slug = slugify(dto.display_name)
  return {
    id: dto.id,
    name: dto.display_name,
    h: primary ? '@' + primary.username.replace(/^@/, '') : '@' + slug,
    tags: dto.tags ?? [],
    curator: dto.curator_name ?? '—',
    curatorId: dto.curator_id ?? undefined,
    plats: dto.platforms ?? [],
    accounts,
    wbKeywords: [],
    wbMode: 'relevant',
    workStartedOn: dto.work_started_on ?? null,
    followers: roll ? roll.followers : agg.followers,
    // Роста и тренда по креатору API не отдаёт: /creators присылает только текущие
    // агрегаты. Пустая строка — «данных нет». Раньше здесь стояло '+0%', и экраны
    // показывали «рост 0%» у каждого креатора как факт (ADR-002).
    growth: '',
    growthPct: '',
    videos: roll ? roll.videos : agg.videos,
    views: roll ? roll.views : agg.views,
    likes: roll ? roll.likes : agg.likes,
    comments: roll ? roll.comments : agg.comments,
    shares: roll ? roll.shares : agg.shares,
    er: roll ? (roll.views > 0 ? pct1(roll.er) : '—') : erPct(agg.views, agg.likes, agg.comments, agg.shares),
    today: 0,
    status: accounts.length ? creatorStatus(accounts, dto.is_active) : rollupStatus(dto),
    updated: dto.last_parsing_date ? fmtDay(dto.last_parsing_date) : '—',
    // Спарклайн по дням бэкенд не отдаёт (история — отдельный роут /creators/{id}/history).
    // Пустой массив, а не двенадцать единиц: ровная линия у всех выглядела как данные.
    trend: [],
    role: 'creator',
    tg: { connected: false, access: 'none', notify: false },
  }
}

/** Что лента знает об авторе ролика, разрешив его `user_blogger_id`. */
interface BloggerRef {
  name: string
  handle: string
  platform: Platform
  curator: string
}
type BloggerIndex = Map<string, BloggerRef>

interface BloggerListItemDTO {
  id: string
  creator_id?: string | null
  blogger_id?: string | null
  platform: Platform
  username: string
  full_name?: string | null
  curator_name?: string | null
}

/**
 * Индекс `user_blogger_id` → (креатор, @хэндл, площадка, куратор).
 *
 * Лента (`ParsedContentResponse`) несёт ТОЛЬКО `user_blogger_id` — ни имени, ни
 * площадки в ней нет. Список креаторов аккаунты тоже не отдаёт
 * (`CreatorResponse` = platforms + accounts_count), поэтому единственный
 * источник связки — `GET /bloggers`. Без него четыре колонки ленты пришлось бы
 * выдумывать: раньше здесь и стоял хардкод `pl: 'TT'`, из-за которого каждая
 * строка утверждала, что это TikTok (аудит 2026-07-22, п. 5).
 */
async function ensureBloggerIndex(): Promise<BloggerIndex> {
  const m: BloggerIndex = new Map()
  try {
    // Бэкенд разрешает limit ≤ 100 (на 500 отвечает 422 и индекс не строился
    // вовсе) — идём страницами по offset, пока не наберём `total`.
    const PAGE = 100
    const MAX_PAGES = 50
    const items: BloggerListItemDTO[] = []
    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await http<{ total: number; items?: BloggerListItemDTO[] }>(`/bloggers?limit=${PAGE}&offset=${page * PAGE}`)
      const chunk = res.items ?? []
      items.push(...chunk)
      if (chunk.length < PAGE || items.length >= (res.total ?? 0)) break
    }
    // Имя человека знает креатор; у аккаунта есть только его собственное
    // full_name — берём его запасным вариантом, а не выдумываем.
    const byCreator = new Map(store.getCreators().map((c) => [c.id, c.name]))
    for (const b of items) {
      const ref: BloggerRef = {
        name: (b.creator_id ? byCreator.get(b.creator_id) : undefined) || b.full_name || b.username,
        handle: b.username,
        platform: b.platform,
        curator: b.curator_name ?? '',
      }
      // Ключей два: в контенте встречается и id связки, и сам blogger_id.
      m.set(String(b.id), ref)
      if (b.blogger_id) m.set(String(b.blogger_id), ref)
    }
  } catch {
    /* без индекса лента всё равно отрисуется — площадка определится по ссылке */
  }
  return m
}

/** Площадка ролика: сначала аккаунт-владелец, затем сама ссылка, иначе null. */
function videoPlatform(src: BloggerRef | undefined, link: string): Platform | null {
  return src?.platform ?? detectPlatform(link ?? '')
}

/**
 * Заголовок ролика. Своего title у контента нет — есть только описание
 * (ClickHouse `parsed_content.description`). Если описание пустое (так у всего,
 * что собрано до появления описаний в парсере), берём хвост ссылки:
 * «shorts/O3a99HNskNk» полезнее, чем девять строк «Без названия» подряд.
 */
function videoTitle(description: string | null | undefined, link: string | null | undefined): string {
  const d = (description ?? '').trim()
  if (d) return d.slice(0, 80)
  const tail = (link ?? '')
    .split('?')[0]
    .replace(/\/$/, '')
    .split('/')
    .filter(Boolean)
    .slice(-2)
    .join('/')
  return tail || 'Без названия'
}

function mapContent(v: ContentDTO, idx?: BloggerIndex): Video {
  const src = idx?.get(String(v.user_blogger_id ?? ''))
  return {
    ti: videoTitle(v.description, v.link),
    a: src?.name ?? '',
    u: src?.handle || undefined,
    pl: videoPlatform(src, v.link),
    link: v.link || undefined,
    isRemix: v.is_remix ?? false,
    views: v.views,
    likes: v.likes ?? 0,
    comments: v.comments ?? 0,
    shares: v.shares ?? 0,
    er: v.views == null ? '—' : erPct(v.views, v.likes, v.comments, v.shares),
    dur: '',
    d: v.content_date,
    status: 'ok',
    checked: v.parsed_at ?? v.content_date,
    hue: 0,
    prod: v.article ?? '',
    art: v.article ?? '',
    description: v.description,
  }
}

// ── Creators (real: /creators) ───────────────────────────────────────────────
/** Все креаторы в скоупе пользователя: бэкенд отдаёт максимум 100 за запрос, листаем до total. */
export const getCreators = async (): Promise<Creator[]> => fetchCreators(true)

/**
 * Архив креаторов. Удаление у нас мягкое: `DELETE /creators/{id}` снимает `is_active`,
 * поэтому архив — это тот же список с `is_active=false`. В store не кладём: там живёт
 * рабочий список, и подмена сломала бы счётчики и фильтры на других экранах.
 */
export const getArchivedCreators = async (): Promise<Creator[]> => fetchCreators(false)

async function fetchCreators(isActive: boolean): Promise<Creator[]> {
  const requestEpoch = getSessionEpoch()
  const PAGE = 100
  const all: CreatorDTO[] = []
  for (let offset = 0; ; offset += PAGE) {
    const res = await http<{ total: number; items?: CreatorDTO[] }>(
      `/creators?limit=${PAGE}&offset=${offset}&is_active=${isActive}`,
    )
    const items = res.items ?? []
    all.push(...items)
    if (items.length < PAGE || all.length >= res.total) break
  }
  const list = all.map((d) => mapCreator(d))
  if (isActive && getSessionEpoch() === requestEpoch) store.setCreators(list)
  return list
}

/** Вернуть архивированного креатора в работу. */
export const restoreCreatorApi = async (id: string): Promise<void> => {
  await http(`/creators/${id}`, { method: 'PATCH', body: JSON.stringify({ is_active: true }) })
}

/** UUID из адресной строки — это id креатора; всё остальное считаем хэндлом. */
const looksLikeId = (v: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

export const getCreator = async (idOrHandle: string): Promise<Creator | undefined> => {
  const requestEpoch = getSessionEpoch()
  let id = idOrHandle
  // Экран профиля открывается по хэндлу, причём без «@» (/app/profile/dima.losev).
  // Раньше резолвился только вариант с «@», и запрос уходил на несуществующий
  // адрес: карточка оставалась на неполной записи из списка, без привязок.
  if (!looksLikeId(idOrHandle)) {
    const key = idOrHandle.startsWith('@') ? idOrHandle : '@' + idOrHandle
    let cached = store.getCreator(key) ?? store.getCreator(idOrHandle)
    if (!cached) {
      await getCreators()
      cached = store.getCreator(key) ?? store.getCreator(idOrHandle)
    }
    if (!cached) return undefined
    id = cached.id
  }
  const dto = await http<CreatorDetailDTO>(`/creators/${id}`)
  const c = mapCreator(dto, dto.accounts)
  if (getSessionEpoch() === requestEpoch) store.upsertCreator(c)
  return c
}

export const createCreator = async (input: NewCreatorInput): Promise<Creator> => {
  const requestEpoch = getSessionEpoch()
  const dto = await http<CreatorDTO>('/creators', {
    method: 'POST',
    body: JSON.stringify({ display_name: input.name, tags: input.tags ?? [] }),
  })
  const c = mapCreator(dto)
  if (getSessionEpoch() === requestEpoch) store.upsertCreator(c)
  return c
}

export interface CreateCreatorResult {
  creator: Creator
  /** сколько ссылок-площадок реально привязалось */
  attached: number
  /** сообщения ошибок по непривязанным ссылкам (например, 402 «Not enough credits») */
  errors: string[]
  /** Реальные jobs, принятые сервером; пусто означает, что запуск не подтверждён. */
  jobs: ParsingJob[]
}

export class PartialCreatorWorkflowError extends Error {
  constructor(public creatorId: string, message: string) {
    super(message)
    this.name = 'PartialCreatorWorkflowError'
  }
}

export class MutationCommittedError extends Error {
  constructor(message: string, public cause?: unknown) {
    super(message)
    this.name = 'MutationCommittedError'
  }
}

/** Full add-creator flow: create the person, then attach each social URL as an account. */
/** Режим поиска артикулов: OFF — не искать, FILTER — только ролики с артикулом,
 *  TAG — все ролики, совпавшие помечаются. Булев флаг TAG выразить не может. */
export type ArticleSearchMode = 'OFF' | 'FILTER' | 'TAG'

export async function createCreatorFromDraft(
  draft: CreatorDraft,
  opts?: { isSearchArticles?: boolean; articleSearchMode?: ArticleSearchMode; firstParsingDate?: string },
): Promise<CreateCreatorResult> {
  const requestEpoch = getSessionEpoch()
  const rawLinks = parseLinks(draft.url).filter((l) => l.url)
  if (rawLinks.length > 20) throw new Error('Можно добавить не более 20 площадок за один раз')
  const links = rawLinks.filter((link, index) => rawLinks.findIndex((candidate) => candidate.url === link.url) === index)
  const invalidLink = links.find((link) => !link.platform)
  if (invalidLink) throw new Error(`Неподдерживаемая или некорректная ссылка: ${invalidLink.url}`)
  // Пустое имя — берём @handle первой распознанной ссылки (UI обещает «имя
  // подтянем из профиля»); «Новый креатор» — только если и хэндла нет.
  const firstHandle = links.find((l) => l.handle)?.handle
  const name =
    [draft.name, draft.surname].filter(Boolean).join(' ').trim() ||
    (firstHandle ? firstHandle.replace(/^@/, '') : 'Новый креатор')
  const created = await http<CreatorDTO>('/creators', {
    method: 'POST',
    body: JSON.stringify({ display_name: name, tags: draft.tags ?? [] }),
  })
  let attached = 0
  const errors: string[] = []
  for (const l of links) {
    try {
      await http(`/creators/${created.id}/accounts`, {
        method: 'POST',
        body: JSON.stringify({
          url: l.url,
          is_search_articles: opts?.isSearchArticles ?? false,
          // Режим шлём, только когда он известен: бэкенд отклоняет пару,
          // которая противоречит флагу, а без режима выводит его из флага сам.
          ...(opts?.articleSearchMode ? { article_search_mode: opts.articleSearchMode } : {}),
        }),
      })
      attached++
    } catch (e) {
      errors.push(parsingErrorMessage(e instanceof ApiError ? e : {}))
    }
  }
  let full: Creator
  try {
    const detail = await http<CreatorDetailDTO>(`/creators/${created.id}`)
    full = mapCreator(detail, detail.accounts)
  } catch (error) {
    throw new PartialCreatorWorkflowError(
      created.id,
      `Креатор создан, но актуальный список площадок не загрузился. ${safeApiErrorMessage(error instanceof ApiError ? error : undefined, 'Обновите страницу и повторите.')}`,
    )
  }

  // Глубину истории задаём ПОСЛЕ привязки: blogger_id появляется только вместе
  // с аккаунтом. Ошибку здесь не считаем провалом создания — креатор уже создан
  // и площадки привязаны, поэтому сообщаем о ней отдельной строкой, а не тостом
  // «не удалось добавить креатора».
  if (opts?.firstParsingDate) {
    for (const a of full.accounts ?? []) {
      try {
        // Путь /bloggers/{id}/parsing принимает id привязки аккаунта (user_bloggers.id), а не blogger_id.
        await setBloggerParsing(a.id, { first_parsing_date: opts.firstParsingDate })
      } catch (e) {
        errors.push(
          `Дата начала сбора для ${a.username}: ${parsingErrorMessage(e instanceof ApiError ? e : {})}`,
        )
      }
    }
  }

  // «Добавить и запустить парсинг»: привязка аккаунта сама задачу не создаёт — запускаем явно,
  // после даты бэкфилла, чтобы задача взяла нужное окно. 402 (нет кредитов) уходит в errors.
  const jobs: ParsingJob[] = []
  for (const a of full.accounts ?? []) {
    try {
      jobs.push(await startParsing(a.id, { platform: a.platform }))
    } catch (e) {
      errors.push(`Запуск парсинга ${a.username}: ${parsingErrorMessage(e instanceof ApiError ? e : {})}`)
    }
  }

  if (getSessionEpoch() === requestEpoch) {
    store.upsertCreator(full)
    store.setLastCreated(full)
  }
  return { creator: full, attached: full.accounts?.length ?? attached, errors, jobs }
}

/** Настройки сбора одного аккаунта: `GET|PATCH /bloggers/{id}/parsing`. */
export type BloggerParsing = {
  /** Дата начала сбора, `YYYY-MM-DD`. Пустая — сбор ограничен первыми 30 роликами (ADR-012). */
  firstParsingDate: string | null
  lastParsingDate: string | null
  articleSearchMode: ArticleSearchMode
  /** Окно перечитывания метрик уже известных роликов, дней. */
  refreshDays: number
}

type BloggerParsingDTO = {
  first_parsing_date: string | null
  last_parsing_date: string | null
  article_search_mode: ArticleSearchMode
  refresh_days: number
}

export const getBloggerParsing = async (accountId: string): Promise<BloggerParsing> => {
  const d = await http<BloggerParsingDTO>(`/bloggers/${encodeURIComponent(accountId)}/parsing`)
  return {
    firstParsingDate: d.first_parsing_date,
    lastParsingDate: d.last_parsing_date,
    articleSearchMode: d.article_search_mode,
    refreshDays: d.refresh_days,
  }
}

/**
 * `first_parsing_date` — единственный способ задать глубину истории, который
 * бэкенд реально принимает (у парсера нет «всего архива» как отдельного режима).
 * Без неё первый сбор берёт только 30 свежих роликов — см. ADR-012.
 * Формат — `YYYY-MM-DD`; `null` сбрасывает дату.
 */
export const setBloggerParsing = async (
  accountId: string,
  patch: {
    first_parsing_date?: string | null
    is_search_articles?: boolean
    article_search_mode?: ArticleSearchMode
  },
): Promise<void> => {
  await http(`/bloggers/${encodeURIComponent(accountId)}/parsing`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export const updateCreatorApi = async (
  id: string,
  patch: { display_name?: string; curator_id?: string | null; tags?: string[]; is_active?: boolean; work_started_on?: string | null },
): Promise<Creator> => {
  await http(`/creators/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
  const creator = await getCreator(id).catch((error) => {
    throw new MutationCommittedError('Изменения сохранены, но актуальные данные не загрузились', error)
  })
  if (!creator) throw new MutationCommittedError('Изменения сохранены, но креатор не найден при повторной загрузке')
  return creator
}

export const deleteCreatorApi = async (id: string): Promise<void> => {
  const requestEpoch = getSessionEpoch()
  await http(`/creators/${id}`, { method: 'DELETE' })
  if (getSessionEpoch() === requestEpoch) store.removeCreatorById(id)
}

// ── Creator accounts + content ───────────────────────────────────────────────
export const getCreatorAccounts = async (creatorId: string, isActive = true): Promise<SocialAccount[]> => {
  const res = await http<AccountDTO[] | { items?: AccountDTO[] }>(
    `/creators/${creatorId}/accounts?is_active=${isActive}`,
  )
  const arr = Array.isArray(res) ? res : res.items ?? []
  return arr.map((a) => mapAccount(a, creatorId))
}

/**
 * Архивировать площадку: `DELETE /bloggers/{id}` — мягкое удаление, снимает `is_active`.
 * Данные и собранные ролики остаются, сбор по ней прекращается.
 */
export const archiveAccount = async (accountId: string): Promise<void> => {
  await http(`/bloggers/${accountId}`, { method: 'DELETE' })
}

/** Вернуть площадку из архива в работу. */
export const restoreAccount = async (accountId: string): Promise<void> => {
  await http(`/bloggers/${accountId}`, { method: 'PATCH', body: JSON.stringify({ is_active: true }) })
}

export const addCreatorAccount = async (
  creatorId: string,
  url: string,
  isSearchArticles = false,
  articleSearchMode?: ArticleSearchMode,
): Promise<SocialAccount[]> => {
  await http(`/creators/${creatorId}/accounts`, {
    method: 'POST',
    body: JSON.stringify({
      url,
      is_search_articles: isSearchArticles,
      ...(articleSearchMode ? { article_search_mode: articleSearchMode } : {}),
    }),
  })
  return getCreatorAccounts(creatorId).catch((error) => {
    throw new MutationCommittedError('Площадка добавлена, но актуальный список не загрузился', error)
  })
}

const CONTENT_PLATFORMS = new Set<Platform>(['TT', 'YT', 'IG', 'VK', 'TH', 'LK', 'DZ'])

const optionalText = (value: string | null | undefined): string | null => {
  const normalized = value?.trim()
  return normalized ? normalized : null
}

const canonicalText = (value: string | null | undefined): string | null =>
  value && value.trim() ? value : null

const provenanceSource = (value: string | null | undefined): ContentProvenanceSource | null =>
  value === 'profile' || value === 'url_fallback' ? value : null

const mapCreatorContentItem = (dto: ContentDTO): CreatorContentItem => ({
  userBloggerId: optionalText(dto.user_blogger_id) ?? '',
  platform: CONTENT_PLATFORMS.has(dto.platform as Platform) ? dto.platform as Platform : null,
  rawPlatform: optionalText(dto.platform),
  externalContentId: canonicalText(dto.external_content_id),
  contentKind: optionalText(dto.content_kind),
  contentDate: dto.content_date,
  article: dto.article ?? null,
  description: dto.description ?? '',
  views: dto.views ?? null,
  likes: dto.likes ?? 0,
  comments: dto.comments ?? 0,
  shares: dto.shares ?? 0,
  link: dto.link ?? '',
  parsedAt: dto.parsed_at ?? null,
  isRemix: dto.is_remix ?? false,
  discoverySource: provenanceSource(dto.discovery_source),
  collectionSource: provenanceSource(dto.collection_source),
})

/** Paginated creator publications. No client-side cap or inferred provenance. */
export const getCreatorContentPage = async (
  creatorId: string,
  { limit = 12, offset = 0 }: { limit?: number; offset?: number } = {},
): Promise<CreatorContentPage> => {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500 || !Number.isInteger(offset) || offset < 0) {
    throw new Error('Параметры страницы публикаций некорректны')
  }
  const response = await http<{ total: number; items?: ContentDTO[] }>(
    `/creators/${encodeURIComponent(creatorId)}/content?limit=${limit}&offset=${offset}`,
  )
  const items = (response.items ?? []).map(mapCreatorContentItem)
  const total = Number.isFinite(response.total) && response.total >= 0 ? response.total : items.length
  if (items.length === 0 && total > 0 && offset >= total) {
    const lastOffset = Math.floor((total - 1) / limit) * limit
    if (lastOffset !== offset) return getCreatorContentPage(creatorId, { limit, offset: lastOffset })
  }
  return { total, items, limit, offset, hasMore: offset + items.length < total }
}

function mapAllVideoRow(v: ContentDTO, idx?: BloggerIndex): AllVideoRow {
  const src = idx?.get(String(v.user_blogger_id ?? ''))
  return {
    d: v.content_date,
    ti: videoTitle(v.description, v.link),
    by: src?.name ?? '',
    u: src?.handle ?? '',
    pl: videoPlatform(src, v.link),
    link: v.link || undefined,
    art: v.article ?? '',
    prod: v.article ?? '',
    cur: src?.curator ?? '',
    views: v.views,
    likes: v.likes ?? 0,
    com: v.comments ?? 0,
    shares: v.shares ?? 0,
    er: v.views == null ? '—' : erPct(v.views, v.likes, v.comments, v.shares),
    status: 'ok',
  }
}

// ── Videos / content (real: /analytics/content) ──────────────────────────────
/**
 * Вся лента роликов страницами.
 *
 * `/analytics/content` без параметров отдаёт первые 50 при `total` в сотни:
 * экран «Ролики» показывал 50 из 123 и называл это «всего», а счётчик в меню
 * повторял ту же цифру. Ролики с 51-го были недоступны совсем.
 */
async function fetchAllContent(): Promise<ContentDTO[]> {
  const PAGE = 500 // потолок эндпоинта — обычный кабинет укладывается в один запрос
  const MAX_PAGES = 40
  const items: ContentDTO[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await http<{ total: number; items?: ContentDTO[] }>(
      `/analytics/content?limit=${PAGE}&offset=${page * PAGE}`,
    )
    const chunk = res.items ?? []
    items.push(...chunk)
    if (chunk.length < PAGE || items.length >= (res.total ?? 0)) break
  }
  return items
}

export const getVideos = async (): Promise<Video[]> => {
  const requestEpoch = getSessionEpoch()
  const [rows, idx] = await Promise.all([fetchAllContent(), ensureBloggerIndex()])
  const list = rows.map((v) => mapContent(v, idx))
  if (getSessionEpoch() === requestEpoch) store.setVideos(list)
  return list
}
export const getAllVideos = async (): Promise<AllVideoRow[]> => {
  const [rows, idx] = await Promise.all([fetchAllContent(), ensureBloggerIndex()])
  return rows.map((v) => mapAllVideoRow(v, idx))
}

// ── Analytics summary (real: /analytics/summary) ─────────────────────────────
interface AnalyticsPlatformDTO {
  platform: Platform
  views: number
  share_pct: number
}
interface AnalyticsSeriesDTO {
  period: string
  views: number
  videos?: number
}
interface AnalyticsSummaryDTO {
  total_views: number
  total_videos: number
  avg_er: number
  growth_views_pct: number
  platforms: AnalyticsPlatformDTO[]
  series: AnalyticsSeriesDTO[]
}
export interface AnalyticsSummary {
  totalViews: number
  totalVideos: number
  avgEr: number
  growthPct: number
  platforms: Array<{ pl: Platform; views: number; share: number }>
  series: Array<{ period: string; views: number; videos: number }>
}
export const getAnalyticsSummary = async (): Promise<AnalyticsSummary> => {
  // Гранулярность «день»: дашборд рисует график по дням, а по умолчанию
  // бэкенд отдаёт недели — подпись «по дням» тогда врала бы.
  const d = await http<AnalyticsSummaryDTO>('/analytics/summary?granularity=day')
  return {
    totalViews: d.total_views ?? 0,
    totalVideos: d.total_videos ?? 0,
    avgEr: d.avg_er ?? 0,
    growthPct: d.growth_views_pct ?? 0,
    platforms: (d.platforms ?? []).map((p) => ({ pl: p.platform, views: p.views, share: p.share_pct })),
    series: (d.series ?? []).map((s) => ({ period: s.period, views: s.views, videos: s.videos ?? 0 })),
  }
}

// ── Quota (real: /me/quota) ──────────────────────────────────────────────────
interface QuotaDTO {
  monthly_remaining: number
  monthly_allowance: number
  purchased_remaining: number
  spent_total: number
  total_remaining: number
  pct_used: number
  refilled_at: string | null
}
export const getQuota = async (): Promise<QuotaState> => {
  const requestEpoch = getSessionEpoch()
  const d = await http<QuotaDTO>('/me/quota')
  const limit = d.monthly_allowance ?? 0
  const purchased = d.purchased_remaining ?? 0
  const remaining = d.total_remaining ?? (d.monthly_remaining ?? 0) + purchased
  // Пул = всё, что было доступно в этом цикле: месячный лимит + купленные кредиты.
  // Без этого воркспейс без месячного тарифа, но с купленными кредитами показывал «0 / 0».
  // Знаменатель не может быть меньше остатка: «877 / 500» — бессмыслица.
  // Пул и остаток приходят из разных полей, и рассогласовать их может только
  // ручная правка баланса, но показывать такое всё равно нельзя (ADR-002).
  const pool = Math.max(limit + purchased, remaining)
  const used = Math.max(0, pool - remaining)
  const q: QuotaState = { used, limit, purchased, remaining, pool, pct: pool > 0 ? Math.round((used / pool) * 100) : 0 }
  if (getSessionEpoch() === requestEpoch) store.setQuota(q)
  return q
}

// ── Расписание сбора (real: /workspace/schedule, /bloggers/{id}/schedule) ────
// F4.3 (ADR-008): у пространства одно общее правило, у аккаунта может быть своё.
// Своё правило перекрывает общее целиком; если его нет, ответ помечен inherited.
interface ScheduleDTO {
  scope: 'workspace' | 'account'
  user_blogger_id: string | null
  is_enabled: boolean
  frequency: string
  /** 'HH:MM:SS' */
  run_at_time: string
  days_of_week: number[] | null
  limit_per_day: number | null
  next_run_at: string | null
  last_run_at: string | null
  inherited: boolean
}

const mapSchedule = (d: ScheduleDTO): Schedule => ({
  enabled: d.is_enabled,
  frequency: (d.frequency as Schedule['frequency']) || 'manual',
  time: (d.run_at_time ?? '06:00').slice(0, 5),
  // null у бэкенда — «без ограничения»; в модели это 0, а не выдуманные 30.
  perDay: d.limit_per_day ?? 0,
  days: d.days_of_week ?? [],
  nextRunAt: d.next_run_at,
  lastRunAt: d.last_run_at,
  inherited: d.inherited,
  scope: d.scope,
})

const scheduleBody = (s: Schedule) => ({
  is_enabled: s.enabled,
  frequency: s.frequency,
  run_at_time: s.time.length === 5 ? `${s.time}:00` : s.time,
  // Дни нужны только недельному правилу; для остальных бэкенд ждёт null.
  days_of_week: s.frequency === 'weekly' ? s.days : null,
  limit_per_day: s.perDay > 0 ? s.perDay : null,
})

export const getSchedule = async (): Promise<Schedule> => {
  const requestEpoch = getSessionEpoch()
  const s = mapSchedule(await http<ScheduleDTO>('/workspace/schedule'))
  if (getSessionEpoch() === requestEpoch) store.setSchedule(s)
  return s
}

export const saveSchedule = async (s: Schedule): Promise<Schedule> => {
  const requestEpoch = getSessionEpoch()
  const saved = mapSchedule(
    await http<ScheduleDTO>('/workspace/schedule', { method: 'PUT', body: JSON.stringify(scheduleBody(s)) }),
  )
  if (getSessionEpoch() === requestEpoch) store.setSchedule(saved)
  return saved
}

/** Расписание одного аккаунта: своё либо унаследованное от пространства. */
export const getAccountSchedule = async (accountId: string): Promise<Schedule> =>
  mapSchedule(await http<ScheduleDTO>(`/bloggers/${accountId}/schedule`))

export const saveAccountSchedule = async (accountId: string, s: Schedule): Promise<Schedule> =>
  mapSchedule(
    await http<ScheduleDTO>(`/bloggers/${accountId}/schedule`, {
      method: 'PUT',
      body: JSON.stringify(scheduleBody(s)),
    }),
  )

/** Снять своё правило аккаунта — он вернётся к расписанию пространства. */
export const resetAccountSchedule = async (accountId: string): Promise<Schedule> =>
  mapSchedule(await http<ScheduleDTO>(`/bloggers/${accountId}/schedule`, { method: 'DELETE' }))

// ── WB sales (content → Wildberries) ────────────────────────────────────────

// ── Team + invites (real) ────────────────────────────────────────────────────
interface TeamMemberDTO {
  id: string
  email: string | null
  role: string
  is_active: boolean
  created_at: string
  /** куратор → менеджер (ADR-004) */
  manager_user_id?: string | null
}
const ROLE_LABEL: Record<string, string> = { owner: 'Владелец', manager: 'Менеджер', curator: 'Куратор', creator: 'Креатор' }
const fmtDate = (iso: string): string => {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d.getTime())
    ? iso.slice(0, 10)
    : `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
}
function mapTeamMember(m: TeamMemberDTO): TeamMember {
  return {
    id: m.id,
    roleKey: m.role,
    managerId: m.manager_user_id ?? undefined,
    name: m.email ? m.email.split('@')[0] : ROLE_LABEL[m.role] ?? m.role,
    mail: m.email ?? '',
    role: ROLE_LABEL[m.role] ?? m.role,
    creators: 0,
    last: fmtDate(m.created_at),
    st: m.is_active ? 'ok' : 'error',
  }
}
export const getTeam = async (): Promise<TeamMember[]> => {
  const arr = await http<TeamMemberDTO[]>('/team/members')
  return (arr ?? []).map(mapTeamMember)
}
export const deleteTeamMember = (userId: string): Promise<void> =>
  http(`/team/members/${userId}`, { method: 'DELETE' })

/** Закрепить куратора за менеджером (только владелец): PATCH /team/members/{id}. null — открепить. */
export const setCuratorManager = (curatorId: string, managerId: string | null): Promise<void> =>
  http(`/team/members/${curatorId}`, { method: 'PATCH', body: JSON.stringify({ manager_user_id: managerId }) })

/**
 * Приглашение уже существующего креатора в портал: POST /creators/{id}/invite.
 * Креатор задаёт пароль по ссылке и входит по email. Ссылка приходит только в этом ответе.
 */
export async function inviteCreatorToPortal(
  creatorId: string,
  email: string,
  expiresInDays: number,
): Promise<{ url: string; expiresAt: string }> {
  const dto = await http<{ url?: string; token?: string; expires_at: string }>(`/creators/${creatorId}/invite`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ email, expires_in_days: expiresInDays }),
  })
  return { url: inviteUrl(dto.token, dto.url) ?? '', expiresAt: fmtDate(dto.expires_at) }
}

/**
 * Кандидаты в кураторы — участники команды, кроме креаторов. PATCH /creators
 * принимает только curator_id, поэтому выбор куратора по имени без этого списка невозможен.
 */
export const getCuratorOptions = async (): Promise<Array<{ id: string; name: string }>> =>
  (await getTeam()).filter((m) => m.roleKey !== 'creator').map((m) => ({ id: m.id, name: m.name }))

interface InviteDTO {
  id: string
  role: string
  email?: string
  created_at: string
  expires_at: string
  revoked_at: string | null
  token?: string
  url?: string
}
/**
 * Ссылка-приглашение на ТЕКУЩИЙ адрес сайта. Бэкенд строит url из своего FRONTEND_BASE_URL
 * (на локальном стенде это прод-домен), поэтому берём только токен и собираем /join?t= сами —
 * так ссылки работают в любом окружении.
 */
function inviteUrl(token: string | undefined, backendUrl?: string): string | undefined {
  const t = token ?? (backendUrl ? new URL(backendUrl).searchParams.get('t') ?? undefined : undefined)
  if (!t) return backendUrl
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/join?t=${encodeURIComponent(t)}`
}

function mapInvite(i: InviteDTO): Invite {
  return {
    id: i.id,
    token: i.token ?? i.id,
    // Сырой токен бэкенд отдаёт ТОЛЬКО при создании; в списке его нет, поэтому
    // здесь url остаётся пустым — собирать ссылку из id нельзя, она не сработает.
    url: inviteUrl(i.token, i.url),
    email: i.email,
    role: (i.role === 'manager' || i.role === 'curator' ? i.role : 'creator') as InviteRole,
    createdAt: fmtDate(i.created_at),
    expiresAt: fmtDate(i.expires_at),
    joined: 0,
    revoked: !!i.revoked_at,
  }
}
export const getInvites = async (): Promise<Invite[]> => {
  const arr = await http<InviteDTO[]>('/team/invites')
  return (arr ?? []).map(mapInvite)
}
/**
 * Живой контракт (2026-09-11): инвайт требует `email` получателя и заголовок
 * `Idempotency-Key`; для роли creator можно сразу передать curator_id и tags.
 * Креатор появляется в GET /creators только после принятия инвайта.
 */
export const createInvite = async (
  role: InviteRole,
  ttlDays: number,
  email: string,
  extra: { curator_id?: string; tags?: string[] } = {},
): Promise<Invite> => {
  const dto = await http<InviteDTO>('/team/invites', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ role, expires_in_days: ttlDays, email, ...extra }),
  })
  return mapInvite(dto)
}
/** Отзыв по id инвайта (сырой токен в URL больше не передаётся). */
export const revokeInvite = (inviteId: string): Promise<void> =>
  http(`/team/invites/${encodeURIComponent(inviteId)}`, { method: 'DELETE' })

// ── Billing (no endpoints yet — local/next-pass) ─────────────────────────────
// (getInvoices / getTiers удалены — §3 мёртвый код; тарифы экраны берут из store/константы)

// ── Keywords (real: /workspace/keywords, /creators/{id}/keywords) ─────────────
export interface KeywordItem {
  id: string
  keyword: string
  scope: string
  creator_id: string | null
}
export const getWorkspaceKeywords = (): Promise<KeywordItem[]> => http<KeywordItem[]>('/workspace/keywords')
export const addWorkspaceKeyword = (keyword: string): Promise<KeywordItem> =>
  http('/workspace/keywords', { method: 'POST', body: JSON.stringify({ keyword }) })
export const deleteWorkspaceKeyword = (id: string): Promise<void> =>
  http(`/workspace/keywords/${id}`, { method: 'DELETE' })
export const getCreatorKeywords = (creatorId: string): Promise<KeywordItem[]> =>
  http<KeywordItem[]>(`/creators/${creatorId}/keywords`)
export const addCreatorKeyword = (creatorId: string, keyword: string): Promise<KeywordItem> =>
  http(`/creators/${creatorId}/keywords`, { method: 'POST', body: JSON.stringify({ keyword }) })
export const deleteCreatorKeyword = (creatorId: string, keywordId: string): Promise<void> =>
  http(`/creators/${creatorId}/keywords/${keywordId}`, { method: 'DELETE' })
/** Replace-all: delete the creator's existing keywords, then add the given list. */
export const replaceCreatorKeywords = async (creatorId: string, keywords: string[]): Promise<void> => {
  const current = await getCreatorKeywords(creatorId)
  await Promise.all(current.map((k) => deleteCreatorKeyword(creatorId, k.id).catch(() => {})))
  await Promise.all(keywords.map((kw) => addCreatorKeyword(creatorId, kw).catch(() => {})))
}

// ── WB articles (real: /creators/{id}/articles) ──────────────────────────────
interface ArticleDTO {
  id: string
  creator_id: string
  art: string
}
export const getCreatorArticles = async (creatorId: string): Promise<Article[]> => {
  const arr = await http<ArticleDTO[]>(`/creators/${creatorId}/articles`)
  return (arr ?? []).map((a) => ({ id: a.id, art: a.art, product: a.art }))
}
export const addCreatorArticle = async (creatorId: string, art: string): Promise<Article> => {
  const a = await http<ArticleDTO>(`/creators/${creatorId}/articles`, {
    method: 'POST',
    body: JSON.stringify({ art }),
  })
  return { id: a.id, art: a.art, product: a.art }
}
export const deleteCreatorArticle = (creatorId: string, articleId: string): Promise<void> =>
  http(`/creators/${creatorId}/articles/${articleId}`, { method: 'DELETE' })

// ── Reparse (real: /bloggers/{blogger_id}/reparse) ───────────────────────────
/**
 * Разовый запуск парсинга аккаунта: POST /parsing-jobs (id привязки аккаунта = SocialAccount.id).
 * Кредиты списываются за сохранённые ролики; 402 — кредиты кончились.
 */
interface ParsingIssueDTO {
  scope?: unknown
  target?: unknown
  target_url?: unknown
  code?: unknown
  message?: unknown
  retryable?: unknown
}

const RETRYABLE_ISSUE_CODES = new Set(['rate_limited', 'platform_unavailable', 'provider_timeout', 'provider_error'])

interface ParsingJobDTO {
  job_id: string
  user_blogger_id: string
  status: string
  parameters?: { target_urls?: unknown }
  discovered_items_count?: number | null
  new_items_count?: number | null
  updated_items_count?: number | null
  skipped_items_count?: number | null
  failed_items_count?: number | null
  tokens_spent?: number | null
  finish_reason?: string | null
  truncated?: boolean
  issues?: ParsingIssueDTO[]
  error_code?: string | null
  error_message?: string | null
}

interface ParsingJobCreatedDTO {
  job_id: string
  status: string
}

function mapParsingJobStatus(status: string): ParsingJobStatusValue {
  if (status === 'pending') return 'queued'
  if (status === 'finishing') return 'running'
  if (status === 'finished') return 'completed'
  if (
    status === 'queued' || status === 'running' || status === 'completed' || status === 'partial' ||
    status === 'failed' || status === 'cancelled' || status === 'insufficient_credits'
  ) return status
  throw new Error(`Сервер вернул неизвестный статус задачи: ${status}`)
}

const nullableCount = (value: number | null | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

function mapParsingJob(dto: ParsingJobDTO): ParsingJob {
  if (!dto.job_id || !dto.user_blogger_id) {
    throw new Error('Сервер вернул некорректную задачу парсинга')
  }
  const issues: ParsingIssue[] = (dto.issues ?? []).map((issue) => {
    const target = typeof issue.target === 'string'
      ? issue.target
      : typeof issue.target_url === 'string' ? issue.target_url : null
    const code = typeof issue.code === 'string' ? issue.code : 'unknown'
    return {
      scope: typeof issue.scope === 'string' ? issue.scope : target ? 'target' : 'job',
      target,
      code,
      message: safeProviderIssueMessage(code, issue.message),
      retryable: issue.retryable === true || (target !== null && RETRYABLE_ISSUE_CODES.has(code)),
    }
  })
  if (issues.length === 0 && (dto.error_code || dto.error_message)) {
    issues.push({
      scope: 'job',
      target: null,
      code: dto.error_code ?? 'job_failed',
      message: safeProviderIssueMessage(dto.error_code ?? 'job_failed', dto.error_message),
      retryable: false,
    })
  }
  const parameterTargets = dto.parameters?.target_urls
  return {
    id: dto.job_id,
    accountId: dto.user_blogger_id,
    status: mapParsingJobStatus(dto.status),
    discovered: nullableCount(dto.discovered_items_count),
    new: nullableCount(dto.new_items_count),
    updated: nullableCount(dto.updated_items_count),
    skipped: nullableCount(dto.skipped_items_count),
    failed: nullableCount(dto.failed_items_count),
    charged: nullableCount(dto.tokens_spent),
    finishReason: dto.finish_reason ?? null,
    truncated: dto.truncated === true,
    targetUrls: Array.isArray(parameterTargets) ? parameterTargets.filter((url): url is string => typeof url === 'string') : [],
    issues,
  }
}

export interface StartParsingOptions {
  platform: Platform
  targetUrls?: readonly string[]
}

const parsingStarts = new Map<string, Promise<ParsingJob>>()

export const startParsing = (accountId: string, options?: StartParsingOptions): Promise<ParsingJob> => {
  let targetUrls: string[]
  try {
    targetUrls = options ? [...validateTargetUrls(options.platform, options.targetUrls ?? [])].sort() : []
  } catch (error) {
    return Promise.reject(error)
  }
  const requestKey = `${accountId}\n${targetUrls.join('\n')}`
  const existing = parsingStarts.get(requestKey)
  if (existing) return existing
  const request = http<ParsingJobCreatedDTO>('/parsing-jobs', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ user_blogger_id: accountId, target_urls: targetUrls }),
    })
    .then((dto): ParsingJob => {
      if (!dto.job_id) throw new Error('Сервер не вернул id задачи парсинга')
      return {
        id: dto.job_id,
        accountId,
        status: mapParsingJobStatus(dto.status),
        discovered: null,
        new: null,
        updated: null,
        skipped: null,
        failed: null,
        charged: null,
        finishReason: null,
        truncated: false,
        targetUrls,
        issues: [],
      }
    })
    .finally(() => {
      if (parsingStarts.get(requestKey) === request) parsingStarts.delete(requestKey)
    })
  parsingStarts.set(requestKey, request)
  return request
}

export const getParsingJob = async (jobId: string): Promise<ParsingJob> =>
  mapParsingJob(await http<ParsingJobDTO>(`/parsing-jobs/${encodeURIComponent(jobId)}`))

export const getParsingJobs = async (accountId: string): Promise<ParsingJob[]> => {
  const response = await http<{ total: number; items: ParsingJobDTO[] }>(
    `/parsing-jobs?user_blogger_id=${encodeURIComponent(accountId)}&limit=100&offset=0`,
  )
  return response.items.map(mapParsingJob)
}

// ── Auth (real — FastAPI JWT bearer) ─────────────────────────────────────────

/** FastAPI AuthUserResponse (also the shape returned by GET /me). */
interface AuthUserDTO {
  id: string
  email: string | null
  role: string
  workspace_name: string | null
  display_name: string | null
  curator_id: string | null
  tags: string[]
  is_active: boolean
  /** ADR-004: появится в client вместе с F2.5; до этого отсутствует */
  is_superuser?: boolean
  created_at: string
}
interface AuthResponse {
  access_token: string
  token_type?: string
  user: AuthUserDTO
}

const TITLE_BY_ROLE: Record<string, string> = {
  owner: 'Владелец',
  manager: 'Менеджер',
  curator: 'Куратор',
  creator: 'Креатор',
}

/** Map a backend user DTO onto the frontend SessionUser (owner/curator → team). */
function mapUser(u: AuthUserDTO): SessionUser {
  const isCreator = u.role === 'creator'
  return {
    id: u.id,
    name: u.display_name || (u.email ? u.email.split('@')[0] : '') || 'Пользователь',
    email: u.email ?? '',
    role: isCreator ? 'creator' : 'team',
    teamRole: u.role === 'owner' || u.role === 'manager' || u.role === 'curator' ? u.role : undefined,
    workspace: u.workspace_name ?? undefined,
    curatorId: u.curator_id ?? undefined,
    title: TITLE_BY_ROLE[u.role],
    isSuperuser: u.is_superuser === true,
  }
}

/** Restore a reload from the HttpOnly cookie, then trust the current `/me` role. */
export async function apiRestoreSession(): Promise<SessionUser | null> {
  if (isSessionRestoreBlocked()) {
    clearSession()
    return null
  }
  const bootstrapEpoch = getSessionEpoch()
  const refreshed = await getRefreshResult()
  if (!refreshed) {
    if (getSessionEpoch() === bootstrapEpoch) clearSession()
    return null
  }
  try {
    const current = await http<AuthUserDTO>('/me')
    return getSessionEpoch() === bootstrapEpoch ? mapUser(current) : null
  } catch {
    if (getSessionEpoch() === bootstrapEpoch) clearSession()
    return null
  }
}

/** GET /me: дата последних данных в скоупе и признак админа платформы. */
export async function getMe(): Promise<{ lastParsedAt: string | null; isSuperuser: boolean }> {
  const d = await http<AuthUserDTO & { last_parsed_at?: string | null }>('/me')
  return { lastParsedAt: d.last_parsed_at ?? null, isSuperuser: d.is_superuser === true }
}

/** GET /analytics/curators (владелец/менеджер, в скоупе): свод по кураторам. */
export async function getCuratorAnalytics(): Promise<
  Array<{ curatorId: string; name: string; creators: number; videos: number; views: number; er: number }>
> {
  const d = await http<{ items: Array<{ curator_id: string; name: string | null; creators_count: number; videos: number; views: number; er: number }> }>(
    '/analytics/curators',
  )
  return (d.items ?? []).map((x) => ({ curatorId: x.curator_id, name: x.name ?? '—', creators: x.creators_count, videos: x.videos, views: x.views, er: x.er }))
}

/**
 * Письмо со ссылкой для сброса пароля. Бэкенд ВСЕГДА отвечает 204, даже если такого
 * email нет: иначе по ответу можно было бы перебирать зарегистрированные адреса.
 * Поэтому экран показывает одинаковый текст при любом исходе.
 */
export const requestPasswordReset = async (email: string): Promise<void> => {
  await http('/auth/password/forgot', { method: 'POST', body: JSON.stringify({ email }) })
}

/** Новый пароль по токену из письма (`/reset-password?t=`). 204 — пароль изменён. */
export const confirmPasswordReset = async (token: string, newPassword: string): Promise<void> => {
  await http('/auth/password/reset', { method: 'POST', body: JSON.stringify({ token, new_password: newPassword }) })
}

export async function apiLogin(email: string, password: string): Promise<SessionUser> {
  clearSession()
  return coordinatedAuthMutation(async () => {
    const res = await authHttp<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
    startSession(res.access_token)
    return mapUser(res.user)
  })
}

export async function apiSignup(workspace: string, email: string, password: string): Promise<SessionUser> {
  clearSession()
  return coordinatedAuthMutation(async () => {
    const res = await authHttp<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ workspace_name: workspace, email, password }),
    })
    startSession(res.access_token)
    return mapUser(res.user)
  })
}

/** Creator with email+password credentials — same JWT endpoint, role=creator. */
export async function apiCreatorLogin(login: string, password: string): Promise<SessionUser> {
  return apiLogin(login, password)
}

/** Creator portal: one-time onboarding token → session (OpenAPI: /portal/token-login). */
// Вход креатора по коду (/portal/token-login) удалён на бэкенде: креатор входит по email и паролю,
// заданным при принятии инвайта (apiLogin).

/** POST /auth/logout while a non-secret tombstone blocks cookie restoration. */
export async function apiLogout(): Promise<boolean> {
  const token = getToken()
  blockSessionRestore()
  broadcastAuth('logout')
  try {
    const response = await coordinatedAuthMutation(() => fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      }))
    if (!response.ok) return false
    unblockSessionRestore()
    return true
  } catch {
    return false
  }
}

export async function apiManagerJoin(token: string, name: string, email: string, password: string): Promise<SessionUser> {
  // Принятие инвайта: POST /team/invites/accept (email должен совпасть с инвайтом).
  clearSession()
  return coordinatedAuthMutation(async () => {
    const res = await authHttp<AuthResponse>('/team/invites/accept', {
      method: 'POST',
      body: JSON.stringify({ token, name, email, password }),
    })
    startSession(res.access_token)
    return mapUser(res.user)
  })
}


// ── Портал креатора (real: /creator/*) ───────────────────────────────────────
// Роуты сотрудников (`/creators`, `/bloggers`, `/analytics/*`) креатору отдают 403.
// У него свои: профиль, свои аккаунты, своя лента и своя история метрик (F4.7).

interface CreatorHistoryDTO {
  date_from: string
  date_to: string
  items?: Array<{
    date: string
    followers: number | null
    views: number | null
    likes: number | null
    comments: number | null
    shares: number | null
  }>
}

const mapHistory = (d: CreatorHistoryDTO): HistoryPoint[] =>
  (d.items ?? []).map((p) => ({
    date: p.date,
    followers: p.followers ?? 0,
    views: p.views ?? 0,
    likes: p.likes ?? 0,
    comments: p.comments ?? 0,
    shares: p.shares ?? 0,
  }))

/** Профиль креатора для портала — то же тело, что `CreatorResponse` в кабинете. */
export const getMyCreatorProfile = async (): Promise<Creator> => mapCreator(await http<CreatorDTO>('/creator/profile'))

/** Свои аккаунты креатора (`BloggerWithStatsResponse[]`). */
export const getMyAccounts = async (): Promise<SocialAccount[]> => {
  const arr = await http<AccountDTO[]>('/creator/accounts')
  return (arr ?? []).map((a) => mapAccount(a, a.creator_id ?? ''))
}

/** Креатор сам добавляет ссылку на свой профиль или ролик: 202, дальше парсинг. */
export const addMyAccount = async (url: string): Promise<SocialAccount> => {
  const a = await http<AccountDTO>('/creator/accounts', {
    method: 'POST',
    body: JSON.stringify({ url }),
  })
  return mapAccount(a, a.creator_id ?? '')
}

/**
 * Лента креатора. Индекс `user_blogger_id → аккаунт` строим из `/creator/accounts`:
 * общий `ensureBloggerIndex()` ходит в `/bloggers`, а это роут сотрудника (403).
 */
export const getMyResults = async (): Promise<Video[]> => {
  // limit по умолчанию — 50: портал писал «50 всего» креатору со 123 роликами.
  const [res, accounts] = await Promise.all([
    http<{ total: number; items?: ContentDTO[] }>('/creator/results?limit=500'),
    getMyAccounts().catch(() => [] as SocialAccount[]),
  ])
  const idx: BloggerIndex = new Map()
  for (const a of accounts) {
    const ref: BloggerRef = { name: a.fullName || a.username, handle: a.username, platform: a.platform, curator: '' }
    idx.set(String(a.id), ref)
    if (a.bloggerId) idx.set(String(a.bloggerId), ref)
  }
  return (res.items ?? []).map((v) => mapContent(v, idx))
}

/** Своя история метрик по дням (портал). */
export const getMyHistory = async (): Promise<HistoryPoint[]> =>
  mapHistory(await http<CreatorHistoryDTO>('/creator/results/history'))

/** История метрик креатора для кабинета (F4.2). */
export const getCreatorHistory = async (creatorId: string): Promise<HistoryPoint[]> =>
  mapHistory(await http<CreatorHistoryDTO>(`/creators/${creatorId}/history`))


// ── Импорт листа «Блогеры» (real: POST /creators/import, F4.5 / ADR-009) ─────
// Лист уезжает на бэкенд текстом CSV: разбор намеренно на сервере, иначе правила
// чтения чужого формата разъедутся между браузером и API. dry_run — предпросмотр.

export type SheetImportOutcome = 'creator_created' | 'account_linked' | 'settings_updated' | 'skipped'

export interface SheetImportRow {
  line: number
  fullName: string
  platform: string | null
  handle: string | null
  outcome: SheetImportOutcome
  reason: string | null
}

export interface SheetImportReport {
  dryRun: boolean
  totalRows: number
  creatorsCreated: number
  accountsLinked: number
  settingsUpdated: number
  skipped: number
  rows: SheetImportRow[]
}

interface SheetImportReportDTO {
  dry_run: boolean
  total_rows: number
  creators_created: number
  accounts_linked: number
  settings_updated: number
  skipped: number
  rows?: Array<{
    line: number
    full_name: string
    platform: string | null
    handle: string | null
    outcome: SheetImportOutcome
    reason: string | null
  }>
}

export const importSheet = async (content: string, dryRun: boolean): Promise<SheetImportReport> => {
  const d = await http<SheetImportReportDTO>('/creators/import', {
    method: 'POST',
    body: JSON.stringify({ content, dry_run: dryRun }),
  })
  return {
    dryRun: d.dry_run,
    totalRows: d.total_rows,
    creatorsCreated: d.creators_created,
    accountsLinked: d.accounts_linked,
    settingsUpdated: d.settings_updated,
    skipped: d.skipped,
    rows: (d.rows ?? []).map((r) => ({
      line: r.line,
      fullName: r.full_name,
      platform: r.platform,
      handle: r.handle,
      outcome: r.outcome,
      reason: r.reason,
    })),
  }
}
