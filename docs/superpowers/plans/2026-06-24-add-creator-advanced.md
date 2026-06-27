# Add Creator — Advanced Fields Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand the "Дополнительно" block in `AppAddName` with four working feature areas: real curator dropdown, dual access mode (creds/invite), tag chip input, backfill toggle with modes, and WB articles/keywords/A-B mode.

**Architecture:** All new UI lives in `AddFlow.tsx`. The "Дополнительно" inner content is replaced with three labeled sections (Команда / Сбор контента / WB-аналитика). `store.ts` gets `allTags()` and the `CreatorDraft` type is extended with `curator` and `tags`. Backfill and WB state stay local to `AppAddName` (mock-only, no backend persistence beyond `creator.tags` and `creator.curator`).

**Tech Stack:** React 18, TypeScript strict, Vite 5 — no new dependencies. Typecheck via `npm run typecheck`. Visual testing via dev server at `http://localhost:5174`.

## Global Constraints

- No new npm packages
- Follow existing style tokens (`var(--accent)`, `var(--fill-1)`, `var(--line-3)`, etc.)
- All new state is local `useState` in `AppAddName` except `tags` and `curator` which go through `store.setDraft()`
- `INPUT_STYLE` already defined in `AddFlow.tsx` — reuse it
- `fbCuratorOpts()` reads from static `CREATORS` mock — returns `[['all','Все кураторы'], ['Алина Горелова','Алина Горелова'], ...]`

---

### Task 1: Extend `CreatorDraft` + add `store.allTags()`

**Files:**
- Modify: `src/data/store.ts` (lines 82–88, 240–251, and the `store` object)

**Interfaces:**
- Produces: `store.allTags(): string[]` — deduplicated sorted tags from all live creators
- Produces: `CreatorDraft` with optional `curator?: string` and `tags?: string[]`
- Produces: `createFromDraft()` passes `curator` and `tags` to `buildCreator()`

- [ ] **Step 1: Extend `CreatorDraft` interface**

In `src/data/store.ts`, replace lines 82–88:

```ts
export interface CreatorDraft {
  name: string
  surname: string
  url: string
  curator?: string
  tags?: string[]
}
```

- [ ] **Step 2: Update `createFromDraft()` to pass curator and tags**

In `src/data/store.ts`, replace `createFromDraft()` (lines 240–251):

```ts
createFromDraft(): Creator {
  const name = [draft.name, draft.surname].filter(Boolean).join(' ').trim() || 'Новый креатор'
  const parsed = parseLinks(draft.url)
  const plats = Array.from(new Set(parsed.map((p) => p.platform).filter((p): p is Platform => p !== null)))
  const firstHandle = parsed.find((p) => p.handle)?.handle
  const c = buildCreator({
    name,
    handle: deriveHandle(firstHandle || draft.url, name),
    plats,
    curator: draft.curator,
    tags: draft.tags,
  })
  creators = [c, ...creators]
  lastCreated = c
  draft = { name: '', surname: '', url: '' }
  emit()
  return c
},
```

- [ ] **Step 3: Add `allTags()` to the store object**

Inside the `export const store = { ... }` object in `src/data/store.ts`, add after `getCreator`:

```ts
allTags(): string[] {
  const all = new Set<string>()
  creators.forEach((c) => c.tags.forEach((t) => all.add(t)))
  return [...all].sort()
},
```

- [ ] **Step 4: Typecheck**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/data/store.ts
git commit -m "feat: extend CreatorDraft with curator/tags + add store.allTags()"
```

---

### Task 2: Команда section — curator dropdown + dual access mode

**Files:**
- Modify: `src/screens/AddFlow.tsx`

**Interfaces:**
- Consumes: `fbCuratorOpts()` from `@/components/Filters` — `Opt[]` = `[string, string][]`
- Consumes: `useToast()` from `@/lib/toast` — `{ success(msg: string): void }`
- Consumes: `store.setDraft({ curator })` — already supported after Task 1
- Consumes: `draft.curator` — optional string

- [ ] **Step 1: Add new imports**

In `src/screens/AddFlow.tsx`, replace the existing import block at the top with:

```ts
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Av, Ic, Plat } from '@/components/ui'
import { BackfillRow } from '@/components/Mvp'
import { MultiLinkInput } from '@/components/MultiLinkInput'
import { AppCreators } from './Creators'
import { store, parseLinks } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { fbCuratorOpts } from '@/components/Filters'
import { useToast } from '@/lib/toast'
```

- [ ] **Step 2: Replace state and add new local state in `AppAddName`**

In `AppAddName`, replace:
```ts
const [adv, setAdv] = useState(false)
const [access, setAccess] = useState(true)
```

with:

```ts
const toast = useToast()
const [adv, setAdv] = useState(false)
// Команда
const [accessMode, setAccessMode] = useState<'creds' | 'invite'>('creds')
const [showPass, setShowPass] = useState(false)
const [credPass] = useState(() => Math.random().toString(36).slice(2, 8) + 'X' + Math.random().toString(36).slice(2, 4).toUpperCase())
const [inviteToken] = useState(() => Math.random().toString(36).slice(2, 8))
// Сбор контента
const [tagInput, setTagInput] = useState('')
const [tagSuggestions] = useState<string[]>(() => store.allTags())
const [backfillEnabled, setBackfillEnabled] = useState(false)
const [backfillMode, setBackfillMode] = useState<'date' | 'count' | 'all'>('date')
const [backfillDate, setBackfillDate] = useState(monthStart)
const [backfillCount, setBackfillCount] = useState(50)
// WB
const [wbRaw, setWbRaw] = useState('')
const [wbKeywords, setWbKeywords] = useState('')
const [wbMode, setWbMode] = useState<'relevant' | 'all'>('relevant')
```

- [ ] **Step 3: Add `parseWbArticles` helper above `AppAddName`**

Add this pure function before the `AppAddName` function definition:

```ts
function parseWbArticles(raw: string): { valid: string[]; invalid: string[] } {
  const tokens = raw.split(/[\s,;]+/).filter(Boolean)
  const valid: string[] = []
  const invalid: string[] = []
  tokens.forEach((t) => (/^ww\d+$/.test(t) || /^\d{6,12}$/.test(t) ? valid.push(t) : invalid.push(t)))
  return { valid, invalid }
}
```

- [ ] **Step 4: Compute derived values inside `AppAddName`**

Add these after the existing `const canSubmit` / `monthStart` lines:

```ts
const curatorOpts = fbCuratorOpts().filter(([v]) => v !== 'all')
const credLogin = (draft.name.trim().toLowerCase().replace(/\s+/g, '.') || 'creator') + '@smip.co'
const { valid: wbValid, invalid: wbInvalid } = parseWbArticles(wbRaw)
```

- [ ] **Step 5: Update the "Дополнительно" button subtitle text**

Replace:
```tsx
<div className="muted" style={{ fontSize: 11, marginTop: 2 }}>Куратор, доступ креатора, дата, WB-артикулы</div>
```

with:
```tsx
<div className="muted" style={{ fontSize: 11, marginTop: 2 }}>Команда, теги, сбор контента, WB-аналитика</div>
```

- [ ] **Step 6: Replace the entire `{adv && (...)}` content**

Replace the existing `{adv && (` ... `)}` block (lines 133–186 in AddFlow.tsx) with:

```tsx
{adv && (
  <div style={{ padding: '4px 16px 16px', display: 'flex', flexDirection: 'column', borderTop: '1px solid var(--line)' }}>

    {/* ── Команда ── */}
    <div className="upper" style={{ fontSize: 10, color: 'var(--ink-4)', margin: '14px 0 10px' }}>Команда</div>

    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
      {/* Куратор */}
      <div>
        <div className="upper" style={{ fontSize: 10, marginBottom: 6 }}>Куратор</div>
        <div style={{ position: 'relative' }}>
          <div style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Av name={draft.curator || curatorOpts[0]?.[1] || ''} size={22} />
          </div>
          <select
            value={draft.curator || curatorOpts[0]?.[1] || ''}
            onChange={(e) => store.setDraft({ curator: e.target.value })}
            style={{ ...INPUT_STYLE, padding: '11px 14px 11px 44px', fontSize: 13, appearance: 'none' as const, cursor: 'pointer' }}
          >
            {curatorOpts.length === 0 && <option value="">Не назначен</option>}
            {curatorOpts.map(([, label]) => (
              <option key={label} value={label}>{label}</option>
            ))}
          </select>
          <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--ink-4)' }}>
            <Ic n="chevDn" size={13} />
          </span>
        </div>
      </div>

      {/* Доступ */}
      <div>
        <div className="upper" style={{ fontSize: 10, marginBottom: 6 }}>Доступ креатора</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {(['creds', 'invite'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setAccessMode(mode)}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4,
                padding: '9px 11px', borderRadius: 10,
                border: `1px solid ${accessMode === mode ? 'var(--accent)' : 'var(--line-3)'}`,
                background: accessMode === mode ? 'var(--accent-soft)' : 'var(--fill-1)',
                cursor: 'pointer', color: 'var(--ink)', textAlign: 'left' as const,
              }}
            >
              <Ic n={mode === 'creds' ? 'user' : 'link'} size={13} />
              <span style={{ fontSize: 11, fontWeight: 500 }}>{mode === 'creds' ? 'Логин/пароль' : 'Инвайт-ссылка'}</span>
            </button>
          ))}
        </div>
      </div>
    </div>

    {/* Credentials / invite display */}
    {accessMode === 'creds' && (
      <div style={{ marginTop: 8, padding: '10px 13px', borderRadius: 10, background: 'var(--fill-2)', border: '1px solid var(--line-3)' }}>
        <div style={{ fontSize: 12, color: 'var(--ink-3)', marginBottom: 6 }}>{credLogin}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="num" style={{ fontSize: 12, flex: 1, letterSpacing: 1 }}>
            {showPass ? credPass : '••••••••'}
          </span>
          <button type="button" className="iconbtn" style={{ width: 26, height: 26 }} onClick={() => setShowPass((v) => !v)} aria-label={showPass ? 'Скрыть' : 'Показать'}>
            <Ic n={showPass ? 'eyeoff' : 'eye'} size={13} />
          </button>
          <button
            type="button" className="iconbtn" style={{ width: 26, height: 26 }}
            onClick={() => { navigator.clipboard.writeText(credLogin + '\n' + credPass); toast.success('Скопировано') }}
            aria-label="Скопировать"
          >
            <Ic n="copy" size={13} />
          </button>
        </div>
      </div>
    )}
    {accessMode === 'invite' && (
      <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          readOnly
          value={`https://app.smip.co/join/${inviteToken}`}
          style={{ ...INPUT_STYLE, padding: '9px 12px', fontSize: 12, flex: 1 }}
        />
        <button
          type="button" className="iconbtn" style={{ width: 34, height: 34, flex: '0 0 auto' }}
          onClick={() => { navigator.clipboard.writeText(`https://app.smip.co/join/${inviteToken}`); toast.success('Ссылка скопирована') }}
          aria-label="Скопировать"
        >
          <Ic n="copy" size={14} />
        </button>
      </div>
    )}

    {/* ── Сбор контента ── */}
    <div style={{ borderTop: '1px solid var(--line)', margin: '14px 0 0' }} />
    <div className="upper" style={{ fontSize: 10, color: 'var(--ink-4)', margin: '10px 0 10px' }}>Сбор контента</div>

    {/* Теги */}
    <div style={{ marginBottom: 12 }}>
      <div className="upper" style={{ fontSize: 10, marginBottom: 6 }}>
        Теги <span style={{ color: 'var(--ink-4)', textTransform: 'none', letterSpacing: 0 }}>· необязательно</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, padding: '9px 12px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)', minHeight: 40 }}>
        {(draft.tags ?? []).map((t) => (
          <span key={t} className="chip" style={{ height: 22, fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {t}
            <button
              type="button"
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--ink-4)', lineHeight: 1, fontSize: 13 }}
              onClick={() => store.setDraft({ tags: (draft.tags ?? []).filter((x) => x !== t) })}
            >×</button>
          </span>
        ))}
        <input
          value={tagInput}
          onChange={(e) => setTagInput(e.target.value)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ',') && tagInput.trim()) {
              e.preventDefault()
              const tag = tagInput.trim().replace(/,+$/, '')
              if (tag && !(draft.tags ?? []).includes(tag)) store.setDraft({ tags: [...(draft.tags ?? []), tag] })
              setTagInput('')
            }
          }}
          placeholder={(draft.tags ?? []).length === 0 ? 'Тег, Enter для добавления…' : ''}
          style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: 12, minWidth: 100, flex: 1, color: 'var(--ink)', padding: '2px 0' }}
        />
      </div>
      {tagInput.length > 0 && tagSuggestions.filter((s) => s.toLowerCase().includes(tagInput.toLowerCase()) && !(draft.tags ?? []).includes(s)).length > 0 && (
        <div style={{ marginTop: 3, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden', position: 'relative', zIndex: 10 }}>
          {tagSuggestions
            .filter((s) => s.toLowerCase().includes(tagInput.toLowerCase()) && !(draft.tags ?? []).includes(s))
            .slice(0, 5)
            .map((s) => (
              <button
                key={s}
                type="button"
                style={{ width: '100%', textAlign: 'left' as const, padding: '8px 12px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: 'var(--ink-2)' }}
                onClick={() => { store.setDraft({ tags: [...(draft.tags ?? []), s] }); setTagInput('') }}
              >{s}</button>
            ))}
        </div>
      )}
    </div>

    {/* Бэкфилл */}
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '11px 13px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)' }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 500 }}>Собрать старый контент</div>
          <div className="muted" style={{ fontSize: 11, marginTop: 1 }}>Бэкфилл за прошлые периоды</div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={backfillEnabled}
          onClick={() => setBackfillEnabled((v) => !v)}
          style={{ position: 'relative', width: 36, height: 20, borderRadius: 999, border: 'none', padding: 0, cursor: 'pointer', flex: '0 0 auto', background: backfillEnabled ? 'var(--accent)' : 'var(--fill-3)', transition: 'background .2s' }}
        >
          <span style={{ position: 'absolute', top: 2.5, left: backfillEnabled ? 18 : 2.5, width: 15, height: 15, borderRadius: 999, background: backfillEnabled ? '#06231D' : 'var(--ink-3)', transition: 'left .2s' }} />
        </button>
      </div>
      {backfillEnabled && (
        <div style={{ marginTop: 6, padding: '12px 13px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {(['date', 'count', 'all'] as const).map((mode) => (
            <label key={mode} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13 }}>
              <input type="radio" name="backfill-mode" checked={backfillMode === mode} onChange={() => setBackfillMode(mode)} style={{ accentColor: 'var(--accent)' }} />
              <span>{mode === 'date' ? 'По дате' : mode === 'count' ? 'N последних публикаций' : 'Всё'}</span>
              {mode === 'date' && backfillMode === 'date' && (
                <input
                  type="date"
                  value={backfillDate}
                  onChange={(e) => setBackfillDate(e.target.value)}
                  style={{ marginLeft: 'auto', fontSize: 12, padding: '3px 8px', borderRadius: 6, border: '1px solid var(--line-3)', background: 'var(--fill-2)', color: 'var(--ink)' }}
                />
              )}
              {mode === 'count' && backfillMode === 'count' && (
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={backfillCount}
                  onChange={(e) => setBackfillCount(Number(e.target.value))}
                  style={{ width: 70, marginLeft: 'auto', fontSize: 12, padding: '3px 8px', borderRadius: 6, border: '1px solid var(--line-3)', background: 'var(--fill-2)', color: 'var(--ink)', textAlign: 'right' as const }}
                />
              )}
            </label>
          ))}
          {backfillMode === 'all' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: 'rgba(255,180,0,0.08)', border: '1px solid rgba(255,180,0,0.25)', fontSize: 12, color: 'var(--warn)' }}>
              <Ic n="alert" size={13} />
              Превышает лимит тарифа Trial · Подключите Pro для сбора всего архива
            </div>
          )}
        </div>
      )}
      <div style={{ marginTop: 8 }}>
        <BackfillRow plan="trial" used={14} />
      </div>
    </div>

    {/* ── WB-аналитика ── */}
    <div style={{ borderTop: '1px solid var(--line)', margin: '14px 0 0' }} />
    <div className="upper" style={{ fontSize: 10, color: 'var(--ink-4)', margin: '10px 0 10px' }}>WB-аналитика</div>

    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Артикулы */}
      <div>
        <div className="upper" style={{ fontSize: 10, marginBottom: 6 }}>Артикулы WB</div>
        <textarea
          rows={3}
          value={wbRaw}
          onChange={(e) => setWbRaw(e.target.value)}
          placeholder="ww12345, 1234567890, ww98765"
          style={{ ...INPUT_STYLE, resize: 'vertical' as const, fontFamily: 'monospace', fontSize: 12, padding: '10px 13px' }}
        />
        {wbRaw.trim().length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6, alignItems: 'center' }}>
            {wbValid.map((a) => (
              <span key={a} className="chip accent" style={{ height: 20, fontSize: 10 }}>{a}</span>
            ))}
            {wbInvalid.map((a) => (
              <span key={a} className="chip" style={{ height: 20, fontSize: 10, borderColor: 'var(--bad, #f44)', color: 'var(--bad, #f44)' }}>✕ {a}</span>
            ))}
            <span className="muted" style={{ fontSize: 11 }}>{wbValid.length} распознано</span>
          </div>
        )}
      </div>

      {/* Ключевые слова */}
      <div>
        <div className="upper" style={{ fontSize: 10, marginBottom: 6 }}>Ключевые слова</div>
        <input
          value={wbKeywords}
          onChange={(e) => setWbKeywords(e.target.value)}
          placeholder="крем для лица, уход за кожей, бьюти"
          style={{ ...INPUT_STYLE, padding: '11px 13px', fontSize: 13 }}
        />
      </div>

      {/* Режим A/B */}
      <div>
        <div className="upper" style={{ fontSize: 10, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
          Режим сборки
          <span
            title='«Все + разметка» позволяет сравнить видео с упоминанием WB-артикула и без'
            style={{ display: 'inline-flex', cursor: 'help', color: 'var(--ink-4)' }}
          >
            <Ic n="alert" size={11} />
          </span>
        </div>
        <div style={{ display: 'flex', gap: 20 }}>
          {(['relevant', 'all'] as const).map((m) => (
            <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
              <input type="radio" name="wb-mode" checked={wbMode === m} onChange={() => setWbMode(m)} style={{ accentColor: 'var(--accent)' }} />
              {m === 'relevant' ? 'Только релевантные' : 'Все + разметка (A/B)'}
            </label>
          ))}
        </div>
      </div>
    </div>

  </div>
)}
```

- [ ] **Step 7: Typecheck**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 8: Visual test — open the add-creator flow**

Open `http://localhost:5174/app/creators/add` in the browser.

Verify:
1. Click "Дополнительно" — it opens, subtitle reads "Команда, теги, сбор контента, WB-аналитика"
2. **Команда:** Куратор shows avatar + dropdown with real names; switching it updates the avatar
3. **Доступ:** Two cards — "Логин/пароль" and "Инвайт-ссылка"; selecting each shows the correct credential block below; copy buttons work (check browser console for clipboard access)
4. **Теги:** Typing a tag and pressing Enter adds a chip; × removes it
5. **Бэкфилл:** Toggle on → radio group appears; selecting "По дате" shows datepicker; "N последних" shows number input; "Всё" shows yellow warning
6. **BackfillRow** (quota bar) is still visible below
7. **WB Артикулы:** Paste `ww12345, abc, 1234567890` → green chips for valid, red chip for `abc`, count "2 распознано"
8. **Ключевые слова:** Free-text input accepts any string
9. **Режим A/B:** Both radio buttons selectable

- [ ] **Step 9: Commit**

```bash
git add src/data/store.ts src/screens/AddFlow.tsx
git commit -m "feat: add creator — команда, теги, бэкфилл, WB fields in advanced section"
```

---

## Self-Review Notes

**Spec coverage:**
- ✅ Теги с автодополнением → tags chip input + `tagSuggestions` from `store.allTags()`
- ✅ Бэкфилл (Да/Нет + режимы) → toggle + three radio options
- ✅ Quota warning → yellow banner when mode = 'all'
- ✅ WB артикулы + авто-детект форматов → `parseWbArticles()` validates `ww\d+` and `\d{6,12}`
- ✅ WB ключевые слова → free-text input
- ✅ Режим A/B → two radio options
- ✅ Куратор — реальный выбор → native select with `fbCuratorOpts()`
- ✅ Доступ: логин/пароль → mock credentials with copy + reveal
- ✅ Доступ: инвайт-ссылка → mock link with copy
- ✅ tags and curator passed to `buildCreator()` via extended `createFromDraft()`

**Type consistency:** `draft.tags` is `string[] | undefined` throughout; `draft.curator` is `string | undefined`. All accesses use `draft.tags ?? []` guard.

**No placeholders:** All JSX and logic is complete — no TBD or stub comments.
