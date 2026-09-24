import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ParsingJobStatus } from './ParsingJobStatus'

describe('ParsingJobStatus', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows partial results, safe issues and offers retry only for retryable failures', () => {
    const onRetry = vi.fn(async () => undefined)
    render(<ParsingJobStatus job={{
      id: 'job-1',
      accountId: 'account-1',
      status: 'partial',
      discovered: 5,
      new: 2,
      updated: 1,
      skipped: 1,
      failed: 1,
      charged: 3,
      finishReason: 'provider_partial',
      truncated: true,
      targetUrls: ['https://youtube.com/watch?v=one'],
      issues: [{ scope: 'target', target: 'https://youtube.com/watch?v=one', code: 'rate_limited', message: 'Площадка временно недоступна', retryable: true }],
    }} onRetry={onRetry} />)

    expect(screen.getByText('Частично завершён')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Прогресс задачи парсинга' })).toHaveAttribute('aria-valuenow', '80')
    expect(screen.getByText(/Сохранено: 3/)).toBeInTheDocument()
    expect(screen.getByText('Площадка временно недоступна')).toBeInTheDocument()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(onRetry).toHaveBeenCalledWith(['https://youtube.com/watch?v=one'])
  })

  it('does not fabricate counters that the server did not provide', () => {
    render(<ParsingJobStatus job={{
      id: 'job-2', accountId: 'account-1', status: 'failed',
      discovered: null, new: null, updated: null, skipped: null, failed: null, charged: null,
      finishReason: null, truncated: false, targetUrls: [], issues: [],
    }} />)
    expect(screen.getByText(/Сохранено: —/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
  })

  it('single-flights a paid retry and sends only the failed target', async () => {
    let finish!: () => void
    const onRetry = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<ParsingJobStatus job={{
      id: 'job-3', accountId: 'account-1', status: 'partial',
      discovered: 2, new: 1, updated: 0, skipped: 0, failed: 1, charged: 1,
      finishReason: 'provider_partial', truncated: false,
      targetUrls: ['https://youtube.com/shorts/ok', 'https://youtube.com/shorts/failed'],
      issues: [{
        scope: 'target', target: 'https://youtube.com/shorts/failed', code: 'rate_limited',
        message: 'Временная ошибка', retryable: true,
      }],
    }} onRetry={onRetry} />)

    const button = screen.getByRole('button', { name: 'Повторить' })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(onRetry).toHaveBeenCalledWith(['https://youtube.com/shorts/failed'])
    finish()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Повторить' })).toBeEnabled())
  })

  it('maps a queryless backend issue to one unambiguous original target', async () => {
    const onRetry = vi.fn(async () => undefined)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<ParsingJobStatus job={{
      id: 'job-4', accountId: 'account-1', status: 'partial',
      discovered: 1, new: 0, updated: 0, skipped: 0, failed: 1, charged: 0,
      finishReason: 'provider_partial', truncated: false,
      targetUrls: ['https://youtube.com/watch?v=failed'],
      issues: [{
        scope: 'target', target: 'https://youtube.com/watch', code: 'rate_limited',
        message: 'Временная ошибка', retryable: true,
      }],
    }} onRetry={onRetry} />)

    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
    await waitFor(() => expect(onRetry).toHaveBeenCalledWith(['https://youtube.com/watch?v=failed']))
  })

  it('does not retry when a queryless issue matches multiple paid targets', () => {
    render(<ParsingJobStatus job={{
      id: 'job-5', accountId: 'account-1', status: 'partial',
      discovered: 2, new: 1, updated: 0, skipped: 0, failed: 1, charged: 1,
      finishReason: 'provider_partial', truncated: false,
      targetUrls: ['https://youtube.com/watch?v=one', 'https://youtube.com/watch?v=two'],
      issues: [{
        scope: 'target', target: 'https://youtube.com/watch', code: 'rate_limited',
        message: 'Временная ошибка', retryable: true,
      }],
    }} onRetry={vi.fn(async () => undefined)} />)

    expect(screen.queryByRole('button', { name: 'Повторить' })).not.toBeInTheDocument()
  })
})
