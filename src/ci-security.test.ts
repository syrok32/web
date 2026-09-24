import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const read = (path: string): string => readFileSync(path, 'utf8')
const tempDirectories: string[] = []

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) rmSync(directory, { force: true, recursive: true })
})

function jobEnvironment(workflow: string): string {
  const lines = workflow.split('\n')
  const start = lines.findIndex((line) => line === '    env:')
  if (start < 0) return ''
  const end = lines.findIndex((line, index) => index > start && /^ {4}\S/.test(line))
  return lines.slice(start, end < 0 ? undefined : end).join('\n')
}

function validateEnvironment(client: string, parser: string, baseUrl = 'http://127.0.0.1:5173') {
  const directory = mkdtempSync(join(tmpdir(), 'smip-preflight-test-'))
  tempDirectories.push(directory)
  const clientPath = join(directory, 'client.env')
  const parserPath = join(directory, 'parser.env')
  writeFileSync(clientPath, client)
  writeFileSync(parserPath, parser)
  return spawnSync(process.execPath, ['scripts/validate-full-stack-env.mjs', clientPath, parserPath, baseUrl], {
    cwd: process.cwd(),
    encoding: 'utf8',
  })
}

const ISOLATED_CLIENT_ENV = `
ENV=e2e
DATABASE_HOST=postgres-e2e
DATABASE_NAME=client_e2e_test
CLICKHOUSE_HOST=clickhouse-e2e
CLICKHOUSE_DB=client_e2e_test
RABBITMQ_HOST=rabbitmq-e2e
RABBITMQ_VHOST=/e2e-run
`

const ISOLATED_PARSER_ENV = `
ENV=e2e
DATABASE_HOST=postgres-e2e
DATABASE_NAME=parser_e2e_test
RABBITMQ_HOST=rabbitmq-e2e
RABBITMQ_VHOST=/e2e-run
EXTERNAL_API_MODE=fixture
`

describe('CI credential boundaries', () => {
  it('pins actions, limits permissions, and keeps secrets out of job-wide env', () => {
    for (const path of ['.github/workflows/ci.yml', '.github/workflows/full-stack-e2e.yml']) {
      const workflow = read(path)
      expect(workflow).toMatch(/permissions:\s*\n\s+contents: read/)
      expect(jobEnvironment(workflow)).not.toContain('secrets.')
      const actionRefs = [...workflow.matchAll(/uses:\s*[^@\s]+@([^\s]+)/g)].map((match) => match[1] ?? '')
      expect(actionRefs.length).toBeGreaterThan(0)
      expect(actionRefs.every((ref) => /^[a-f\d]{40}$/.test(ref))).toBe(true)
      expect(workflow).toMatch(/persist-credentials: false/)
      for (const command of workflow.match(/^\s*-?\s*run:\s*npm ci.*$/gm) ?? []) {
        expect(command).toContain('--ignore-scripts')
      }
    }
  })

  it('runs the dependency audit and uploads only a scrubbed full-stack summary', () => {
    expect(read('.github/workflows/ci.yml')).toContain('npm audit --audit-level=moderate')

    const workflow = read('.github/workflows/full-stack-e2e.yml')
    expect(workflow.indexOf('secrets.')).toBeGreaterThan(workflow.indexOf('Install pinned Chromium'))
    expect(workflow).not.toContain('playwright-report/')
    expect(workflow).not.toContain('test-results/')
    expect(workflow).toContain('full-stack-sanitized/summary.txt')
    expect(workflow).toContain('Cleanup full-stack credentials')

    const config = read('playwright.full-stack.config.ts')
    expect(config).toMatch(/trace:\s*'off'/)
    expect(config).toMatch(/screenshot:\s*'off'/)
    expect(config).toMatch(/video:\s*'off'/)
    expect(config).not.toContain("['html'")

    const runner = read('scripts/run-full-stack-e2e.sh')
    expect(runner).toContain('validate-full-stack-env.mjs')
    expect(runner).toContain('"${FULL_STACK_BASE_URL}"')
    expect(runner).toMatch(/rm -f -- "\$FULL_STACK_STORAGE_STATE"/)
  })
})

describe('full-stack isolation preflight', () => {
  it('allows fixture mode and canary mode capped at ten Moscow-day attempts per provider', () => {
    expect(validateEnvironment(ISOLATED_CLIENT_ENV, ISOLATED_PARSER_ENV).status).toBe(0)
    expect(validateEnvironment(ISOLATED_CLIENT_ENV, ISOLATED_PARSER_ENV, 'https://smip-e2e.example.test').status).toBe(0)
    expect(validateEnvironment(
      ISOLATED_CLIENT_ENV,
      ISOLATED_PARSER_ENV.replace('EXTERNAL_API_MODE=fixture', 'EXTERNAL_API_MODE=canary\nEXTERNAL_API_CANARY_DAILY_LIMIT=10'),
    ).status).toBe(0)
  })

  it.each([
    ['production environment', ISOLATED_CLIENT_ENV.replace('ENV=e2e', 'ENV=production'), ISOLATED_PARSER_ENV],
    ['default database', ISOLATED_CLIENT_ENV.replace('DATABASE_NAME=client_e2e_test', 'DATABASE_NAME=default'), ISOLATED_PARSER_ENV],
    ['production broker', ISOLATED_CLIENT_ENV, ISOLATED_PARSER_ENV.replace('RABBITMQ_HOST=rabbitmq-e2e', 'RABBITMQ_HOST=rabbitmq.prod.internal')],
    ['shared broker vhost', ISOLATED_CLIENT_ENV, ISOLATED_PARSER_ENV.replace('RABBITMQ_VHOST=/e2e-run', 'RABBITMQ_VHOST=/')],
    ['unrestricted provider mode', ISOLATED_CLIENT_ENV, ISOLATED_PARSER_ENV.replace('EXTERNAL_API_MODE=fixture', 'EXTERNAL_API_MODE=production')],
    ['missing provider mode', ISOLATED_CLIENT_ENV, ISOLATED_PARSER_ENV.replace('EXTERNAL_API_MODE=fixture', '')],
    ['canary quota above ten', ISOLATED_CLIENT_ENV, ISOLATED_PARSER_ENV.replace('EXTERNAL_API_MODE=fixture', 'EXTERNAL_API_MODE=canary\nEXTERNAL_API_CANARY_DAILY_LIMIT=11')],
    ['fixture with live credentials', ISOLATED_CLIENT_ENV, `${ISOLATED_PARSER_ENV}\nYOUTUBE_API_KEYS=live-key`],
  ])('rejects %s', (_name, client, parser) => {
    const result = validateEnvironment(client, parser)
    const output = `${result.stdout}${result.stderr}`
    expect(result.status).not.toBe(0)
    expect(output).toContain('Full-stack preflight rejected')
    expect(output).not.toContain('live-key')
  })

  it.each([
    ['production origin', 'https://app.production.example.com'],
    ['shared unmarked origin', 'https://app.example.com'],
    ['origin with credentials', 'https://owner:secret@smip-e2e.example.com'],
    ['origin with a path', 'https://smip-e2e.example.com/app'],
    ['non-HTTP origin', 'file:///tmp/smip-e2e'],
  ])('rejects %s before starting the coordinated stack', (_name, baseUrl) => {
    const result = validateEnvironment(ISOLATED_CLIENT_ENV, ISOLATED_PARSER_ENV, baseUrl)
    expect(result.status).not.toBe(0)
    expect(`${result.stdout}${result.stderr}`).toContain('Full-stack preflight rejected')
  })

  it('is syntactically valid JavaScript after implementation', () => {
    expect(() => execFileSync(process.execPath, ['--check', 'scripts/validate-full-stack-env.mjs'])).not.toThrow()
  })
})
