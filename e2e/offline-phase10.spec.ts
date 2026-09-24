import { expect, test } from '@playwright/test'
import { accountDto, creatorDto, installHermeticApi, kpiDto, ownerUser, type ApiReply, type ApiRequest, type HermeticState } from './offline-harness'

const CREATOR_ID = '11111111-1111-4111-8111-111111111111'
const curatorUser = { ...ownerUser, id: 'offline-curator', role: 'curator', display_name: 'Offline Curator' }

function profileReply(request: ApiRequest): ApiReply | undefined {
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}`) return { body: creatorDto(CREATOR_ID, []) }
  if (request.method === 'GET' && request.path === '/parsing-jobs') return { body: { total: 0, items: [] } }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/content`) return { body: { total: 0, items: [] } }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/history`) return { body: { items: [] } }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/accounts`) return { body: [] }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/articles`) return { body: [] }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/keywords`) return { body: [] }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/kpi`) return { body: kpiDto(request.url.searchParams.get('month'), 'available', true) }
  return undefined
}

test('failed logout blocks refresh until the server confirms an explicit retry', async ({ page }) => {
  let state: HermeticState = { session: true, user: ownerUser }
  let rejectLogout = true
  let refreshes = 0
  const api = await installHermeticApi(page, () => state, (request) => {
    if (request.path === '/auth/refresh') refreshes += 1
    if (request.method === 'POST' && request.path === '/auth/logout') {
      if (rejectLogout) return { status: 503, body: { detail: 'private upstream error' } }
      state = { ...state, session: false }
      return { status: 204 }
    }
    return undefined
  })

  await page.goto('/app/dashboard')
  await page.getByRole('button', { name: 'Меню пользователя' }).click()
  await page.getByRole('menuitem', { name: 'Выйти' }).click()
  await expect(page).toHaveURL(/\/login$/)
  const refreshesAfterLogout = refreshes

  await page.goto('/app/dashboard')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('alert')).toContainText('Автовход на этом устройстве заблокирован')
  await page.reload()
  expect(refreshes).toBe(refreshesAfterLogout)

  rejectLogout = false
  await page.getByRole('button', { name: 'Повторить завершение сеанса' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(api.requests.filter((request) => request.path === '/auth/logout')).toHaveLength(2)
  expect(api.liveApiRequests).toEqual([])
  expect(api.unhandledRequests).toEqual([])
})

test('owner configures a complete commerce KPI category on a fresh workspace', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state: HermeticState = { session: true, user: ownerUser, creators: [creatorDto(CREATOR_ID, [])] }
  let categoryBody: unknown
  const api = await installHermeticApi(page, () => state, (request) => {
    if (request.method === 'GET' && request.path === '/workspace/plan-categories') return { body: { items: [] } }
    if (request.method === 'POST' && request.path === '/workspace/plan-categories') {
      categoryBody = request.body
      return { status: 201, body: {
        id: 'category-created',
        ...(request.body as Record<string, unknown>),
        is_active: true,
      } }
    }
    return profileReply(request)
  })

  await page.goto(`/app/profile/${CREATOR_ID}`)
  await expect(page.getByText(/Подтверждённые данные источника по 2026-09-23/)).toBeVisible()
  await expect(page.getByText(/Закрытый период по 2026-09-23/)).toBeVisible()
  await page.getByRole('button', { name: 'Commerce-пресет' }).click()
  await page.getByRole('button', { name: 'Создать категорию' }).click()
  await expect.poll(() => categoryBody).not.toBeUndefined()

  expect(categoryBody).toEqual({
    name: 'Commerce', description: '', progress_metric: 'buyouts',
    plan_views: null, plan_videos: 12, reach_views_min: 100000, reach_views_max: 200000,
    plan_clicks: 500, plan_cart: 100, plan_orders: 50, plan_buyouts: 100,
    kpi_tiers: [
      { level: 1, threshold_from: 0, threshold_to: 73, rate: 0 },
      { level: 2, threshold_from: 74, threshold_to: 249, rate: 100 },
      { level: 3, threshold_from: 250, threshold_to: 349, rate: 125 },
      { level: 4, threshold_from: 350, threshold_to: null, rate: 150 },
    ],
    show_views: true, show_clicks: true, show_cart: true, show_orders: true, show_buyouts: true,
  })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(api.liveApiRequests).toEqual([])
  expect(api.unhandledRequests).toEqual([])
})

test('curator reads category names without money tiers or mutation controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state: HermeticState = { session: true, user: curatorUser, creators: [creatorDto(CREATOR_ID, [])] }
  const api = await installHermeticApi(page, () => state, (request) => {
    if (request.method === 'GET' && request.path === '/workspace/plan-categories') {
      return { body: { items: [{ id: 'curator-category', name: 'Read-only reach', progress_metric: 'reach', kpi_tiers: null }] } }
    }
    if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/kpi`) {
      return { body: kpiDto(request.url.searchParams.get('month'), 'available', false) }
    }
    return profileReply(request)
  })

  await page.goto(`/app/profile/${CREATOR_ID}`)
  await expect(page.getByRole('region', { name: 'Доступные категории KPI' })).toContainText('Read-only reach')
  await expect(page.getByRole('button', { name: 'Commerce-пресет' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Сохранить категорию' })).toHaveCount(0)
  expect(api.requests.some((request) => request.path === '/workspace/plan-categories')).toBe(true)
  expect(api.liveApiRequests).toEqual([])
  expect(api.unhandledRequests).toEqual([])
})

test('curator cannot start paid parsing or mutate recurring collection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const account = accountDto('account-curator')
  const creator = creatorDto(CREATOR_ID, [account])
  const state: HermeticState = { session: true, user: curatorUser, creators: [creator] }
  const api = await installHermeticApi(page, () => state, (request) => {
    if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}`) return { body: creator }
    if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/content`) return { body: {
      total: 1,
      items: [{
        user_blogger_id: 'account-curator', platform: 'YT', external_content_id: 'video-curator', content_kind: 'video',
        content_date: '2026-09-24', article: null, description: 'Read-only publication', views: 42,
        likes: 4, comments: 2, shares: 1, link: 'https://youtube.com/watch?v=curator', parsed_at: '2026-09-24T10:00:00Z',
        discovery_source: 'profile', collection_source: 'profile',
      }],
    } }
    if (request.method === 'GET' && request.path === '/bloggers/account-curator/schedule') return { body: {
      scope: 'blogger', user_blogger_id: 'account-curator', is_enabled: true, frequency: 'daily', run_at_time: '06:00:00',
      days_of_week: null, limit_per_day: null, next_run_at: '2026-09-25T06:00:00Z', last_run_at: null, inherited: false,
    } }
    if (request.method === 'GET' && request.path === '/workspace/plan-categories') return { body: { items: [] } }
    return profileReply(request)
  })

  await page.goto(`/app/profile/${CREATOR_ID}`)
  await expect(page.getByText('Read-only publication')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Обновить публикацию' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Ещё' }).click()
  await expect(page.getByRole('button', { name: 'Запустить парсинг' })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Действия с площадкой' }).click()
  await expect(page.getByRole('button', { name: 'Запустить парсинг' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Расписание сбора' }).click()
  await expect(page.getByRole('button', { name: 'Автоматический сбор' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Сохранить' })).toBeDisabled()

  await page.getByRole('button', { name: 'Закрыть' }).click()
  await page.goto('/app/creators')
  await expect(page.getByRole('button', { name: 'Добавить креатора' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Действия' }).click()
  await expect(page.getByRole('button', { name: 'Запустить парсинг' })).toHaveCount(0)

  await page.goto('/app/creators/add')
  await expect(page).toHaveURL(/\/app\/dashboard$/)

  expect(api.requests.filter((request) => request.method === 'POST' && request.path === '/parsing-jobs')).toEqual([])
  expect(api.requests.filter((request) => ['PUT', 'DELETE'].includes(request.method) && request.path.endsWith('/schedule'))).toEqual([])
  expect(api.liveApiRequests).toEqual([])
  expect(api.unhandledRequests).toEqual([])
})
