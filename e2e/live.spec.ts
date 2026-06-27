import { test, expect, type Page } from '@playwright/test'

// Verifies the "live" client features: persisted settings, CSV export, toasts.

async function login(page: Page) {
  await page.goto('/login')
  await page.locator('button[type="submit"]').click()
  await expect(page).toHaveURL(/\/app\/dashboard/)
}

test('settings: toggle flips and survives reload (localStorage)', async ({ page }) => {
  await login(page)
  await page.goto('/app/settings')
  const toggle = page.getByRole('switch').first()
  const before = await toggle.getAttribute('aria-checked')
  const after = before === 'true' ? 'false' : 'true'
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', after)
  await page.reload()
  await expect(page.getByRole('switch').first()).toHaveAttribute('aria-checked', after)
})

test('settings: sync frequency switches active tab', async ({ page }) => {
  await login(page)
  await page.goto('/app/settings')
  await page.getByRole('button', { name: '12 ч' }).click()
  await expect(page.getByRole('button', { name: '12 ч' })).toHaveClass(/on/)
})

test('settings: save shows a confirmation toast', async ({ page }) => {
  await login(page)
  await page.goto('/app/settings')
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.locator('.toast')).toContainText('сохранены')
})

test('creators: export downloads a CSV file', async ({ page }) => {
  await login(page)
  await page.goto('/app/creators')
  await expect(page.locator('table.tbl tbody tr').first()).toBeVisible()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Выгрузка' }).click(),
  ])
  expect(download.suggestedFilename()).toBe('creators.csv')
})

test('dashboard: refresh shows a toast', async ({ page }) => {
  await login(page)
  await page.goto('/app/dashboard')
  await page.getByRole('button', { name: 'Обновить' }).click()
  await expect(page.locator('.toast')).toContainText('обновлены')
})

test('billing: export invoices downloads a CSV', async ({ page }) => {
  await login(page)
  await page.goto('/app/billing')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Все счета' }).click(),
  ])
  expect(download.suggestedFilename()).toBe('invoices.csv')
})

test('add-creator: wizard creates a creator that appears in the list', async ({ page }) => {
  await login(page)
  await page.goto('/app/creators/add')
  const name = 'Тест Креатор ' + Date.now()
  // single-screen flow: name (optional) + links → submit creates the creator
  await page.getByPlaceholder('Оставьте пустым — возьмём из профиля').fill(name)
  await page.locator('textarea').first().fill('https://tiktok.com/@testcreator')
  await page.getByRole('button', { name: /Добавить и запустить парсинг/ }).click()
  await expect(page).toHaveURL(/add\/parsing/)
  await expect(page.getByText(name + ' добавлен')).toBeVisible()
  // SPA-navigate (no full reload, so the in-memory creator survives): → profile → list
  await page.getByRole('button', { name: /Перейти к креатору/ }).click()
  await expect(page).toHaveURL(/\/app\/profile\//)
  await page.locator('.sb-item', { hasText: 'Креаторы' }).click()
  await expect(page).toHaveURL(/\/app\/creators$/)
  await page.getByPlaceholder('Поиск по имени, нику, нише…').fill(name)
  await expect(page.locator('table.tbl tbody tr', { hasText: name })).toBeVisible()
})

test('landing: FAQ accordion expands a question', async ({ page }) => {
  await page.goto('/')
  const q = page.getByRole('button', { name: /Какие соцсети поддерживаются/ })
  await expect(q).toHaveAttribute('aria-expanded', 'false')
  await q.click()
  await expect(q).toHaveAttribute('aria-expanded', 'true')
})

test('creator access: reveal toggles the temporary password', async ({ page }) => {
  await login(page)
  await page.goto('/app/creators/access')
  const hide = page.getByRole('button', { name: 'Скрыть' })
  const show = page.getByRole('button', { name: 'Показать' })
  if (await hide.count()) {
    await hide.first().click()
    await expect(show.first()).toBeVisible()
  } else {
    await show.first().click()
    await expect(hide.first()).toBeVisible()
  }
})

test('topstrip: search navigates to creators on Enter', async ({ page }) => {
  await login(page)
  await page.goto('/app/dashboard')
  const search = page.getByPlaceholder('Поиск креаторов, роликов, площадок…')
  await search.fill('дима')
  await search.press('Enter')
  await expect(page).toHaveURL(/\/app\/creators/)
})

test('billing: changing tier via the Pay flow updates the active plan', async ({ page }) => {
  await login(page)
  await page.goto('/app/billing')
  // open the Pay flow and pick Business
  await page.getByRole('button', { name: /Сменить тариф/ }).click()
  await expect(page).toHaveURL(/\/app\/billing\/pay$/)
  // the select tile's name starts with "Business …"; the blurred bg card is "Перейти на Business"
  await page.getByRole('button', { name: /^Business/ }).click()
  await page.getByRole('button', { name: /К оплате/ }).click()
  await page.getByRole('button', { name: /Перейти к оплате/ }).click()
  // success applies the plan; SPA-navigate back (a full goto would re-seed the store)
  await page.getByRole('button', { name: /Перейти в кабинет/ }).click()
  await expect(page).toHaveURL(/\/app\/dashboard/)
  await page.locator('.sb-item', { hasText: 'Оплата' }).click()
  await expect(page.getByText('Тариф Business')).toBeVisible()
})

test('settings: workspace name change reflects in the sidebar', async ({ page }) => {
  await login(page)
  await page.goto('/app/settings')
  const name = 'WS ' + Date.now()
  const input = page.locator('.vsearch input').first()
  await input.fill(name)
  await page.goto('/app/dashboard')
  await expect(page.locator('.sidebar')).toContainText(name)
})

test('profile: auto-collect schedule saves and the chip reflects it', async ({ page }) => {
  await login(page)
  await page.goto('/app/profile')
  await page.getByRole('button', { name: /Автосбор/ }).click()
  await page.getByRole('button', { name: '12:00', exact: true }).click()
  await page.getByRole('button', { name: 'Сохранить расписание' }).click()
  await expect(page.getByRole('button', { name: /Автосбор: 12:00/ })).toBeVisible()
})
