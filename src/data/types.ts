// types.ts — domain model for the SMIP frontend.
// These mirror the DTOs the BFF/backend is expected to return (see
// SMIP_SITE_BLUEPRINT_V1: DashboardSummaryDTO, CreatorListDTO, CreatorProfileDTO,
// VideoFeedDTO, …). The mock layer in data/mock.ts fulfils them locally for now.

import type { ParseState } from '@/lib/format'

/** Parsed social platforms. Telegram (TG) is a delivery channel, not parsed. */
export type Platform = 'TT' | 'YT' | 'IG' | 'VK' | 'TH' | 'PI'
export type Channel = 'TG'
export type PlatformOrChannel = Platform | Channel

export type Role = 'owner' | 'manager' | 'creator'
export type TgAccess = 'active' | 'sent' | 'none'
export type AccessStatus = 'active' | 'pending'
export type WbMode = 'relevant' | 'all'

/** Invite link a manager generates for a manager or creator to join the workspace. */
export type InviteRole = 'manager' | 'creator'
export interface Invite {
  token: string
  role: InviteRole
  /** dd.mm.yyyy */
  createdAt: string
  /** dd.mm.yyyy */
  expiresAt: string
  /** how many people already joined via this link */
  joined: number
  revoked?: boolean
}

export type AccountStatus = 'active' | 'error' | 'banned'

/** Per-platform social account with health status (replaces bare plats[]). */
export interface SocialAccount {
  platform: Platform
  url: string
  handle: string
  status: AccountStatus
  parseStatus?: ParseState
  updatedAt?: string
}

/** Per-creator auto-collect schedule (when/how often parsing runs). */
export interface Schedule {
  enabled: boolean
  /** HH:MM 24h */
  time: string
  /** max videos pulled per day */
  perDay: number
  /** active weekdays, 0=Пн … 6=Вс */
  days: number[]
  frequency: 'daily' | 'weekly' | 'manual'
}

/** WB substitute article bound to a creator (moat: content → Wildberries sales). */
export interface Article {
  id: string
  /** WB nomenclature id */
  art: string
  product: string
}

export interface Creator {
  name: string
  /** @handle */
  h: string
  /** free-form tags (replaces niche); workspace-level shared vocabulary */
  tags: string[]
  curator: string
  plats: Platform[]
  accounts?: SocialAccount[]
  wbKeywords?: string[]
  wbMode?: WbMode
  followers: number
  growth: string
  growthPct: string
  videos: number
  views: number
  likes: number
  comments: number
  reposts: number
  er: string
  today: number
  status: ParseState
  updated: string
  trend: number[]

  // ── derived workflow fields ──
  role: Role
  tg: { connected: boolean; access: TgAccess; notify: boolean }
  access: { login: string; status: AccessStatus; issued: string }
  /** Token-URL + PIN access for the creator portal. Generated on demand, revocable. */
  portalAccess?: { token: string; pin: string; issued: string; revoked?: boolean }
}

export interface Video {
  ti: string
  /** author name */
  a: string
  pl: Platform
  views: number
  likes: number
  comments: number
  reposts: number
  er: string
  dur: string
  d: string
  status: ParseState
  checked: string
  hue: number
  prod: string
  art: string
  description?: string
}

export interface Worker {
  ini: string
  name: string
  u: string
  role: string
  videos: number
  views: number
  er: string
  comments: number
  reposts: number
  best: string
  trend: number
  status: ParseState
  /** [monthLabel, views, videos][] */
  months: Array<[string, number, number]>
}

export interface AllVideoRow {
  d: string
  ti: string
  by: string
  u: string
  pl: Platform
  art: string
  prod: string
  cur: string
  views: number
  likes: number
  com: number
  rep: number
  er: string
  status: ParseState
}

export interface TeamMember {
  name: string
  mail: string
  role: string
  creators: number
  last: string
  st: ParseState
}

export interface Invoice {
  d: string
  n: string
  sum: string
  st: string
}

/** WB sales row — content→sales attribution per substitute article (the moat). */
export interface WbSale {
  art: string
  product: string
  creator: string
  /** main driving platform */
  pl: Platform
  views: number
  orders: number
  /** выкупы */
  buyouts: number
  /** ₽ */
  revenue: number
  /** ₽ marketing cost per buyout */
  cac: number
  /** ₽ cost per 1000 views */
  cpm: number
  /** revenue month-over-month, % */
  momPct: number
}

export type TierKey = 'free' | 'start' | 'pro' | 'business'

export type QuotaAction = 'video' | 'profile' | 'reparse'

export interface Tier {
  k: TierKey
  n: string
  pr: string
  m?: string
  sub: string
  cta: string
  tone: 'primary' | 'ghost'
  current?: boolean
  featured?: boolean
  /** small corner tag, e.g. "Макс" */
  badge?: string
  /** monthly parse volume (videos) — drives the volume-based pricing model */
  videosPerMonth: number
  /** monthly AI requests; null = unlimited */
  aiPerMonth: number | null
  /** Monthly parse credits. Replaces the old videosPerMonth field in UI. */
  quotaLimit: number
  /** [label, value][] */
  q: Array<[string, string]>
}
