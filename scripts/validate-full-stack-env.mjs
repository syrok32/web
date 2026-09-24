import { readFileSync } from 'node:fs'

const ISOLATED_ENVIRONMENTS = new Set(['ci', 'dev', 'e2e', 'fixture', 'local', 'staging', 'test', 'tests'])
const ISOLATION_MARKER = /(^|[-_./])(canary|ci|e2e|fixture|test|tests)([-_.]|$)/i
const FORBIDDEN_RESOURCE_MARKER = /(^|[-_.])(default|prod|production)([-_.]|$)/i
const FIXTURE_SECRET_KEYS = [
  'INSTAGRAM_API_KEY',
  'PROXIES',
  'THREADS_API_KEY',
  'THREADS_PASSWORD',
  'THREADS_USERNAME',
  'TIKTOK_API_KEY',
  'VK_API_KEY',
  'YOUTUBE_API_KEYS',
]

function validateBaseUrl(raw) {
  let url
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
}

function parseEnvFile(path) {
  const values = new Map()
  for (const sourceLine of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = sourceLine.trim()
    if (!line || line.startsWith('#')) continue
    const match = /^(?:export\s+)?([A-Z][A-Z\d_]*)=(.*)$/.exec(line)
    if (!match) continue
    const raw = match[2].trim()
    const quoted = raw.length >= 2 && ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))
    values.set(match[1], quoted ? raw.slice(1, -1) : raw)
  }
  return values
}

function requireValue(values, key, fileLabel) {
  const value = values.get(key)?.trim()
  if (!value) throw new Error(`${fileLabel} must define ${key}`)
  return value
}

function rejectProductionValue(key, value, fileLabel) {
  if (FORBIDDEN_RESOURCE_MARKER.test(value)) {
    throw new Error(`${fileLabel} ${key} points at a forbidden shared/production resource`)
  }
}

function validateEnvironmentName(values, fileLabel) {
  const environment = requireValue(values, 'ENV', fileLabel).toLowerCase()
  if (!ISOLATED_ENVIRONMENTS.has(environment)) {
    throw new Error(`${fileLabel} ENV must identify an isolated non-production environment`)
  }
}

function validateDataResources(values, fileLabel, { clickhouse = false } = {}) {
  const databaseHost = requireValue(values, 'DATABASE_HOST', fileLabel)
  const databaseName = requireValue(values, 'DATABASE_NAME', fileLabel)
  const rabbitHost = requireValue(values, 'RABBITMQ_HOST', fileLabel)
  const rabbitVhost = requireValue(values, 'RABBITMQ_VHOST', fileLabel)

  for (const [key, value] of [
    ['DATABASE_HOST', databaseHost],
    ['DATABASE_NAME', databaseName],
    ['RABBITMQ_HOST', rabbitHost],
    ['RABBITMQ_VHOST', rabbitVhost],
  ]) rejectProductionValue(key, value, fileLabel)

  if (!ISOLATION_MARKER.test(databaseName)) throw new Error(`${fileLabel} DATABASE_NAME must be isolation-marked`)
  if (rabbitVhost === '/' || !ISOLATION_MARKER.test(rabbitVhost)) {
    throw new Error(`${fileLabel} RABBITMQ_VHOST must be a dedicated isolation-marked vhost`)
  }

  if (clickhouse) {
    const clickhouseHost = requireValue(values, 'CLICKHOUSE_HOST', fileLabel)
    const clickhouseDatabase = requireValue(values, 'CLICKHOUSE_DB', fileLabel)
    rejectProductionValue('CLICKHOUSE_HOST', clickhouseHost, fileLabel)
    rejectProductionValue('CLICKHOUSE_DB', clickhouseDatabase, fileLabel)
    if (!ISOLATION_MARKER.test(clickhouseDatabase)) throw new Error(`${fileLabel} CLICKHOUSE_DB must be isolation-marked`)
  }
}

function validateProviderMode(parser) {
  const mode = requireValue(parser, 'EXTERNAL_API_MODE', 'parser env').toLowerCase()
  if (mode === 'fixture') {
    const configuredSecret = FIXTURE_SECRET_KEYS.find((key) => parser.get(key)?.trim())
    if (configuredSecret) throw new Error(`parser fixture mode must not define ${configuredSecret}`)
    return
  }
  if (mode !== 'canary') {
    throw new Error('parser EXTERNAL_API_MODE must be fixture or canary')
  }
  const limit = Number(requireValue(parser, 'EXTERNAL_API_CANARY_DAILY_LIMIT', 'parser env'))
  if (!Number.isInteger(limit) || limit < 1 || limit > 10) {
    throw new Error('parser canary quota must be an integer from 1 to 10 per provider per Moscow day')
  }
}

function validate(clientPath, parserPath, baseUrl) {
  validateBaseUrl(baseUrl)
  const client = parseEnvFile(clientPath)
  const parser = parseEnvFile(parserPath)
  validateEnvironmentName(client, 'client env')
  validateEnvironmentName(parser, 'parser env')
  validateDataResources(client, 'client env', { clickhouse: true })
  validateDataResources(parser, 'parser env')
  validateProviderMode(parser)

  if (client.get('DATABASE_NAME') === parser.get('DATABASE_NAME')) {
    throw new Error('client and parser must use distinct isolated databases')
  }
  if (client.get('RABBITMQ_HOST') !== parser.get('RABBITMQ_HOST') || client.get('RABBITMQ_VHOST') !== parser.get('RABBITMQ_VHOST')) {
    throw new Error('client and parser must use the same dedicated broker endpoint and vhost')
  }
}

const [clientPath, parserPath, baseUrl] = process.argv.slice(2)
try {
  if (!clientPath || !parserPath || !baseUrl) throw new Error('client/parser env paths and FULL_STACK_BASE_URL are required')
  validate(clientPath, parserPath, baseUrl)
  process.stdout.write('Full-stack isolation preflight passed\n')
} catch (error) {
  const message = error instanceof Error ? error.message : 'unknown validation error'
  process.stderr.write(`Full-stack preflight rejected: ${message}\n`)
  process.exitCode = 1
}
