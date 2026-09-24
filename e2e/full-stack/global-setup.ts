import { request } from '@playwright/test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const REQUIRED_ENV = [
  'FULL_STACK_BASE_URL',
  'FULL_STACK_OWNER_EMAIL',
  'FULL_STACK_OWNER_PASSWORD',
  'FULL_STACK_CREATOR_PROFILE_URL',
] as const

const ISOLATION_MARKER = /(^|[-_.])(canary|ci|e2e|fixture|test|tests)([-_.]|$)/i
const FORBIDDEN_RESOURCE_MARKER = /(^|[-_.])(default|prod|production)([-_.]|$)/i

function isolatedBaseUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('FULL_STACK_BASE_URL must be an absolute HTTP(S) URL')
  }
  const authority = raw.match(/^[a-z][a-z\d+.-]*:\/\/([^/?#]*)/i)?.[1] ?? ''
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('FULL_STACK_BASE_URL must use HTTP(S)')
  if (authority.includes('@') || url.username || url.password) throw new Error('FULL_STACK_BASE_URL must not contain credentials')
  if (url.pathname !== '/' || url.search || url.hash) throw new Error('FULL_STACK_BASE_URL must be an origin without path, query, or fragment')

  const hostname = url.hostname.toLowerCase()
  const loopback = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
  if (FORBIDDEN_RESOURCE_MARKER.test(hostname) || (!loopback && !ISOLATION_MARKER.test(hostname))) {
    throw new Error('FULL_STACK_BASE_URL must use loopback or an isolation-marked host')
  }
  return url
}

export default async function prepareFullStackEnvironment(): Promise<void> {
  if (process.env.FULL_STACK_ENABLED !== '1') {
    throw new Error('Full-stack E2E is opt-in. Set FULL_STACK_ENABLED=1 for an isolated coordinated stack.')
  }
  const missing = REQUIRED_ENV.filter((name) => !process.env[name]?.trim())
  if (missing.length > 0) throw new Error(`Missing full-stack E2E environment: ${missing.join(', ')}`)

  const baseUrl = isolatedBaseUrl(process.env.FULL_STACK_BASE_URL as string)
  const profileUrl = new URL(process.env.FULL_STACK_CREATOR_PROFILE_URL as string)
  if (!['http:', 'https:'].includes(profileUrl.protocol) || profileUrl.username || profileUrl.password) {
    throw new Error('FULL_STACK_CREATOR_PROFILE_URL must be an http(s) URL without embedded credentials')
  }

  // Authenticate outside the browser trace so failure artifacts do not retain
  // the submitted password. The browser bootstraps its memory token from the
  // resulting HttpOnly refresh cookie.
  const context = await request.newContext({ baseURL: baseUrl.toString() })
  try {
    const response = await context.post('/api-v2/auth/login', {
      data: {
        email: process.env.FULL_STACK_OWNER_EMAIL,
        password: process.env.FULL_STACK_OWNER_PASSWORD,
      },
    })
    if (!response.ok()) {
      throw new Error(`Full-stack owner login failed with HTTP ${response.status()}`)
    }
    const storageState = process.env.FULL_STACK_STORAGE_STATE ?? join(tmpdir(), 'smip-full-stack-owner.json')
    await context.storageState({ path: storageState })
  } finally {
    await context.dispose()
  }
}
