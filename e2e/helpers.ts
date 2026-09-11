// helpers.ts — e2e работают против ЖИВОГО стека (client /api-v2 через прокси Vite, ADR-002):
// демо-логина больше нет, каждый тест регистрирует своего владельца.
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

export const PASSWORD = 'DemoPass123!'
let seq = 0
/** Уникальный email: бэкенд отвергает служебные домены (*.local, *.test). */
export const uniqueEmail = (prefix = 'e2e') => `${prefix}+${Date.now()}${seq++}@smip-demo.ru`

export interface Owner {
  email: string
  token: string
}

/** Общий владелец прогона (e2e/global-setup.ts): регистрироваться в каждом тесте нельзя — rate limit F2.6. */
export function sharedOwner(): Owner {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'e2e', '.auth', 'owner-meta.json'), 'utf8')) as Owner
}

/** Совместимость со старыми вызовами: возвращает общего владельца, новых регистраций не делает. */
export async function registerOwner(_request: APIRequestContext): Promise<Owner> {
  return sharedOwner()
}

export async function loginUi(page: Page, email: string, password = PASSWORD, path = '/login') {
  await page.goto(path)
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(password)
  await page.locator('button[type="submit"]').click()
}

/** Тест стартует уже авторизованным (storageState из global-setup) — открываем кабинет. */
export async function loginAsFreshOwner(page: Page, _request: APIRequestContext): Promise<Owner> {
  await page.goto('/app/dashboard')
  await expect(page).toHaveURL(/\/app\/dashboard/)
  return sharedOwner()
}

/** Креатор без email (POST /creators) — без запуска парсинга, чтобы не тратить кредиты. */
export async function createCreator(request: APIRequestContext, token: string, name: string): Promise<string> {
  const res = await request.post('/api-v2/creators', {
    headers: { Authorization: `Bearer ${token}` },
    data: { display_name: name, tags: ['e2e'] },
  })
  expect(res.status(), await res.text()).toBe(201)
  return (await res.json()).id
}

/** Инвайт креатора в портал + принятие через API: у креатора появляются email и пароль. */
export async function makePortalCreator(request: APIRequestContext, token: string): Promise<{ email: string; id: string }> {
  const id = await createCreator(request, token, 'Портал E2E')
  const email = uniqueEmail('creator')
  const inv = await request.post(`/api-v2/creators/${id}/invite`, {
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': crypto.randomUUID() },
    data: { email, expires_in_days: 7 },
  })
  expect(inv.status(), await inv.text()).toBe(201)
  const body = await inv.json()
  const t = body.token ?? new URL(body.url).searchParams.get('t')
  const acc = await request.post('/api-v2/team/invites/accept', { data: { token: t, name: 'Портал E2E', email, password: PASSWORD } })
  expect(acc.status(), await acc.text()).toBe(201)
  return { email, id }
}

/** Пункт меню нового сайдбара (shadcn Sidebar) по подписи. */
export const sidebarLink = (page: Page, label: string) =>
  page.locator('[data-sidebar="menu-button"]', { hasText: label }).first()
