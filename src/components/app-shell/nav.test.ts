import { describe, expect, it } from 'vitest'
import { rolesForPath } from './nav'

describe('rolesForPath', () => {
  it('restricts creator creation and parsing routes to workspace leads', () => {
    expect(rolesForPath('/app/creators/add')).toEqual(['owner', 'manager'])
    expect(rolesForPath('/app/creators/add/parsing')).toEqual(['owner', 'manager'])
    expect(rolesForPath('/app/creators')).toEqual(['owner', 'manager', 'curator'])
  })
})
