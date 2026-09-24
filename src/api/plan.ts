// Creator plan/KPI API. The commerce source is optional and isolated on the
// server; this client never reads wb_sales_daily or derives missing metrics.

import { ApiError, http } from '@/api/client'

export type PlanProgressMetric = 'views' | 'videos' | 'clicks' | 'cart' | 'orders' | 'buyouts' | 'sales' | 'reach'
export type PlanZone = 'green' | 'yellow' | 'red' | 'no_data'
export type KpiSourceStatus = 'available' | 'unavailable' | 'stale' | 'error'

export interface BuyoutKpiTier {
  level: number
  thresholdFrom: number
  thresholdTo: number | null
  rate: number
}

export interface PlanCategory {
  id: string
  name: string
  description: string
  progressMetric: PlanProgressMetric
  planViews: number | null
  planVideos: number | null
  reachViewsMin: number | null
  reachViewsMax: number | null
  planClicks: number | null
  planCart: number | null
  planOrders: number | null
  planBuyouts: number | null
  kpiTiers: BuyoutKpiTier[] | null
  showViews: boolean
  showClicks: boolean
  showCart: boolean
  showOrders: boolean
  showBuyouts: boolean
  isActive: boolean
}

export interface PlanStatus {
  creatorUserId: string | null
  planMonth: string
  planDay: number
  daysInMonth: number
  expectedPacePct: number
  category: PlanCategory | null
  progressMetric: PlanProgressMetric | null
  requestedProgressMetric: PlanProgressMetric | null
  effectiveProgressMetric: PlanProgressMetric | null
  fallbackReason: string | null
  planValue: number | null
  actualValue: number | null
  progressPct: number | null
  zone: PlanZone
  noPlan: boolean
  sourceStatus: KpiSourceStatus
  sourceWatermark: string | null
  /** The Phase 7 API does not expose its closed-period cutoff yet. */
  dataThrough: string | null
  sourceReason: string | null
  clicks: number | null
  carts: number | null
  orders: number | null
  buyouts: number | null
  fixedAmount?: number | null
  bonusAmount?: number | null
  totalAmount?: number | null
  fixWithheldByVideoPlan?: boolean | null
}

interface BuyoutKpiTierDTO {
  level: number
  threshold_from: number
  threshold_to: number | null
  rate: number
}

interface PlanCategoryDTO {
  id: string
  name: string
  description?: string
  progress_metric: PlanProgressMetric
  plan_views?: number | null
  plan_videos?: number | null
  reach_views_min?: number | null
  reach_views_max?: number | null
  plan_clicks?: number | null
  plan_cart?: number | null
  plan_orders?: number | null
  plan_buyouts?: number | null
  kpi_tiers?: BuyoutKpiTierDTO[] | null
  show_views?: boolean
  show_clicks?: boolean
  show_cart?: boolean
  show_orders?: boolean
  show_buyouts?: boolean
  is_active?: boolean
}

interface PlanStatusDTO {
  creator_user_id?: string | null
  plan_month: string
  plan_day: number
  days_in_month: number
  expected_pace_pct: number
  category?: PlanCategoryDTO | null
  progress_metric?: PlanProgressMetric | null
  requested_progress_metric?: PlanProgressMetric | null
  effective_progress_metric?: PlanProgressMetric | null
  fallback_reason?: string | null
  plan_value?: number | null
  actual_value?: number | null
  progress_pct?: number | null
  zone: PlanZone
  no_plan: boolean
  source_status: KpiSourceStatus
  source_watermark?: string | null
  source_reason?: string | null
  clicks?: number | null
  carts?: number | null
  orders?: number | null
  buyouts?: number | null
  fixed_amount?: number | null
  bonus_amount?: number | null
  total_amount?: number | null
  fix_withheld_by_video_plan?: boolean | null
}

const NOT_WIRED = [404, 405, 501]

async function optional<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load()
  } catch (error) {
    if (error instanceof ApiError && NOT_WIRED.includes(error.status)) return null
    throw error
  }
}

const mapTier = (tier: BuyoutKpiTierDTO): BuyoutKpiTier => ({
  level: tier.level,
  thresholdFrom: tier.threshold_from,
  thresholdTo: tier.threshold_to,
  rate: tier.rate,
})

const mapCategory = (dto: PlanCategoryDTO): PlanCategory => ({
  id: dto.id,
  name: dto.name,
  description: dto.description ?? '',
  progressMetric: dto.progress_metric,
  planViews: dto.plan_views ?? null,
  planVideos: dto.plan_videos ?? null,
  reachViewsMin: dto.reach_views_min ?? null,
  reachViewsMax: dto.reach_views_max ?? null,
  planClicks: dto.plan_clicks ?? null,
  planCart: dto.plan_cart ?? null,
  planOrders: dto.plan_orders ?? null,
  planBuyouts: dto.plan_buyouts ?? null,
  kpiTiers: dto.kpi_tiers?.map(mapTier) ?? null,
  showViews: dto.show_views ?? true,
  showClicks: dto.show_clicks ?? true,
  showCart: dto.show_cart ?? true,
  showOrders: dto.show_orders ?? true,
  showBuyouts: dto.show_buyouts ?? true,
  isActive: dto.is_active ?? true,
})

const mapStatus = (dto: PlanStatusDTO): PlanStatus => ({
  creatorUserId: dto.creator_user_id ?? null,
  planMonth: dto.plan_month,
  planDay: dto.plan_day,
  daysInMonth: dto.days_in_month,
  expectedPacePct: dto.expected_pace_pct,
  category: dto.category ? mapCategory(dto.category) : null,
  progressMetric: dto.progress_metric ?? dto.effective_progress_metric ?? null,
  requestedProgressMetric: dto.requested_progress_metric ?? null,
  effectiveProgressMetric: dto.effective_progress_metric ?? dto.progress_metric ?? null,
  fallbackReason: dto.fallback_reason ?? null,
  planValue: dto.plan_value ?? null,
  actualValue: dto.actual_value ?? null,
  progressPct: dto.progress_pct ?? null,
  zone: dto.zone,
  noPlan: dto.no_plan,
  sourceStatus: dto.source_status,
  sourceWatermark: dto.source_watermark ?? null,
  dataThrough: null,
  sourceReason: dto.source_reason ?? null,
  clicks: dto.clicks ?? null,
  carts: dto.carts ?? null,
  orders: dto.orders ?? null,
  buyouts: dto.buyouts ?? null,
  ...('fixed_amount' in dto ? { fixedAmount: dto.fixed_amount ?? null } : {}),
  ...('bonus_amount' in dto ? { bonusAmount: dto.bonus_amount ?? null } : {}),
  ...('total_amount' in dto ? { totalAmount: dto.total_amount ?? null } : {}),
  ...('fix_withheld_by_video_plan' in dto ? { fixWithheldByVideoPlan: dto.fix_withheld_by_video_plan ?? null } : {}),
})

export const getPlanCategories = (): Promise<PlanCategory[] | null> =>
  optional(async () => (await http<{ items: PlanCategoryDTO[] }>('/workspace/plan-categories')).items.map(mapCategory))

export const createPlanCategory = async (input: {
  name: string
  description?: string
  progressMetric: PlanProgressMetric
  planViews?: number
  planVideos?: number
}): Promise<PlanCategory> => mapCategory(await http<PlanCategoryDTO>('/workspace/plan-categories', {
  method: 'POST',
  body: JSON.stringify({
    name: input.name.trim(), description: input.description ?? '', progress_metric: input.progressMetric,
    plan_views: input.planViews ?? null, plan_videos: input.planVideos ?? null,
  }),
}))

export const updatePlanCategory = async (
  id: string,
  patch: { name?: string; description?: string; isActive?: boolean },
): Promise<PlanCategory> => {
  const body: Record<string, unknown> = {}
  if (patch.name !== undefined) body.name = patch.name.trim()
  if (patch.description !== undefined) body.description = patch.description
  if (patch.isActive !== undefined) body.is_active = patch.isActive
  return mapCategory(await http<PlanCategoryDTO>(`/workspace/plan-categories/${encodeURIComponent(id)}`, {
    method: 'PATCH', body: JSON.stringify(body),
  }))
}

const query = (month?: string): string => month ? `?month=${encodeURIComponent(month)}` : ''

export const getCreatorPlan = (creatorId: string, month?: string): Promise<PlanStatus | null> =>
  optional(async () => mapStatus(await http<PlanStatusDTO>(`/creators/${encodeURIComponent(creatorId)}/plan${query(month)}`)))

export const getMyPlan = (month?: string): Promise<PlanStatus | null> =>
  optional(async () => mapStatus(await http<PlanStatusDTO>(`/creator/plan${query(month)}`)))

export const getCreatorKpi = (creatorId: string, month?: string): Promise<PlanStatus | null> =>
  optional(async () => mapStatus(await http<PlanStatusDTO>(`/creators/${encodeURIComponent(creatorId)}/kpi${query(month)}`)))

export const getMyKpi = (month?: string): Promise<PlanStatus | null> =>
  optional(async () => mapStatus(await http<PlanStatusDTO>(`/creator/kpi${query(month)}`)))

export interface PlanAssignmentInput {
  categoryId: string | null
  month?: string
  fixedAmount?: number | null
  videoPlan?: number | null
  fixRequiresVideoPlan?: boolean | null
}

export const assignCreatorPlan = async (creatorId: string, input: PlanAssignmentInput): Promise<PlanStatus> => {
  const body: Record<string, unknown> = {
    category_id: input.categoryId,
    month: input.month ?? null,
  }
  if (input.fixedAmount !== undefined) body.fixed_amount = input.fixedAmount
  if (input.videoPlan !== undefined) body.video_plan = input.videoPlan
  if (input.fixRequiresVideoPlan !== undefined) body.fix_requires_video_plan = input.fixRequiresVideoPlan
  return mapStatus(await http<PlanStatusDTO>(`/creators/${encodeURIComponent(creatorId)}/plan`, {
    method: 'PATCH', body: JSON.stringify(body),
  }))
}

export const rollingKpiMonths = (count = 12, today = new Date()): string[] => {
  const months: string[] = []
  for (let offset = 0; offset < count; offset += 1) {
    const value = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - offset, 1))
    months.push(`${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-01`)
  }
  return months
}

export const getCreatorKpiHistory = async (creatorId: string, count = 12, today = new Date()): Promise<PlanStatus[]> => {
  const rows = await Promise.all(rollingKpiMonths(count, today).map((month) => getCreatorKpi(creatorId, month)))
  return rows.filter((row): row is PlanStatus => row !== null)
}

export const getMyKpiHistory = async (count = 12, today = new Date()): Promise<PlanStatus[]> => {
  const rows = await Promise.all(rollingKpiMonths(count, today).map((month) => getMyKpi(month)))
  return rows.filter((row): row is PlanStatus => row !== null)
}
