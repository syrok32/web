# Frontend Completion Plan — Quota · Schedule · Auth UX · Welcome

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the SMIP frontend with: quota system, parsing frequency selector, auth UX improvements (workspace auto-fill, Яндекс OAuth on signup, email verify screen), and a Getting Started page.

**Architecture:** All changes are mock-first (in-memory store + seeded data). Types → store → components → screens. No backend calls change — only the api/client.ts mock layer is updated where needed. The quota system threads through `Billing` in `store.ts` and surfaces in the Shell sidebar, billing page, and AddFlow.

**Tech Stack:** React 18 + TypeScript strict, Vite 5, React Router 6, CSS custom properties (`dark.css`, `dark2.css`, `dark-cabinet.css`), in-memory store (`src/data/store.ts`), `useStore` hook.

## Global Constraints

- No new npm dependencies
- All Russian copy — no English labels in the UI
- Follow existing CSS class conventions: `btn primary lg`, `glass`, `disp`, `num`, `muted`, `upper`, `field`, `input`, etc.
- `Ic` component does NOT accept a `style` prop — wrap in `<span style={...}>` if needed
- `FilterDrop` requires `open: string | null` and `setOpen` props
- No `className="num"` on placeholder inputs — apply mono font only when value is non-empty
- Run `npm run typecheck` after each task; must pass with 0 errors
- Commit after each task with `git add src/... && git commit -m "..."`

---

## Sub-plan A — Auth UX Improvements

### Task A1: Reorder signup fields + workspace auto-fill from email domain

**Files:**
- Modify: `src/screens/Auth.tsx` — `AppSignup` component (lines ~165–299)

**What:** Move email field before workspace. When email loses focus (onBlur), derive workspace name from domain: `team@nordmedia.ru` → `Nord Media`. User can still edit it.

- [ ] **Step 1: Add `deriveWorkspace` helper inside Auth.tsx**

Add above `AppSignup` function:
```ts
function deriveWorkspace(email: string): string {
  const domain = email.split('@')[1] ?? ''
  const name = domain.split('.')[0] ?? ''
  return name.charAt(0).toUpperCase() + name.slice(1)
}
```

- [ ] **Step 2: Reorder fields in AppSignup — email first, workspace second**

In `AppSignup`, swap the two `<div className="field">` blocks so email comes first. Add `onBlur` to email input:
```tsx
<input
  type="email"
  value={email}
  onChange={(e) => setEmail(e.target.value)}
  onBlur={() => { if (!workspace && email) setWorkspace(deriveWorkspace(email)) }}
  placeholder="you@company.ru"
  autoComplete="email"
/>
```
The workspace field below keeps its `onChange`. Add a subtle hint under workspace label: `(заполнится автоматически)` in muted text only when workspace is empty.

- [ ] **Step 3: typecheck**
```bash
npm run typecheck
```
Expected: 0 errors.

- [ ] **Step 4: Commit**
```bash
git add src/screens/Auth.tsx
git commit -m "feat(auth): reorder signup fields, auto-fill workspace from email domain"
```

---

### Task A2: Add Яндекс ID OAuth button to /signup

**Files:**
- Modify: `src/screens/Auth.tsx` — `AppSignup` form

**What:** Add a mock "Войти через Яндекс ID" button at the top of the signup form (above the email field), with an "или" divider below it — exactly like the `/login` screen.

- [ ] **Step 1: Add the button block above the `<form>` in AppSignup**

Insert this JSX block between the header div and `<form>`:
```tsx
<button
  type="button"
  className="btn lg"
  style={{ width: '100%', justifyContent: 'center', marginTop: 28 }}
  onClick={() => toast.info('Яндекс ID — в разработке')}
>
  <TgIcon size={15} />
  Продолжить с Яндекс ID
</button>
<div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '18px 0', color: 'var(--ink-4)', fontSize: 12 }}>
  <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
  или
  <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
</div>
```

- [ ] **Step 2: typecheck + commit**
```bash
npm run typecheck
git add src/screens/Auth.tsx
git commit -m "feat(auth): add Яндекс ID OAuth button to signup"
```

---

### Task A3: Email verify screen `/verify-email`

**Files:**
- Modify: `src/screens/Auth.tsx` — add `AppVerifyEmail` export at end
- Modify: `src/routes.tsx` — add `/verify-email` route
- Modify: `src/screens/Auth.tsx` — `AppSignup.submit()` navigates to `/verify-email` with email in state instead of directly to `/onboarding`

**What:** After signup, show a holding screen: "Письмо отправлено на {email}" with a "Отправить повторно" button (60-second cooldown) and a "Пропустить (демо)" button that goes to `/onboarding`.

- [ ] **Step 1: Change AppSignup navigation on submit**

In `AppSignup.submit()`, replace `navigate('/onboarding')` with:
```ts
navigate('/verify-email', { state: { email, workspace } })
```

- [ ] **Step 2: Add AppVerifyEmail component at bottom of Auth.tsx**

```tsx
export function AppVerifyEmail() {
  const navigate = useNavigate()
  const location = useLocation()
  const { email = 'ваш email' } = (location.state as { email?: string } | null) ?? {}
  const [cooldown, setCooldown] = useState(0)

  const resend = () => {
    setCooldown(60)
    const t = setInterval(() => setCooldown((c) => { if (c <= 1) { clearInterval(t); return 0 } return c - 1 }), 1000)
  }

  return (
    <div className="dk">
      <div className="auth">
        <div className="pane form-side" style={{ justifyContent: 'center' }}>
          <ChromeSmip size={30} />
          <div style={{ marginTop: 64, textAlign: 'center' }}>
            <div style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--accent-soft)', display: 'grid', placeItems: 'center', margin: '0 auto 24px', color: 'var(--accent-2)' }}>
              <Ic n="mail" size={28} />
            </div>
            <h1 className="disp" style={{ fontSize: 36 }}>Проверьте почту</h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 12, maxWidth: '34ch', margin: '12px auto 0' }}>
              Письмо со ссылкой для подтверждения отправлено на <strong style={{ color: 'var(--ink)' }}>{email}</strong>
            </div>
          </div>
          <div style={{ marginTop: 40, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button
              type="button"
              className="btn lg"
              style={{ justifyContent: 'center' }}
              disabled={cooldown > 0}
              onClick={resend}
            >
              {cooldown > 0 ? `Отправить повторно через ${cooldown} сек` : 'Отправить повторно'}
            </button>
            <button
              type="button"
              className="btn primary lg"
              style={{ justifyContent: 'center' }}
              onClick={() => navigate('/onboarding')}
            >
              Пропустить (демо) <Ic n="arrow" size={14} />
            </button>
          </div>
          <div style={{ marginTop: 'auto', paddingTop: 36, fontSize: 13, color: 'var(--ink-3)', textAlign: 'center' }}>
            Не пришло? Проверьте папку «Спам»
          </div>
        </div>
        <div className="pane brand-side">
          <BrandBackdrop />
          <div style={{ position: 'relative', zIndex: 1, margin: 'auto 0' }}>
            <h2 className="disp" style={{ fontSize: 48, maxWidth: '16ch' }}>
              Почти готово — <span className="chrome" style={{ fontSize: 48 }}>один клик</span> в письме
            </h2>
            <div className="muted" style={{ fontSize: 15, marginTop: 18, maxWidth: '38ch' }}>
              После подтверждения вы сразу начнёте добавлять своих первых креаторов.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Add route in routes.tsx**

In `src/routes.tsx`, add import and route:
```ts
import { AppLogin, AppSignup, AppOnboarding, AppCreatorLogin, AppManagerJoin, AppVerifyEmail } from './screens/Auth'
// ...
{ path: '/verify-email', label: 'Подтверждение email', section: '02 · Вход', element: <AppVerifyEmail /> },
```

- [ ] **Step 4: typecheck + commit**
```bash
npm run typecheck
git add src/screens/Auth.tsx src/routes.tsx
git commit -m "feat(auth): add /verify-email screen after signup"
```

---

## Sub-plan B — Quota System

### Task B1: Add quota types and store methods

**Files:**
- Modify: `src/data/types.ts` — extend `Tier`, add `QuotaAction`
- Modify: `src/data/store.ts` — extend `Billing`, add seed quota, add store methods

**What:** Pro = 5 000 credits/month. 1 video parsed = 1 credit. 1 profile discovered = 2 credits. Quota resets monthly. Show used/limit in UI.

- [ ] **Step 1: Add QuotaAction type and quotaLimit to Tier in types.ts**

```ts
export type QuotaAction = 'video' | 'profile' | 'reparse'

// Add to Tier interface (after aiPerMonth):
/** Monthly parse credits. Replaces the old videosPerMonth field in UI. */
quotaLimit: number
```

Also add `quotaLimit` to `Tier` in `src/data/types.ts`. The `videosPerMonth` field stays (it's used in existing tier cards).

- [ ] **Step 2: Add quotaUsed to Billing in store.ts**

In `src/data/store.ts`:
```ts
// Extend Billing interface:
export interface Billing {
  tier: TierKey
  dataLens: boolean
  payment: PaymentMethod
  quotaUsed: number      // credits consumed this month
  quotaLimit: number     // credits allowed this month (from tier)
}

// Update SEED_BILLING:
const SEED_BILLING: Billing = {
  tier: 'pro',
  dataLens: true,
  payment: { kind: 'card', label: '4402' },
  quotaUsed: 1_847,
  quotaLimit: 5_000,
}
```

- [ ] **Step 3: Add quota store methods**

```ts
// Quota cost per action
const QUOTA_COST: Record<string, number> = { video: 1, profile: 2, reparse: 1 }

// Add to the store object:
getQuota(): { used: number; limit: number; pct: number } {
  const { quotaUsed: used, quotaLimit: limit } = billing
  return { used, limit, pct: limit > 0 ? Math.round((used / limit) * 100) : 0 }
},
consumeQuota(action: 'video' | 'profile' | 'reparse', count = 1): boolean {
  const cost = (QUOTA_COST[action] ?? 1) * count
  if (billing.quotaUsed + cost > billing.quotaLimit) return false
  billing = { ...billing, quotaUsed: billing.quotaUsed + cost }
  emit()
  return true
},
resetQuota(): void {
  billing = { ...billing, quotaUsed: 0 }
  emit()
},
```

- [ ] **Step 4: typecheck + commit**
```bash
npm run typecheck
git add src/data/types.ts src/data/store.ts
git commit -m "feat(quota): add QuotaAction type and quota tracking to Billing store"
```

---

### Task B2: QuotaGauge component

**Files:**
- Modify: `src/components/Mvp.tsx` — add `QuotaGauge` export

**What:** Compact horizontal bar showing `X / Y кред.` with percentage. Color: green < 70%, yellow 70-90%, red > 90%.

- [ ] **Step 1: Add QuotaGauge to Mvp.tsx**

Add at end of Mvp.tsx:
```tsx
export function QuotaGauge() {
  const billing = useStore(() => store.getBilling())
  const { used, limit, pct } = store.getQuota()
  const color = pct >= 90 ? 'var(--red, #ff6b6b)' : pct >= 70 ? '#f2c94c' : 'var(--accent-2)'
  const fmt2 = (n: number) => n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'K' : String(n)
  return (
    <div style={{ padding: '10px 16px 12px', borderTop: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ fontSize: 11, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Квота</span>
        <span className="num" style={{ fontSize: 11, color: pct >= 70 ? color : 'var(--ink-3)' }}>
          {fmt2(used)} / {fmt2(limit)}
        </span>
      </div>
      <div style={{ height: 5, borderRadius: 999, background: 'var(--line-2)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.min(pct, 100)}%`, borderRadius: 999, background: color, transition: 'width 0.4s' }} />
      </div>
      {pct >= 90 && (
        <div style={{ fontSize: 10, color: color, marginTop: 5 }}>
          Квота почти исчерпана — обновите тариф
        </div>
      )}
    </div>
  )
}
```

Note: `useStore` and `store` are already imported at the top of Mvp.tsx.

- [ ] **Step 2: typecheck + commit**
```bash
npm run typecheck
git add src/components/Mvp.tsx
git commit -m "feat(quota): add QuotaGauge component"
```

---

### Task B3: Wire QuotaGauge into Shell sidebar

**Files:**
- Modify: `src/components/Shell.tsx` — add QuotaGauge above the user card

**What:** In `Shell` (team role only), show `QuotaGauge` between the nav and the user card at the bottom of the sidebar.

- [ ] **Step 1: Import QuotaGauge in Shell.tsx**

At top of Shell.tsx, add to existing imports from `@/components/Mvp`:
```ts
import { QuotaGauge } from '@/components/Mvp'
```

- [ ] **Step 2: Add QuotaGauge above the user card in Shell sidebar**

Find the `<UserCard>` render inside Shell's sidebar. Add `<QuotaGauge />` just above it, wrapped in `{user?.role === 'team' && <QuotaGauge />}`.

- [ ] **Step 3: typecheck + commit**
```bash
npm run typecheck
git add src/components/Shell.tsx
git commit -m "feat(quota): show QuotaGauge in Shell sidebar"
```

---

### Task B4: Quota breakdown on Billing page

**Files:**
- Modify: `src/screens/Account.tsx` — `AppBilling` component, add quota section

**What:** In the billing page, above the tier cards, add a "Квота этого месяца" card showing the bar, used/total, and a breakdown table: Видео (1 кред. × N), Профили (2 кред. × N).

- [ ] **Step 1: Add quota section in AppBilling**

Find `AppBilling` in Account.tsx. After the `<Topstrip>` and before the tier cards section, add:

```tsx
const quota = store.getQuota()
const quotaColor = quota.pct >= 90 ? 'var(--red, #ff6b6b)' : quota.pct >= 70 ? '#f2c94c' : 'var(--accent-2)'

// JSX block to insert:
<div className="glass" style={{ padding: 24, marginBottom: 24 }}>
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
    <div>
      <div className="upper" style={{ fontSize: 11, marginBottom: 6 }}>Квота этого месяца</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <span className="disp" style={{ fontSize: 32 }}>{quota.used.toLocaleString('ru')}</span>
        <span className="muted" style={{ fontSize: 14 }}>/ {quota.limit.toLocaleString('ru')} кредитов</span>
      </div>
    </div>
    <span style={{ padding: '3px 10px', borderRadius: 999, background: quota.pct >= 70 ? quotaColor + '22' : 'var(--accent-soft)', color: quota.pct >= 70 ? quotaColor : 'var(--accent-2)', fontSize: 12, fontWeight: 600 }}>
      {quota.pct}%
    </span>
  </div>
  <div style={{ height: 8, borderRadius: 999, background: 'var(--line-2)', overflow: 'hidden', marginBottom: 20 }}>
    <div style={{ height: '100%', width: `${Math.min(quota.pct, 100)}%`, borderRadius: 999, background: quotaColor, transition: 'width 0.4s' }} />
  </div>
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
    {([
      ['Видео', '1 кред. × 1 847', quota.used],
      ['Профили', '2 кред. × 0', 0],
      ['Осталось', String(quota.limit - quota.used) + ' кред.', quota.limit - quota.used],
    ] as [string, string, number][]).map(([l, sub, v]) => (
      <div key={l} style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '12px 14px' }}>
        <div className="muted" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{l}</div>
        <div className="num" style={{ fontSize: 20, fontWeight: 700 }}>{v.toLocaleString('ru')}</div>
        <div className="muted" style={{ fontSize: 10, marginTop: 3 }}>{sub}</div>
      </div>
    ))}
  </div>
</div>
```

- [ ] **Step 2: Add store import to Account.tsx if not already imported**

`store` is already imported in Account.tsx (line 17). No change needed.

- [ ] **Step 3: typecheck + commit**
```bash
npm run typecheck
git add src/screens/Account.tsx
git commit -m "feat(quota): add quota breakdown section to billing page"
```

---

### Task B5: Show credit estimate in AddFlow

**Files:**
- Modify: `src/screens/AddFlow.tsx` — step 1 footer, show estimate

**What:** In step 1 of AddFlow, below the MultiLinkInput, show a compact estimate: "~2 профиля · ~60–120 видео · ≈ 64–124 кредита".

- [ ] **Step 1: Add estimate in AddFlow step 1**

In AddFlow step 1, find the links state (it already has parsed link count). Add below the `MultiLinkInput`:

```tsx
{links.filter(l => l.platform).length > 0 && (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 10, background: 'var(--accent-soft)', color: 'var(--accent-2)', fontSize: 12 }}>
    <Ic n="sparkle" size={13} />
    <span>
      ~{links.filter(l => l.platform).length * 2} кред. на профили · ~30–60 кред. на видео
      <span className="muted" style={{ marginLeft: 6 }}>
        (1 видео = 1 кред.)
      </span>
    </span>
  </div>
)}
```

- [ ] **Step 2: typecheck + commit**
```bash
npm run typecheck
git add src/screens/AddFlow.tsx
git commit -m "feat(quota): show credit estimate in AddFlow step 1"
```

---

## Sub-plan C — Parsing Frequency + Getting Started

### Task C1: Add frequency field to Schedule type + store

**Files:**
- Modify: `src/data/types.ts` — extend `Schedule`
- Modify: `src/data/store.ts` — update seed schedule

**What:** Add `frequency: 'daily' | 'weekly' | 'manual'` to `Schedule`. Default: `'daily'`.

- [ ] **Step 1: Extend Schedule type**

In `src/data/types.ts`, update `Schedule`:
```ts
export interface Schedule {
  enabled: boolean
  time: string
  perDay: number
  days: number[]
  frequency: 'daily' | 'weekly' | 'manual'
}
```

- [ ] **Step 2: Update seed schedule in store.ts**

```ts
const DEFAULT_SCHEDULE: Schedule = { enabled: true, time: '06:00', perDay: 30, days: [0, 1, 2, 3, 4], frequency: 'daily' }
```

- [ ] **Step 3: typecheck + commit**
```bash
npm run typecheck
git add src/data/types.ts src/data/store.ts
git commit -m "feat(schedule): add frequency field to Schedule type"
```

---

### Task C2: Add frequency selector in AddFlow step 2

**Files:**
- Modify: `src/screens/AddFlow.tsx` — step 2 schedule/content SubSection

**What:** In AddFlow step 2, in the "Сбор контента" SubSection, add a "Частота обновления" radio group (Ежедневно / Еженедельно / Вручную) as a new field before the BackfillRow toggle.

- [ ] **Step 1: Add frequency state to AddFlow**

```tsx
const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'manual'>('daily')
```

- [ ] **Step 2: Add frequency radio group JSX**

In step 2, inside the "Сбор контента" SubSection, add before the backfill toggle:

```tsx
<div>
  <div style={{ fontSize: 12, color: 'var(--ink-3)', marginBottom: 8 }}>Частота обновления</div>
  <div style={{ display: 'flex', gap: 8 }}>
    {([['daily', 'Ежедневно'], ['weekly', 'Еженедельно'], ['manual', 'Вручную']] as const).map(([val, label]) => (
      <label key={val} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, border: `1px solid ${frequency === val ? 'var(--accent-2)' : 'var(--line-2)'}`, cursor: 'pointer', fontSize: 13, background: frequency === val ? 'var(--accent-soft)' : undefined, color: frequency === val ? 'var(--accent-2)' : 'var(--ink-3)', transition: 'all .15s' }}>
        <input type="radio" name="add-frequency" value={val} checked={frequency === val} onChange={() => setFrequency(val)} style={{ display: 'none' }} />
        {label}
      </label>
    ))}
  </div>
</div>
```

- [ ] **Step 3: typecheck + commit**
```bash
npm run typecheck
git add src/screens/AddFlow.tsx
git commit -m "feat(schedule): add frequency selector in AddFlow step 2"
```

---

### Task C3: Getting Started / Welcome page

**Files:**
- Create: `src/screens/Welcome.tsx`
- Modify: `src/routes.tsx` — add `/app/welcome` route
- Modify: `src/components/Shell.tsx` — add nav item "Начало работы"

**What:** A friendly `/app/welcome` screen with 3 checklist steps: add first creator → invite team → connect Telegram. Each step has a CTA button linking to the relevant screen. Shows progress (how many steps done).

- [ ] **Step 1: Create Welcome.tsx**

```tsx
// Welcome.tsx — Getting Started guide for new workspaces.

import { useNavigate } from 'react-router-dom'
import { CREATORS } from '@/data'
import { Shell, Topstrip } from '@/components/Shell'
import { Ic } from '@/components/ui'

interface Step {
  id: string
  title: string
  desc: string
  cta: string
  href: string
  done: boolean
  icon: string
}

export function AppWelcome() {
  const navigate = useNavigate()
  const hasCreator = CREATORS.length > 0

  const steps: Step[] = [
    {
      id: 'creator',
      title: 'Добавьте первого креатора',
      desc: 'Вставьте ссылку на профиль — площадка определится автоматически. Парсинг запустится сразу.',
      cta: 'Добавить креатора',
      href: '/app/creators/add',
      done: hasCreator,
      icon: 'users',
    },
    {
      id: 'team',
      title: 'Пригласите команду',
      desc: 'Создайте пригласительную ссылку для менеджера или отправьте инвайт креатору — он получит PIN для входа в свой портал.',
      cta: 'Перейти в Команду',
      href: '/app/team',
      done: false,
      icon: 'user',
    },
    {
      id: 'tg',
      title: 'Подключите Telegram',
      desc: 'Получайте уведомления о новых видео и изменениях в метриках прямо в Telegram.',
      cta: 'Настроить уведомления',
      href: '/app/settings',
      done: false,
      icon: 'zap',
    },
  ]

  const doneCount = steps.filter((s) => s.done).length

  return (
    <Shell active="welcome">
      <Topstrip />
      <div style={{ maxWidth: 680 }}>
        <div className="upper" style={{ marginBottom: 12 }}>Начало работы</div>
        <h1 className="disp" style={{ fontSize: 32, marginBottom: 8 }}>
          Добро пожаловать в SMIP
        </h1>
        <div className="muted" style={{ fontSize: 14, marginBottom: 32 }}>
          {doneCount === 0
            ? 'Три шага — и вы готовы к работе.'
            : doneCount === steps.length
            ? 'Всё готово — пространство настроено!'
            : `Выполнено ${doneCount} из ${steps.length} шагов`}
        </div>

        {/* Progress bar */}
        <div style={{ height: 6, borderRadius: 999, background: 'var(--line-2)', overflow: 'hidden', marginBottom: 32 }}>
          <div style={{ height: '100%', width: `${Math.round((doneCount / steps.length) * 100)}%`, borderRadius: 999, background: 'var(--accent-2)', transition: 'width 0.4s' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {steps.map((step, i) => (
            <div
              key={step.id}
              className="glass"
              style={{ padding: 24, display: 'flex', gap: 20, alignItems: 'flex-start', opacity: step.done ? 0.6 : 1, transition: 'opacity .2s' }}
            >
              <div style={{ width: 44, height: 44, borderRadius: 12, background: step.done ? 'var(--green-soft, rgba(32,214,123,.12))' : 'var(--accent-soft)', display: 'grid', placeItems: 'center', color: step.done ? 'var(--green, #20d67b)' : 'var(--accent-2)', flex: '0 0 auto' }}>
                {step.done ? <Ic n="check" size={20} /> : <Ic n={step.icon} size={20} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <span style={{ fontSize: 11, color: 'var(--ink-4)', fontVariantNumeric: 'tabular-nums' }}>Шаг {i + 1}</span>
                  {step.done && <span style={{ fontSize: 11, color: 'var(--green, #20d67b)', fontWeight: 600 }}>Готово</span>}
                </div>
                <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 6 }}>{step.title}</div>
                <div className="muted" style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 16 }}>{step.desc}</div>
                {!step.done && (
                  <button
                    type="button"
                    className="btn primary"
                    style={{ fontSize: 13 }}
                    onClick={() => navigate(step.href)}
                  >
                    {step.cta} <Ic n="arrow" size={13} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Quick tips */}
        <div className="glass" style={{ padding: 20, marginTop: 24 }}>
          <div className="upper" style={{ fontSize: 11, marginBottom: 14 }}>Советы</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              ['link', 'Вставляйте несколько ссылок сразу — по одной строке на каждую платформу'],
              ['chart', 'DataLens показывает агрегированную аналитику по всем креаторам'],
              ['sparkle', 'Квота Pro — 5 000 кредитов/мес. Один видос = 1 кредит'],
            ].map(([ic, text]) => (
              <div key={ic} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span style={{ color: 'var(--accent-2)', flex: '0 0 auto', marginTop: 1 }}><Ic n={ic} size={14} /></span>
                <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Shell>
  )
}
```

- [ ] **Step 2: Add route in routes.tsx**

```ts
import { AppWelcome } from './screens/Welcome'
// ...
{ path: '/app/welcome', label: 'Начало работы', section: '03 · Кабинет', element: <AppWelcome /> },
```

- [ ] **Step 3: Add nav item in Shell.tsx**

In the `NAV` array, add as first item in "Рабочая область" group:
```ts
{ id: 'welcome', ic: 'sparkle', l: 'Начало работы' },
```

In `NAV_ROUTES`:
```ts
welcome: '/app/welcome',
```

- [ ] **Step 4: typecheck + commit**
```bash
npm run typecheck
git add src/screens/Welcome.tsx src/routes.tsx src/components/Shell.tsx
git commit -m "feat: add Getting Started / Welcome page at /app/welcome"
```

---

## Sub-plan D — Design Fixes (from full-page review)

Found issues from automated screenshot review:
- `/app/datalens` — "Контакты по медиа-эффективности" section has empty rows (no mock data)
- `/app/analytics/curators` — trend spark in detail panel is barely visible (flat data → no apparent line)

### Task D1: DataLens — seed "Контакты" rows

**Files:**
- Modify: `src/screens/DataLens.tsx` — find the "Контакты по медиа-эффективности" section and ensure it renders mock rows

Read DataLens.tsx to find the section. It likely renders `WORKERS` or a similar mock array. If the array is empty or the section has no data variable wired, add seed data directly in the component (5–6 rows, same structure as the existing mock).

- [ ] **Step 1: Read DataLens.tsx to find the contacts section**
```bash
grep -n "Контакты\|contacts\|media" src/screens/DataLens.tsx | head -20
```

- [ ] **Step 2: Wire or seed data for the section**

If the section iterates an empty array, add inline seed:
```tsx
const CONTACTS_SEED = [
  { name: 'Марина Лебедева', role: 'SMM-директор', reach: '11М', er: '5,9%', pl: 'TT' as const },
  { name: 'Игорь Соколов',   role: 'Контент-менеджер', reach: '4,1М', er: '4,2%', pl: 'YT' as const },
  { name: 'Алина Веденеева', role: 'Куратор',          reach: '2,6М', er: '6,1%', pl: 'IG' as const },
  { name: 'Дима Лосев',      role: 'Топ-креатор',      reach: '8,4М', er: '7,8%', pl: 'TT' as const },
  { name: 'Соня Туркина',    role: 'Криэтор',          reach: '2,1М', er: '5,2%', pl: 'IG' as const },
]
```

- [ ] **Step 3: typecheck + commit**
```bash
npm run typecheck
git add src/screens/DataLens.tsx
git commit -m "fix(datalens): seed Контакты по медиа-эффективности rows"
```

---

### Task D2: CuratorAnalytics — make trend chart visible

**Files:**
- Modify: `src/screens/CuratorAnalytics.tsx` — `sumTrends` + Spark props

**What:** The trend data from sumTrends is correct but values are large absolute numbers (11M, 4M…) — the Spark component renders them but the variance is too small relative to the max, making the line appear flat. Normalize the data to 0–100 scale before passing to Spark.

- [ ] **Step 1: Normalize trend data in CuratorAnalytics**

In `useCuratorStats`, after computing `trend: sumTrends(cs.map((c) => c.trend))`, add normalization in the detail panel render (not in the hook, to preserve raw data for other uses):

```tsx
// Inside the detail panel render, replace:
<Spark data={detail.trend} h={48} color="var(--accent-2)" />

// With:
{(() => {
  const max = Math.max(...detail.trend, 1)
  const normalized = detail.trend.map(v => Math.round((v / max) * 100))
  return <Spark data={normalized} h={52} color="var(--accent-2)" />
})()}
```

- [ ] **Step 2: typecheck + commit**
```bash
npm run typecheck
git add src/screens/CuratorAnalytics.tsx
git commit -m "fix(curators): normalize trend data for visible Spark chart"
```

---

## Execution Order

Tasks are independent within each sub-plan. Recommended order:

1. **B1 → B2 → B3 → B4 → B5** (quota system — threads through all layers)
2. **A1 → A2 → A3** (auth improvements)
3. **C1 → C2 → C3** (schedule + welcome page)
4. **D1** (design fixes after screenshot review)

Run `npm run typecheck` between each task. Each commit is self-contained and rollback-safe.
