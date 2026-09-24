import { expect, test } from '@playwright/test'

const creator = {
  id: 'offline-creator-user',
  email: 'creator@example.test',
  display_name: 'Offline Creator',
  role: 'creator',
  workspace_name: 'Offline workspace',
  is_superuser: false,
}

const profile = {
  id: 'offline-creator',
  display_name: 'Offline Creator',
  curator_id: null,
  curator_name: null,
  tags: [],
  platforms: [],
  accounts_count: 0,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  work_started_on: '2026-01-01',
}

test('creator sees an honest unavailable KPI state on a 390px viewport', async ({ page }) => {
  const requestedPaths: string[] = []
  await page.setViewportSize({ width: 390, height: 844 })
  page.on('request', (request) => requestedPaths.push(new URL(request.url()).pathname))
  await page.route('**/api-v2/**', async (route) => {
    const url = new URL(route.request().url())
    const pathname = url.pathname
    const fulfill = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

    if (pathname.endsWith('/auth/refresh')) return fulfill({ access_token: 'offline-token', user: creator })
    if (pathname.endsWith('/me')) return fulfill({ ...creator, last_parsed_at: null })
    if (pathname.endsWith('/creator/profile')) return fulfill(profile)
    if (pathname.endsWith('/creator/accounts')) return fulfill([])
    if (pathname.endsWith('/creator/results/history')) return fulfill({ items: [] })
    if (pathname.endsWith('/creator/results')) return fulfill({ total: 0, items: [] })
    if (pathname.endsWith('/creator/kpi')) {
      return fulfill({
        creator_user_id: creator.id,
        plan_month: url.searchParams.get('month'),
        plan_day: 24,
        days_in_month: 30,
        expected_pace_pct: 80,
        category: null,
        progress_metric: null,
        requested_progress_metric: 'buyouts',
        effective_progress_metric: null,
        fallback_reason: null,
        plan_value: null,
        actual_value: null,
        progress_pct: null,
        zone: 'no_data',
        no_plan: true,
        source_status: 'unavailable',
        source_watermark: null,
        data_through: null,
        closed_period_end: '2026-09-23',
        source_reason: 'attribution_ambiguous',
        clicks: null,
        carts: null,
        orders: null,
        buyouts: null,
      })
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'offline route not mocked' }) })
  })

  await page.goto('/portal')

  const kpi = page.getByRole('region', { name: 'KPI креатора' })
  await expect(kpi).toBeVisible()
  await expect(kpi.getByRole('status')).toContainText('Атрибуция неоднозначна')
  await expect(page.getByText(/Подтверждённая дата источника не передана API/)).toBeVisible()
  await expect(page.getByText(/Закрытый период по 2026-09-23/)).toBeVisible()
  await expect(page.getByRole('list', { name: 'Динамика KPI за 12 месяцев' }).getByRole('listitem')).toHaveCount(12)
  await expect(page.getByText('Вознаграждение')).toHaveCount(0)
  expect(requestedPaths.some((path) => path.endsWith('/workspace/creator-kpi'))).toBe(false)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
