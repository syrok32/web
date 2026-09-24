import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlanStatusCard } from './PlanCard'

describe('PlanStatusCard accessibility', () => {
  it('exposes KPI progress as a named progressbar', () => {
    render(<PlanStatusCard status={{
      planMonth: '2026-09-01', planDay: 12, daysInMonth: 30, expectedPacePct: 40,
      category: {
        id: 'cat-1', name: 'Запуски', description: '', progressMetric: 'views',
        planViews: 100, planVideos: null, reachViewsMin: null, reachViewsMax: null,
        planClicks: null, planCart: null, planOrders: null, planBuyouts: null,
        kpiTiers: null, showViews: true, showClicks: true, showCart: true,
        showOrders: true, showBuyouts: true, isActive: true,
      },
      progressMetric: 'views', planValue: 100, actualValue: 42, progressPct: 42,
      creatorUserId: 'creator-1', requestedProgressMetric: 'views', effectiveProgressMetric: 'views',
      fallbackReason: null, sourceStatus: 'available', sourceWatermark: null, dataThrough: null, closedPeriodEnd: null,
      sourceReason: null, clicks: null, carts: null, orders: null, buyouts: null,
      zone: 'green', noPlan: false,
    }} />)

    expect(screen.getByRole('progressbar', { name: 'Выполнение плана: Просмотры' })).toHaveAttribute('aria-valuenow', '42')
  })
})
