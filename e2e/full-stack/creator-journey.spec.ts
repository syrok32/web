import { expect, test } from '@playwright/test'

test('coordinated stack creates a creator and observes a real parser job', async ({ page }) => {
  const profileUrl = process.env.FULL_STACK_CREATOR_PROFILE_URL as string
  const creatorName = `Full-stack ${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`

  await page.goto('/app/dashboard')
  await expect(page).toHaveURL(/\/app\/dashboard$/)

  await page.goto('/app/creators/add')
  await page.getByPlaceholder('Оставьте пустым — возьмём из профиля').fill(creatorName)
  await page.locator('textarea').first().fill(profileUrl)

  const creatorRequest = page.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === '/api-v2/creators')
  const accountRequest = page.waitForRequest((request) => request.method() === 'POST' && /\/api-v2\/creators\/[^/]+\/accounts$/.test(new URL(request.url()).pathname))
  const jobResponse = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api-v2/parsing-jobs')
  await page.getByRole('button', { name: /Добавить и запустить парсинг/ }).click()

  expect((await creatorRequest).postDataJSON()).toMatchObject({ display_name: creatorName })
  expect((await accountRequest).postDataJSON()).toMatchObject({ url: profileUrl })
  const acceptedJob = await jobResponse
  expect(acceptedJob.status()).toBe(202)
  expect(acceptedJob.request().postDataJSON()).toMatchObject({ target_urls: [] })

  await expect(page.getByRole('region', { name: /Задача парсинга/ })).toContainText(/В очереди|Идёт парсинг|Завершён|Частично завершён/)
  await expect(page.getByRole('region', { name: /Задача парсинга/ })).toContainText(/Завершён|Частично завершён/, {
    timeout: Number(process.env.FULL_STACK_TIMEOUT_MS ?? 300_000),
  })

  const profileLink = page.getByRole('button', { name: /Перейти к креатору/ })
  await expect(profileLink).toBeVisible()
  const contentResponse = page.waitForResponse((response) => response.request().method() === 'GET' && /\/api-v2\/creators\/[^/]+\/content/.test(response.url()))
  await profileLink.click()
  expect((await contentResponse).status()).toBeLessThan(500)
  await expect(page.getByText(creatorName, { exact: true }).first()).toBeVisible()
})
