// types.ts — domain model for the SMIP frontend.
// These mirror the DTOs the BFF/backend is expected to return (see
// SMIP_SITE_BLUEPRINT_V1: DashboardSummaryDTO, CreatorListDTO, CreatorProfileDTO,
// VideoFeedDTO, …). The mock layer in data/mock.ts fulfils them locally for now.

import type { ParseState } from '@/lib/format'

/** Parsed social platforms. Telegram (TG) is a delivery channel, not parsed. */
// Площадки, которые парсер РЕАЛЬНО умеет собирать. Pinterest убран: в парсере
// ноль строк кода под него (аудит 2026-07-22), а предлагать его — значит
// продать клиенту аккаунт, который никогда не спарсится.
// LK — Likee, DZ — Дзен: парсер умеет с F3.9, коды согласованы с client (ADR-006).
export type Platform = 'TT' | 'YT' | 'IG' | 'VK' | 'TH' | 'LK' | 'DZ'
export type Channel = 'TG'
export type PlatformOrChannel = Platform | Channel

export type Role = 'owner' | 'manager' | 'creator'
export type TgAccess = 'active' | 'sent' | 'none'
export type WbMode = 'relevant' | 'all'

/** Invite link a manager generates for a manager or creator to join the workspace. */
export type InviteRole = 'manager' | 'curator' | 'creator'
export interface Invite {
  /** id инвайта — по нему отзыв (DELETE /team/invites/{id}) */
  id: string
  token: string
  role: InviteRole
  /**
   * Full invite URL (OpenAPI v1.1.1: InviteCreated.url). Known only at creation
   * time — the backend does not echo it back on subsequent list calls.
   */
  url?: string
  /** email, на который выписано приглашение (бэкенд отдаёт его в списке) */
  email?: string
  /** dd.mm.yyyy */
  createdAt: string
  /** dd.mm.yyyy */
  expiresAt: string
  /** how many people already joined via this link */
  joined: number
  revoked?: boolean
}

/** Account health (OpenAPI v1.1.1: SocialAccount.status). */
export type AccountStatus = 'active' | 'error' | 'banned'
/** Per-account parsing lifecycle (OpenAPI v1.1.1: SocialAccount.parsing_status). */
export type ParsingStatus = 'pending' | 'parsing' | 'done' | 'error'

/**
 * Per-platform social account owned by a Creator (OpenAPI v1.1.1: SocialAccount).
 * A creator is a *person* who may own many accounts, including two on the same
 * platform. Creator-level aggregate metrics are derived from these accounts.
 */
export interface SocialAccount {
  /** uuid — primary key (OpenAPI: SocialAccount.id) */
  id: string
  /** parsed-blogger id (OpenAPI: SocialAccount.blogger_id) — target of /bloggers/{id}/reparse */
  bloggerId?: string
  /** owning Creator.id (OpenAPI: SocialAccount.creator_id) */
  creatorId: string
  platform: Platform
  /** @handle / login on the platform (OpenAPI: SocialAccount.username) */
  username: string
  /** display name on the platform (OpenAPI: SocialAccount.full_name) */
  fullName: string
  status: AccountStatus
  /** OpenAPI: SocialAccount.is_active — collection enabled/paused */
  isActive: boolean
  followers: number
  parsingStatus: ParsingStatus
  /** ISO or display date of the last successful parse (OpenAPI: last_parsing_date) */
  lastParsingDate?: string
  /**
   * F4.6: ошибка ПОСЛЕДНЕЙ завершённой задачи парсинга этого аккаунта.
   * Успешный парсинг после сбоя её гасит, поэтому undefined — «сейчас всё в порядке».
   */
  lastError?: { code: string | null; message: string | null }
  /** per-account rollup (OpenAPI: SocialAccount.stats) */
  stats: {
    views: number
    videos: number
    likes: number
    comments: number
    shares: number
    er: string
    trend: number[]
  }
}

/** Per-creator auto-collect schedule (when/how often parsing runs). */
export interface Schedule {
  enabled: boolean
  /** HH:MM 24h, локальное время Москвы (ADR-008) */
  time: string
  /** ограничение аккаунтов за один запуск; 0 — без ограничения */
  perDay: number
  /** дни недели: 1=Пн … 7=Вс — как в API, чтобы не путать нумерацию при передаче */
  days: number[]
  frequency: 'daily' | 'weekly' | 'manual'
  /** ISO момента следующего запуска; null — автозапуска нет */
  nextRunAt?: string | null
  /** ISO последнего срабатывания */
  lastRunAt?: string | null
  /** для аккаунта: своего правила нет, показано правило пространства */
  inherited?: boolean
  scope?: 'workspace' | 'account'
}

/** WB substitute article bound to a creator (moat: content → Wildberries sales). */
export interface Article {
  id: string
  /** WB nomenclature id (OpenAPI create takes only `art`) */
  art: string
  /** display-only / Phase-2 — the API has no product name on the Article DTO */
  product: string
}

export interface Creator {
  /** uuid — primary key (OpenAPI v1.1.1: Creator.id). Identity is id-based, not handle. */
  id: string
  name: string
  /** @handle — display/legacy convenience; NOT the identity key */
  h: string
  /** free-form tags (replaces niche); workspace-level shared vocabulary */
  tags: string[]
  /** display curator name (OpenAPI: Creator.curator_name) */
  curator: string
  /** owning curator id (OpenAPI: Creator.curator_id) */
  curatorId?: string
  plats: Platform[]
  /** the creator's social accounts; creator-level metrics are derived from these */
  accounts: SocialAccount[]
  wbKeywords?: string[]
  wbMode?: WbMode
  /** First day counted by the server for working-day compensation. */
  workStartedOn?: string | null
  // ── denormalized aggregate display fields (derived from accounts on the API) ──
  followers: number
  growth: string
  growthPct: string
  videos: number
  views: number
  likes: number
  comments: number
  shares: number
  er: string
  today: number
  status: ParseState
  updated: string
  trend: number[]

  // ── derived workflow fields ──
  role: Role
  tg: { connected: boolean; access: TgAccess; notify: boolean }
  /**
   * Creator-portal invite (OpenAPI v1.1.1: PortalAccess). Token-URL only, no PIN.
   * Generated on demand, revocable. `url` is known only at creation time.
   */
  portalAccess?: { token: string; url?: string; issued: string; revoked?: boolean }
}

export interface Video {
  /** UI-only/derived: the API VideoFeed DTO has no title field — kept for the mock. */
  ti: string
  /** author name */
  a: string
  /** null — площадку определить не удалось; в UI «—», а не выдуманный TikTok. */
  pl: Platform | null
  /** прямая ссылка на ролик (ContentDTO.link); у демо-роликов лендинга её нет */
  link?: string
  /**
   * @хэндл аккаунта, который снял ролик. Именно аккаунта, а не креатора:
   * у одного человека несколько площадок, и общий хэндл креатора для
   * YouTube-ролика был бы неверным.
   */
  u?: string
  views: number | null
  likes: number
  comments: number
  shares: number
  er: string
  /** UI-only/derived: no API source — optional presentation field. */
  dur: string
  d: string
  status: ParseState
  checked: string
  hue: number
  /** UI-only/derived: display product name (API create takes only `art`). */
  prod: string
  art: string
  description?: string
  /** F4.1: ролик — ремикс или дуэт чужого контента (`is_remix` в ленте). */
  isRemix?: boolean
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
  shares: number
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
  /** null — площадку определить не удалось; в UI «—». */
  pl: Platform | null
  /** прямая ссылка на ролик */
  link?: string
  art: string
  prod: string
  cur: string
  views: number | null
  likes: number
  com: number
  shares: number
  er: string
  status: ParseState
}

export interface TeamMember {
  /** user id (OpenAPI: TeamMemberResponse.id) — нужен для DELETE /team/members/{id} и curator_id */
  id: string
  /** raw role key: owner | manager | curator | creator */
  roleKey: string
  /** для куратора — id закреплённого менеджера (ADR-004) */
  managerId?: string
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

/** Точка дневной истории метрик креатора (F4.2: GET /creators/{id}/history). */
export interface HistoryPoint {
  /** YYYY-MM-DD */
  date: string
  followers: number
  views: number
  likes: number
  comments: number
  shares: number
}

export type QuotaAction = 'video' | 'profile' | 'reparse'

/** Кредиты воркспейса (GET /me/quota): месячный лимит + купленные. */
export interface QuotaState {
  /** списано из общего пула (месяц + купленные) */
  used: number
  /** месячный лимит */
  limit: number
  /** процент израсходованного от общего пула */
  pct: number
  /** всего осталось прямо сейчас: остаток месяца + купленные */
  remaining: number
  /** купленные кредиты (не сгорают в конце месяца) */
  purchased: number
  /** весь пул цикла: месячный лимит + купленные; по нему считается процент */
  pool: number
}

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
