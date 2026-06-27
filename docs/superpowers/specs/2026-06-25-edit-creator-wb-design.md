# EditCreatorModal — WB Fields Design

**Date:** 2026-06-25
**Files:** `src/lib/wb.ts` (new), `src/data/types.ts`, `src/data/store.ts`, `src/screens/Creators.tsx`, `src/screens/AddFlow.tsx`

---

## Context

`EditCreatorModal` in `Creators.tsx` currently edits name / curator / tags only.
`docs/pages/02-creators.md` requires adding WB fields: articles, keywords, A/B mode.

`parseWbArticles` was implemented as a module-private function in `AddFlow.tsx`.
Both screens need it — it must live in a shared module.

---

## Shared utility: `src/lib/wb.ts`

New file. Exports two things used by both `AddFlow.tsx` and `Creators.tsx`:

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

`WbMode` type is NOT here — it lives in `types.ts` with all other domain types.

---

## Type changes: `src/data/types.ts`

Add to the file (top-level, alongside other types):

```ts
export type WbMode = 'relevant' | 'all'
```

Add optional fields to `Creator` interface:

```ts
wbKeywords?: string[]
wbMode?: WbMode
```

---

## Store changes: `src/data/store.ts`

### Import WbMode
Add to the import from `./types`:
```ts
import type { ..., WbMode } from './types'
```
And add to `Creator` fields that `buildCreator` sets defaults for:
- `wbKeywords` — not set by `buildCreator` (undefined = no WB configured)
- `wbMode` — not set by `buildCreator` (undefined = treated as 'relevant')

### New method: `setArticles`

Bulk-replaces the articles list for a creator. Preserves `product` names for
codes that already exist; uses the code itself as `product` for new entries.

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

This means:
- Existing article `{ art: '184920341', product: 'Наушники Pro X' }` → preserved if code kept
- New code `'999888777'` → `{ art: '999888777', product: '999888777' }` (editable later on Profile)
- Removed code → dropped from list

---

## AddFlow.tsx changes

1. Remove the local `parseWbArticles` function definition.
2. Add import: `import { parseWbArticles } from '@/lib/wb'`
3. Change local state type from inline literal to `WbMode`:
   ```ts
   import type { WbMode } from '@/data/types'
   const [wbMode, setWbMode] = useState<WbMode>('relevant')
   ```

---

## EditCreatorModal changes: `src/screens/Creators.tsx`

### New imports (add to file-level imports)
```ts
import { parseWbArticles } from '@/lib/wb'
import type { WbMode } from '@/data/types'
```

### New state in `EditCreatorModal`
```tsx
const arts = store.getArticles(c.h)
const [wbRaw, setWbRaw] = useState(() => arts.map((a) => a.art).join('\n'))
const [wbKeywords, setWbKeywords] = useState((c.wbKeywords ?? []).join(', '))
const [wbMode, setWbMode] = useState<WbMode>(c.wbMode ?? 'relevant')
```

### Updated `save()` function
```tsx
const save = () => {
  const tags = tagInput.split(',').map((t) => t.trim()).filter(Boolean)
  const { valid: wbCodes } = parseWbArticles(wbRaw)
  const keywords = wbKeywords.split(',').map((s) => s.trim()).filter(Boolean)
  store.setArticles(c.h, wbCodes)
  store.updateCreator(c.h, {
    name: name.trim() || c.name,
    curator,
    tags,
    wbKeywords: keywords,
    wbMode,
  })
  toast.success('Изменения сохранены')
  onSaved()
  onClose()
}
```

### Modal width
Change from `width: 480` to `width: 560`.

### WB section JSX (added below теги, above the buttons)
```tsx
{/* WB-аналитика divider */}
<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
  <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
  <span className="upper" style={{ fontSize: 9, color: 'var(--ink-4)', letterSpacing: '0.1em' }}>WB-аналитика</span>
  <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
</div>

{/* Артикулы + Ключевые слова side-by-side */}
<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
  <div>
    <div className="upper" style={{ fontSize: 10, marginBottom: 6 }}>Артикулы WB</div>
    <textarea
      rows={3}
      value={wbRaw}
      onChange={(e) => setWbRaw(e.target.value)}
      placeholder={'ww12345\n1234567890'}
      style={{ ...inp, resize: 'none', fontFamily: 'monospace', fontSize: 12, padding: '9px 11px', lineHeight: 1.6 }}
    />
    {/* valid/invalid chips shown when textarea non-empty */}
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
    <div className="upper" style={{ fontSize: 10, marginBottom: 6 }}>Ключевые слова</div>
    <textarea
      rows={3}
      value={wbKeywords}
      onChange={(e) => setWbKeywords(e.target.value)}
      placeholder={'крем для лица\nуход, бьюти'}
      style={{ ...inp, resize: 'none', fontSize: 12, padding: '9px 11px', lineHeight: 1.6 }}
    />
  </div>
</div>

{/* Режим сборки */}
<div>
  <div className="upper" style={{ fontSize: 10, marginBottom: 8 }}>Режим сборки</div>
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

---

## Out of scope

- `product` editing for articles — stays in Profile (`ArticlesEditor`)
- Access / platform management in this modal — stays in Profile
- Tag grouping in Creators list

---

## Self-review

**Placeholder scan:** No TBDs.

**Consistency:**
- `WbMode` defined once in `types.ts`, imported everywhere → no drift
- `parseWbArticles` defined once in `lib/wb.ts` → no copy-paste drift
- `setArticles` preserves product names → no data loss on edit

**Scope:** Single modal extension + one new lib file + two type fields. Fits one implementation plan.

**Ambiguity:**
- "Ключевые слова через запятую" — textarea accepts any format; on save, split by comma for `string[]`. Consistent with tag input pattern.
- `wbRaw` initialised from `store.getArticles(c.h).map(a => a.art).join('\n')` — one code per line for readability in textarea. `parseWbArticles` handles newlines via `/[\s,;]+/` split.
