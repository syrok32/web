import { describe, expect, it } from 'vitest'
import {
  isTerminalParsingJob,
  PLATFORM_HOSTS,
  parsingErrorMessage,
  parsingJobProgress,
  platformForUrl,
  profilePlatformForUrl,
  validateTargetUrls,
} from './parsing-workflow'
import platformHostFixture from '@/test-fixtures/platform-target-hosts.json'

describe('parsing target URL validation', () => {
  it('matches the cross-service exact hostname fixture', () => {
    expect(PLATFORM_HOSTS).toEqual(platformHostFixture)
    for (const [platform, hosts] of Object.entries(platformHostFixture)) {
      for (const host of hosts) expect(platformForUrl(`https://${host}/fixture`)).toBe(platform)
    }
    expect(platformForUrl('https://creator.threads.com/post/1')).toBeNull()
    expect(platformForUrl('https://threads.com.evil.test/post/1')).toBeNull()
    expect(platformForUrl('https://user:pass@threads.com/post/1')).toBeNull()
    expect(platformForUrl('https://@threads.com/post/1')).toBeNull()
    expect(platformForUrl('https://:@threads.com/post/1')).toBeNull()
    expect(platformForUrl('https://threads.com:8443/post/1')).toBeNull()
    expect(platformForUrl('https://threads.com:443/post/1')).toBeNull()
    expect(platformForUrl('https://threads.com:/post/1')).toBeNull()
    expect(platformForUrl('https://threads.com./post/1')).toBeNull()
  })

  it('accepts supported hostnames and normalizes duplicate URLs', () => {
    expect(validateTargetUrls('YT', [
      ' https://www.youtube.com/watch?v=abc ',
      'https://youtu.be/abc',
      'https://www.youtube.com/watch?v=abc',
    ])).toEqual([
      'https://www.youtube.com/watch?v=abc',
      'https://youtu.be/abc',
    ])
  })

  it('rejects lookalike hostnames instead of substring matching', () => {
    expect(() => validateTargetUrls('TT', ['https://tiktok.com.evil.test/video/1']))
      .toThrow('не поддерживается')
    expect(platformForUrl('not a url')).toBeNull()
    expect(platformForUrl('ftp://youtube.com/video')).toBeNull()
    expect(platformForUrl('https://studio.youtube.com/video')).toBeNull()
  })

  it('rejects a URL for a different account platform', () => {
    expect(() => validateTargetUrls('IG', ['https://youtube.com/watch?v=1']))
      .toThrow('не соответствует площадке')
  })

  it('rejects non-http URLs and more than twenty targets', () => {
    expect(() => validateTargetUrls('VK', ['javascript:alert(1)'])).toThrow('http')
    expect(() => validateTargetUrls('YT', ['https://user:secret@youtube.com/watch?v=1'])).toThrow('учётные данные')
    expect(() => validateTargetUrls('YT', ['https://youtube.com:8443/watch?v=1'])).toThrow('порт')
    expect(() => validateTargetUrls('VK', Array.from({ length: 21 }, (_, i) => `https://vk.com/video-${i}`)))
      .toThrow('20')
    for (const unsafe of [
      'https://@threads.com/post/1',
      'https://:@threads.com/post/1',
      'https://threads.com:/post/1',
      'https://threads.com:443/post/1',
    ]) {
      expect(() => validateTargetUrls('TH', [unsafe])).toThrow()
    }
  })

  it('validates profile paths separately from permissive target URLs', () => {
    expect(profilePlatformForUrl('https://www.tiktok.com/@creator')).toBe('TT')
    expect(profilePlatformForUrl('https://youtube.com/channel/UC123')).toBe('YT')
    expect(profilePlatformForUrl('https://vk.ru/clips/@creator')).toBe('VK')
    expect(profilePlatformForUrl('https://likee.video/@creator')).toBe('LK')
    expect(profilePlatformForUrl('https://zen.yandex.ru/media/creator/post')).toBe('DZ')

    expect(profilePlatformForUrl('https://youtube.com/watch?v=video')).toBeNull()
    expect(profilePlatformForUrl('https://youtu.be/video')).toBeNull()
    expect(profilePlatformForUrl('https://vm.tiktok.com/ZM123')).toBeNull()
    expect(profilePlatformForUrl('https://vm.tiktok.com/@creator')).toBeNull()
    expect(profilePlatformForUrl('https://vt.tiktok.com/@creator')).toBeNull()
    expect(profilePlatformForUrl('https://instagram.com/reel/video')).toBeNull()
    expect(profilePlatformForUrl('https://instagram.com/tv/video')).toBeNull()
    expect(profilePlatformForUrl('https://instagram.com/creator/reel/video')).toBeNull()
    expect(profilePlatformForUrl('https://tiktok.com/video/123')).toBeNull()
    expect(profilePlatformForUrl('https://tiktok.com/@creator/video/123')).toBeNull()
    expect(profilePlatformForUrl('https://threads.com/post/1')).toBeNull()
    expect(profilePlatformForUrl('https://threads.com/@creator/post/1')).toBeNull()
    expect(profilePlatformForUrl('https://youtube.com/creator')).toBeNull()
    expect(profilePlatformForUrl('https://youtube.com/@creator/videos')).toBeNull()
    expect(profilePlatformForUrl('https://youtube.com/channel/UC123/videos')).toBeNull()
    expect(profilePlatformForUrl('https://m.vk.ru/creator')).toBeNull()
    expect(profilePlatformForUrl('https://l.likee.video/v/share-code')).toBeNull()
    expect(profilePlatformForUrl('https://l.likee.video/@creator')).toBeNull()
    expect(profilePlatformForUrl('https://likee.video/123456789')).toBeNull()
    expect(profilePlatformForUrl('https://likee.video/@creator/video/123')).toBeNull()
    expect(profilePlatformForUrl('https://dzen.ru/video/watch/1')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/clips')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/video-123_456')).toBeNull()
    expect(profilePlatformForUrl('https://vk.ru/wall-123_456')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/video123_456')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/clip-123_456')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/photo123_456')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/article-123_456_deadbeef')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/video/-123_456')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/video/video123_456')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/clips/wall-123_456')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/share.php')).toBeNull()
    expect(profilePlatformForUrl('https://zen.yandex.ru/media/media/post')).toBeNull()
    expect(profilePlatformForUrl('https://instagram.com/%70')).toBeNull()
    expect(profilePlatformForUrl('https://instagram.com/%70/post-id')).toBeNull()
    expect(profilePlatformForUrl('https://vk.com/%77all-123_456')).toBeNull()
    expect(profilePlatformForUrl('https://instagram.com/%')).toBeNull()
    expect(profilePlatformForUrl('https://instagram.com/%ff')).toBeNull()
    expect(profilePlatformForUrl('https://instagram.com/creator%00')).toBeNull()
    expect(profilePlatformForUrl('https://user:secret@tiktok.com/@creator')).toBeNull()
    expect(profilePlatformForUrl('https://@tiktok.com/@creator')).toBeNull()
    expect(profilePlatformForUrl('https://:@tiktok.com/@creator')).toBeNull()
    expect(profilePlatformForUrl('https://tiktok.com:8443/@creator')).toBeNull()
    expect(profilePlatformForUrl('https://tiktok.com:443/@creator')).toBeNull()
    expect(profilePlatformForUrl('https://tiktok.com:/@creator')).toBeNull()
    expect(profilePlatformForUrl('https://tiktok.com./@creator')).toBeNull()
  })

  it.each([
    ['TT', 'https://tiktok.com/@creator%2Fvideo%2F123'],
    ['YT', 'https://youtube.com/@creator%5Cvideos'],
    ['IG', 'https://instagram.com/creator%2Freel%2Fpost'],
    ['VK', 'https://vk.com/creator%5Cwall-123_456'],
    ['TH', 'https://threads.net/@creator%2Fpost%2F123'],
    ['LK', 'https://likee.video/@creator%5Cvideo%5C123'],
    ['DZ', 'https://dzen.ru/creator\\video\\123'],
  ] as const)('rejects disguised content separators for %s profiles', (_platform, url) => {
    expect(profilePlatformForUrl(url)).toBeNull()
  })

  it.each([
    ['TT', 'https://tiktok.com/video/../@creator'],
    ['TT', 'https://tiktok.com/video/%2e%2e/@creator'],
    ['YT', 'https://youtube.com/watch/../@creator'],
    ['YT', 'https://youtube.com/watch/%2e%2e/@creator'],
    ['IG', 'https://instagram.com/reel/../creator'],
    ['IG', 'https://instagram.com/reel/%2e%2e/creator'],
    ['VK', 'https://vk.com/wall-123_456/../creator'],
    ['VK', 'https://vk.com/wall-123_456/%2e%2e/creator'],
    ['TH', 'https://threads.com/post/../@creator'],
    ['TH', 'https://threads.com/post/%2e%2e/@creator'],
    ['LK', 'https://likee.video/video/../@creator'],
    ['LK', 'https://likee.video/video/%2e%2e/@creator'],
    ['DZ', 'https://dzen.ru/video/../creator'],
    ['DZ', 'https://dzen.ru/video/%2e%2e/creator'],
  ] as const)('rejects %s content-to-profile dot-segment traversal', (_platform, url) => {
    expect(profilePlatformForUrl(url)).toBeNull()
  })

  it('allows dots inside a legitimate profile identifier', () => {
    expect(profilePlatformForUrl('https://instagram.com/creator%2ename')).toBe('IG')
    expect(profilePlatformForUrl('https://tiktok.com/@creator.name')).toBe('TT')
  })
})

describe('parsing job presentation', () => {
  it('uses measured counters for progress without claiming completion early', () => {
    expect(parsingJobProgress({ status: 'running', discovered: 10, new: 3, updated: 2, skipped: 1, failed: 1, charged: 5 })).toBe(60)
    expect(parsingJobProgress({ status: 'completed', discovered: null, new: null, updated: null, skipped: null, failed: null, charged: null })).toBe(100)
    expect(parsingJobProgress({ status: 'queued', discovered: 0, new: 0, updated: 0, skipped: 0, failed: 0, charged: 0 })).toBe(0)
    expect(parsingJobProgress({ status: 'running', discovered: 1, new: 2, updated: 0, skipped: 0, failed: 0, charged: 2 })).toBe(99)
  })

  it('gives actionable messages for quota, permission, conflict, server and partial outcomes', () => {
    expect(parsingErrorMessage({ status: 402 })).toContain('кредит')
    expect(parsingErrorMessage({ status: 403 })).toContain('прав')
    expect(parsingErrorMessage({ status: 409 })).toContain('конфликт')
    expect(parsingErrorMessage({ status: 503 })).toContain('сервер')
    expect(parsingErrorMessage({ status: 422, message: 'provider secret detail' })).toBe('Проверьте введённые данные')
    expect(parsingErrorMessage({ message: 'provider secret detail' })).toBe('Не удалось выполнить операцию')
    expect(parsingErrorMessage({})).toBe('Не удалось выполнить операцию')
    expect(isTerminalParsingJob('partial')).toBe(true)
    expect(isTerminalParsingJob('running')).toBe(false)
  })
})
