// store.ts — reactive in-memory data store (Approach 1).
// Seeds from the static mock fixtures (deep-cloned) and exposes mutations +
// a pub/sub so React can re-render via useStore. Demo data lives in memory only
// and is recreated on full page reload (persistence variant C). The api/ layer
// reads/writes this store; swapping it for a real backend stays localized.

import type { Article, Creator, Invite, InviteRole, Platform, QuotaAction, Schedule, Tier, TierKey, Video, WbMode } from './types'
import { CREATORS, TIERS, VIDEOS } from './mock'

type Listener = () => void

const clone = <T>(v: T): T => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)))

// Seed: one active invite so the team screen shows a realistic state on first load.
const SEED_INVITES: Invite[] = [
  { token: 'k49o8akmtwmgf7sox2', role: 'manager', createdAt: '20.06.2026', expiresAt: '27.06.2026', joined: 0 },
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
const DEFAULT_SCHEDULE: Schedule = { enabled: true, time: '06:00', perDay: 30, days: [0, 1, 2, 3, 4], frequency: 'daily' }

let creators: Creator[] = clone(CREATORS)
let videos: Video[] = clone(VIDEOS)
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

function buildCreator(input: NewCreatorInput): Creator {
  const h = input.handle.startsWith('@') ? input.handle : '@' + input.handle
  return {
    name: input.name.trim() || 'Новый креатор',
    h,
    tags: input.tags?.length ? input.tags : ['Новый'],
    curator: input.curator?.trim() || 'Анна Краснова',
    plats: input.plats.length ? input.plats : ['TT'],
    wbKeywords: input.wbKeywords ?? [],
    wbMode: input.wbMode ?? 'relevant',
    followers: 0,
    growth: '+0',
    growthPct: '+0%',
    videos: 0,
    views: 0,
    likes: 0,
    comments: 0,
    reposts: 0,
    er: '—',
    today: 0,
    status: 'parsing',
    updated: 'парсинг…',
    trend: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    role: 'creator',
    tg: { connected: false, access: 'none', notify: false },
    access: { login: h.replace('@', '') + '@smip', status: 'pending', issued: 'сегодня' },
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
  payment: { kind: 'card', label: '4402' },
  quotaUsed: 1_847,
  quotaLimit: 5_000,
}

// Quota cost per action
const QUOTA_COST: Record<QuotaAction, number> = { video: 1, profile: 2, reparse: 1 }
let billing: Billing = clone(SEED_BILLING)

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
  if (u.includes('pinterest') || u.includes('pin.it')) return 'PI'
  if (u.includes('vk.com') || u.includes('vk.ru') || u.includes('vkvideo') || u.includes('vkvideo.ru')) return 'VK'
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

export const store = {
  getCreators: (): Creator[] => creators,
  getVideos: (): Video[] => videos,
  getCreator: (handle: string): Creator | undefined =>
    creators.find((c) => c.h === handle || c.h.replace('@', '') === handle),
  allTags(): string[] {
    const all = new Set<string>()
    creators.forEach((c) => c.tags.forEach((t) => all.add(t)))
    return [...all].sort()
  },
  getVersion: (): number => version,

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
    creators = creators.map((c) => (c.h === handle ? { ...c, tg: { ...c.tg, ...patch } } : c))
    emit()
  },

  // ── creator CRUD ──────────────────────────────────────────────────────────
  updateCreator(handle: string, patch: Partial<Creator>): void {
    creators = creators.map((c) => (c.h === handle ? { ...c, ...patch } : c))
    emit()
  },
  addCreatorPlatform(handle: string, platform: Platform): void {
    creators = creators.map((c) => (c.h === handle && !c.plats.includes(platform) ? { ...c, plats: [...c.plats, platform] } : c))
    emit()
  },
  removeCreatorPlatform(handle: string, platform: Platform): void {
    creators = creators.map((c) => (c.h === handle ? { ...c, plats: c.plats.filter((p) => p !== platform) } : c))
    emit()
  },
  /** Archive = remove from the active list (demo: reload restores seeds). */
  archiveCreator(handle: string): void {
    creators = creators.filter((c) => c.h !== handle)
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
    const inv: Invite = { token, role, createdAt: fmtDate(now), expiresAt: fmtDate(exp), joined: 0 }
    invites = [inv, ...invites]
    emit()
    return inv
  },
  revokeInvite(token: string): void {
    invites = invites.map((i) => (i.token === token ? { ...i, revoked: true } : i))
    emit()
  },

  // ── creator portal access (token-URL + PIN) ──────────────────────────────
  generatePortalAccess(handle: string): { token: string; pin: string } {
    const token = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8)
    const pin = String(Math.floor(100000 + Math.random() * 900000))
    const now = new Date()
    const issued = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`
    creators = creators.map((c) => c.h === handle ? { ...c, portalAccess: { token, pin, issued } } : c)
    emit()
    return { token, pin }
  },
  revokePortalAccess(handle: string): void {
    creators = creators.map((c) => c.h === handle && c.portalAccess ? { ...c, portalAccess: { ...c.portalAccess, revoked: true } } : c)
    emit()
  },
  lookupPortalToken(token: string): Creator | null {
    return creators.find((c) => c.portalAccess?.token === token && !c.portalAccess.revoked) ?? null
  },
  lookupPortalPin(pin: string): Creator | null {
    return creators.find((c) => c.portalAccess?.pin === pin && !c.portalAccess.revoked) ?? null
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
  getQuota(): { used: number; limit: number; pct: number } {
    const { quotaUsed: used, quotaLimit: limit } = billing
    return { used, limit, pct: limit > 0 ? Math.round((used / limit) * 100) : 0 }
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
