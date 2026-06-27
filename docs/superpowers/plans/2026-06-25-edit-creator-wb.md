# EditCreatorModal WB Fields Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add WB articles, keywords, and A/B mode fields to `EditCreatorModal` in `Creators.tsx`, with `parseWbArticles` extracted to a shared `src/lib/wb.ts` so both screens use one canonical function.

**Architecture:** Four sequential changes — shared lib first, then types + store, then AddFlow refactor, then the UI extension. Each step typechecks cleanly before the next starts. No new npm dependencies.

**Tech Stack:** React 18, TypeScript strict, Vite 5, in-memory reactive store (`store.ts`), `npm run typecheck` = `tsc --noEmit`.

## Global Constraints

- No new npm dependencies
- TypeScript strict — no `any`, no non-null assertions without justification
- `npm run typecheck` must pass after every task before committing
- Copy/label text: Russian (UI strings), no new English labels in the UI
- `WbMode = 'relevant' | 'all'` — defined once in `types.ts`, imported everywhere
- `parseWbArticles` — defined once in `src/lib/wb.ts`, imported everywhere
- `setArticles` preserves existing `product` names for unchanged codes; new codes get `product = code`

---

### Task 1: Create `src/lib/wb.ts` — shared WB utility

**Files:**
- Create: `src/lib/wb.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  ```ts
  export function parseWbArticles(raw: string): { valid: string[]; invalid: string[] }
  ```
  Valid codes: match `/^ww\d+$/` (WB номенклатура) or `/^\d{6,12}$/` (numeric article).

- [ ] **Step 1: Create `src/lib/wb.ts`**

  ```ts
  export function parseWbArticles(raw: string): { valid: string[]; invalid: string[] } {
    const tokens = raw.split(/[\s,;]+/).filter(Boolean)
    const valid: string[] = []
    const invalid: string[] = []
    tokens.forEach((t) =>
      /^ww\d+$/.test(t) || /^\d{6,12}$/.test(t) ? valid.push(t) : invalid.push(t)
    )
    return { valid, invalid }
  }
  ```

- [ ] **Step 2: Typecheck**

  Run from `/Users/step/Downloads/smip/web`:
  ```bash
  npm run typecheck
  ```
  Expected: no errors.

---

### Task 2: Add `WbMode` to `types.ts` and `setArticles` to `store.ts`

**Files:**
- Modify: `src/data/types.ts`
- Modify: `src/data/store.ts`

**Interfaces:**
- Consumes: `Article` (already in `types.ts`), `aid` counter (already in `store.ts` at line 39)
- Produces:
  ```ts
  // types.ts
  export type WbMode = 'relevant' | 'all'
  // Creator interface gains:
  wbKeywords?: string[]
  wbMode?: WbMode
  
  // store.ts
  store.setArticles(handle: string, codes: string[]): void
  ```

- [ ] **Step 1: Add `WbMode` type to `types.ts`**

  In `src/data/types.ts`, add after the existing `AccessStatus` type (line 15):
  ```ts
  export type WbMode = 'relevant' | 'all'
  ```

- [ ] **Step 2: Add optional WB fields to `Creator` interface in `types.ts`**

  In the `Creator` interface (`src/data/types.ts`, lines 62–89), add two optional fields after the `accounts?` line (after line 70):
  ```ts
  wbKeywords?: string[]
  wbMode?: WbMode
  ```
  The `Creator` interface's `// ── derived workflow fields ──` section stays below.

- [ ] **Step 3: Add `setArticles` method to `store.ts`**

  In `src/data/store.ts`, add `setArticles` inside the `store` object, right after the existing `removeArticle` method (after line 218):
  ```ts
  setArticles(handle: string, codes: string[]): void {
    const existing = articles[handle] ?? []
    const next = codes.map((code) => {
      const found = existing.find((a) => a.art === code)
      return found ?? { id: 'a' + ++aid, art: code, product: code }
    })
    articles = { ...articles, [handle]: next }
    emit()
  },
  ```
  Note: `aid` is the module-level counter at line 39. `existing` lookup preserves the `product` name when the code was already present (e.g. `'Наушники Pro X'` is not lost when the user saves the edit modal without removing the article).

- [ ] **Step 4: Typecheck**

  ```bash
  npm run typecheck
  ```
  Expected: no errors. (The new optional fields on `Creator` don't break `buildCreator` — it doesn't set them, so they default to `undefined`, which satisfies `wbKeywords?: string[]`.)

---

### Task 3: Refactor `AddFlow.tsx` — remove duplicate, use shared lib

**Files:**
- Modify: `src/screens/AddFlow.tsx:84-90` (remove local `parseWbArticles`)
- Modify: `src/screens/AddFlow.tsx` imports (add `parseWbArticles`, `WbMode`)

**Interfaces:**
- Consumes: `parseWbArticles` from `@/lib/wb` (Task 1), `WbMode` from `@/data/types` (Task 2)
- Produces: no new exports

- [ ] **Step 1: Add imports to `AddFlow.tsx`**

  The current file imports (lines 4–14) don't include `wb.ts` or `WbMode`. Add two imports after line 14:
  ```ts
  import { parseWbArticles } from '@/lib/wb'
  import type { WbMode } from '@/data/types'
  ```

- [ ] **Step 2: Delete the local `parseWbArticles` function**

  Remove lines 84–90 from `src/screens/AddFlow.tsx`:
  ```ts
  function parseWbArticles(raw: string): { valid: string[]; invalid: string[] } {
    const tokens = raw.split(/[\s,;]+/).filter(Boolean)
    const valid: string[] = []
    const invalid: string[] = []
    tokens.forEach((t) => (/^ww\d+$/.test(t) || /^\d{6,12}$/.test(t) ? valid.push(t) : invalid.push(t)))
    return { valid, invalid }
  }
  ```
  After deletion, what was line 91 (`/** Single-screen add-creator flow…`) becomes the next line.

- [ ] **Step 3: Fix the `wbMode` state type**

  Find (around line 112 after the deletion offset):
  ```ts
  const [wbMode, setWbMode] = useState<'relevant' | 'all'>('relevant')
  ```
  Replace with:
  ```ts
  const [wbMode, setWbMode] = useState<WbMode>('relevant')
  ```

- [ ] **Step 4: Typecheck**

  ```bash
  npm run typecheck
  ```
  Expected: no errors. The `parseWbArticles` call sites in AddFlow already match the same signature — no other changes needed.

---

### Task 4: Extend `EditCreatorModal` with WB section

**Files:**
- Modify: `src/screens/Creators.tsx:1-17` (add imports)
- Modify: `src/screens/Creators.tsx:80-155` (EditCreatorModal — state, save, JSX)

**Interfaces:**
- Consumes:
  - `parseWbArticles` from `@/lib/wb` (Task 1)
  - `WbMode` from `@/data/types` (Task 2)
  - `store.getArticles(handle): Article[]` (already exists)
  - `store.setArticles(handle, codes): void` (Task 2)
  - `store.updateCreator(handle, patch): void` (already exists, now patch can include `wbKeywords`, `wbMode`)
- Produces: `EditCreatorModal` extended with WB fields visible at the bottom of the modal

- [ ] **Step 1: Add imports to `Creators.tsx`**

  Current imports block (lines 1–17) ends with `import React from 'react'`. Add after that line:
  ```ts
  import { parseWbArticles } from '@/lib/wb'
  import type { WbMode } from '@/data/types'
  ```

- [ ] **Step 2: Add WB state inside `EditCreatorModal`**

  Current state block (lines 82–85):
  ```ts
  const toast = useToast()
  const [name, setName] = useState(c.name)
  const [curator, setCuratorVal] = useState(c.curator)
  const [tagInput, setTagInput] = useState(c.tags.join(', '))
  const curatorOpts = fbCuratorOpts().filter(([v]) => v !== 'all').map(([, l]) => l)
  ```

  Replace with:
  ```ts
  const toast = useToast()
  const [name, setName] = useState(c.name)
  const [curator, setCuratorVal] = useState(c.curator)
  const [tagInput, setTagInput] = useState(c.tags.join(', '))
  const curatorOpts = fbCuratorOpts().filter(([v]) => v !== 'all').map(([, l]) => l)
  const [wbRaw, setWbRaw] = useState(() => store.getArticles(c.h).map((a) => a.art).join('\n'))
  const [wbKeywords, setWbKeywords] = useState((c.wbKeywords ?? []).join(', '))
  const [wbMode, setWbMode] = useState<WbMode>(c.wbMode ?? 'relevant')
  ```

- [ ] **Step 3: Update `save()` function**

  Current `save` (lines 87–93):
  ```ts
  const save = () => {
    const tags = tagInput.split(',').map((t) => t.trim()).filter(Boolean)
    store.updateCreator(c.h, { name: name.trim() || c.name, curator, tags })
    toast.success('Изменения сохранены')
    onSaved()
    onClose()
  }
  ```

  Replace with:
  ```ts
  const save = () => {
    const tags = tagInput.split(',').map((t) => t.trim()).filter(Boolean)
    const { valid: wbCodes } = parseWbArticles(wbRaw)
    const keywords = wbKeywords.split(',').map((s) => s.trim()).filter(Boolean)
    store.setArticles(c.h, wbCodes)
    store.updateCreator(c.h, { name: name.trim() || c.name, curator, tags, wbKeywords: keywords, wbMode })
    toast.success('Изменения сохранены')
    onSaved()
    onClose()
  }
  ```

- [ ] **Step 4: Widen the modal**

  On the `<div className="glass"` line (line 106):
  ```ts
  <div className="glass" style={{ width: 480, padding: 28, display: 'flex', flexDirection: 'column', gap: 18 }} onClick={(e) => e.stopPropagation()}>
  ```
  Change `width: 480` to `width: 560`.

- [ ] **Step 5: Add WB section JSX**

  The current modal inner content ends with the теги block (lines 136–146) and then the button row (lines 148–151). Insert the WB section between the теги block and the button row:

  ```tsx
  {/* WB-аналитика */}
  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
    <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
    <span className="upper" style={{ fontSize: 9, color: 'var(--ink-4)', letterSpacing: '0.1em' }}>WB-аналитика</span>
    <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
  </div>

  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
    <div>
      <div className="upper" style={{ marginBottom: 6 }}>Артикулы WB</div>
      <textarea
        rows={3}
        value={wbRaw}
        onChange={(e) => setWbRaw(e.target.value)}
        placeholder={'ww12345\n1234567890'}
        style={{ ...inp, resize: 'none', fontFamily: 'monospace', fontSize: 12, padding: '9px 11px', lineHeight: 1.6 }}
      />
      {wbRaw.trim() && (() => {
        const { valid, invalid } = parseWbArticles(wbRaw)
        return (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5, alignItems: 'center' }}>
            {valid.map((a) => <span key={a} className="chip accent" style={{ height: 19, fontSize: 10 }}>{a}</span>)}
            {invalid.map((a) => <span key={a} className="chip" style={{ height: 19, fontSize: 10, borderColor: 'var(--bad,#f44)', color: 'var(--bad,#f44)' }}>✕ {a}</span>)}
            {valid.length > 0 && <span className="muted" style={{ fontSize: 11 }}>{valid.length} распознано</span>}
          </div>
        )
      })()}
    </div>
    <div>
      <div className="upper" style={{ marginBottom: 6 }}>Ключевые слова</div>
      <textarea
        rows={3}
        value={wbKeywords}
        onChange={(e) => setWbKeywords(e.target.value)}
        placeholder={'крем для лица\nуход, бьюти'}
        style={{ ...inp, resize: 'none', fontSize: 12, padding: '9px 11px', lineHeight: 1.6 }}
      />
    </div>
  </div>

  <div>
    <div className="upper" style={{ marginBottom: 8 }}>Режим сборки</div>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      {(['relevant', 'all'] as const).map((m) => {
        const active = wbMode === m
        return (
          <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px', borderRadius: 10, border: `1px solid ${active ? 'var(--accent)' : 'var(--line-3)'}`, background: active ? 'var(--accent-soft)' : 'var(--fill-1)', cursor: 'pointer' }}>
            <input type="radio" name="wb-mode-edit" checked={active} onChange={() => setWbMode(m)} style={{ accentColor: 'var(--accent)', flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 12, fontWeight: 500 }}>{m === 'relevant' ? 'Только релевантные' : 'Все + разметка'}</div>
              <div className="muted" style={{ fontSize: 10, marginTop: 1 }}>{m === 'relevant' ? 'Видео с упоминанием' : 'A/B — все + маркировка'}</div>
            </div>
          </label>
        )
      })}
    </div>
  </div>
  ```

- [ ] **Step 6: Typecheck**

  ```bash
  npm run typecheck
  ```
  Expected: no errors.

- [ ] **Step 7: Visual test**

  Start dev server (`npm run dev`), open Creators list, open `⋯` menu on any creator, click «Редактировать». Verify:
  - Modal is 560px wide
  - WB-аналитика divider appears below теги
  - Артикулы textarea on the left, Ключевые слова on the right
  - Type `184920341` in Артикулы — green chip `184920341` + «1 распознано» appears below
  - Type `abc` — red chip `✕ abc` appears
  - Режим сборки shows two cards; clicking «Все + разметка» highlights it
  - Click Сохранить — toast «Изменения сохранены» appears, modal closes

---

## Self-Review

**Spec coverage:**
- ✅ `parseWbArticles` moved to shared `src/lib/wb.ts` (Task 1)
- ✅ `WbMode` exported from `types.ts` (Task 2)
- ✅ `Creator.wbKeywords?: string[]` and `Creator.wbMode?: WbMode` (Task 2)
- ✅ `store.setArticles()` preserves product names (Task 2, Step 3)
- ✅ `AddFlow.tsx` refactored to use shared lib (Task 3)
- ✅ `EditCreatorModal` widened to 560px (Task 4, Step 4)
- ✅ WB section added with divider / articles+keywords grid / mode cards (Task 4, Step 5)
- ✅ `save()` calls `store.setArticles` and passes `wbKeywords`, `wbMode` to `updateCreator` (Task 4, Step 3)

**Placeholder scan:** No TBDs, TODOs, or vague steps.

**Type consistency:**
- `WbMode` defined in Task 2 (`types.ts`), consumed in Task 3 (`AddFlow`) and Task 4 (`Creators`) — same import path `@/data/types`
- `parseWbArticles` signature unchanged across tasks — `(raw: string) => { valid: string[]; invalid: string[] }`
- `store.setArticles(handle: string, codes: string[])` defined in Task 2, called in Task 4 with `wbCodes: string[]` — match
- `store.updateCreator(c.h, { ..., wbKeywords: string[], wbMode: WbMode })` — `Creator` patch is `Partial<Creator>`, both new fields are optional — match
