import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('Tailwind source boundaries', () => {
  it('excludes Playwright specs so selector strings are not emitted as CSS utilities', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/tailwind.css'), 'utf8')
    expect(css).toContain('@source not "../../e2e";')
  })
})
