import { expect, test, type Page } from '@playwright/test'
import {
  accountDto,
  creatorDto,
  installHermeticApi,
  kpiDto,
  ownerUser,
  portalCreatorUser,
  type ApiRequest,
  type ApiReply,
  type HermeticState,
} from './offline-harness'

const CREATOR_ID = '11111111-1111-4111-8111-111111111111'
const ACCOUNT_ID = '22222222-2222-4222-8222-222222222222'
const PROFILE_URL = 'https://www.youtube.com/@journey'
const FAILED_URL = 'https://www.youtube.com/watch?v=failed'
const OK_URL = 'https://www.youtube.com/watch?v=ok'
const HOSTILE_CONTENT_ID = '<img src=x onerror=alert(document.domain)>'
const HOSTILE_DESCRIPTION = '<svg onload=alert(document.domain)>'

const contentItem = (index: number, link = `https://www.youtube.com/watch?v=item-${index}`) => ({
  user_blogger_id: ACCOUNT_ID,
  platform: 'YT',
  external_content_id: `yt-${index}`,
  content_kind: 'video',
  content_date: `2026-09-${String(Math.min(index + 1, 28)).padStart(2, '0')}`,
  article: null,
  description: `Публикация ${index}`,
  views: index === 1 ? null : index * 100,
  likes: index * 10,
  comments: index,
  shares: index,
  link,
  parsed_at: '2026-09-24T10:00:00Z',
  is_remix: false,
  discovery_source: 'profile',
  collection_source: index === 13 ? 'url_fallback' : 'profile',
})

const job = (overrides: Record<string, unknown> = {}) => ({
  job_id: 'job-complete',
  user_blogger_id: ACCOUNT_ID,
  status: 'completed',
  parameters: { target_urls: [] },
  discovered_items_count: 12,
  new_items_count: 10,
  updated_items_count: 1,
  skipped_items_count: 1,
  failed_items_count: 0,
  tokens_spent: 10,
  finish_reason: 'completed',
  truncated: false,
  issues: [],
  ...overrides,
})

function profileReply(request: ApiRequest, jobs: unknown[], contents = Array.from({ length: 13 }, (_, index) => contentItem(index + 1))): ApiReply | undefined {
  const detail = creatorDto(CREATOR_ID, [accountDto(ACCOUNT_ID)])
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}`) return { body: detail }
  if (request.method === 'GET' && request.path === '/parsing-jobs') return { body: { total: jobs.length, items: jobs } }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/content`) {
    const offset = Number(request.url.searchParams.get('offset') ?? 0)
    return { body: { total: contents.length, items: contents.slice(offset, offset + 12) } }
  }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/history`) return { body: { items: [] } }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/accounts`) return { body: [] }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/articles`) return { body: [] }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/keywords`) return { body: [] }
  if (request.method === 'GET' && request.path === `/bloggers/${ACCOUNT_ID}/parsing`) {
    return { body: { first_parsing_date: null, last_parsing_date: null, article_search_mode: 'OFF', refresh_days: 7 } }
  }
  if (request.method === 'GET' && request.path === '/workspace/plan-categories') return { body: { items: [] } }
  if (request.method === 'GET' && request.path === `/creators/${CREATOR_ID}/kpi`) {
    return { body: kpiDto(request.url.searchParams.get('month'), 'available', true) }
  }
  return undefined
}

async function openProfile(page: Page) {
  await page.goto(`/app/profile/${CREATOR_ID}`)
  await expect(page.getByText('Journey Creator', { exact: true }).first()).toBeVisible()
}

test('registration validates locally and succeeds without touching a live backend', async ({ page }) => {
  let state: HermeticState = { session: false, user: ownerUser }
  let registerBody: unknown
  let registerAttempts = 0
  const api = await installHermeticApi(page, () => state, (request) => {
    if (request.method === 'POST' && request.path === '/auth/register') {
      registerBody = request.body
      registerAttempts += 1
      if (registerAttempts === 1) {
        return { status: 500, body: { detail: 'SECRET database DSN postgres://private' } }
      }
      state = { ...state, session: true }
      return { status: 201, body: { access_token: 'test-access', user: ownerUser } }
    }
    return undefined
  })

  await page.goto('/signup')
  await page.locator('input[type=email]').fill('owner@example.com')
  await page.locator('input[type=password]').fill('StrongPass1!')
  await page.getByPlaceholder('Название команды').clear()
  await page.getByRole('button', { name: 'Создать пространство' }).click()
  await expect(page.getByText('Введите название команды')).toBeVisible()
  expect(api.requests.filter((request) => request.path === '/auth/register')).toHaveLength(0)

  await page.getByPlaceholder('Название команды').fill('Journey Team')
  await page.getByRole('button', { name: 'Создать пространство' }).click()
  await expect(page.getByText('Ошибка сервера. Попробуйте повторить позже')).toBeVisible()
  await expect(page.getByText(/SECRET|postgres:\/\/private/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Создать пространство' }).click()
  await expect(page).toHaveURL(/\/verify-email$/)
  expect(registerBody).toEqual({ workspace_name: 'Journey Team', email: 'owner@example.com', password: 'StrongPass1!' })
  expect(api.liveApiRequests).toEqual([])
  expect(api.unhandledRequests).toEqual([])
})

test('login survives reload through refresh, logout invalidates access, and guards redirect', async ({ page }) => {
  let state: HermeticState = { session: false, user: ownerUser }
  let refreshes = 0
  const api = await installHermeticApi(page, () => state, (request) => {
    if (request.path === '/auth/refresh') refreshes += 1
    if (request.method === 'POST' && request.path === '/auth/logout') {
      state = { ...state, session: false }
      return { status: 204 }
    }
    if (request.method === 'POST' && request.path === '/auth/login') {
      state = { ...state, session: true }
      return { body: { access_token: 'memory-only-access', user: ownerUser } }
    }
    return undefined
  })

  await page.goto('/login')
  await page.locator('input[type=email]').fill('owner@example.com')
  await page.locator('input[type=password]').fill('StrongPass1!')
  await page.getByRole('button', { name: /^Войти/ }).click()
  await expect(page).toHaveURL(/\/app\/dashboard$/)

  const beforeReload = refreshes
  await page.reload()
  await expect(page).toHaveURL(/\/app\/dashboard$/)
  expect(refreshes).toBeGreaterThan(beforeReload)
  await expect.poll(() => page.evaluate(() => ({
    token: localStorage.getItem('smip-token-v1'),
    session: localStorage.getItem('smip-session-v1'),
  }))).toEqual({ token: null, session: null })

  await page.getByRole('button', { name: 'Меню пользователя' }).click()
  await page.getByRole('menuitem', { name: 'Выйти' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect.poll(() => api.requests.filter((request) => request.path === '/auth/logout').length).toBe(1)
  await page.goto('/app/dashboard')
  await expect(page).toHaveURL(/\/login$/)
  expect(api.liveApiRequests).toEqual([])
  expect(api.unhandledRequests).toEqual([])
})

test('desktop journey creates and binds a creator, starts profile-first parsing, then paginates provenance', async ({ page }) => {
  let state: HermeticState = { session: true, user: ownerUser, creators: [] }
  const parsingBodies: unknown[] = []
  const contents = Array.from({ length: 13 }, (_, index) => contentItem(index + 1))
  const api = await installHermeticApi(page, () => state, async (request) => {
    if (request.method === 'POST' && request.path === '/creators') {
      const created = creatorDto(CREATOR_ID, [])
      state = { ...state, creators: [created] }
      return { status: 201, body: created }
    }
    if (request.method === 'POST' && request.path === `/creators/${CREATOR_ID}/accounts`) return { status: 201, body: accountDto(ACCOUNT_ID) }
    if (request.method === 'POST' && request.path === '/parsing-jobs') {
      parsingBodies.push(request.body)
      return { status: 202, body: { job_id: `job-${parsingBodies.length}`, status: 'queued' } }
    }
    const reply = profileReply(request, [job()], contents)
    if (reply) return reply
    return undefined
  })

  await page.goto('/app/creators/add')
  await page.getByPlaceholder('Оставьте пустым — возьмём из профиля').fill('Journey Creator')
  await page.locator('textarea').first().fill(PROFILE_URL)
  await page.getByRole('button', { name: /Добавить и запустить парсинг/ }).click()
  await expect(page).toHaveURL(/\/app\/creators\/add\/parsing$/)
  await expect(page.getByText('Journey Creator добавлен')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Задача парсинга job-1' })).toContainText('В очереди')
  const workflowMutations = api.requests.filter((request) => request.method === 'POST' && (
    request.path === '/creators'
    || request.path === `/creators/${CREATOR_ID}/accounts`
    || request.path === '/parsing-jobs'
  ))
  expect(workflowMutations.slice(0, 3).map((request) => request.path)).toEqual([
    '/creators',
    `/creators/${CREATOR_ID}/accounts`,
    '/parsing-jobs',
  ])
  expect(workflowMutations[0].body).toEqual({ display_name: 'Journey Creator', tags: [] })
  expect(workflowMutations[1].body).toEqual({ url: PROFILE_URL, is_search_articles: false, article_search_mode: 'OFF' })
  expect(parsingBodies[0]).toEqual({ user_blogger_id: ACCOUNT_ID, target_urls: [] })

  await page.getByRole('button', { name: /Перейти к креатору/ }).click()
  await expect(page.getByText('1–12 из 13')).toBeVisible()
  await expect(page.getByText('Найдено в профиле').first()).toBeVisible()
  await page.getByRole('button', { name: 'Открыть публикацию: Публикация 1', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('История метрик недоступна')
  await page.getByRole('button', { name: 'Закрыть' }).click()

  await page.getByRole('button', { name: 'Следующая страница' }).click()
  await expect(page.getByText('13–13 из 13')).toBeVisible()
  await expect(page.getByText('Собрано по прямой ссылке')).toBeVisible()
  await page.getByRole('button', { name: 'Предыдущая страница' }).click()
  await expect(page.getByText('1–12 из 13')).toBeVisible()

  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByRole('button', { name: 'Обновить публикацию' }).first().click()
  await expect.poll(() => parsingBodies.length).toBe(2)
  expect(parsingBodies[1]).toEqual({ user_blogger_id: ACCOUNT_ID, target_urls: ['https://www.youtube.com/watch?v=item-1'] })
  await expect(page.getByText('Вознаграждение')).toBeVisible()
  expect(api.liveApiRequests).toEqual([])
  expect(api.unhandledRequests).toEqual([])
})

test('mobile job states sanitize raw errors and retry only failed URLs once', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state: HermeticState = { session: true, user: ownerUser, creators: [creatorDto(CREATOR_ID, [accountDto(ACCOUNT_ID)])] }
  const retryBodies: unknown[] = []
  const jobs = [
    job({
      job_id: 'job-partial', status: 'partial', parameters: { target_urls: [FAILED_URL, OK_URL] },
      failed_items_count: 1,
      issues: [{ scope: 'target', target: FAILED_URL, code: 'provider_timeout', message: 'SECRET provider stack / token=abc', retryable: true }],
    }),
    job({ job_id: 'job-failed', status: 'failed', error_code: 'provider_error', error_message: 'RAW upstream credentials' }),
    job({ job_id: 'job-402', status: 'insufficient_credits', error_code: 'insufficient_credits', error_message: 'balance=private' }),
  ]
  const hostileContent = { ...contentItem(1, 'javascript:alert(document.domain)'), external_content_id: HOSTILE_CONTENT_ID, description: HOSTILE_DESCRIPTION }
  const api = await installHermeticApi(page, () => state, async (request) => {
    if (request.method === 'POST' && request.path === '/parsing-jobs') {
      retryBodies.push(request.body)
      await new Promise((resolve) => setTimeout(resolve, 120))
      return { status: 202, body: { job_id: 'retry-job', status: 'queued' } }
    }
    return profileReply(request, jobs, [hostileContent])
  })

  await openProfile(page)
  await expect(page.getByText('Частично завершён', { exact: true })).toBeVisible()
  await expect(page.getByText('Ошибка', { exact: true })).toBeVisible()
  await expect(page.getByText('Недостаточно кредитов', { exact: true })).toBeVisible()
  await expect(page.getByText('Площадка не ответила вовремя. Повторите позже')).toBeVisible()
  await expect(page.getByText(/SECRET|RAW upstream|balance=private/)).toHaveCount(0)
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0)
  await expect(page.getByText(HOSTILE_DESCRIPTION, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: `Открыть публикацию: ${HOSTILE_DESCRIPTION}` }).click()
  await expect(page.getByRole('dialog')).toContainText(HOSTILE_CONTENT_ID)
  await expect(page.locator('img[src="x"], svg[onload]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Закрыть' }).click()

  page.on('dialog', (dialog) => void dialog.accept())
  const retry = page.getByRole('button', { name: 'Повторить', exact: true })
  await retry.evaluate((button) => {
    button.click()
    button.click()
  })
  await expect.poll(() => retryBodies.length).toBe(1)
  expect(retryBodies[0]).toEqual({ user_blogger_id: ACCOUNT_ID, target_urls: [FAILED_URL] })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(api.liveApiRequests).toEqual([])
  expect(api.unhandledRequests).toEqual([])
})

test('creator KPI switches available/unavailable without rendering money or workspace aggregate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state: HermeticState = { session: true, user: portalCreatorUser }
  let source: 'available' | 'unavailable' = 'available'
  const api = await installHermeticApi(page, () => state, (request) => {
    if (request.path === '/creator/profile') return { body: creatorDto(CREATOR_ID, []) }
    if (request.path === '/creator/accounts') return { body: [] }
    if (request.path === '/creator/results') return { body: { total: 0, items: [] } }
    if (request.path === '/creator/results/history') return { body: { items: [] } }
    if (request.path === '/creator/kpi') return { body: kpiDto(request.url.searchParams.get('month'), source, false) }
    return undefined
  })

  await page.goto('/portal')
  await expect(page.getByText('Источник KPI доступен')).toBeVisible()
  await expect(page.getByText('Вознаграждение')).toHaveCount(0)

  source = 'unavailable'
  await page.reload()
  await expect(page.getByText('Атрибуция неоднозначна — данные не распределены эвристически')).toBeVisible()
  await expect(page.getByText('Вознаграждение')).toHaveCount(0)
  expect(api.requests.some((request) => request.path === '/workspace/creator-kpi')).toBe(false)
  expect(api.liveApiRequests).toEqual([])
  expect(api.unhandledRequests).toEqual([])
})
