import { describe, expect, it } from 'vitest'
import { safeAccountErrorMessage, safeApiErrorMessage, safeProviderIssueMessage } from './safe-errors'

describe('safe backend errors', () => {
  it('maps provider and account codes without exposing raw details', () => {
    const raw = 'provider token=secret stack=/srv/private.py'
    expect(safeProviderIssueMessage('rate_limited', raw)).toContain('ограничила')
    expect(safeProviderIssueMessage('unknown', raw)).toBe('Не удалось обработать часть данных площадки')
    expect(safeProviderIssueMessage('unknown', raw)).not.toContain('secret')
    expect(safeAccountErrorMessage('account_banned', raw)).toContain('заблокирован')
    expect(safeAccountErrorMessage(null, raw)).not.toContain('private.py')
  })

  it('uses status-based API copy and never returns a raw server detail', () => {
    const raw = { status: 418, message: 'upstream secret response' }
    expect(safeApiErrorMessage(raw, 'Не удалось обновить данные')).toBe('Не удалось обновить данные')
    expect(safeApiErrorMessage({ status: 403, message: 'policy internals' }, 'fallback')).toContain('прав')
    expect(safeApiErrorMessage({ status: 503, message: 'trace' }, 'fallback')).toContain('сервер')
  })
})
