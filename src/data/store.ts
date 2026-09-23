// store.ts — reactive in-memory data store (Approach 1).
// Seeds from the static mock fixtures (deep-cloned) and exposes mutations +
// a pub/sub so React can re-render via useStore. Demo data lives in memory only
// and is recreated on full page reload (persistence variant C). The api/ layer
// reads/writes this store; swapping it for a real backend stays localized.

import type { Article, Creator, Invite, InviteRole, Platform, QuotaAction, QuotaState, Schedule, Tier, TierKey, Video, WbMode } from './types'
import { CREATORS, TIERS, VIDEOS, buildCreatorAccounts, slugFromHandle } from './mock'

type Listener = () => void

const clone = <T>(v: T): T => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)))

// Seed: one active invite so the team screen shows a realistic state on first load.
const SEED_INVITES: Invite[] = [
  { id: 'k49o8akmtwmgf7sox2', token: 'k49o8akmtwmgf7sox2', role: 'manager', createdAt: '20.06.2026', expiresAt: '27.06.2026', joined: 0 },
]

// stable empty ref for creators with no articles (safe useSyncExternalStore snapshot)
const EMPTY_ARTICLES: Article[] = []

// WB substitute articles per creator handle (seeded for the demo lead creator)
const SEED_ARTICLES: Record<string, Article[]> = {
  '@dimaloseff': [
    { id: 'a1', art: '184920341', product: 'Наушники Pro X' },
    { id: 'a2', art: '209114782', product: 'Чехол MagSafe' },
  ],
}

// global auto-collect schedule (one per workspace, not per creator)
// До ответа /workspace/schedule — выключено и без дней: «включено в 06:00» было сидом,
// а не настройкой пространства (ADR-002). Дни нумеруются как в API: 1=Пн … 7=Вс.
const DEFAULT_SCHEDULE: Schedule = { enabled: false, time: '06:00', perDay: 0, days: [], frequency: 'daily' }

let creators: Creator[] = []
let videos: Video[] = []
let invites: Invite[] = clone(SEED_INVITES)
let articles: Record<string, Article[]> = clone(SEED_ARTICLES)
let globalSchedule: Schedule = clone(DEFAULT_SCHEDULE)
let version = 0
let aid = 100
const listeners = new Set<Listener>()

function emit() {
  version++
  listeners.forEach((l) => l())
}

export interface NewCreatorInput {
  name: string
  handle: string
  plats: Platform[]
  curator?: string
  tags?: string[]
  wbKeywords?: string[]
  wbMode?: WbMode
}

// Runtime counter so creators created in one session get unique ids without
// Math.random. Seeds use fixed literals; this only runs on user action.
let creatorSeq = 0

function buildCreator(input: NewCreatorInput): Creator {
  const h = input.handle.startsWith('@') ? input.handle : '@' + input.handle
  const plats: Platform[] = input.plats.length ? input.plats : ['TT']
  const name = input.name.trim() || 'Новый креатор'
  const id = `cr_${slugFromHandle(h)}_${++creatorSeq}`
  return {
    id,
    name,
    h,
    tags: input.tags?.length ? input.tags : ['Новый'],
    curator: input.curator?.trim() || 'Анна Краснова',
    plats,
    accounts: buildCreatorAccounts(id, h, name, plats),
    wbKeywords: input.wbKeywords ?? [],
    wbMode: input.wbMode ?? 'relevant',
    followers: 0,
    growth: '+0',
    growthPct: '+0%',
    videos: 0,
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    er: '—',
    today: 0,
    status: 'parsing',
    updated: 'парсинг…',
    trend: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    role: 'creator',
    tg: { connected: false, access: 'none', notify: false },
  }
}

export interface CreatorDraft {
  name: string
  surname: string
  url: string
  curator?: string
  tags?: string[]
  wbKeywords?: string[]
  wbMode?: WbMode
}

let draft: CreatorDraft = { name: '', surname: '', url: '' }
let lastCreated: Creator | null = null
let lastParsedAt: string | null = null

// ── billing state (which tier is active + DataLens add-on + payment method) ──
export type PaymentKind = 'card' | 'invoice'
export interface PaymentMethod {
  kind: PaymentKind
  /** last 4 digits for a card, or company name for an invoice */
  label: string
}
export interface Billing {
  tier: TierKey
  dataLens: boolean
  payment: PaymentMethod
  quotaUsed: number      // credits consumed this month
  quotaLimit: number     // credits allowed this month (from tier)
}
const SEED_BILLING: Billing = {
  tier: 'pro',
  dataLens: true,
  // Эндпоинта биллинга нет — способ оплаты не выдумываем (пустой label = «не задан»).
  payment: { kind: 'card', label: '' },
  quotaUsed: 1_847,
  quotaLimit: 5_000,
}

// Quota cost per action
const QUOTA_COST: Record<QuotaAction, number> = { video: 1, profile: 2, reparse: 1 }
let billing: Billing = clone(SEED_BILLING)

// Real quota hydrated from GET /me/quota (null until loaded → billing fallback).
const EMPTY_QUOTA: QuotaState = Object.freeze({ used: 0, limit: 0, pct: 0, remaining: 0, purchased: 0, pool: 0 })
let realQuota: QuotaState | null = null

// pending selection while the user moves through the Pay flow (select → checkout
// → success); applied to `billing` only on success so the modals stay in sync.
export interface PayDraft {
  tier: TierKey
  dataLens: boolean
}
let payDraft: PayDraft = { tier: 'pro', dataLens: true }

/** Detect the social platform from a profile/video URL. Returns null when unknown. */
export function detectPlatform(url: string): Platform | null {
  const u = url.toLowerCase().trim()
  if (!u) return null
  if (u.includes('tiktok')) return 'TT'
  if (u.includes('youtu')) return 'YT'
  if (u.includes('instagr')) return 'IG'
  if (u.includes('threads')) return 'TH'
  if (u.includes('vk.com') || u.includes('vk.ru') || u.includes('vkvideo') || u.includes('vkvideo.ru')) return 'VK'
  if (u.includes('likee')) return 'LK'
  if (u.includes('dzen.ru') || u.includes('zen.yandex')) return 'DZ'
  return null
}

export interface ParsedLink {
  url: string
  platform: Platform | null
  handle: string
}

/** Split a multiline textarea value into per-line parsed links with detected platform + @handle. */
export function parseLinks(text: string): ParsedLink[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((url) => {
      const m = url.match(/@([a-z0-9._-]+)/i)
      return { url, platform: detectPlatform(url), handle: m ? '@' + m[1] : '' }
    })
}

function deriveHandle(url: string, name: string): string {
  const m = url.match(/@([a-z0-9._-]+)/i)
  if (m) return '@' + m[1]
  const slug = name.toLowerCase().replace(/[^a-zа-я0-9]+/gi, '').slice(0, 16)
  return '@' + (slug || 'creator') + Math.floor(Math.random() * 90 + 10)
}

/**
 * Resolve a creator by id OR handle (with or without the leading @). Identity is
 * id-based (primary key); handle lookups stay supported for existing callers.
 */
const matches = (c: Creator, key: string): boolean =>
  c.id === key || c.h === key || c.h.replace('@', '') === key

export const store = {
  getCreators: (): Creator[] => creators,
  getVideos: (): Video[] => videos,
  getCreator: (idOrHandle: string): Creator | undefined =>
    creators.find((c) => matches(c, idOrHandle)),
  allTags(): string[] {
    const all = new Set<string>()
    creators.forEach((c) => c.tags.forEach((t) => all.add(t)))
    return [...all].sort()
  },
  getVersion: (): number => version,

  /** Drop every workspace-bound snapshot before logout or account switch. */
  clearSessionData(): void {
    creators = []
    videos = []
    invites = []
    articles = {}
    globalSchedule = clone(DEFAULT_SCHEDULE)
    realQuota = null
    draft = { name: '', surname: '', url: '' }
    lastCreated = null
    lastParsedAt = null
    payDraft = { tier: 'pro', dataLens: true }
    emit()
  },

  // ── hydration setters (populated from the real API via api/client) ──────────
  setCreators(list: Creator[]): void {
    creators = list
    emit()
  },
  upsertCreator(c: Creator): void {
    const i = creators.findIndex((x) => x.id === c.id)
    creators = i >= 0 ? creators.map((x) => (x.id === c.id ? c : x)) : [c, ...creators]
    emit()
  },
  removeCreatorById(id: string): void {
    creators = creators.filter((c) => c.id !== id)
    emit()
  },
  setVideos(list: Video[]): void {
    videos = list
    emit()
  },
  setLastCreated(c: Creator | null): void {
    lastCreated = c
    emit()
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },

  createCreator(input: NewCreatorInput): Creator {
    const c = buildCreator(input)
    creators = [c, ...creators]
    emit()
    return c
  },

  setCreatorTg(handle: string, patch: Partial<Creator['tg']>): void {
    creators = creators.map((c) => (matches(c, handle) ? { ...c, tg: { ...c.tg, ...patch } } : c))
    emit()
  },

  // ── creator CRUD ──────────────────────────────────────────────────────────
  updateCreator(handle: string, patch: Partial<Creator>): void {
    creators = creators.map((c) => (matches(c, handle) ? { ...c, ...patch } : c))
    emit()
  },
  addCreatorPlatform(handle: string, platform: Platform): void {
    creators = creators.map((c) => (matches(c, handle) && !c.plats.includes(platform) ? { ...c, plats: [...c.plats, platform] } : c))
    emit()
  },
  removeCreatorPlatform(handle: string, platform: Platform): void {
    creators = creators.map((c) => (matches(c, handle) ? { ...c, plats: c.plats.filter((p) => p !== platform) } : c))
    emit()
  },
  /** Archive = remove from the active list (demo: reload restores seeds). */
  archiveCreator(handle: string): void {
    creators = creators.filter((c) => !matches(c, handle))
    emit()
  },

  // ── WB articles per creator ─────────────────────────────────────────────────
  getArticles: (handle: string): Article[] => articles[handle] ?? EMPTY_ARTICLES,
  addArticle(handle: string, art: string, product: string): void {
    const next = [...(articles[handle] ?? []), { id: 'a' + ++aid, art: art.trim(), product: product.trim() }]
    articles = { ...articles, [handle]: next }
    emit()
  },
  updateArticle(handle: string, id: string, patch: Partial<Article>): void {
    articles = { ...articles, [handle]: (articles[handle] ?? []).map((a) => (a.id === id ? { ...a, ...patch } : a)) }
    emit()
  },
  removeArticle(handle: string, id: string): void {
    articles = { ...articles, [handle]: (articles[handle] ?? []).filter((a) => a.id !== id) }
    emit()
  },
  setArticles(handle: string, codes: string[]): void {
    const existing = articles[handle] ?? []
    const next = codes.map((code) => {
      const found = existing.find((a) => a.art === code)
      return found ?? { id: 'a' + ++aid, art: code, product: code }
    })
    articles = { ...articles, [handle]: next }
    emit()
  },

  // ── global auto-collect schedule (workspace-level) ───────────────────────────
  getSchedule: (): Schedule => globalSchedule,
  setSchedule(patch: Partial<Schedule>): void {
    globalSchedule = { ...globalSchedule, ...patch }
    emit()
  },

  resetDemo(): void {
    creators = clone(CREATORS)
    videos = clone(VIDEOS)
    invites = clone(SEED_INVITES)
    articles = clone(SEED_ARTICLES)
    globalSchedule = clone(DEFAULT_SCHEDULE)
    billing = clone(SEED_BILLING)
    emit()
  },

  getDraft: (): CreatorDraft => draft,
  setDraft(patch: Partial<CreatorDraft>): void {
    draft = { ...draft, ...patch }
    emit()
  },
  resetDraft(): void {
    draft = { name: '', surname: '', url: '' }
    emit()
  },
  getLastCreated: (): Creator | null => lastCreated,
  /** Дата последних данных в скоупе пользователя (GET /me → last_parsed_at, YYYY-MM-DD) */
  getLastParsedAt: (): string | null => lastParsedAt,
  setLastParsedAt(v: string | null): void {
    lastParsedAt = v
    emit()
  },
  createFromDraft(): Creator {
    const name = [draft.name, draft.surname].filter(Boolean).join(' ').trim() || 'Новый креатор'
    const parsed = parseLinks(draft.url)
    const plats = Array.from(new Set(parsed.map((p) => p.platform).filter((p): p is Platform => p !== null)))
    const firstHandle = parsed.find((p) => p.handle)?.handle
    const c = buildCreator({
      name,
      handle: deriveHandle(firstHandle || draft.url, name),
      plats,
      curator: draft.curator,
      tags: draft.tags,
      wbKeywords: draft.wbKeywords,
      wbMode: draft.wbMode,
    })
    creators = [c, ...creators]
    lastCreated = c
    draft = { name: '', surname: '', url: '' }
    emit()
    return c
  },

  // ── invites (ссылки-приглашения) ────────────────────────────────────────
  getInvites: (): Invite[] => invites,
  createInvite(role: InviteRole, ttlDays: number): Invite {
    const now = new Date()
    const exp = new Date(now.getTime() + ttlDays * 86400000)
    const fmtDate = (d: Date) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
    const token = Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8)
    // OpenAPI InviteCreated.url — only known here at creation time.
    const inv: Invite = { id: token, token, url: INVITE_BASE + token, role, createdAt: fmtDate(now), expiresAt: fmtDate(exp), joined: 0 }
    invites = [inv, ...invites]
    emit()
    return inv
  },
  revokeInvite(token: string): void {
    invites = invites.map((i) => (i.token === token ? { ...i, revoked: true } : i))
    emit()
  },

  // ── creator portal access (token-URL invite, no PIN) ─────────────────────
  generatePortalAccess(handle: string): { token: string; url: string } {
    const token = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8)
    const url = PORTAL_BASE + token
    const now = new Date()
    const issued = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`
    creators = creators.map((c) => matches(c, handle) ? { ...c, portalAccess: { token, url, issued } } : c)
    emit()
    return { token, url }
  },
  revokePortalAccess(handle: string): void {
    creators = creators.map((c) => matches(c, handle) && c.portalAccess ? { ...c, portalAccess: { ...c.portalAccess, revoked: true } } : c)
    emit()
  },
  lookupPortalToken(token: string): Creator | null {
    return creators.find((c) => c.portalAccess?.token === token && !c.portalAccess.revoked) ?? null
  },

  // ── billing / tiers ───────────────────────────────────────────────────────
  getTiers: (): Tier[] => TIERS,
  getBilling: (): Billing => billing,
  setTier(k: TierKey): void {
    billing = { ...billing, tier: k }
    emit()
  },
  toggleDataLens(on?: boolean): void {
    billing = { ...billing, dataLens: on ?? !billing.dataLens }
    emit()
  },
  setPayment(patch: Partial<PaymentMethod>): void {
    billing = { ...billing, payment: { ...billing.payment, ...patch } }
    emit()
  },
  getPayDraft: (): PayDraft => payDraft,
  setPayDraft(patch: Partial<PayDraft>): void {
    payDraft = { ...payDraft, ...patch }
    emit()
  },
  /** Commit the Pay-flow selection to the active billing state (called on success). */
  applyPay(): void {
    billing = { ...billing, tier: payDraft.tier, dataLens: payDraft.dataLens }
    emit()
  },

  // ── quota tracking ────────────────────────────────────────────────────────
  getQuota(): QuotaState {
    // До ответа /me/quota — нули, а не сид «1 847 из 5 000» (ADR-002).
    // Константа, а НЕ новый литерал: снимок читается через useSyncExternalStore,
    // и новый объект на каждый вызов давал бесконечный ререндер («Maximum update
    // depth exceeded» на экране «Оплата», пока /me/quota ещё не ответил).
    return realQuota ?? EMPTY_QUOTA
  },
  /** Hydrate the real quota from the API (see api/client getQuota). */
  setQuota(q: QuotaState): void {
    realQuota = q
    emit()
  },
  consumeQuota(action: QuotaAction, count = 1): boolean {
    const cost = (QUOTA_COST[action] ?? 1) * count
    if (billing.quotaUsed + cost > billing.quotaLimit) return false
    billing = { ...billing, quotaUsed: billing.quotaUsed + cost }
    emit()
    return true
  },
  resetQuota(): void {
    billing = { ...billing, quotaUsed: 0 }
    emit()
  },
}

/** Public base for invite links (swap for the real domain when the backend lands). */
export const INVITE_BASE = 'https://app.smip.ru/invite/'

/** Public base for creator-portal invite links (token-URL, no PIN).
 *  Token is a `?t=` query param so Portal.tsx's parser and the exact `/portal` route match it. */
export const PORTAL_BASE = 'https://app.smip.ru/portal?t='
