// MultiLinkInput.tsx — the add-creator link field.
// Makes multi-link entry unmistakable: a visibly multi-row textarea, live
// per-line platform recognition (chips with remove), and an explicit dashed
// "+ paste another" row. Reused by onboarding and the in-app add-creator modal
// so both flows behave identically.

import { useRef } from 'react'
import { parseLinks } from '@/data/store'
import { Ic, Plat, PLAT_MAP } from './ui'

const PLACEHOLDER = 'https://tiktok.com/@creator\nhttps://youtube.com/@creator\nhttps://instagram.com/creator'

export function MultiLinkInput({
  value,
  onChange,
  autoFocus = false,
}: {
  value: string
  onChange: (value: string) => void
  autoFocus?: boolean
}) {
  const taRef = useRef<HTMLTextAreaElement>(null)
  const parsed = parseLinks(value)
  const recognized = parsed.filter((p) => p.platform)
  // at least 2 rows so it reads as multi-line; grow with content, cap at 6
  const lineCount = value === '' ? 0 : value.split('\n').length
  const rows = Math.min(6, Math.max(2, lineCount + 1))

  const removeLine = (url: string) => {
    onChange(
      parsed
        .filter((p) => p.url !== url)
        .map((p) => p.url)
        .join('\n'),
    )
    taRef.current?.focus()
  }

  const addAnother = () => {
    const next = value === '' || value.endsWith('\n') ? value : value + '\n'
    onChange(next)
    requestAnimationFrame(() => {
      const ta = taRef.current
      if (ta) {
        ta.focus()
        ta.selectionStart = ta.selectionEnd = ta.value.length
      }
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}>
      {/* Multi-line field — the visible height alone signals "more than one fits" */}
      <div
        className="url-big"
        style={{ height: 'auto', alignItems: 'flex-start', paddingTop: 14, paddingBottom: 14, gap: 12 }}
      >
        <span style={{ marginTop: 2, color: 'var(--ink-3)', flex: '0 0 auto' }}>
          <Ic n="link" size={18} />
        </span>
        <textarea
          ref={taRef}
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value)}
          placeholder={PLACEHOLDER}
          rows={rows}
          spellCheck={false}
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--ink)',
            fontFamily: 'var(--ff-mono)',
            fontSize: 16,
            lineHeight: 1.6,
            minWidth: 0,
            resize: 'none',
          }}
        />
        {parsed.length > 0 && (
          <span
            className={'ps ' + (recognized.length === parsed.length ? 'ok' : 'parsing')}
            style={{ flex: '0 0 auto', marginTop: 2 }}
          >
            <span className="dot" />
            {recognized.length}/{parsed.length}
          </span>
        )}
      </div>

      {/* Live recognized-platform list — each pasted line becomes a removable chip */}
      {parsed.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {parsed.map((p) => {
            const ok = !!p.platform
            return (
              <div
                key={p.url}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '11px 14px',
                  borderRadius: 12,
                  border: ok ? '1px solid var(--line)' : '1px solid rgba(255,94,94,0.35)',
                  background: ok ? 'var(--fill-1)' : 'rgba(255,94,94,0.05)',
                }}
              >
                {ok ? <Plat p={p.platform!} /> : <Ic n="alert" size={16} />}
                <span className="num" style={{ fontSize: 12, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.url}
                </span>
                {ok ? (
                  <span className="muted" style={{ fontSize: 11, flex: '0 0 auto' }}>
                    {PLAT_MAP[p.platform!].name}
                    {p.handle ? ` · ${p.handle}` : ''}
                  </span>
                ) : (
                  <span className="ps error" style={{ color: 'var(--bad)', flex: '0 0 auto' }}>
                    <span className="dot" />
                    Не распознана
                  </span>
                )}
                <button
                  type="button"
                  className="iconbtn"
                  style={{ width: 28, height: 28, cursor: 'pointer', flex: '0 0 auto' }}
                  onClick={() => removeLine(p.url)}
                  aria-label="Убрать ссылку"
                >
                  <Ic n="cross" size={11} />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Explicit "add another" affordance — removes any "only one link" ambiguity */}
      <button
        type="button"
        onClick={addAnother}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          width: '100%',
          padding: '11px 14px',
          borderRadius: 12,
          border: '1px dashed var(--line-3)',
          background: 'transparent',
          color: 'var(--ink-4)',
          fontSize: 12,
          cursor: 'pointer',
          textAlign: 'left',
          fontFamily: 'inherit',
        }}
      >
        <Ic n="plus" size={13} />
        Вставьте ещё ссылку — все площадки объединим в одного креатора
      </button>
    </div>
  )
}
