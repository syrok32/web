import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PlanCategory } from '@/api/plan'
import { PlanCategoryEditor, PlanCategoryReadOnlyList } from './PlanCategoryEditor'

const category: PlanCategory = {
  id: 'cat-1', name: 'Commerce', description: 'category', progressMetric: 'buyouts',
  planViews: 1000, planVideos: 12, reachViewsMin: 100000, reachViewsMax: 200000,
  planClicks: 500, planCart: 100, planOrders: 50, planBuyouts: 20,
  kpiTiers: [{ level: 1, thresholdFrom: 0, thresholdTo: null, rate: 100 }],
  showViews: true, showClicks: true, showCart: true, showOrders: true,
  showBuyouts: true, isActive: true,
}

describe('PlanCategoryEditor', () => {
  it('lets an owner configure a complete commerce category on a fresh workspace', () => {
    const onCreate = vi.fn()
    render(<PlanCategoryEditor teamRole="owner" categories={[]} onCreate={onCreate} onUpdate={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Commerce-пресет' }))
    fireEvent.click(screen.getByRole('button', { name: 'Создать категорию' }))

    expect(onCreate).toHaveBeenCalledWith({
      name: 'Commerce', description: '', progressMetric: 'buyouts',
      planViews: null, planVideos: 12, reachViewsMin: 100000, reachViewsMax: 200000,
      planClicks: 500, planCart: 100, planOrders: 50, planBuyouts: 100,
      kpiTiers: [
        { level: 1, thresholdFrom: 0, thresholdTo: 73, rate: 0 },
        { level: 2, thresholdFrom: 74, thresholdTo: 249, rate: 100 },
        { level: 3, thresholdFrom: 250, thresholdTo: 349, rate: 125 },
        { level: 4, thresholdFrom: 350, thresholdTo: null, rate: 150 },
      ],
      showViews: true, showClicks: true, showCart: true, showOrders: true, showBuyouts: true,
    })
  })

  it('lets a manager edit every category field and visibility flag', () => {
    const onUpdate = vi.fn()
    render(<PlanCategoryEditor teamRole="manager" categories={[category]} onCreate={vi.fn()} onUpdate={onUpdate} />)

    fireEvent.change(screen.getByLabelText('Максимальный охват'), { target: { value: '250000' } })
    fireEvent.click(screen.getByLabelText('Показывать корзины'))
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить категорию' }))

    expect(onUpdate).toHaveBeenCalledWith('cat-1', expect.objectContaining({
      reachViewsMin: 100000,
      reachViewsMax: 250000,
      planClicks: 500,
      planCart: 100,
      planOrders: 50,
      planBuyouts: 20,
      progressMetric: 'buyouts',
      kpiTiers: category.kpiTiers,
      showCart: false,
      isActive: true,
    }))
  })

  it('blocks malformed numeric ranges and non-contiguous bonus tiers locally', () => {
    render(<PlanCategoryEditor teamRole="manager" categories={[category]} onCreate={vi.fn()} onUpdate={vi.fn()} />)
    const save = screen.getByRole('button', { name: 'Сохранить категорию' })

    fireEvent.change(screen.getByLabelText('Максимальный охват'), { target: { value: '99999' } })
    expect(save).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Максимальный охват'), { target: { value: '200000' } })
    fireEvent.change(screen.getByLabelText('От · ступень 1'), { target: { value: '1' } })
    expect(save).toBeDisabled()
  })

  it.each(['curator', undefined] as const)('does not expose category mutations to %s', (teamRole) => {
    render(<PlanCategoryEditor teamRole={teamRole} categories={[category]} onCreate={vi.fn()} onUpdate={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /категори/i })).not.toBeInTheDocument()
  })

  it('shows a curator the category names without tiers or mutation controls', () => {
    render(<PlanCategoryReadOnlyList teamRole="curator" categories={[category]} />)

    expect(screen.getByRole('region', { name: 'Доступные категории KPI' })).toHaveTextContent('Commerce')
    expect(screen.queryByText(/ступен/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
