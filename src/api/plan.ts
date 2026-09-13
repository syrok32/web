// api/plan.ts — план/KPI креатора (F45).
//
// Категория целей (просмотры или ролики за месяц) назначается креатору
// целиком (не на площадку — см. спеку), статус считается по темпу месяца,
// а не «план минус факт»: 3 число с 10% выполненного — это норма, не отставание.
//
// Денежной «ставки» здесь нет и не планируется в этой версии — см.
// docs/superpowers/specs/2026-09-13-creator-plan-kpi-design.md (вариант A).
//
// Как и products.ts: ручки может ещё не быть на бэкенде (независимый деплой) —
// такие ответы (404/405/501) превращаются в `null`, а не в ошибку.

import { ApiError, http } from '@/api/client'

export type PlanProgressMetric = 'views' | 'videos'
export type PlanZone = 'green' | 'yellow' | 'red' | 'no_data'

export interface PlanCategory {
  id: string
  name: string
  description: string
  progressMetric: PlanProgressMetric
  planViews: number | null
  planVideos: number | null
  isActive: boolean
}

export interface PlanStatus {
  planMonth: string
  planDay: number
  daysInMonth: number
  expectedPacePct: number
  category: PlanCategory | null
  progressMetric: PlanProgressMetric | null
  planValue: number | null
  actualValue: number
  progressPct: number | null
  zone: PlanZone
  noPlan: boolean
}

interface PlanCategoryDTO {
  id: string
  name: string
  description: string
  progress_metric: PlanProgressMetric
  plan_views: number | null
  plan_videos: number | null
  is_active: boolean
}

interface PlanStatusDTO {
  plan_month: string
  plan_day: number
  days_in_month: number
  expected_pace_pct: number
  category: PlanCategoryDTO | null
  progress_metric: PlanProgressMetric | null
  plan_value: number | null
  actual_value: number
  progress_pct: number | null
  zone: PlanZone
  no_plan: boolean
}

const NOT_WIRED = [404, 405, 501]

async function optional<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load()
  } catch (e) {
    if (e instanceof ApiError && NOT_WIRED.includes(e.status)) return null
    throw e
  }
}

const mapCategory = (d: PlanCategoryDTO): PlanCategory => ({
  id: d.id,
  name: d.name,
  description: d.description,
  progressMetric: d.progress_metric,
  planViews: d.plan_views,
  planVideos: d.plan_videos,
  isActive: d.is_active,
})

const mapStatus = (d: PlanStatusDTO): PlanStatus => ({
  planMonth: d.plan_month,
  planDay: d.plan_day,
  daysInMonth: d.days_in_month,
  expectedPacePct: d.expected_pace_pct,
  category: d.category ? mapCategory(d.category) : null,
  progressMetric: d.progress_metric,
  planValue: d.plan_value,
  actualValue: d.actual_value,
  progressPct: d.progress_pct,
  zone: d.zone,
  noPlan: d.no_plan,
})

// ── Категории (владелец/менеджер) ─────────────────────────────────────────

/** `null` — ручки ещё нет, `[]` — категорий пока не завели. */
export const getPlanCategories = (): Promise<PlanCategory[] | null> =>
  optional(async () => (await http<{ items: PlanCategoryDTO[] }>('/workspace/plan-categories')).items.map(mapCategory))

export const createPlanCategory = async (input: {
  name: string
  description?: string
  progressMetric: PlanProgressMetric
  planViews?: number
  planVideos?: number
}): Promise<PlanCategory> =>
  mapCategory(
    await http<PlanCategoryDTO>('/workspace/plan-categories', {
      method: 'POST',
      body: JSON.stringify({
        name: input.name.trim(),
        description: input.description ?? '',
        progress_metric: input.progressMetric,
        plan_views: input.planViews ?? null,
        plan_videos: input.planVideos ?? null,
      }),
    }),
  )

export const updatePlanCategory = async (
  id: string,
  patch: { name?: string; description?: string; isActive?: boolean },
): Promise<PlanCategory> => {
  const body: Record<string, unknown> = {}
  if (patch.name !== undefined) body.name = patch.name.trim()
  if (patch.description !== undefined) body.description = patch.description
  if (patch.isActive !== undefined) body.is_active = patch.isActive
  return mapCategory(
    await http<PlanCategoryDTO>(`/workspace/plan-categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  )
}

// ── План креатора (кабинет команды) ───────────────────────────────────────

/** `month` — `YYYY-MM-DD` (1-е число); без него — текущий месяц. */
export const getCreatorPlan = (creatorId: string, month?: string): Promise<PlanStatus | null> =>
  optional(async () =>
    mapStatus(
      await http<PlanStatusDTO>(`/creators/${encodeURIComponent(creatorId)}/plan${month ? `?month=${month}` : ''}`),
    ),
  )

/** `categoryId: null` — снять план на месяц, не назначая новый. */
export const assignCreatorPlan = async (
  creatorId: string,
  categoryId: string | null,
  month?: string,
): Promise<PlanStatus> =>
  mapStatus(
    await http<PlanStatusDTO>(`/creators/${encodeURIComponent(creatorId)}/plan`, {
      method: 'PATCH',
      body: JSON.stringify({ category_id: categoryId, month: month ?? null }),
    }),
  )

// ── Портал креатора: свой план ────────────────────────────────────────────

export const getMyPlan = (month?: string): Promise<PlanStatus | null> =>
  optional(async () => mapStatus(await http<PlanStatusDTO>(`/creator/plan${month ? `?month=${month}` : ''}`)))
