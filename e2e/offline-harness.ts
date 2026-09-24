import type { Page, Request, Route } from '@playwright/test'

export interface ApiRequest {
  method: string
  path: string
  url: URL
  body: unknown
  headers: Record<string, string>
}

export interface ApiReply {
  status?: number
  body?: unknown
  headers?: Record<string, string>
}

export interface HermeticState {
  readonly session: boolean
  readonly user: Record<string, unknown>
  readonly creators?: Array<Record<string, unknown>>
}

export const ownerUser = {
  id: 'offline-owner',
  email: 'owner@example.com',
  display_name: 'Offline Owner',
  role: 'owner',
  workspace_name: 'Offline workspace',
  curator_id: null,
  tags: [],
  is_superuser: false,
}

export const portalCreatorUser = {
  id: 'offline-creator-user',
  email: 'creator@example.com',
  display_name: 'Journey Creator',
  role: 'creator',
  workspace_name: 'Offline workspace',
  curator_id: null,
  tags: [],
  is_superuser: false,
}

export const accountDto = (id: string) => ({
  id,
  creator_id: '11111111-1111-4111-8111-111111111111',
  blogger_id: 'youtube-journey',
  platform: 'YT',
  username: 'journey',
  full_name: 'Journey Channel',
  status: 'active',
  is_active: true,
  parsing_status: 'done',
  last_parsing_date: '2026-09-24T10:00:00Z',
  last_error_code: null,
  last_error_message: null,
  stats: { followers: 1200, videos: 13, views: 42_000, likes: 2_100, comments: 84, shares: 42, er: 5.3, trend: [] },
})

export const creatorDto = (id: string, accounts: unknown[]) => ({
  id,
  display_name: 'Journey Creator',
  curator_id: null,
  curator_name: null,
  tags: ['journey'],
  platforms: accounts.length > 0 ? ['YT'] : [],
  accounts_count: accounts.length,
  is_active: true,
  created_at: '2026-09-01T00:00:00Z',
  work_started_on: '2026-09-01',
  stats: { followers: 1200, videos: 13, views: 42_000, likes: 2_100, comments: 84, shares: 42, er: 5.3 },
  accounts,
})

export const kpiDto = (month: string | null, source: 'available' | 'unavailable', includeMoney: boolean) => ({
  creator_user_id: portalCreatorUser.id,
  plan_month: month ?? '2026-09-01',
  plan_day: 24,
  days_in_month: 30,
  expected_pace_pct: 80,
  category: {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Commerce',
    description: '',
    progress_metric: 'buyouts',
    plan_views: null,
    plan_videos: 12,
    reach_views_min: 100_000,
    reach_views_max: 200_000,
    plan_clicks: 500,
    plan_cart: 100,
    plan_orders: 50,
    plan_buyouts: 10,
    kpi_tiers: null,
    show_views: true,
    show_clicks: true,
    show_cart: true,
    show_orders: true,
    show_buyouts: true,
    is_active: true,
  },
  progress_metric: source === 'available' ? 'buyouts' : null,
  requested_progress_metric: 'buyouts',
  effective_progress_metric: source === 'available' ? 'buyouts' : null,
  fallback_reason: null,
  plan_value: 10,
  actual_value: source === 'available' ? 7.5 : null,
  progress_pct: source === 'available' ? 75 : null,
  zone: source === 'available' ? 'yellow' : 'no_data',
  no_plan: false,
  source_status: source,
  source_watermark: source === 'available' ? '2026-09-24T10:00:00Z' : null,
  data_through: source === 'available' ? '2026-09-23' : null,
  closed_period_end: '2026-09-23',
  source_reason: source === 'available' ? null : 'attribution_ambiguous',
  clicks: source === 'available' ? 120 : null,
  carts: source === 'available' ? 40 : null,
  orders: source === 'available' ? 18 : null,
  buyouts: source === 'available' ? 7.5 : null,
  ...(includeMoney ? {
    fixed_amount: 20_000,
    bonus_amount: 1_500,
    total_amount: 21_500,
    fix_withheld_by_video_plan: false,
    assignment_settings: { fixed_amount: 20_000, video_plan: 12, fix_requires_video_plan: true },
  } : {}),
})

const requestBody = (request: Request): unknown => {
  const raw = request.postData()
  if (!raw) return undefined
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return raw
  }
}

const fulfill = async (route: Route, reply: ApiReply) => {
  const status = reply.status ?? 200
  if (status === 204) {
    await route.fulfill({ status, headers: reply.headers })
    return
  }
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: reply.headers,
    body: JSON.stringify(reply.body ?? {}),
  })
}

const commonReply = (request: ApiRequest, state: HermeticState): ApiReply | undefined => {
  if (request.method === 'POST' && request.path === '/auth/refresh') {
    return state.session
      ? { body: { access_token: 'refreshed-memory-token', user: state.user } }
      : { status: 401, body: { detail: 'No refresh cookie' } }
  }
  if (request.method === 'POST' && request.path === '/auth/logout') {
    return { status: 204 }
  }
  if (request.method === 'GET' && request.path === '/me') return { body: { ...state.user, last_parsed_at: null } }
  if (request.method === 'GET' && request.path === '/me/quota') {
    return { body: { monthly_remaining: 100, monthly_allowance: 100, purchased_remaining: 0, spent_total: 0, total_remaining: 100, pct_used: 0, refilled_at: null } }
  }
  if (request.method === 'GET' && request.path === '/creators') {
    const items = state.creators ?? []
    return { body: { total: items.length, limit: 100, offset: Number(request.url.searchParams.get('offset') ?? 0), items } }
  }
  if (request.method === 'GET' && request.path === '/workspace/schedule') {
    return { body: { scope: 'workspace', user_blogger_id: null, is_enabled: false, frequency: 'manual', run_at_time: '06:00:00', days_of_week: null, limit_per_day: null, next_run_at: null, last_run_at: null, inherited: false } }
  }
  if (request.method === 'GET' && request.path === '/team/members') return { body: [] }
  if (request.method === 'GET' && request.path === '/analytics/content') return { body: { total: 0, items: [] } }
  if (request.method === 'GET' && request.path === '/bloggers') return { body: { total: 0, items: [] } }
  if (request.method === 'GET' && request.path === '/analytics/summary') {
    return { body: { total_views: 0, total_videos: 0, avg_er: 0, growth_views_pct: 0, platforms: [], series: [] } }
  }
  return undefined
}

export async function installHermeticApi(
  page: Page,
  getState: () => HermeticState,
  handler: (request: ApiRequest) => ApiReply | undefined | Promise<ApiReply | undefined>,
) {
  const requests: ApiRequest[] = []
  const liveApiRequests: string[] = []
  const unhandledRequests: ApiRequest[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api-v2/') && url.origin !== 'http://localhost:5173') liveApiRequests.push(request.url())
  })
  await page.route('**/api-v2/**', async (route) => {
    const raw = route.request()
    const url = new URL(raw.url())
    const request: ApiRequest = {
      method: raw.method(),
      path: url.pathname.replace(/^\/api-v2/, ''),
      url,
      body: requestBody(raw),
      headers: raw.headers(),
    }
    requests.push(request)
    const reply = await handler(request) ?? commonReply(request, getState())
    if (!reply) unhandledRequests.push(request)
    await fulfill(route, reply ?? { status: 404, body: { detail: 'Hermetic route not configured' } })
  })
  return { requests, liveApiRequests, unhandledRequests }
}
