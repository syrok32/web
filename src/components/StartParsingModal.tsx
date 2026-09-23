import { useState } from 'react'
import type { Platform } from '@/data/types'
import { validateTargetUrls } from '@/lib/parsing-workflow'

export function StartParsingModal({
  platform,
  title,
  onClose,
  onStart,
}: {
  platform: Platform
  title: string
  onClose: () => void
  onStart: (targetUrls: string[]) => Promise<boolean | void>
}) {
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (busy) return
    setError('')
    let targets: string[]
    try {
      targets = validateTargetUrls(platform, raw.split(/\r?\n/).map((value) => value.trim()).filter(Boolean))
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : 'Проверьте ссылки')
      return
    }
    setBusy(true)
    try {
      const started = await onStart(targets)
      if (started !== false) onClose()
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Не удалось запустить парсинг')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 70, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.55)', padding: 24 }} onClick={onClose}>
      <div className="glass" style={{ width: 520, maxWidth: '100%', padding: 24 }} onClick={(event) => event.stopPropagation()}>
        <div className="upper">Запустить парсинг</div>
        <h2 className="disp" style={{ fontSize: 24, marginTop: 6 }}>{title}</h2>
        <label htmlFor="parsing-target-urls" style={{ display: 'block', marginTop: 18, fontSize: 12 }}>
          Ссылки на конкретные материалы
        </label>
        <textarea
          id="parsing-target-urls"
          rows={5}
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
          placeholder="Необязательно · до 20 ссылок, по одной в строке"
          style={{ width: '100%', boxSizing: 'border-box', marginTop: 7, padding: 12, borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)', color: 'var(--ink)', resize: 'vertical' }}
        />
        <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>
          Без ссылок будет собран профиль целиком. Ссылки должны вести на {title}.
        </div>
        {error && <div role="alert" style={{ color: 'var(--bad)', fontSize: 12, marginTop: 10 }}>{error}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
          <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Отмена</button>
          <button type="button" className={'btn primary' + (busy ? ' is-loading' : '')} disabled={busy} onClick={submit}>
            {busy ? 'Запускаем…' : 'Запустить'}
          </button>
        </div>
      </div>
    </div>
  )
}
