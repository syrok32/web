import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { StartParsingModal } from './StartParsingModal'

describe('StartParsingModal', () => {
  it('validates targets against the selected account and awaits start', async () => {
    const onStart = vi.fn(async () => undefined)
    render(<StartParsingModal platform="YT" title="YouTube" onClose={vi.fn()} onStart={onStart} />)

    fireEvent.change(screen.getByLabelText('Ссылки на конкретные материалы'), {
      target: { value: 'https://instagram.com/reel/one' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Запустить' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('не соответствует площадке')
    expect(onStart).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Ссылки на конкретные материалы'), {
      target: { value: 'https://youtube.com/watch?v=one' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Запустить' }))
    await waitFor(() => expect(onStart).toHaveBeenCalledWith(['https://youtube.com/watch?v=one']))
  })
})
