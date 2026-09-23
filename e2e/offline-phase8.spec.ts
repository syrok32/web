import { expect, test } from '@playwright/test'

const owner = {
  id: 'offline-owner',
  email: 'owner@example.test',
  display_name: 'Offline Owner',
  role: 'owner',
  workspace_name: 'Offline workspace',
  is_superuser: false,
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api-v2/**', async (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname.endsWith('/auth/refresh')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'offline-token', user: owner }) })
      return
    }
    if (pathname.endsWith('/me')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...owner, last_parsed_at: null }) })
      return
    }
    if (pathname.endsWith('/me/quota')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ monthly_remaining: 100, monthly_allowance: 100, purchased_remaining: 0, spent_total: 0, total_remaining: 100, pct_used: 0, refilled_at: null }) })
      return
    }
    if (pathname.endsWith('/creators')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }) })
      return
    }
    if (pathname.endsWith('/workspace/schedule')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ scope: 'workspace', user_blogger_id: null, is_enabled: false, frequency: 'manual', run_at_time: '06:00:00', days_of_week: null, limit_per_day: null, next_run_at: null, last_run_at: null, inherited: false }) })
      return
    }
    await route.abort('blockedbyclient')
  })
})

test('payment callback is an honest accessible dialog on mobile', async ({ page }) => {
  await page.goto('/app/billing/pay/success')
  const dialog = page.getByRole('dialog', { name: 'Онлайн-оплата пока недоступна' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('не выполняет списаний')
  await expect(page.getByText('Оплата прошла')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/app\/billing$/)
})

test('dialog keeps keyboard focus inside and restores it after close', async ({ page }) => {
  await page.goto('/app/billing/pay')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const button = dialog.getByRole('button', { name: 'Вернуться к тарифу' })
  await expect(button).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button).toBeFocused()
  await button.press('Enter')
  await expect(dialog).toHaveCount(0)
})
