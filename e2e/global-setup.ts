// global-setup.ts — один владелец на весь прогон. Бэкенд ограничивает частоту регистраций и
// входов с одного IP (F2.6), поэтому тесты не регистрируются сами, а стартуют уже авторизованными.
import { chromium, request as pwRequest, type FullConfig } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

export const AUTH_DIR = path.join(process.cwd(), 'e2e', '.auth')
export const OWNER_STATE = path.join(AUTH_DIR, 'owner.json')
export const OWNER_META = path.join(AUTH_DIR, 'owner-meta.json')

export default async function globalSetup(config: FullConfig) {
  const baseURL = String(config.projects[0].use.baseURL ?? 'http://localhost:5173')
  const email = `owner+setup${Date.now()}@smip-demo.ru`
  const password = 'DemoPass123!'
  const api = await pwRequest.newContext({ baseURL })
  const res = await api.post('/api-v2/auth/register', { data: { workspace_name: 'E2E команда', email, password } })
  if (res.status() !== 201) throw new Error(`e2e setup: register ${res.status()} ${await res.text()}`)
  const { access_token: token } = await res.json()
  await api.dispose()

  const browser = await chromium.launch()
  const page = await browser.newPage({ baseURL })
  await page.goto('/login')
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(password)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(/\/app\/dashboard/, { timeout: 20_000 })
  fs.mkdirSync(AUTH_DIR, { recursive: true })
  await page.context().storageState({ path: OWNER_STATE })
  fs.writeFileSync(OWNER_META, JSON.stringify({ email, token }))
  await browser.close()
}
