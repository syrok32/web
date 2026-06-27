import { test, expect, type Page } from '@playwright/test'

// "Пройди сам и прокликай" — automated: for every route, click every interactive
// element and assert nothing throws (no uncaught exceptions). Each click starts
// from a fresh load of the route so navigations don't invalidate later clicks.

const PUBLIC = ['/', '/login', '/signup', '/onboarding', '/creator-login', '/design-kit', '/screens']

const APP = [
  '/app/dashboard',
  '/app/creators',
  '/app/videos',
  '/app/profile',
  '/app/datalens',
  '/app/datalens/states',
  '/app/states',
  '/app/team',
  '/app/billing',
  '/app/settings',
  '/app/creators/access',
  '/app/creators/add',
  '/app/creators/add/platforms',
  '/app/creators/add/team',
  '/app/creators/add/check',
  '/app/creators/add/parsing',
  '/app/billing/pay',
  '/app/billing/pay/checkout',
  '/app/billing/pay/success',
  '/app/billing/pay/error',
  '/app/billing/trial-ending',
  '/portal',
]

const CLICKABLE =
  'button:visible, a[href]:visible, .btn:visible, .fpill:visible, .tabs button:visible, .sb-item:visible, [role="button"]:visible'

async function login(page: Page) {
  await page.goto('/login')
  await page.locator('button[type="submit"]').click()
  await expect(page).toHaveURL(/\/app\/dashboard/)
}

async function clickThrough(page: Page, route: string) {
  await page.goto(route)
  const count = Math.min(await page.locator(CLICKABLE).count(), 40)
  for (let i = 0; i < count; i++) {
    await page.goto(route) // reset to a clean state for each click
    const el = page.locator(CLICKABLE).nth(i)
    try {
      await el.click({ timeout: 1500 })
    } catch {
      // covered / non-interactive specimen — irrelevant to the crash check
    }
    await page.waitForTimeout(40)
  }
}

for (const route of PUBLIC) {
  test(`no-crash clickthrough · ${route}`, async ({ page }) => {
    test.setTimeout(60_000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await clickThrough(page, route)
    expect(errors, errors.join('\n')).toHaveLength(0)
  })
}

for (const route of APP) {
  test(`no-crash clickthrough · ${route}`, async ({ page }) => {
    // modal-over-blurred-screen routes (add-creator, pay) render two full screens
    // and re-goto per click, so the no-crash sweep needs extra headroom.
    test.setTimeout(120_000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await login(page)
    await clickThrough(page, route)
    expect(errors, errors.join('\n')).toHaveLength(0)
  })
}
