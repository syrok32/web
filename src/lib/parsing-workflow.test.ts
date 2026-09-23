import { describe, expect, it } from 'vitest'
import {
  isTerminalParsingJob,
  parsingErrorMessage,
  parsingJobProgress,
  platformForUrl,
  validateTargetUrls,
} from './parsing-workflow'

describe('parsing target URL validation', () => {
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
