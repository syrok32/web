# Add Creator — Advanced Fields Design

**Date:** 2026-06-24  
**File:** `src/screens/AddFlow.tsx`  
**Scope:** Expand the collapsible "Дополнительно" block in `AppAddName` with four functional feature areas.

---

## Context

The current "Дополнительно" block has placeholder UI: a static curator name, a toggle that saves nothing, a visual-only backfill row, and a "скоро" WB stub. The spec `docs/pages/01-add-creator.md` calls for real working fields.

This design covers all four areas the user confirmed: **Теги, Бэкфилл, WB (артикулы + ключи + A/B), Куратор + Доступ**.

---

## Layout

The collapsible block is kept. Its inner content is reorganised into three labeled sections separated by `<hr>` lines (`border: none; border-top: 1px solid var(--line); margin: 4px 0`):

```
▼ Дополнительно   [settings icon]  Куратор, доступ, теги, бэкфилл, WB
│
├── Команда
│   [Куратор dropdown]   [Доступ radio: Логин/пароль | Инвайт-ссылка]
│
├── Сбор контента
│   [Теги chips input]
│   [toggle] Собрать старый контент → radio: По дате | N последних | Всё
│   [BackfillRow quota bar]
│
└── WB-аналитика
    [Артикулы textarea]   [Ключевые слова input]
    [Режим radio: Только релевантные | Все + разметка (A/B)]
```

---

## State

### Store (extends existing draft)
`store.setDraft({ curator, tags })` — already supported in `store.ts`.  
`store.getDraft()` already returns `{ name, url, curator?, tags? }`.

A new helper `store.allTags(): string[]` is added — returns deduplicated tags from all creators for autocomplete.

### Local React state in `AppAddName`
```ts
const [accessMode, setAccessMode] = useState<'creds' | 'invite'>('creds')
const [backfillEnabled, setBackfillEnabled] = useState(false)
const [backfillMode, setBackfillMode] = useState<'date' | 'count' | 'all'>('date')
const [backfillDate, setBackfillDate] = useState('')
const [backfillCount, setBackfillCount] = useState(50)
const [wbArticles, setWbArticles] = useState('')
const [wbKeywords, setWbKeywords] = useState('')
const [wbMode, setWbMode] = useState<'relevant' | 'all'>('relevant')
const [tagInput, setTagInput] = useState('')
```

These are mock-only — they affect display only (shown in `AppAddParsing` summary if desired) and are not persisted to `Creator` beyond `tags` and `curator`.

---

## Section: Команда

### Куратор
- Dropdown showing avatar + name + chevron (same visual as EditCreatorModal).
- Options from `fbCuratorOpts().filter(([v]) => v !== 'all')`.
- On select: `store.setDraft({ curator: label })`.
- Default: `draft.curator` if already set, otherwise first option from `fbCuratorOpts()`. If list is empty, show "Не назначен" placeholder.

### Доступ
Two radio cards side by side (or stacked on narrow screens):

**«Логин и пароль»** (default):
- When selected, shows generated credentials below:
  - `user@smip.co` (derived from creator name slug, or "creator" if name empty)
  - Password: 12-char random string, hidden by default, eye icon to reveal
  - "Скопировать" button copies `login\npassword` to clipboard

**«Инвайт-ссылка»**:
- Shows `https://app.smip.co/join/<6-char random token>` in a read-only input
- "Скопировать" button, toast on copy

Both are pure frontend mocks. Tokens/passwords generated with `Math.random().toString(36)`.

---

## Section: Сбор контента

### Теги
- Label "Теги · необязательно"
- Same chip-input pattern as `EditCreatorModal`:
  - Text input with comma/enter to add
  - Chips rendered below input, ×-removable
  - Autocomplete dropdown from `store.allTags()` filtered by current input
- On change: `store.setDraft({ tags })`

### Бэкфилл
Toggle row: **«Собрать старый контент»** (label on left, toggle on right).

When **enabled**, a sub-panel animates in below:
```
○ По дате         [date input, default: first day of current month]
○ N последних     [number input 10–500, default: 50]  
○ Всё             [no extra input; shows quota warning if plan = trial]
```

Below the radio group: existing `BackfillRow` component showing quota (`plan="trial" used={14}`).

**Quota warning:** if mode is `'all'` and plan is `'trial'`, show a yellow banner:
```
⚠ Превышает лимит тарифа Trial · Подключите Pro для сбора всего архива
```

---

## Section: WB-аналитика

### Артикулы
- `<textarea>` rows=3, placeholder: `ww12345, 1234567890, ww98765`
- On blur/change: split by `/[\s,;]+/`, validate each token:
  - Valid: matches `/^ww\d+$/` or `/^\d{6,12}$/`
  - Invalid tokens shown as red chips below the textarea: `❌ abc123`
  - Valid count shown: `3 артикула распознано`

### Ключевые слова
- Single-line input, placeholder: `крем для лица, уход за кожей, бьюти`
- Stored in `wbKeywords` string state as-is (no validation needed)

### Режим A/B
Two radio options, horizontal:
- `○ Только релевантные` (default) — only videos that mention the WB article in description/hashtags
- `○ Все + разметка` — collect all videos in period, mark which mentioned articles (A/B analysis)

Label above: "Режим сборки" with a small `?` tooltip: «"Все + разметка" позволяет сравнить видео с упоминанием и без».

---

## Store change: `allTags()`

Add to `store.ts`:
```ts
allTags(): string[] {
  const all = new Set<string>()
  this._creators.forEach(c => c.tags.forEach(t => all.add(t)))
  return [...all].sort()
}
```

---

## Helper: `parseWbArticles(raw: string): { valid: string[]; invalid: string[] }`

Add as a pure function in `AddFlow.tsx`:
```ts
function parseWbArticles(raw: string) {
  const tokens = raw.split(/[\s,;]+/).filter(Boolean)
  const valid: string[] = []
  const invalid: string[] = []
  tokens.forEach(t => (/^ww\d+$/.test(t) || /^\d{6,12}$/.test(t)) ? valid.push(t) : invalid.push(t))
  return { valid, invalid }
}
```

---

## Visual polish

- Section labels: `<div className="upper" style={{ fontSize: 10, color: 'var(--ink-4)', margin: '12px 0 8px' }}>Команда</div>`
- Separators: `<div style={{ borderTop: '1px solid var(--line)', margin: '8px 0' }} />`
- Sub-panel (backfill modes) uses `transition: max-height .2s` or conditional render
- Tooltip on A/B label: `title="..."` attribute, no custom component needed
- "Дополнительно" subtitle updates to: `Команда, теги, сбор контента, WB-аналитика`

---

## Migration of existing code

The current `AppAddName` "Дополнительно" inner content is **fully replaced**:
- `const [access, setAccess] = useState(true)` → removed, replaced by `accessMode` state
- The 2-column grid with static "Софья Митина" curator cell → replaced by Команда section
- The 2-column grid with date picker + `BackfillRow` → replaced by Сбор контента section
- The WB "скоро" stub → replaced by WB-аналитика section

New import added to `AddFlow.tsx`:
```ts
import { fbCuratorOpts } from '@/components/Filters'
import { useToast } from '@/lib/toast'
```

---

## Out of scope

- Daily schedule settings (per spec: global workspace setting, belongs in Settings screen)
- Real backend: quota enforcement, actual token generation, real WB article lookup
- Persisting `backfill` / `wb` fields to `Creator` type (mock only)
- Invite deeplink to Telegram bot (UI shows link, no real integration)
