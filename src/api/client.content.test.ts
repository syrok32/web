import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSession } from '@/lib/session'
import { getAllVideos, getCreatorContentPage, getVideos } from './client'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
})

describe('creator content API', () => {
  beforeEach(() => clearSession())

  it('loads a real server page and preserves canonical identity and provenance', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => json({
      total: 734,
      items: [{
        user_blogger_id: 'account-1',
        platform: 'YT',
        external_content_id: '  yt-video-42  ',
        content_kind: 'short',
        content_date: '2026-09-20',
        article: null,
        description: 'Launch clip',
        views: null,
        likes: 12,
        comments: 3,
        shares: 1,
        link: 'https://youtube.com/shorts/42',
        parsed_at: '2026-09-24T12:00:00Z',
        is_remix: false,
        discovery_source: 'profile',
        collection_source: 'url_fallback',
      }],
    }))
    vi.stubGlobal('fetch', fetchMock)

    const page = await getCreatorContentPage('creator/one', { limit: 12, offset: 12 })

    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/creators\/creator%2Fone\/content\?limit=12&offset=12$/)
    expect(page).toEqual({
      total: 734,
      limit: 12,
      offset: 12,
      hasMore: true,
      items: [expect.objectContaining({
        userBloggerId: 'account-1',
        platform: 'YT',
        externalContentId: '  yt-video-42  ',
        contentKind: 'short',
        views: null,
        discoverySource: 'profile',
        collectionSource: 'url_fallback',
      })],
    })
  })

  it('keeps absent newer fields unknown for backward-compatible responses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({
      total: 1,
      items: [{
        user_blogger_id: 'legacy-account',
        platform: 'VK',
        content_date: '2026-01-01',
        article: null,
        description: '',
        views: 10,
        likes: 1,
        comments: 0,
        shares: 0,
        link: 'https://vk.com/video1_2',
        parsed_at: null,
      }],
    })))

    const page = await getCreatorContentPage('creator-1', { limit: 20, offset: 0 })

    expect(page.items[0]).toMatchObject({
      externalContentId: null,
      contentKind: null,
      discoverySource: null,
      collectionSource: null,
    })
    expect(page.hasMore).toBe(false)
  })

  it('rejects invalid pagination before making a request', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(getCreatorContentPage('creator-1', { limit: 501, offset: -1 })).rejects.toThrow('Параметры страницы')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('keeps an unsupported server platform visible but unavailable for refresh', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({
      total: 1,
      items: [{
        user_blogger_id: 'account-pi', platform: 'PI', external_content_id: 'pin-1',
        content_date: '2026-01-01', article: null, description: 'Pin', views: 2,
        likes: 0, comments: 0, shares: 0, link: 'https://pinterest.com/pin/1', parsed_at: null,
      }],
    })))

    const result = await getCreatorContentPage('creator-1')

    expect(result.items[0]).toMatchObject({ platform: null, rawPlatform: 'PI' })
  })

  it('refetches the last existing page when total shrinks below the requested offset', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('limit=12&offset=12')) return json({ total: 5, items: [] })
      if (url.endsWith('limit=12&offset=0')) return json({ total: 5, items: [{
        user_blogger_id: 'account-1', platform: 'YT', external_content_id: 'video-1',
        content_date: '2026-01-01', article: null, description: 'Video', views: 1,
        likes: 0, comments: 0, shares: 0, link: 'https://youtube.com/watch?v=1', parsed_at: null,
      }] })
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await getCreatorContentPage('creator-1', { limit: 12, offset: 12 })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.offset).toBe(0)
    expect(result.items[0].externalContentId).toBe('video-1')
  })
})

describe('shared analytics content mappings', () => {
  it('preserves unavailable views and ER instead of fabricating zeroes', async () => {
    const content = {
      user_blogger_id: 'account-1', platform: 'YT', external_content_id: 'video-1',
      content_date: '2026-09-24', article: null, description: 'Unavailable metrics', views: null,
      likes: 4, comments: 2, shares: 1, link: 'https://youtube.com/watch?v=1', parsed_at: null,
    }
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/analytics/content')) return json({ total: 1, items: [content] })
      if (url.includes('/bloggers')) return json({ total: 0, items: [] })
      throw new Error(`Unexpected request: ${url}`)
    }))

    const [videos, allVideos] = await Promise.all([getVideos(), getAllVideos()])

    expect(videos[0]).toMatchObject({ views: null, er: '—' })
    expect(allVideos[0]).toMatchObject({ views: null, er: '—' })
  })
})
