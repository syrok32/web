import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { UnavailableNotifications } from './Account'

describe('notification settings availability', () => {
  it('does not pretend browser switches configure server delivery', () => {
    render(<UnavailableNotifications />)
    expect(screen.getByText(/серверная доставка пока недоступна/i)).toBeInTheDocument()
    const switches = screen.getAllByRole('switch')
    expect(switches).toHaveLength(3)
    switches.forEach((control) => {
      expect(control).toBeDisabled()
      expect(control).toHaveAttribute('aria-checked', 'false')
    })
  })
})
