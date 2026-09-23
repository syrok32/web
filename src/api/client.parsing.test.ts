import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSession } from '@/lib/session'
import { createCreatorFromDraft, getParsingJob, getParsingJobs, startParsing, updateCreatorApi } from './client'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
})

const jobDto = {
  job_id: 'job-1',
  user_blogger_id: 'account-1',
  status: 'partial',
  requested_by_user_id: 'user-1',
  parameters: { target_urls: ['https://youtube.com/shorts/one'] },
  saved_items_count: 3,
  tokens_spent: 3,
  discovered_items_count: 4,
  new_items_count: 2,
  updated_items_count: 1,
  skipped_items_count: 0,
  failed_items_count: 1,
  finish_reason: 'provider_partial',
  truncated: true,
  issues: [{ code: 'rate_limited', target_url: 'https://youtube.com/shorts/one', message: null }],
}

describe('creator parsing API workflow', () => {
  beforeEach(() => clearSession())

  it('awaits the real start response and sends validated targets with an idempotency key', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => json({ job_id: 'job-1', status: 'queued' }, 202))
    vi.stubGlobal('fetch', fetchMock)

    const job = await startParsing('account-1', {
      platform: 'YT',
      targetUrls: ['https://youtube.com/watch?v=one'],
    })

    expect(job).toMatchObject({ id: 'job-1', accountId: 'account-1', status: 'queued', charged: null })
    const [, init] = fetchMock.mock.calls[0]
    expect(JSON.parse(String(init?.body))).toEqual({
      user_blogger_id: 'account-1',
      target_urls: ['https://youtube.com/watch?v=one'],
    })
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBeTruthy()
  })

  it('rejects platform-mismatched targets before making a request', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(startParsing('account-1', {
      platform: 'IG',
      targetUrls: ['https://youtube.com/watch?v=one'],
    })).rejects.toThrow('не соответствует площадке')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('single-flights concurrent starts for the same account and target set', async () => {
    let resolveFetch!: (response: Response) => void
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => { resolveFetch = resolve }))
    vi.stubGlobal('fetch', fetchMock)

    const first = startParsing('account-single-flight', { platform: 'YT', targetUrls: [] })
    const second = startParsing('account-single-flight', { platform: 'YT', targetUrls: [] })
    expect(first).toBe(second)
    resolveFetch(json({ job_id: 'job-single-flight', status: 'queued' }, 202))

    await expect(Promise.all([first, second])).resolves.toHaveLength(2)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('loads authoritative job state by id', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ...jobDto, status: 'finishing' })))
    await expect(getParsingJob('job-1')).resolves.toMatchObject({
      id: 'job-1', status: 'running', discovered: 4, new: 2, updated: 1, charged: 3,
      targetUrls: ['https://youtube.com/shorts/one'],
      issues: [expect.objectContaining({ scope: 'target', retryable: true })],
    })
  })

  it('loads account job history from the real list envelope', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => json({ total: 1, items: [jobDto] }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(getParsingJobs('account-1')).resolves.toEqual([
      expect.objectContaining({ id: 'job-1', status: 'partial', charged: 3 }),
    ])
    expect(String(fetchMock.mock.calls[0][0])).toContain('user_blogger_id=account-1')
  })

  it('refetches the creator after editing instead of inventing local state', async () => {
    const creatorId = '11111111-1111-4111-8111-111111111111'
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith(`/creators/${creatorId}`)) {
        const call = fetchMock.mock.calls.length
        if (call === 1) return json({ id: creatorId })
        return json({
          id: creatorId, display_name: 'Authoritative name', curator_id: null, curator_name: null,
          tags: ['server'], platforms: [], accounts_count: 0, accounts: [], is_active: true,
          created_at: '2026-09-24T00:00:00Z',
        })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const creator = await updateCreatorApi(creatorId, { display_name: 'Requested name' })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(creator.name).toBe('Authoritative name')
    expect(creator.tags).toEqual(['server'])
  })

  it('distinguishes a committed edit from a failed authoritative refetch', async () => {
    const creatorId = '55555555-5555-4555-8555-555555555555'
    let calls = 0
    vi.stubGlobal('fetch', vi.fn(async () => {
      calls += 1
      return calls === 1 ? json({ id: creatorId }) : json({ detail: 'temporarily unavailable' }, 503)
    }))

    await expect(updateCreatorApi(creatorId, { display_name: 'Saved' })).rejects.toMatchObject({
      name: 'MutationCommittedError',
      message: expect.stringContaining('сохранены'),
    })
  })

  it('creates, attaches, refetches and starts using only server-issued ids', async () => {
    const creatorId = '22222222-2222-4222-8222-222222222222'
    const accountId = '33333333-3333-4333-8333-333333333333'
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/creators') && init?.method === 'POST') return json({
        id: creatorId, display_name: 'Creator', curator_id: null, curator_name: null,
        tags: [], platforms: [], accounts_count: 0, is_active: true, created_at: '2026-09-24T00:00:00Z',
      }, 201)
      if (url.endsWith(`/creators/${creatorId}/accounts`)) return json({ id: accountId }, 201)
      if (url.endsWith(`/creators/${creatorId}`)) return json({
        id: creatorId, display_name: 'Creator', curator_id: null, curator_name: null,
        tags: [], platforms: ['YT'], accounts_count: 1, is_active: true, created_at: '2026-09-24T00:00:00Z',
        accounts: [{
          id: accountId, creator_id: creatorId, blogger_id: 'blogger-1', platform: 'YT',
          username: '@creator', full_name: 'Creator', status: 'active', is_active: true,
          parsing_status: 'pending', last_parsing_date: null, stats: {},
        }],
      })
      if (url.endsWith('/parsing-jobs')) return json({
        job_id: 'server-job', status: 'queued',
      }, 202)
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await createCreatorFromDraft({
      name: 'Creator', surname: '', url: 'https://youtube.com/@creator',
    })

    expect(result.creator.id).toBe(creatorId)
    expect(result.creator.accounts.map((account) => account.id)).toEqual([accountId])
    expect(result.jobs.map((job) => job.id)).toEqual(['server-job'])
    expect(result.attached).toBe(1)
    expect(result.errors).toEqual([])
  })

  it('reports a partial create honestly when an account is rejected for quota', async () => {
    const creatorId = '44444444-4444-4444-8444-444444444444'
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/creators') && init?.method === 'POST') return json({
        id: creatorId, display_name: 'Creator', curator_id: null, curator_name: null,
        tags: [], platforms: [], accounts_count: 0, is_active: true, created_at: '2026-09-24T00:00:00Z',
      }, 201)
      if (url.endsWith(`/creators/${creatorId}/accounts`)) return json({ detail: 'quota' }, 402)
      if (url.endsWith(`/creators/${creatorId}`)) return json({
        id: creatorId, display_name: 'Creator', curator_id: null, curator_name: null,
        tags: [], platforms: [], accounts_count: 0, accounts: [], is_active: true,
        created_at: '2026-09-24T00:00:00Z',
      })
      throw new Error(`Unexpected request: ${url}`)
    }))

    const result = await createCreatorFromDraft({
      name: 'Creator', surname: '', url: 'https://youtube.com/@creator',
    })

    expect(result.attached).toBe(0)
    expect(result.jobs).toEqual([])
    expect(result.errors[0]).toContain('кредит')
  })

  it('never exposes a raw generic account failure in partial-create feedback', async () => {
    const creatorId = '66666666-6666-4666-8666-666666666666'
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/creators') && init?.method === 'POST') return json({
        id: creatorId, display_name: 'Creator', curator_id: null, curator_name: null,
        tags: [], platforms: [], accounts_count: 0, is_active: true, created_at: '2026-09-24T00:00:00Z',
      }, 201)
      if (url.endsWith(`/creators/${creatorId}/accounts`)) throw new Error('provider-token=sentinel-secret /srv/private.py')
      if (url.endsWith(`/creators/${creatorId}`)) return json({
        id: creatorId, display_name: 'Creator', curator_id: null, curator_name: null,
        tags: [], platforms: [], accounts_count: 0, accounts: [], is_active: true,
        created_at: '2026-09-24T00:00:00Z',
      })
      throw new Error(`Unexpected request: ${url}`)
    }))

    const result = await createCreatorFromDraft({
      name: 'Creator', surname: '', url: 'https://youtube.com/@creator',
    })

    expect(result.errors).toEqual(['Не удалось выполнить операцию'])
    expect(result.errors.join(' ')).not.toContain('sentinel-secret')
    expect(result.errors.join(' ')).not.toContain('/srv/private.py')
  })
})
