import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlanStatusCard } from './PlanCard'

describe('PlanStatusCard accessibility', () => {
  it('exposes KPI progress as a named progressbar', () => {
    render(<PlanStatusCard status={{
      planMonth: '2026-09-01', planDay: 12, daysInMonth: 30, expectedPacePct: 40,
      category: { id: 'cat-1', name: 'Запуски', description: '', progressMetric: 'views', planViews: 100, planVideos: null, isActive: true },
      progressMetric: 'views', planValue: 100, actualValue: 42, progressPct: 42,
      zone: 'green', noPlan: false,
    }} />)

    expect(screen.getByRole('progressbar', { name: 'Выполнение плана: Просмотры' })).toHaveAttribute('aria-valuenow', '42')
  })
})
