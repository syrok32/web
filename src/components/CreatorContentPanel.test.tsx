import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CreatorContentItem, CreatorContentPage } from '@/api/client'
import { CreatorContentPanel } from './CreatorContentPanel'

const item: CreatorContentItem = {
  userBloggerId: 'account-1',
  platform: 'YT',
  rawPlatform: 'YT',
  externalContentId: 'video-42',
  contentKind: null,
  contentDate: '2026-09-20',
  article: null,
  description: 'Релизный ролик',
  views: null,
  likes: 12,
  comments: 3,
  shares: 1,
  link: 'https://youtube.com/shorts/42',
  parsedAt: '2026-09-24T12:00:00Z',
  isRemix: false,
  discoverySource: 'profile',
  collectionSource: 'url_fallback',
}

const page: CreatorContentPage = {
  total: 25,
  limit: 12,
  offset: 0,
  hasMore: true,
  items: [item],
}

describe('CreatorContentPanel', () => {
  it('renders loading, empty and unavailable states honestly', () => {
    const { rerender } = render(<CreatorContentPanel page={null} loading error="" onRetry={vi.fn()} onPageChange={vi.fn()} onRefresh={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Загружаем публикации')

    rerender(<CreatorContentPanel page={{ ...page, total: 0, items: [], hasMore: false }} loading={false} error="" onRetry={vi.fn()} onPageChange={vi.fn()} onRefresh={vi.fn()} />)
    expect(screen.getByText('Публикаций пока нет')).toBeInTheDocument()
  })

  it('shows canonical provenance and only the current real metric snapshot', () => {
    render(<CreatorContentPanel page={page} loading={false} error="" onRetry={vi.fn()} onPageChange={vi.fn()} onRefresh={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: /Релизный ролик/ }))

    expect(screen.getByText('video-42')).toBeInTheDocument()
    expect(screen.getByText('Найдено в профиле')).toBeInTheDocument()
    expect(screen.getByText('Собрано по прямой ссылке')).toBeInTheDocument()
    expect(screen.getByText('Тип не передан API')).toBeInTheDocument()
    expect(screen.getByText('История метрик недоступна')).toBeInTheDocument()
    expect(screen.getByText(/API пока отдаёт только текущий снимок/)).toBeInTheDocument()
    expect(screen.getAllByText('Просмотры: —')).toHaveLength(2)
  })

  it('shows partial and truncated job context without claiming the page itself is complete', () => {
    render(<CreatorContentPanel page={page} loading={false} error="" partial truncated onRetry={vi.fn()} onPageChange={vi.fn()} onRefresh={vi.fn()} />)

    expect(screen.getByRole('alert')).toHaveTextContent('частично завершённые задачи')
    expect(screen.getByRole('alert')).toHaveTextContent('ограничена площадкой или лимитом задачи')
  })

  it('paginates from the authoritative total and retries a failed page', () => {
    const onPageChange = vi.fn()
    const onRetry = vi.fn()
    const { rerender } = render(<CreatorContentPanel page={page} loading={false} error="" onRetry={onRetry} onPageChange={onPageChange} onRefresh={vi.fn()} />)
    expect(screen.getByText('1–1 из 25')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Следующая страница' }))
    expect(onPageChange).toHaveBeenCalledWith(12)

    rerender(<CreatorContentPanel page={null} loading={false} error="Не удалось загрузить публикации" onRetry={onRetry} onPageChange={onPageChange} onRefresh={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось загрузить публикации')
    fireEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('starts a real targeted refresh once with the exact account, platform and link', async () => {
    let finish!: () => void
    const onRefresh = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<CreatorContentPanel page={page} loading={false} error="" onRetry={vi.fn()} onPageChange={vi.fn()} onRefresh={onRefresh} />)

    fireEvent.click(screen.getByRole('button', { name: 'Обновить публикацию' }))
    fireEvent.click(screen.getByRole('button', { name: 'Обновляем…' }))
    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(onRefresh).toHaveBeenCalledWith(item)
    finish()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Обновить публикацию' })).toBeEnabled())
  })

  it('keeps legacy provenance unknown and disables targeted refresh without a link or platform', () => {
    const legacyItem: CreatorContentItem = {
      ...item,
      platform: null,
      externalContentId: null,
      contentKind: 'video',
      description: '',
      link: '',
      parsedAt: null,
      isRemix: true,
      discoverySource: null,
      collectionSource: 'profile',
    }
    render(<CreatorContentPanel page={{ ...page, total: 1, hasMore: false, items: [legacyItem] }} loading={false} error="" onRetry={vi.fn()} onPageChange={vi.fn()} onRefresh={vi.fn()} />)

    expect(screen.getByText(/Источник не передан API/)).toBeInTheDocument()
    expect(screen.getByText('ремикс')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Обновить публикацию' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Публикация без названия/ }))
    expect(screen.getByText('Не передан API')).toBeInTheDocument()
    expect(screen.getByText('Тип: video')).toBeInTheDocument()
    expect(screen.getByText(/Время сбора не передано API/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('preserves a loaded page on refresh error and navigates backward', () => {
    const onPageChange = vi.fn()
    render(<CreatorContentPanel page={{ ...page, offset: 12, hasMore: false }} loading={false} error="Сервис временно недоступен" onRetry={vi.fn()} onPageChange={onPageChange} onRefresh={vi.fn()} />)

    expect(screen.getByRole('alert')).toHaveTextContent('Показаны ранее загруженные данные')
    fireEvent.click(screen.getByRole('button', { name: 'Предыдущая страница' }))
    expect(onPageChange).toHaveBeenCalledWith(0)
  })

  it('does not start paid refresh when confirmation is declined', () => {
    const onRefresh = vi.fn(async () => undefined)
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<CreatorContentPanel page={page} loading={false} error="" onRetry={vi.fn()} onPageChange={vi.fn()} onRefresh={onRefresh} />)

    fireEvent.click(screen.getByRole('button', { name: 'Обновить публикацию' }))
    expect(onRefresh).not.toHaveBeenCalled()
  })

  it('does not expose paid targeted refresh without permission', () => {
    render(<CreatorContentPanel page={page} loading={false} error="" onRetry={vi.fn()} onPageChange={vi.fn()} />)

    expect(screen.queryByRole('button', { name: 'Обновить публикацию' })).not.toBeInTheDocument()
  })
})
