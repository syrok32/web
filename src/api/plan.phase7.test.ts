import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSession } from '@/lib/session'
import {
  assignCreatorPlan,
  createPlanCategory,
  getCreatorKpi,
  getCreatorKpiHistory,
  getCreatorPlan,
  getMyKpi,
  getMyKpiHistory,
  getMyPlan,
  getPlanCategories,
  rollingKpiMonths,
  updatePlanCategory,
} from './plan'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
})

const dto = {
  creator_user_id: 'creator-user-1',
  plan_month: '2026-09-01',
  plan_day: 23,
  days_in_month: 30,
  expected_pace_pct: 76.67,
  category: {
    id: 'category-1', name: 'Commerce', description: '', progress_metric: 'buyouts',
    plan_views: null, plan_videos: 12, reach_views_min: 100000, reach_views_max: 200000,
    plan_clicks: 500, plan_cart: 100, plan_orders: 50, plan_buyouts: null,
    kpi_tiers: null, show_views: true, show_clicks: true, show_cart: true,
    show_orders: true, show_buyouts: true, is_active: true,
  },
  progress_metric: 'clicks',
  requested_progress_metric: 'buyouts',
  effective_progress_metric: 'clicks',
  fallback_reason: 'requested_plan_missing_fallback_to_clicks',
  plan_value: 500,
  actual_value: null,
  progress_pct: null,
  zone: 'no_data',
  no_plan: false,
  source_status: 'unavailable',
  source_watermark: null,
  data_through: null,
  closed_period_end: '2026-09-23',
  source_reason: 'attribution_ambiguous',
  assignment_settings: {
    fixed_amount: 40000,
    video_plan: 12,
    fix_requires_video_plan: true,
  },
  clicks: null,
  carts: null,
  orders: null,
  buyouts: null,
}

describe('Phase 7 creator KPI API', () => {
  beforeEach(() => clearSession())

  it('maps nulls, explicit metric fallback and omitted money without inventing zero', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(dto)))
    const result = await getCreatorKpi('creator-1')

    expect(result).toMatchObject({
      actualValue: null,
      requestedProgressMetric: 'buyouts',
      effectiveProgressMetric: 'clicks',
      fallbackReason: 'requested_plan_missing_fallback_to_clicks',
      sourceStatus: 'unavailable',
      sourceReason: 'attribution_ambiguous',
      dataThrough: null,
      closedPeriodEnd: '2026-09-23',
      assignmentSettings: { fixedAmount: 40000, videoPlan: 12, fixRequiresVideoPlan: true },
    })
    expect(result && 'fixedAmount' in result).toBe(false)
  })

  it('does not invent owner-only assignment settings when the server omits them', async () => {
    const { assignment_settings: _omitted, ...withoutSettings } = dto
    vi.stubGlobal('fetch', vi.fn(async () => json(withoutSettings)))

    const result = await getCreatorKpi('creator-1')

    expect(result && 'assignmentSettings' in result).toBe(false)
  })

  it('preserves server-provided zero compensation and uses the creator-self endpoint', async () => {
    const fetchMock = vi.fn(async () => json({
      ...dto, source_status: 'available', source_reason: null, source_watermark: '2026-09-23T04:00:00Z', data_through: '2026-09-23', actual_value: 89.9,
      fixed_amount: 0, bonus_amount: 1600, total_amount: 1600, fix_withheld_by_video_plan: true,
    }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await getMyKpi('2026-09-01')
    const calls = fetchMock.mock.calls as unknown as Array<[RequestInfo | URL, RequestInit?]>

    expect(String(calls[0][0])).toContain('/creator/kpi?month=2026-09-01')
    expect(result).toMatchObject({ fixedAmount: 0, bonusAmount: 1600, totalAmount: 1600, dataThrough: '2026-09-23', closedPeriodEnd: '2026-09-23' })
  })

  it('loads exactly 12 real monthly KPI responses without a fabricated history endpoint', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const month = new URL(String(input), 'https://smip.test').searchParams.get('month') ?? 'missing'
      return json({ ...dto, plan_month: month })
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await getCreatorKpiHistory('creator-1', 12, new Date('2026-09-24T12:00:00Z'))

    expect(result).toHaveLength(12)
    expect(result[0].planMonth).toBe('2026-09-01')
    expect(result[11].planMonth).toBe('2025-10-01')
    expect(fetchMock).toHaveBeenCalledTimes(12)
    expect(fetchMock.mock.calls.every(([input]) => String(input).includes('/creators/creator-1/kpi?month='))).toBe(true)
  })

  it('sends the complete assignment snapshot only when explicitly provided', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => json({ ...dto, source_status: 'available' }))
    vi.stubGlobal('fetch', fetchMock)

    await assignCreatorPlan('creator-1', {
      categoryId: 'category-1', month: '2026-09-01', fixedAmount: 0,
      videoPlan: 12, fixRequiresVideoPlan: true,
    })
    const calls = fetchMock.mock.calls as unknown as Array<[RequestInfo | URL, RequestInit?]>

    expect(JSON.parse(String(calls[0][1]?.body))).toEqual({
      category_id: 'category-1', month: '2026-09-01', fixed_amount: 0,
      video_plan: 12, fix_requires_video_plan: true,
    })
  })

  it('does not fabricate omitted optional KPI or assignment fields', async () => {
    const minimal = {
      plan_month: '2026-09-01', plan_day: 1, days_in_month: 30,
      expected_pace_pct: 3.33, zone: 'no_data', no_plan: true,
      source_status: 'available',
    }
    const fetchMock = vi.fn(async () => json(minimal))
    vi.stubGlobal('fetch', fetchMock)

    const result = await getCreatorKpi('creator/encoded')
    await assignCreatorPlan('creator/encoded', { categoryId: null })
    const calls = fetchMock.mock.calls as unknown as Array<[RequestInfo | URL, RequestInit?]>

    expect(String(calls[0][0])).toContain('/creators/creator%2Fencoded/kpi')
    expect(result).toMatchObject({
      creatorUserId: null, category: null, progressMetric: null,
      requestedProgressMetric: null, effectiveProgressMetric: null,
      actualValue: null, clicks: null, carts: null, orders: null, buyouts: null,
    })
    expect(JSON.parse(String(calls[1][1]?.body))).toEqual({ category_id: null })
  })

  it('distinguishes omitted assignment fields from explicit null resets', async () => {
    const fetchMock = vi.fn(async () => json(dto))
    vi.stubGlobal('fetch', fetchMock)

    await assignCreatorPlan('creator-1', { fixedAmount: null, fixRequiresVideoPlan: null })
    const calls = fetchMock.mock.calls as unknown as Array<[RequestInfo | URL, RequestInit?]>

    expect(JSON.parse(String(calls[0][1]?.body))).toEqual({
      fixed_amount: null,
      fix_requires_video_plan: null,
    })
  })

  it('maps category defaults and tiers and sends category create/update contracts', async () => {
    const category = {
      id: 'category-2', name: 'Reach', progress_metric: 'reach',
      kpi_tiers: [{ level: 1, threshold_from: 0, threshold_to: null, rate: 15 }],
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), 'https://smip.test').pathname
      return json(path.endsWith('/workspace/plan-categories') && !init?.method ? { items: [category] } : category)
    })
    vi.stubGlobal('fetch', fetchMock)

    const listed = await getPlanCategories()
    const fullCategory = {
      name: ' Commerce ', description: 'fresh workspace', progressMetric: 'buyouts' as const,
      planViews: 1000, planVideos: 12, reachViewsMin: 100000, reachViewsMax: 200000,
      planClicks: 500, planCart: 100, planOrders: 50, planBuyouts: 20,
      kpiTiers: [
        { level: 1, thresholdFrom: 0, thresholdTo: 73, rate: 0 },
        { level: 2, thresholdFrom: 74, thresholdTo: null, rate: 100 },
      ],
      showViews: true, showClicks: true, showCart: false, showOrders: true, showBuyouts: true,
    }
    const created = await createPlanCategory(fullCategory)
    const updated = await updatePlanCategory('category/2', { ...fullCategory, name: ' Updated ', isActive: false })
    const calls = fetchMock.mock.calls as unknown as Array<[RequestInfo | URL, RequestInit?]>

    expect(listed?.[0]).toMatchObject({
      description: '', planViews: null, reachViewsMin: null,
      showViews: true, showBuyouts: true, isActive: true,
      kpiTiers: [{ level: 1, thresholdFrom: 0, thresholdTo: null, rate: 15 }],
    })
    expect(created.id).toBe('category-2')
    expect(JSON.parse(String(calls[1][1]?.body))).toEqual({
      name: 'Commerce', description: 'fresh workspace', progress_metric: 'buyouts',
      plan_views: 1000, plan_videos: 12, reach_views_min: 100000, reach_views_max: 200000,
      plan_clicks: 500, plan_cart: 100, plan_orders: 50, plan_buyouts: 20,
      kpi_tiers: [
        { level: 1, threshold_from: 0, threshold_to: 73, rate: 0 },
        { level: 2, threshold_from: 74, threshold_to: null, rate: 100 },
      ],
      show_views: true, show_clicks: true, show_cart: false, show_orders: true, show_buyouts: true,
    })
    expect(updated.id).toBe('category-2')
    expect(String(calls[2][0])).toContain('/workspace/plan-categories/category%2F2')
    expect(JSON.parse(String(calls[2][1]?.body))).toEqual({
      name: 'Updated', description: 'fresh workspace', progress_metric: 'buyouts',
      plan_views: 1000, plan_videos: 12, reach_views_min: 100000, reach_views_max: 200000,
      plan_clicks: 500, plan_cart: 100, plan_orders: 50, plan_buyouts: 20,
      kpi_tiers: [
        { level: 1, threshold_from: 0, threshold_to: 73, rate: 0 },
        { level: 2, threshold_from: 74, threshold_to: null, rate: 100 },
      ],
      show_views: true, show_clicks: true, show_cart: false, show_orders: true, show_buyouts: true,
      is_active: false,
    })
  })

  it('distinguishes an unavailable optional route from a server failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'missing' }, 404)))
    await expect(getCreatorPlan('creator-1')).resolves.toBeNull()
    await expect(getPlanCategories()).resolves.toBeNull()

    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'failed' }, 500)))
    await expect(getCreatorKpi('creator-1')).rejects.toMatchObject({ status: 500 })
  })

  it('uses only creator-self routes for current and twelve-month history', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'https://smip.test')
      return json({ ...dto, plan_month: url.searchParams.get('month') ?? dto.plan_month })
    })
    vi.stubGlobal('fetch', fetchMock)

    await getMyPlan()
    const history = await getMyKpiHistory(12, new Date('2026-09-24T00:00:00Z'))

    expect(history).toHaveLength(12)
    expect(fetchMock).toHaveBeenCalledTimes(13)
    expect(String(fetchMock.mock.calls[0][0])).toContain('/creator/plan')
    expect(fetchMock.mock.calls.slice(1).every(([input]) => String(input).includes('/creator/kpi?month='))).toBe(true)
    expect(rollingKpiMonths(2, new Date('2026-01-15T00:00:00Z'))).toEqual(['2026-01-01', '2025-12-01'])
  })
})
