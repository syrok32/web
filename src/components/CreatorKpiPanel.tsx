import { useState } from 'react'
import type { ReactNode } from 'react'
import type { PlanAssignmentInput, PlanCategory, PlanProgressMetric, PlanStatus } from '@/api/plan'
import type { TeamRole } from '@/lib/auth'
import { fmtFull } from '@/lib/format'
import { PlanStatusCard } from './PlanCard'

const METRIC_LABEL: Record<PlanProgressMetric, string> = {
  views: 'Просмотры',
  videos: 'Ролики',
  clicks: 'Клики',
  cart: 'Корзины',
  orders: 'Заказы',
  buyouts: 'Выкупы',
  sales: 'Продажи',
  reach: 'Охват',
}

const SOURCE_REASON: Record<string, string> = {
  attribution_missing: 'Атрибуция источника не настроена',
  attribution_ambiguous: 'Атрибуция неоднозначна — данные не распределены эвристически',
  attribution_source_unavailable: 'Источник атрибуции недоступен',
  attribution_partial_period: 'Источник покрывает не весь период',
  future_period: 'Будущий период ещё не закрыт',
  kpi_source_stale: 'Источник KPI устарел — подтверждённая дата данных отстаёт',
  kpi_source_watermark_missing: 'Источник KPI не передал контрольную дату',
  kpi_source_query_failed: 'Не удалось безопасно получить данные источника KPI',
  kpi_buyouts_nonpositive_with_orders: 'Источник вернул заказы без подтверждённых выкупов',
}

const FALLBACK_REASON: Record<string, string> = {
  requested_plan_missing_fallback_to_clicks: 'цель по выбранной метрике отсутствует, используется план по кликам',
  sales_fallback_to_buyouts: 'продажи считаются по выкупам согласно серверному fallback',
}

const monthLabel = (value: string): string => {
  const date = new Date(`${value.slice(0, 7)}-01T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
}

const dateTimeLabel = (value: string): string => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'некорректная дата' : date.toLocaleString('ru-RU')
}

const valueLabel = (value: number | null): string => value === null ? '—' : fmtFull(value)
const moneyLabel = (value: number | null | undefined): string => value == null ? '—' : `${value.toLocaleString('ru-RU')} ₽`
const displayPercent = (value: number): number => Math.floor(value + 0.5)

function SourceState({ status }: { status: PlanStatus }) {
  const available = status.sourceStatus === 'available'
  const reason = status.sourceReason ? SOURCE_REASON[status.sourceReason] ?? 'Источник KPI недоступен' : 'Источник KPI недоступен'
  const headline = available
    ? 'Источник KPI доступен'
    : status.sourceStatus === 'error'
      ? 'Ошибка источника KPI'
      : status.sourceStatus === 'stale'
        ? 'Данные источника KPI устарели'
        : reason
  return (
    <div role={available ? undefined : 'status'} className="phase7-kpi-source" style={{ padding: '12px 14px', border: '1px solid var(--line)', borderRadius: 10, fontSize: 12 }}>
      <strong>{headline}</strong>
      {!available && headline !== reason && <div className="muted" style={{ marginTop: 5 }}>{reason}</div>}
      <div className="muted" style={{ marginTop: 5 }}>
        {status.sourceWatermark ? `Watermark источника: ${dateTimeLabel(status.sourceWatermark)}` : 'Watermark источника не передан'}
        {' · '}{status.closedPeriodEnd ? `Закрытый период по ${status.closedPeriodEnd}` : 'Граница закрытого периода не передана API'}
        {' · '}{status.dataThrough ? `Подтверждённые данные источника по ${status.dataThrough}` : 'Подтверждённая дата источника не передана API'}
      </div>
    </div>
  )
}

function Funnel({ status }: { status: PlanStatus }) {
  const rows: Array<[string, number | null, boolean]> = [
    ['Клики', status.clicks, status.category?.showClicks ?? true],
    ['Корзины', status.carts, status.category?.showCart ?? true],
    ['Заказы', status.orders, status.category?.showOrders ?? true],
    ['Выкупы', status.buyouts, status.category?.showBuyouts ?? true],
  ]
  return (
    <section aria-label="Воронка KPI" className="phase7-kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
      {rows.filter(([, , visible]) => visible).map(([label, value]) => (
        <div key={label} style={{ padding: 12, borderRadius: 10, background: 'var(--fill-1)' }}>
          <div className="muted" style={{ fontSize: 10 }}>{label}</div>
          <div className="num" style={{ fontSize: 18, marginTop: 4 }}>{valueLabel(value)}</div>
        </div>
      ))}
    </section>
  )
}

function SecondaryProgress({ status }: { status: PlanStatus }) {
  const category = status.category
  if (!category) return null
  const reachTarget = category.reachViewsMin === null
    ? 'цель не задана'
    : category.reachViewsMax === null
      ? `от ${fmtFull(category.reachViewsMin)}`
      : `${fmtFull(category.reachViewsMin)}–${fmtFull(category.reachViewsMax)}`
  const reachActual = status.effectiveProgressMetric === 'reach' ? status.actualValue : null
  const videoActual = status.effectiveProgressMetric === 'videos' ? status.actualValue : null
  return (
    <div className="phase7-kpi-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      <div style={{ padding: 12, border: '1px solid var(--line)', borderRadius: 10 }}>
        <div style={{ fontWeight: 600, fontSize: 12 }}>Охват</div>
        <div className="muted" style={{ fontSize: 11, marginTop: 5 }}>Факт: {valueLabel(reachActual)} · цель: {reachTarget}</div>
      </div>
      <div style={{ padding: 12, border: '1px solid var(--line)', borderRadius: 10 }}>
        <div style={{ fontWeight: 600, fontSize: 12 }}>Контент</div>
        <div className="muted" style={{ fontSize: 11, marginTop: 5 }}>Ролики: {valueLabel(videoActual)} · план: {valueLabel(category.planVideos)}</div>
      </div>
    </div>
  )
}

function Compensation({ status }: { status: PlanStatus }) {
  const fields = [
    ['fixedAmount', 'Фикс'],
    ['bonusAmount', 'Бонус'],
    ['totalAmount', 'Итого'],
  ] as const
  const present = fields.filter(([key]) => Object.prototype.hasOwnProperty.call(status, key))
  if (present.length === 0) return null
  return (
    <section aria-label="Вознаграждение" style={{ padding: 14, border: '1px solid var(--line)', borderRadius: 10 }}>
      <div style={{ fontWeight: 600, fontSize: 13 }}>Вознаграждение</div>
      <div className="phase7-kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: 10, marginTop: 10 }}>
        {present.map(([key, label]) => (
          <div key={key}><span className="muted">{label}</span><div className="num">{moneyLabel(status[key])}</div></div>
        ))}
      </div>
      {status.fixWithheldByVideoPlan && <div role="note" style={{ color: 'var(--bad)', fontSize: 11, marginTop: 9 }}>Фикс удержан: серверный план по роликам не выполнен.</div>}
    </section>
  )
}

export function CreatorKpiPanel({
  current,
  history,
  loading = false,
  error,
  onRetry,
  showMoney,
  actions,
  children,
}: {
  current: PlanStatus | null | undefined
  history: PlanStatus[]
  loading?: boolean
  error?: string
  onRetry?: () => void
  showMoney: boolean
  actions?: ReactNode
  children?: ReactNode
}) {
  if (loading && current === undefined) return <div role="status" className="glass" style={{ padding: 24 }}>Загружаем KPI…</div>
  if (error && current === undefined) return (
    <div role="alert" className="glass" style={{ padding: 24 }}>
      <div>{error}</div>
      {onRetry && <button type="button" className="btn sm ghost" style={{ marginTop: 10 }} onClick={onRetry}>Повторить</button>}
    </div>
  )
  if (current === null || current === undefined) return <div role="status" className="glass" style={{ padding: 24 }}>KPI API недоступен в текущем окружении.</div>

  const requested = current.requestedProgressMetric ? METRIC_LABEL[current.requestedProgressMetric] : 'не выбрано'
  const effective = current.effectiveProgressMetric ? METRIC_LABEL[current.effectiveProgressMetric] : 'не выбрано'
  return (
    <section aria-label="KPI креатора" className="phase7-kpi-panel" style={{ display: 'grid', gap: 12 }}>
      <PlanStatusCard status={current} title="KPI креатора" actions={actions}>
        <div className="muted" style={{ fontSize: 11, marginTop: 12 }}>
          Запрошено: {requested} · используется: {effective}
          {current.fallbackReason && ` · ${FALLBACK_REASON[current.fallbackReason] ?? 'сервер применил явный fallback'}`}
        </div>
      </PlanStatusCard>
      <SourceState status={current} />
      <Funnel status={current} />
      <SecondaryProgress status={current} />
      {showMoney && <Compensation status={current} />}
      {children}
      <section aria-label="История KPI">
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Динамика · до 12 месяцев</div>
        {history.length === 0 ? (
          <div className="muted" style={{ fontSize: 12 }}>История недоступна: API не вернул месячные срезы.</div>
        ) : (
          <ol aria-label="Динамика KPI за 12 месяцев" style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
            {history.slice(0, 12).map((row) => (
              <li key={row.planMonth} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 1fr) 1fr auto', gap: 10, alignItems: 'center', fontSize: 12 }}>
                <span>{monthLabel(row.planMonth)}</span>
                <span aria-hidden="true" style={{ height: 6, borderRadius: 99, background: 'var(--fill-2)', overflow: 'hidden' }}>
                  {row.progressPct !== null && <span style={{ display: 'block', width: `${Math.min(row.progressPct, 100)}%`, height: '100%', background: 'var(--accent)' }} />}
                </span>
                <span className="num">{row.progressPct === null ? '—' : `${displayPercent(row.progressPct)}%`}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </section>
  )
}

export function CreatorKpiControls({
  teamRole,
  status,
  categories,
  workStartedOn,
  busy = false,
  onAssign,
  onWorkStartedOn,
}: {
  teamRole: TeamRole | undefined
  status: PlanStatus
  categories: PlanCategory[]
  workStartedOn: string | null
  busy?: boolean
  onAssign: (input: PlanAssignmentInput) => void
  onWorkStartedOn: (value: string | null) => void
}) {
  const canEdit = teamRole === 'owner' || teamRole === 'manager'
  const [categoryId, setCategoryId] = useState(status.category?.id ?? '')
  // Only the owner/manager-only assignment_settings object is editable. The
  // calculated compensation fields are deliberately never copied back.
  const [fixedAmount, setFixedAmount] = useState(status.assignmentSettings ? String(status.assignmentSettings.fixedAmount) : '')
  const [videoPlan, setVideoPlan] = useState(status.assignmentSettings ? String(status.assignmentSettings.videoPlan) : '')
  const [requiresVideoPlan, setRequiresVideoPlan] = useState<'' | 'yes' | 'no'>(
    status.assignmentSettings ? (status.assignmentSettings.fixRequiresVideoPlan ? 'yes' : 'no') : '',
  )
  const [dirty, setDirty] = useState({ category: false, fixed: false, videos: false, gate: false })
  const [startedOn, setStartedOn] = useState(workStartedOn ?? '')
  const categoryOptions = status.category && !categories.some((item) => item.id === status.category?.id)
    ? [status.category, ...categories]
    : categories
  const assignmentDirty = Object.values(dirty).some(Boolean)

  if (!canEdit) return <div className="muted" style={{ fontSize: 11 }}>Изменение доступно владельцу или менеджеру.</div>
  return (
    <div className="phase7-kpi-controls" style={{ display: 'grid', gap: 12, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
      <div className="phase7-kpi-grid" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 8 }}>
        <label style={{ fontSize: 11 }}>Категория
          <select aria-label="Категория KPI" value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setDirty((current) => ({ ...current, category: true })) }} disabled={busy} style={{ display: 'block', width: '100%', marginTop: 5 }}>
            <option value="">Без плана</option>
            {categoryOptions.filter((item) => item.isActive || item.id === categoryId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label style={{ fontSize: 11 }}>Фикс, ₽
          <input aria-label="Фикс" inputMode="numeric" value={fixedAmount} onChange={(event) => { setFixedAmount(event.target.value.replace(/\D/g, '')); setDirty((current) => ({ ...current, fixed: true })) }} style={{ display: 'block', width: '100%', marginTop: 5, boxSizing: 'border-box' }} />
        </label>
        <label style={{ fontSize: 11 }}>План роликов
          <input aria-label="План роликов" inputMode="numeric" value={videoPlan} onChange={(event) => { setVideoPlan(event.target.value.replace(/\D/g, '')); setDirty((current) => ({ ...current, videos: true })) }} style={{ display: 'block', width: '100%', marginTop: 5, boxSizing: 'border-box' }} />
        </label>
      </div>
      <label style={{ fontSize: 11 }}>Удержание фикса при невыполненном плане роликов
        <select aria-label="Удержание фикса" value={requiresVideoPlan} onChange={(event) => { setRequiresVideoPlan(event.target.value as '' | 'yes' | 'no'); setDirty((current) => ({ ...current, gate: event.target.value !== '' })) }} disabled={busy} style={{ display: 'block', width: '100%', marginTop: 5 }}>
          <option value="">Не изменять</option>
          <option value="yes">Да</option>
          <option value="no">Нет</option>
        </select>
      </label>
      {!status.assignmentSettings && (
        <div role="note" className="muted" style={{ fontSize: 11 }}>
          API не вернул текущие настройки назначения. Пустые поля не отправляются; для нового назначения сервер использует безопасные нулевые значения.
        </div>
      )}
      <button type="button" className="btn sm primary" disabled={busy || !assignmentDirty} onClick={() => onAssign({
        ...(dirty.category ? { categoryId: categoryId || null } : {}),
        ...(dirty.fixed ? { fixedAmount: fixedAmount === '' ? null : Number(fixedAmount) } : {}),
        ...(dirty.videos ? { videoPlan: videoPlan === '' ? null : Number(videoPlan) } : {}),
        ...(dirty.gate ? { fixRequiresVideoPlan: requiresVideoPlan === 'yes' } : {}),
      })}>Сохранить назначение</button>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
        <label style={{ fontSize: 11 }}>Дата начала работы
          <input aria-label="Дата начала работы" type="date" value={startedOn} onChange={(event) => setStartedOn(event.target.value)} style={{ display: 'block', marginTop: 5 }} />
        </label>
        <button type="button" className="btn sm ghost" disabled={busy} onClick={() => onWorkStartedOn(startedOn || null)}>Сохранить дату начала работы</button>
      </div>
    </div>
  )
}
