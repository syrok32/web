import { useState } from 'react'
import type {
  BuyoutKpiTier,
  PlanCategory,
  PlanCategoryPatchInput,
  PlanCategoryWriteInput,
  PlanProgressMetric,
} from '@/api/plan'
import type { TeamRole } from '@/lib/auth'

type Draft = Required<Omit<PlanCategoryWriteInput, 'description'>> & {
  description: string
  isActive: boolean
}

const EMPTY_DRAFT: Draft = {
  name: '',
  description: '',
  progressMetric: 'views',
  planViews: null,
  planVideos: null,
  reachViewsMin: null,
  reachViewsMax: null,
  planClicks: null,
  planCart: null,
  planOrders: null,
  planBuyouts: null,
  kpiTiers: [],
  showViews: true,
  showClicks: true,
  showCart: true,
  showOrders: true,
  showBuyouts: true,
  isActive: true,
}

const COMMERCE_PRESET: Draft = {
  ...EMPTY_DRAFT,
  name: 'Commerce',
  progressMetric: 'buyouts',
  planVideos: 12,
  reachViewsMin: 100_000,
  reachViewsMax: 200_000,
  planClicks: 500,
  planCart: 100,
  planOrders: 50,
  planBuyouts: 100,
  kpiTiers: [
    { level: 1, thresholdFrom: 0, thresholdTo: 73, rate: 0 },
    { level: 2, thresholdFrom: 74, thresholdTo: 249, rate: 100 },
    { level: 3, thresholdFrom: 250, thresholdTo: 349, rate: 125 },
    { level: 4, thresholdFrom: 350, thresholdTo: null, rate: 150 },
  ],
}

const METRICS: Array<[PlanProgressMetric, string]> = [
  ['views', 'Просмотры'],
  ['videos', 'Ролики'],
  ['reach', 'Охват'],
  ['clicks', 'Клики'],
  ['cart', 'Корзины'],
  ['orders', 'Заказы'],
  ['buyouts', 'Выкупы'],
  ['sales', 'Продажи'],
]

export function PlanCategoryReadOnlyList({
  teamRole,
  categories,
}: {
  teamRole: TeamRole | undefined
  categories: PlanCategory[] | null | undefined
}) {
  if (teamRole !== 'curator') return null
  return (
    <section aria-label="Доступные категории KPI" style={{ marginTop: 12, padding: 14, border: '1px solid var(--line)', borderRadius: 10 }}>
      <div style={{ fontWeight: 600, fontSize: 13 }}>Доступные категории KPI</div>
      {categories === undefined ? (
        <div role="status" className="muted" style={{ marginTop: 8 }}>Загружаем категории…</div>
      ) : categories === null ? (
        <div role="status" className="muted" style={{ marginTop: 8 }}>Список категорий недоступен.</div>
      ) : categories.length === 0 ? (
        <div className="muted" style={{ marginTop: 8 }}>Категории пока не созданы.</div>
      ) : (
        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          {categories.map((category) => <li key={category.id}>{category.name}</li>)}
        </ul>
      )}
    </section>
  )
}

const fromCategory = (category: PlanCategory | undefined): Draft => category ? {
  name: category.name,
  description: category.description,
  progressMetric: category.progressMetric,
  planViews: category.planViews,
  planVideos: category.planVideos,
  reachViewsMin: category.reachViewsMin,
  reachViewsMax: category.reachViewsMax,
  planClicks: category.planClicks,
  planCart: category.planCart,
  planOrders: category.planOrders,
  planBuyouts: category.planBuyouts,
  kpiTiers: category.kpiTiers ?? [],
  showViews: category.showViews,
  showClicks: category.showClicks,
  showCart: category.showCart,
  showOrders: category.showOrders,
  showBuyouts: category.showBuyouts,
  isActive: category.isActive,
} : { ...EMPTY_DRAFT, kpiTiers: [] }

const numberFromInput = (value: string): number | null => value === '' ? null : Number(value)

const writeInput = (draft: Draft): PlanCategoryWriteInput => ({
  name: draft.name.trim(),
  description: draft.description,
  progressMetric: draft.progressMetric,
  planViews: draft.planViews,
  planVideos: draft.planVideos,
  reachViewsMin: draft.reachViewsMin,
  reachViewsMax: draft.reachViewsMax,
  planClicks: draft.planClicks,
  planCart: draft.planCart,
  planOrders: draft.planOrders,
  planBuyouts: draft.planBuyouts,
  kpiTiers: draft.kpiTiers,
  showViews: draft.showViews,
  showClicks: draft.showClicks,
  showCart: draft.showCart,
  showOrders: draft.showOrders,
  showBuyouts: draft.showBuyouts,
})

const hasProgressTarget = (draft: Draft): boolean => {
  const target = {
    views: draft.planViews,
    videos: draft.planVideos,
    reach: draft.reachViewsMin,
    clicks: draft.planClicks,
    cart: draft.planCart,
    orders: draft.planOrders,
    buyouts: draft.planBuyouts,
    sales: draft.planBuyouts,
  }[draft.progressMetric]
  return (target !== null && Number.isInteger(target) && target >= 1)
    || (['reach', 'buyouts', 'sales'].includes(draft.progressMetric)
      && draft.planClicks !== null && Number.isInteger(draft.planClicks) && draft.planClicks >= 1)
}

const categoryNumbersValid = (draft: Draft): boolean => [
  draft.planViews,
  draft.planVideos,
  draft.reachViewsMin,
  draft.reachViewsMax,
  draft.planClicks,
  draft.planCart,
  draft.planOrders,
  draft.planBuyouts,
].every((value) => value === null || (Number.isInteger(value) && value >= 1))

const tiersValid = (tiers: BuyoutKpiTier[]): boolean => {
  let expectedFrom = 0
  return tiers.every((tier, index) => {
    const final = index === tiers.length - 1
    const valid = tier.level === index + 1
      && Number.isInteger(tier.thresholdFrom)
      && tier.thresholdFrom === expectedFrom
      && Number.isInteger(tier.rate)
      && tier.rate >= 0
      && (tier.thresholdTo === null
        ? final
        : Number.isInteger(tier.thresholdTo) && tier.thresholdTo >= tier.thresholdFrom)
    if (tier.thresholdTo !== null) expectedFrom = tier.thresholdTo + 1
    return valid
  })
}

function NumberField({ label, value, onChange, allowZero = false }: { label: string; value: number | null; onChange: (value: number | null) => void; allowZero?: boolean }) {
  return (
    <label style={{ fontSize: 11 }}>{label}
      <input
        aria-label={label}
        type="number"
        min={allowZero ? 0 : 1}
        step={1}
        value={value ?? ''}
        onChange={(event) => onChange(numberFromInput(event.target.value))}
        style={{ display: 'block', width: '100%', marginTop: 5, boxSizing: 'border-box' }}
      />
    </label>
  )
}

export function PlanCategoryEditor({
  teamRole,
  categories,
  busy = false,
  onCreate,
  onUpdate,
}: {
  teamRole: TeamRole | undefined
  categories: PlanCategory[]
  busy?: boolean
  onCreate: (input: PlanCategoryWriteInput) => void
  onUpdate: (id: string, input: PlanCategoryPatchInput) => void
}) {
  const canEdit = teamRole === 'owner' || teamRole === 'manager'
  const initialId = categories[0]?.id ?? 'new'
  const [selectedId, setSelectedId] = useState(initialId)
  const [draft, setDraft] = useState(() => fromCategory(categories[0]))
  const editing = selectedId === 'new' ? undefined : categories.find((category) => category.id === selectedId)

  if (!canEdit) return null

  const setNumber = (key: keyof Draft) => (value: number | null) => setDraft((current) => ({ ...current, [key]: value }))
  const setTier = (index: number, patch: Partial<BuyoutKpiTier>) => setDraft((current) => ({
    ...current,
    kpiTiers: current.kpiTiers.map((tier, tierIndex) => tierIndex === index ? { ...tier, ...patch } : tier),
  }))
  const valid = draft.name.trim().length > 0
    && hasProgressTarget(draft)
    && categoryNumbersValid(draft)
    && tiersValid(draft.kpiTiers)
    && (draft.reachViewsMin === null || draft.reachViewsMax === null || draft.reachViewsMax >= draft.reachViewsMin)

  return (
    <section aria-label="Настройка категорий KPI" style={{ display: 'grid', gap: 12, padding: 14, border: '1px solid var(--line)', borderRadius: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <label style={{ fontSize: 11 }}>Категория для настройки
          <select
            aria-label="Редактируемая категория"
            value={selectedId}
            disabled={busy}
            onChange={(event) => {
              const id = event.target.value
              setSelectedId(id)
              setDraft(fromCategory(categories.find((category) => category.id === id)))
            }}
          >
            <option value="new">Новая категория</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <button type="button" className="btn sm ghost" disabled={busy} onClick={() => setDraft({ ...COMMERCE_PRESET, kpiTiers: COMMERCE_PRESET.kpiTiers.map((tier) => ({ ...tier })) })}>
          Commerce-пресет
        </button>
      </div>

      <div className="phase7-kpi-grid" style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 1fr', gap: 8 }}>
        <label style={{ fontSize: 11 }}>Название
          <input aria-label="Название категории" value={draft.name} maxLength={255} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} />
        </label>
        <label style={{ fontSize: 11 }}>Описание
          <input aria-label="Описание категории" value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} />
        </label>
        <label style={{ fontSize: 11 }}>Метрика прогресса
          <select aria-label="Метрика прогресса" value={draft.progressMetric} onChange={(event) => setDraft((current) => ({ ...current, progressMetric: event.target.value as PlanProgressMetric }))}>
            {METRICS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>

      <div className="phase7-kpi-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
        <NumberField label="План просмотров" value={draft.planViews} onChange={setNumber('planViews')} />
        <NumberField label="План роликов категории" value={draft.planVideos} onChange={setNumber('planVideos')} />
        <NumberField label="Минимальный охват" value={draft.reachViewsMin} onChange={setNumber('reachViewsMin')} />
        <NumberField label="Максимальный охват" value={draft.reachViewsMax} onChange={setNumber('reachViewsMax')} />
        <NumberField label="План кликов" value={draft.planClicks} onChange={setNumber('planClicks')} />
        <NumberField label="План корзин" value={draft.planCart} onChange={setNumber('planCart')} />
        <NumberField label="План заказов" value={draft.planOrders} onChange={setNumber('planOrders')} />
        <NumberField label="План выкупов" value={draft.planBuyouts} onChange={setNumber('planBuyouts')} />
      </div>

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontSize: 11 }}>Ступени бонуса</legend>
        {draft.kpiTiers.map((tier, index) => (
          <div key={tier.level} className="phase10-kpi-tier-grid" style={{ display: 'grid', gridTemplateColumns: 'auto repeat(3, 1fr) auto', gap: 8, alignItems: 'end', marginTop: 6 }}>
            <span className="muted">#{tier.level}</span>
            <NumberField allowZero label={`От · ступень ${tier.level}`} value={tier.thresholdFrom} onChange={(value) => setTier(index, { thresholdFrom: value ?? 0 })} />
            <NumberField allowZero label={`До · ступень ${tier.level}`} value={tier.thresholdTo} onChange={(value) => setTier(index, { thresholdTo: value })} />
            <NumberField allowZero label={`Ставка · ступень ${tier.level}`} value={tier.rate} onChange={(value) => setTier(index, { rate: value ?? 0 })} />
            <button type="button" className="btn sm ghost" onClick={() => setDraft((current) => ({
              ...current,
              kpiTiers: current.kpiTiers.filter((_, tierIndex) => tierIndex !== index).map((item, tierIndex) => ({ ...item, level: tierIndex + 1 })),
            }))}>Удалить ступень</button>
          </div>
        ))}
        <button type="button" className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setDraft((current) => ({
          ...current,
          kpiTiers: [...current.kpiTiers, { level: current.kpiTiers.length + 1, thresholdFrom: 0, thresholdTo: null, rate: 0 }],
        }))}>Добавить ступень</button>
      </fieldset>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {([
          ['showViews', 'Показывать просмотры'],
          ['showClicks', 'Показывать клики'],
          ['showCart', 'Показывать корзины'],
          ['showOrders', 'Показывать заказы'],
          ['showBuyouts', 'Показывать выкупы'],
        ] as const).map(([key, label]) => (
          <label key={key}><input type="checkbox" aria-label={label} checked={draft[key]} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.checked }))} /> {label}</label>
        ))}
        {editing && <label><input type="checkbox" aria-label="Категория активна" checked={draft.isActive} onChange={(event) => setDraft((current) => ({ ...current, isActive: event.target.checked }))} /> Категория активна</label>}
      </div>

      {!hasProgressTarget(draft) && <div role="alert">Задайте цель для выбранной метрики или допустимый план кликов для fallback.</div>}
      <button
        type="button"
        className="btn sm primary"
        disabled={busy || !valid}
        onClick={() => editing
          ? onUpdate(editing.id, { ...writeInput(draft), isActive: draft.isActive })
          : onCreate(writeInput(draft))}
      >
        {editing ? 'Сохранить категорию' : 'Создать категорию'}
      </button>
    </section>
  )
}
