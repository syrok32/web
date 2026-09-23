import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppPayCheckout, AppPayError, AppPaySelect, AppPaySuccess, AppTrialEnding } from './Pay'

describe.each([
  ['select', AppPaySelect],
  ['checkout', AppPayCheckout],
  ['success callback', AppPaySuccess],
  ['error callback', AppPayError],
  ['trial ending', AppTrialEnding],
])('honest payment state: %s', (_name, Screen) => {
  it('does not claim a payment or subscription change without a server', () => {
    render(<MemoryRouter><Screen /></MemoryRouter>)
    expect(screen.getByRole('dialog', { name: 'Онлайн-оплата пока недоступна' })).toBeInTheDocument()
    expect(screen.getByText(/не выполняет списаний и не меняет подписку/i)).toBeInTheDocument()
    expect(screen.queryByText('Оплата прошла')).not.toBeInTheDocument()
  })
})
