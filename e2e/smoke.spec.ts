import { test, expect, type Page } from '@playwright/test'

// Public routes should render without runtime errors.
const PUBLIC = ['/', '/login', '/signup', '/onboarding', '/creator-login', '/design-kit', '/screens']

// Protected cabinet routes (visited after login).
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
  '/app/billing/pay',
  '/app/billing/pay/checkout',
  '/app/billing/pay/success',
  '/app/billing/pay/error',
  '/app/billing/trial-ending',
  '/portal',
]

async function login(page: Page) {
  await page.goto('/login')
  await page.locator('button[type="submit"]').click() // creds are prefilled
  await expect(page).toHaveURL(/\/app\/dashboard/)
}

test.describe('public pages render without errors', () => {
  for (const path of PUBLIC) {
    test(`renders ${path}`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.goto(path)
      await expect(page.locator('#root')).not.toBeEmpty()
      expect(errors, errors.join('\n')).toHaveLength(0)
    })
  }
})

test('signed-out user is redirected from a protected route to /login', async ({ page }) => {
  await page.goto('/app/dashboard')
  await expect(page).toHaveURL(/\/login/)
})

test('login lands on the dashboard', async ({ page }) => {
  await login(page)
  await expect(page.getByText('Доброе утро')).toBeVisible()
})

test.describe('authenticated cabinet routes render without errors', () => {
  test('every /app + /portal route mounts', async ({ page }) => {
    await login(page)
    for (const path of APP) {
      const errors: string[] = []
      const onErr = (e: Error) => errors.push(String(e))
      page.on('pageerror', onErr)
      await page.goto(path)
      await expect(page.locator('.dk').first()).toBeVisible()
      expect(errors, `${path}: ${errors.join('\n')}`).toHaveLength(0)
      page.off('pageerror', onErr)
    }
  })
})

test('REGRESSION: filter dropdown opens ABOVE the cards (not behind)', async ({ page }) => {
  await login(page)
  // Open the platforms multi-select on the dashboard filter row.
  await page.locator('button.fpill', { hasText: 'Площадки' }).click()
  const pop = page.locator('.fpop')
  await expect(pop).toBeVisible()
  // If the popover were behind the translucent KPI cards, this click would
  // fail Playwright's actionability check (element covered) — so it guards the fix.
  await pop.locator('button.fopt', { hasText: 'TikTok' }).click()
})

test('sidebar navigation switches sections', async ({ page }) => {
  await login(page)
  await page.locator('.sb-item', { hasText: 'Креаторы' }).click()
  await expect(page).toHaveURL(/\/app\/creators$/)
  await page.locator('.sb-item', { hasText: 'Ролики' }).click()
  await expect(page).toHaveURL(/\/app\/videos/)
  await page.locator('.sb-item', { hasText: 'DataLens' }).click()
  await expect(page).toHaveURL(/\/app\/datalens/)
})

test('creators list loads from api and a row opens the profile', async ({ page }) => {
  await login(page)
  await page.goto('/app/creators')
  const firstRow = page.locator('table.tbl tbody tr').first()
  await expect(firstRow).toBeVisible() // waits out the loading skeleton
  await firstRow.click()
  await expect(page).toHaveURL(/\/app\/profile\//)
})

test('add-creator flow steps forward', async ({ page }) => {
  await login(page)
  await page.goto('/app/creators/add')
  // single-screen flow: a recognized link enables the submit → parsing
  await page.locator('textarea').first().fill('https://tiktok.com/@stepforward')
  await page.getByRole('button', { name: /Добавить и запустить парсинг/ }).click()
  await expect(page).toHaveURL(/\/app\/creators\/add\/parsing/)
})

test('billing → pay flow opens the tariff modal', async ({ page }) => {
  await login(page)
  await page.goto('/app/billing')
  await page.getByRole('button', { name: /Сменить тариф/ }).click()
  await expect(page).toHaveURL(/\/app\/billing\/pay/)
})

test('creator login lands on the portal', async ({ page }) => {
  await page.goto('/creator-login')
  await page.locator('button[type="submit"]').click()
  await expect(page).toHaveURL(/\/portal/)
})

test('theme toggle flips the html theme class', async ({ page }) => {
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveClass(/theme-light/)
  await page.locator('.theme-toggle').click()
  await expect(html).toHaveClass(/theme-dark/)
})
