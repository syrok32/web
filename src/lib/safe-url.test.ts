import { describe, expect, it } from 'vitest'
import { safeExternalHttpUrl, safeInternalReturnPath } from './safe-url'

describe('safeExternalHttpUrl', () => {
  it('allows only credential-free http(s) links', () => {
    expect(safeExternalHttpUrl('https://youtube.com/watch?v=1')).toBe('https://youtube.com/watch?v=1')
    expect(safeExternalHttpUrl('http://example.com/video')).toBe('http://example.com/video')
    expect(safeExternalHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeExternalHttpUrl('data:text/html,boom')).toBeNull()
    expect(safeExternalHttpUrl('https://user:secret@example.com/video')).toBeNull()
    expect(safeExternalHttpUrl('not a url')).toBeNull()
  })
})

describe('safeInternalReturnPath', () => {
  it('accepts an internal absolute path and rejects cross-origin or protocol-relative redirects', () => {
    expect(safeInternalReturnPath('/app/profile/1?tab=content')).toBe('/app/profile/1?tab=content')
    expect(safeInternalReturnPath('https://evil.example/steal')).toBe('/app/dashboard')
    expect(safeInternalReturnPath('//evil.example/steal')).toBe('/app/dashboard')
    expect(safeInternalReturnPath('/\\evil.example/steal')).toBe('/app/dashboard')
    expect(safeInternalReturnPath('/app/%5c%5cevil.example')).toBe('/app/dashboard')
    expect(safeInternalReturnPath('/app/%2f%2fevil.example')).toBe('/app/dashboard')
    expect(safeInternalReturnPath('javascript:alert(1)')).toBe('/app/dashboard')
    expect(safeInternalReturnPath('/login')).toBe('/app/dashboard')
    expect(safeInternalReturnPath('/portal-evil')).toBe('/app/dashboard')
    expect(safeInternalReturnPath(undefined)).toBe('/app/dashboard')
  })
})
