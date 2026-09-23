import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('creator workflow mobile contract', () => {
  it('stacks dialogs, creator content, account tables and KPI grids at phone width', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/base.css'), 'utf8')
    expect(css).toContain('@media (max-width: 640px)')
    expect(css).toContain('.accessible-dialog-panel')
    expect(css).toContain('.phase8-profile-hero')
    expect(css).toContain('.phase8-content-row-main')
    expect(css).toContain('.phase8-platform-table')
    expect(css).toContain('.phase8-quota-grid')
  })
})
