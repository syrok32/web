import { test, expect } from '@playwright/test'
import { createCreator, loginAsFreshOwner, loginUi, makePortalCreator, registerOwner, sidebarLink } from './helpers'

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


test('login lands on the dashboard', async ({ page, request }) => {
  await loginAsFreshOwner(page, request)
  // приветствие зависит от времени суток: ночью это «Доброй ночи» — под /Добр(ое|ый)/ оно не подходило
  await expect(page.getByRole('heading', { name: /Добр(ое|ый|ой)/ })).toBeVisible()
})

test.describe('authenticated cabinet routes render without errors', () => {
  test('every /app + /portal route mounts', async ({ page, request }) => {
    await loginAsFreshOwner(page, request)
    for (const path of APP) {
      const errors: string[] = []
      const onErr = (e: Error) => errors.push(String(e))
      page.on('pageerror', onErr)
      await page.goto(path)
      await expect(page.locator('#root')).not.toBeEmpty()
      expect(errors, `${path}: ${errors.join('\n')}`).toHaveLength(0)
      page.off('pageerror', onErr)
    }
  })
})

test('REGRESSION: filter dropdown opens ABOVE the cards (not behind)', async ({ page, request }) => {
  await loginAsFreshOwner(page, request)
  await page.locator('button.fpill', { hasText: 'Площадки' }).click()
  const pop = page.locator('.fpop')
  await expect(pop).toBeVisible()
  await pop.locator('button.fopt', { hasText: 'TikTok' }).click()
})

test('sidebar navigation switches sections', async ({ page, request }) => {
  await loginAsFreshOwner(page, request)
  await sidebarLink(page, 'Креаторы').click()
  await expect(page).toHaveURL(/\/app\/creators$/)
  await sidebarLink(page, 'Ролики').click()
  await expect(page).toHaveURL(/\/app\/videos/)
  await sidebarLink(page, 'DataLens').click()
  await expect(page).toHaveURL(/\/app\/datalens/)
})

test('creators list loads from api and a row opens the profile', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  await createCreator(request, owner.token, 'Строка E2E')
  await page.goto('/app/creators')
  const row = page.locator('[data-slot=data-table] tbody tr', { hasText: 'Строка E2E' })
  await expect(row).toBeVisible()
  await row.click()
  await expect(page).toHaveURL(/\/app\/profile\//)
})

test('add-creator flow steps forward', async ({ page, request }) => {
  await loginAsFreshOwner(page, request)
  await page.goto('/app/creators/add')
  await page.locator('textarea').first().fill('https://tiktok.com/@stepforward')
  await page.getByRole('button', { name: /Добавить и запустить парсинг/ }).click()
  await expect(page).toHaveURL(/\/app\/creators\/add\/parsing/)
})

test('billing → pay flow opens the tariff modal', async ({ page, request }) => {
  await loginAsFreshOwner(page, request)
  await page.goto('/app/billing')
  await page.getByRole('button', { name: /Сменить тариф/ }).click()
  await expect(page).toHaveURL(/\/app\/billing\/pay/)
})


test('theme toggle flips the html theme class', async ({ page }) => {
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveClass(/theme-light/)
  await page.locator('.theme-toggle').click()
  await expect(html).toHaveClass(/theme-dark/)
})

// Эти сценарии начинаются без сессии — сбрасываем storageState общего владельца.
test.describe('signed-out', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('signed-out user is redirected from a protected route to /login', async ({ page }) => {
    await page.goto('/app/dashboard')
    await expect(page).toHaveURL(/\/login/)
  })

  test('creator login lands on the portal', async ({ page, request }) => {
    const owner = await registerOwner(request)
    const creator = await makePortalCreator(request, owner.token)
    await loginUi(page, creator.email, undefined, '/creator-login')
    await expect(page).toHaveURL(/\/portal/)
  })
})
