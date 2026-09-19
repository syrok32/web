import { test, expect } from '@playwright/test'
import { createCreator, loginAsFreshOwner, makePortalCreator, sidebarLink } from './helpers'

// Живые функции кабинета против настоящего /api-v2. Тесты фиктивного поведения удалены (ADR-002):
// частота синхронизации (нет расписания в API), счета и смена тарифа (оплата не подключена),
// локальное имя пространства в сайдбаре, расписание в карточке, «временный пароль» креатора.

test('settings: notification toggle flips and survives reload (localStorage)', async ({ page, request }) => {
  await loginAsFreshOwner(page, request)
  await page.goto('/app/settings')
  const toggle = page.getByRole('switch', { name: 'Всплески просмотров' })
  const before = await toggle.getAttribute('aria-checked')
  const after = before === 'true' ? 'false' : 'true'
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', after)
  await page.reload()
  await expect(page.getByRole('switch', { name: 'Всплески просмотров' })).toHaveAttribute('aria-checked', after)
})

test('settings: save shows a confirmation toast', async ({ page, request }) => {
  await loginAsFreshOwner(page, request)
  await page.goto('/app/settings')
  // exact: на экране теперь две кнопки — «Сохранить» и «Сохранить расписание» (F6.6),
  // и нестрогий поиск по имени стал неоднозначным.
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.locator('.toast')).toContainText('сохранены')
})

test('creators: export downloads a CSV file', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  await createCreator(request, owner.token, 'Экспорт E2E')
  await page.goto('/app/creators')
  await expect(page.locator('[data-slot=data-table] tbody tr', { hasText: 'Экспорт E2E' })).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Выгрузка' }).click()])
  expect(download.suggestedFilename()).toBe('creators.csv')
})

test('dashboard: refresh re-requests the analytics summary', async ({ page, request }) => {
  await loginAsFreshOwner(page, request)
  await page.goto('/app/dashboard')
  const summary = page.waitForRequest((r) => r.url().includes('/api-v2/analytics/summary'))
  await page.getByRole('button', { name: 'Обновить' }).click()
  await summary
})

test('add-creator: wizard creates a creator that appears in the list', async ({ page, request }) => {
  await loginAsFreshOwner(page, request)
  await page.goto('/app/creators/add')
  const name = 'Тест Креатор ' + Date.now()
  await page.getByPlaceholder('Оставьте пустым — возьмём из профиля').fill(name)
  await page.locator('textarea').first().fill('https://tiktok.com/@testcreator')
  await page.getByRole('button', { name: /Добавить и запустить парсинг/ }).click()
  await expect(page).toHaveURL(/add\/parsing/)
  await expect(page.getByText(name + ' добавлен')).toBeVisible()
  await page.getByRole('button', { name: /Перейти к креатору/ }).click()
  await expect(page).toHaveURL(/\/app\/profile\//)
  await sidebarLink(page, 'Креаторы').click()
  await expect(page).toHaveURL(/\/app\/creators/)
  await page.getByPlaceholder('Поиск по имени, нику, тегам…').fill(name)
  await expect(page.locator('[data-slot=data-table] tbody tr', { hasText: name })).toBeVisible()
})

test('landing: FAQ accordion expands a question', async ({ page }) => {
  await page.goto('/')
  const q = page.getByRole('button', { name: /Какие соцсети поддерживаются/ })
  await expect(q).toHaveAttribute('aria-expanded', 'false')
  await q.click()
  await expect(q).toHaveAttribute('aria-expanded', 'true')
})

test('creator access: issuing a portal invite shows a link on this site', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  const id = await createCreator(request, owner.token, 'Доступ E2E')
  await page.goto(`/app/creators/access?creator=${id}`)
  await page.getByLabel('Email креатора').fill(`portal+${Date.now()}@smip-demo.ru`)
  await page.getByRole('button', { name: /Создать ссылку-приглашение/ }).click()
  await expect(page.getByText(/\/join\?t=/)).toContainText(new URL(page.url()).origin)
})

test('portal: invited creator signs in and lands on the portal', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  const creator = await makePortalCreator(request, owner.token)
  await page.context().clearCookies()
  await page.evaluate(() => localStorage.clear())
  await page.goto('/creator-login')
  await page.locator('input[type=email]').fill(creator.email)
  await page.locator('input[type=password]').fill('DemoPass123!')
  await page.locator('button[type="submit"]').click()
  await expect(page).toHaveURL(/\/portal/)
})

test('topstrip: search navigates to creators and filters the list', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  const name = 'Шапка Поиск ' + Date.now()
  await createCreator(request, owner.token, name)
  await page.goto('/app/dashboard')
  const search = page.getByPlaceholder('Поиск креаторов, роликов, площадок…')
  await search.fill(name)
  await search.press('Enter')
  await expect(page).toHaveURL(/\/app\/creators\?q=/)
  await expect(page.getByPlaceholder('Поиск по имени, нику, тегам…')).toHaveValue(name)
  await expect(page.locator('[data-slot=data-table] tbody tr', { hasText: name })).toBeVisible()
})
