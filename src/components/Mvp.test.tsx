import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MvpTgChannel } from './Mvp'

describe('MvpTgChannel honest availability', () => {
  it('does not claim to send access or change notifications without a server API', () => {
    const { rerender } = render(<MvpTgChannel c={{ tg: { access: 'none', notify: false } }} />)
    expect(screen.getByRole('button', { name: 'Отправить доступ' })).toBeDisabled()
    expect(screen.getByText(/отправка доступа пока недоступна/i)).toBeInTheDocument()

    rerender(<MvpTgChannel c={{ tg: { access: 'active', notify: true } }} />)
    expect(screen.getByText(/настройка уведомлений пока недоступна/i)).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })
})
