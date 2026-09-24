import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PlanCategory, PlanStatus } from '@/api/plan'
import { CreatorKpiControls, CreatorKpiPanel } from './CreatorKpiPanel'

const category: PlanCategory = {
  id: 'cat-1', name: 'Commerce', description: '', progressMetric: 'buyouts',
  planViews: null, planVideos: 12, reachViewsMin: 100000, reachViewsMax: 200000,
  planClicks: 500, planCart: 100, planOrders: 50, planBuyouts: null,
  kpiTiers: null, showViews: true, showClicks: true, showCart: true,
  showOrders: true, showBuyouts: true, isActive: true,
}

const current: PlanStatus = {
  creatorUserId: 'creator-user-1', planMonth: '2026-09-01', planDay: 23, daysInMonth: 30,
  expectedPacePct: 76.67, category, progressMetric: 'clicks',
  requestedProgressMetric: 'buyouts', effectiveProgressMetric: 'clicks',
  fallbackReason: 'requested_plan_missing_fallback_to_clicks', planValue: 200,
  actualValue: 361, progressPct: 180.5, zone: 'green', noPlan: false,
  sourceStatus: 'available', sourceWatermark: '2026-09-23T04:00:00Z',
  dataThrough: '2026-09-23', closedPeriodEnd: '2026-09-23', sourceReason: null, clicks: 361, carts: 100, orders: 50, buyouts: 89.9,
  assignmentSettings: { fixedAmount: 40000, videoPlan: 12, fixRequiresVideoPlan: true },
}

describe('CreatorKpiPanel', () => {
  it('renders current formula boundary, distinct closed/source dates and fallback honestly', () => {
    render(<CreatorKpiPanel current={current} history={[current]} showMoney />)
    expect(screen.getByText(/181% плана/)).toBeInTheDocument()
    expect(screen.getByText(/Запрошено: Выкупы/)).toBeInTheDocument()
    expect(screen.getByText(/используется: Клики/)).toBeInTheDocument()
    expect(screen.getByText(/цель по выбранной метрике отсутствует/i)).toBeInTheDocument()
    expect(screen.getByText(/Подтверждённые данные источника по 2026-09-23/i)).toBeInTheDocument()
    expect(screen.getByText(/Закрытый период по 2026-09-23/i)).toBeInTheDocument()
    expect(screen.getByText(/23\.09\.2026/)).toBeInTheDocument()
  })

  it('shows ambiguous/unavailable state and never turns null funnel values into zero', () => {
    render(<CreatorKpiPanel current={{ ...current, actualValue: null, progressPct: null, zone: 'no_data', sourceStatus: 'unavailable', sourceReason: 'attribution_ambiguous', dataThrough: null, clicks: null, carts: null, orders: null, buyouts: null }} history={[]} showMoney />)
    expect(screen.getByRole('status')).toHaveTextContent(/атрибуция неоднозначна/i)
    expect(screen.getByText(/Подтверждённая дата источника не передана API/)).toBeInTheDocument()
    expect(screen.getByText(/Закрытый период по 2026-09-23/)).toBeInTheDocument()
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(4)
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })

  it('renders compensation only when permitted and actually present in the server response', () => {
    const withMoney = { ...current, fixedAmount: 0, bonusAmount: 1600, totalAmount: 1600, fixWithheldByVideoPlan: true }
    const { rerender } = render(<CreatorKpiPanel current={withMoney} history={[current]} showMoney={false} />)
    expect(screen.queryByText('Вознаграждение')).not.toBeInTheDocument()

    rerender(<CreatorKpiPanel current={withMoney} history={[current]} showMoney />)
    expect(screen.getByText('Вознаграждение')).toBeInTheDocument()
    expect(screen.getByText('0 ₽')).toBeInTheDocument()
    expect(screen.getAllByText('1 600 ₽')).toHaveLength(2)

    rerender(<CreatorKpiPanel current={current} history={[current]} showMoney />)
    expect(screen.queryByText('Вознаграждение')).not.toBeInTheDocument()

    rerender(<CreatorKpiPanel current={{ ...current, fixedAmount: 0 }} history={[current]} showMoney />)
    expect(screen.getByText('Фикс')).toBeInTheDocument()
    expect(screen.queryByText('Бонус')).not.toBeInTheDocument()
    expect(screen.queryByText('Итого')).not.toBeInTheDocument()
  })

  it('renders error, unavailable contract, and twelve-month history states', () => {
    const { rerender } = render(<CreatorKpiPanel loading current={undefined} history={[]} showMoney={false} />)
    expect(screen.getByRole('status')).toHaveTextContent(/Загружаем KPI/i)

    rerender(<CreatorKpiPanel current={undefined} history={[]} error="Не удалось загрузить KPI" onRetry={vi.fn()} showMoney={false} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось загрузить KPI')

    rerender(<CreatorKpiPanel current={null} history={[]} showMoney={false} />)
    expect(screen.getByRole('status')).toHaveTextContent(/KPI API недоступен/i)

    const history = Array.from({ length: 12 }, (_, index) => ({ ...current, planMonth: `${2026 - Math.floor((8 - index) / 12)}-${String(((8 - index + 120) % 12) + 1).padStart(2, '0')}-01` }))
    rerender(<CreatorKpiPanel current={current} history={history} showMoney={false} />)
    expect(screen.getByRole('list', { name: 'Динамика KPI за 12 месяцев' }).children).toHaveLength(12)
  })

  it('renders source error/available and reach/content branches without inferring hidden funnel fields', () => {
    const reach = {
      ...current,
      progressMetric: 'reach' as const,
      effectiveProgressMetric: 'reach' as const,
      actualValue: 123000,
      sourceStatus: 'error' as const,
      sourceReason: 'provider-private-detail',
      sourceWatermark: 'not-a-date',
      category: { ...category, reachViewsMax: null, showClicks: false, showCart: false },
    }
    const { rerender } = render(<CreatorKpiPanel current={reach} history={[reach]} showMoney={false} />)
    expect(screen.getByRole('status')).toHaveTextContent('Ошибка источника KPI')
    expect(screen.queryByText('provider-private-detail')).not.toBeInTheDocument()
    expect(screen.getByText(/некорректная дата/)).toBeInTheDocument()
    expect(screen.getByText(/Факт: 123 000 · цель: от 100 000/)).toBeInTheDocument()
    expect(screen.queryByText('Клики')).not.toBeInTheDocument()
    expect(screen.queryByText('Корзины')).not.toBeInTheDocument()

    rerender(<CreatorKpiPanel current={{ ...current, sourceStatus: 'stale', sourceReason: 'kpi_source_stale', sourceWatermark: '2026-09-22T04:00:00Z', dataThrough: '2026-09-22' }} history={[]} showMoney={false} />)
    expect(screen.getByText('Данные источника KPI устарели')).toBeInTheDocument()
    expect(screen.getByText(/подтверждённая дата данных отстаёт/)).toBeInTheDocument()

    rerender(<CreatorKpiPanel current={current} history={[]} showMoney={false} />)
    expect(screen.getByText('Источник KPI доступен')).toBeInTheDocument()
    expect(screen.getByText(/Подтверждённые данные источника по 2026-09-23/)).toBeInTheDocument()
  })
})

describe('CreatorKpiControls role boundary', () => {
  it.each(['owner', 'manager'] as const)('allows %s to edit a complete assignment snapshot and work start date', (teamRole) => {
    const onAssign = vi.fn()
    const onWorkStartedOn = vi.fn()
    render(<CreatorKpiControls teamRole={teamRole} status={current} categories={[category]} workStartedOn="2026-09-01" onAssign={onAssign} onWorkStartedOn={onWorkStartedOn} />)
    const save = screen.getByRole('button', { name: 'Сохранить назначение' })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Категория KPI'), { target: { value: '' } })
    fireEvent.click(save)
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить дату начала работы' }))
    expect(onAssign).toHaveBeenCalled()
    expect(onAssign).toHaveBeenCalledWith({ categoryId: null })
    expect(onWorkStartedOn).toHaveBeenCalledWith('2026-09-01')
  })

  it('can send a complete assignment when the server omitted the snapshot', () => {
    const onAssign = vi.fn()
    const withoutSettings = { ...current }
    delete withoutSettings.assignmentSettings
    render(<CreatorKpiControls teamRole="manager" status={withoutSettings} categories={[]} workStartedOn={null} onAssign={onAssign} onWorkStartedOn={vi.fn()} />)
    expect(screen.getByRole('option', { name: 'Commerce' })).toBeInTheDocument()
    const save = screen.getByRole('button', { name: 'Сохранить назначение' })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Фикс'), { target: { value: '12x00' } })
    fireEvent.change(screen.getByLabelText('План роликов'), { target: { value: '8' } })
    expect(save).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Удержание фикса'), { target: { value: 'no' } })
    fireEvent.click(save)
    expect(onAssign).toHaveBeenCalledWith(expect.objectContaining({
      fixedAmount: 1200,
      videoPlan: 8,
      fixRequiresVideoPlan: false,
    }))
  })

  it('sends only a changed field and represents an explicit numeric reset as null', () => {
    const onAssign = vi.fn()
    render(<CreatorKpiControls teamRole="owner" status={current} categories={[category]} workStartedOn={null} onAssign={onAssign} onWorkStartedOn={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Фикс'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить назначение' }))

    expect(onAssign).toHaveBeenCalledWith({ fixedAmount: null })
  })

  it('does not render edit controls for curator', () => {
    render(<CreatorKpiControls teamRole="curator" status={current} categories={[category]} workStartedOn={null} onAssign={vi.fn()} onWorkStartedOn={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /Сохранить/ })).not.toBeInTheDocument()
    expect(screen.getByText(/Изменение доступно владельцу или менеджеру/i)).toBeInTheDocument()
  })
})
