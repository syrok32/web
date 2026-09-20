// creator-drilldown.spec.ts — SMI-15 / ADR-015: боковая панель по клику на
// креатора в «Аналитике по креаторам» (/app/analytics/creators). Экран раньше
// уводил на /app/profile/<id>, теряя фильтры и сортировку — пять сценариев
// из спеки (docs/superpowers/specs/2026-09-18-creator-drilldown-spec.md §7).
import { test, expect } from '@playwright/test'
import { createCreator, loginAsFreshOwner } from './helpers'

let seq = 0
const uniqName = (label: string) => `ДД ${label} ${Date.now()}-${seq++}`

const sheetContent = (page: import('@playwright/test').Page) => page.locator('[data-slot="sheet-content"]')

test('клик по строке открывает панель с именем того же креатора', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  const name = uniqName('Клик')
  await createCreator(request, owner.token, name)
  await page.goto('/app/analytics/creators')

  const row = page.locator('[data-slot=data-table] tbody tr', { hasText: name })
  await expect(row).toBeVisible()
  await row.click()

  await expect(sheetContent(page)).toBeVisible()
  await expect(sheetContent(page)).toContainText(name)
  await expect(page).toHaveURL(/[?&]creator=/)
})

test('deep link открывает панель после перезагрузки', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  const name = uniqName('Линк')
  const id = await createCreator(request, owner.token, name)

  await page.goto(`/app/analytics/creators?creator=${id}`)

  await expect(sheetContent(page)).toBeVisible()
  await expect(sheetContent(page)).toContainText(name)
})

test('закрытие по Esc возвращает список с сохранённым фильтром и сортировкой', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  const name = uniqName('Esc')
  // createCreator помечает тегом 'e2e' — общий тег для фильтра без лишней настройки.
  await createCreator(request, owner.token, name)
  await page.goto('/app/analytics/creators')

  await page.locator('button.fpill', { hasText: 'Теги' }).click()
  await page.locator('.fpop button.fopt', { hasText: 'e2e' }).click()
  const tagPill = page.locator('button.fpill.on', { hasText: 'e2e' })
  await expect(tagPill).toBeVisible()

  const header = page.getByRole('columnheader', { name: /Подписчики/ })
  await header.locator('button').click()
  await expect(header).toHaveAttribute('aria-sort', 'ascending')

  const row = page.locator('[data-slot=data-table] tbody tr', { hasText: name })
  await expect(row).toBeVisible()
  await row.click()
  await expect(sheetContent(page)).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(sheetContent(page)).toBeHidden()

  await expect(page).toHaveURL(/\/app\/analytics\/creators/)
  await expect(page).not.toHaveURL(/creator=/)
  await expect(tagPill).toBeVisible()
  await expect(header).toHaveAttribute('aria-sort', 'ascending')
})

test('ошибка детального запроса — ErrorState в панели, KPI из списка остаются', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  const name = uniqName('Ошибка')
  const id = await createCreator(request, owner.token, name)

  await page.route(`**/api-v2/creators/${id}`, (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ detail: 'boom' }) }),
  )

  await page.goto('/app/analytics/creators')
  const row = page.locator('[data-slot=data-table] tbody tr', { hasText: name })
  await row.click()

  const sheet = sheetContent(page)
  await expect(sheet).toContainText(name)
  // KPI пришли мгновенно из строки списка — секция не заменяется на «Загружаем показатели…».
  await expect(sheet.getByText('Загружаем показатели…')).toHaveCount(0)
  await expect(sheet.getByText('Просмотры', { exact: true })).toBeVisible()
  await expect(sheet.getByText('Подписчики', { exact: true })).toBeVisible()
  // Донат — честная ошибка с повтором, а не пустые нули и не тишина.
  await expect(sheet.getByText('Не получилось загрузить доли')).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Повторить' })).toBeVisible()
})

test('креатор без аккаунтов — «Площадок не подключено», а не донат из нулей', async ({ page, request }) => {
  const owner = await loginAsFreshOwner(page, request)
  const name = uniqName('Пусто')
  await createCreator(request, owner.token, name)
  await page.goto('/app/analytics/creators')

  const row = page.locator('[data-slot=data-table] tbody tr', { hasText: name })
  await row.click()

  const sheet = sheetContent(page)
  await expect(sheet).toContainText(name)
  await expect(sheet.getByText('Площадок не подключено')).toBeVisible()
})

// SMI-19: onRowClick/onClose дёргали useUrlParam('creator'), а тот безусловно стирал
// ?page= из URL (url-state.ts) — открытие и закрытие панели откатывало список на
// первую страницу. 26 своих креаторов гарантируют вторую страницу при size=25
// независимо от того, сколько строк уже накопилось в общем e2e-воркспейсе.
test('открытие и закрытие панели не сбрасывает страницу таблицы на первую', async ({ page, request }) => {
  test.setTimeout(60_000)
  const owner = await loginAsFreshOwner(page, request)
  const prefix = uniqName('Стр')
  await Promise.all(Array.from({ length: 26 }, (_, i) => createCreator(request, owner.token, `${prefix} ${i}`)))

  await page.goto('/app/analytics/creators?size=25&page=2')
  const pageIndicator = page.locator('span.mx-2.font-mono')
  await expect(pageIndicator).toHaveText(/^2 \/ \d+$/)

  const row = page.locator('[data-slot=data-table] tbody tr').first()
  await expect(row).toBeVisible()
  const rowName = (await row.locator('.font-medium').first().innerText()).trim()

  await row.click()
  await expect(sheetContent(page)).toBeVisible()
  await expect(sheetContent(page)).toContainText(rowName)
  await expect(page).toHaveURL(/[?&]page=2\b/)

  await page.keyboard.press('Escape')
  await expect(sheetContent(page)).toBeHidden()
  await expect(page).not.toHaveURL(/creator=/)
  await expect(page).toHaveURL(/[?&]page=2\b/)
  await expect(pageIndicator).toHaveText(/^2 \/ \d+$/)
})
