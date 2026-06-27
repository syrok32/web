// AddFlow.tsx — add-creator flow (name → platforms → team → check → parsing).
// Modal overlays over the blurred creators list. From dark-app3.jsx.

import { useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Av, Ic, Plat, PLAT_MAP } from '@/components/ui'
import { BackfillRow } from '@/components/Mvp'
import { MultiLinkInput } from '@/components/MultiLinkInput'
import { AppCreators } from './Creators'
import { store, parseLinks } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { fbCuratorOpts } from '@/components/Filters'
import { useToast } from '@/lib/toast'
import { parseWbArticles } from '@/lib/wb'
import type { WbMode } from '@/data/types'

function AddModalFrame({ width = 720, children }: { width?: number; children: ReactNode }) {
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div style={{ filter: 'brightness(0.35) blur(2px)', position: 'absolute', inset: 0 }}>
        <AppCreators />
      </div>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(18px)' }} />
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 40 }}>
        <div className="glass" style={{ width, padding: 36, display: 'flex', flexDirection: 'column', gap: 22 }}>
          {children}
        </div>
      </div>
    </div>
  )
}

function AddHead({ step, title, sub, onClose }: { step: string; title: ReactNode; sub: string; onClose: () => void }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <div>
        <div className="upper" style={{ marginBottom: 10 }}>
          {step}
        </div>
        <h2 className="disp" style={{ fontSize: 34 }}>
          {title}
        </h2>
        <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>
          {sub}
        </div>
      </div>
      <button className="iconbtn" style={{ width: 36, height: 36 }} onClick={onClose} aria-label="Закрыть">
        <Ic n="cross" size={14} />
      </button>
    </div>
  )
}

const INPUT_STYLE = {
  width: '100%',
  boxSizing: 'border-box' as const,
  padding: '13px 16px',
  borderRadius: 12,
  border: '1px solid var(--line-3)',
  background: 'var(--fill-1)',
  fontSize: 14,
  color: 'var(--ink)',
  outline: 'none',
}

function SubSection({ label, open, onToggle, children }: { label: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0', background: 'none', border: 'none', borderTop: '1px solid var(--line)', cursor: 'pointer', color: 'var(--ink-3)' }}
      >
        <span className="upper" style={{ fontSize: 9, letterSpacing: '0.1em', flex: 1, textAlign: 'left' as const }}>{label}</span>
        <span style={{ display: 'inline-flex', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s cubic-bezier(.2,.7,.2,1)' }}>
          <Ic n="chevDn" size={11} />
        </span>
      </button>
      {open && <div style={{ paddingBottom: 16 }}>{children}</div>}
    </div>
  )
}

function FieldLabel({ children, optional }: { children: ReactNode; optional?: boolean }) {
  return (
    <div className="upper" style={{ fontSize: 10, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
      {children}
      {optional && <span style={{ color: 'var(--ink-4)', textTransform: 'none', letterSpacing: 0, fontSize: 10 }}>· необязательно</span>}
    </div>
  )
}


export function AppAddName() {
  const navigate = useNavigate()
  const toast = useToast()
  const draft = useStore(() => store.getDraft())
  const [step, setStep] = useState<1 | 2>(1)
  // Sub-section collapse (step 2)
  const [teamOpen, setTeamOpen] = useState(true)
  const [contentOpen, setContentOpen] = useState(true)
  const [wbOpen, setWbOpen] = useState(false)
  // Команда
  const [credAccess, setCredAccess] = useState(true)
  const [inviteAccess, setInviteAccess] = useState(true)
  // Сбор контента
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'manual'>('daily')
  const [tagInput, setTagInput] = useState('')
  const [tagSuggestions] = useState<string[]>(() => store.allTags())
  const [backfillEnabled, setBackfillEnabled] = useState(false)
  const [backfillMode, setBackfillMode] = useState<'date' | 'count' | 'all'>('date')
  const [backfillCount, setBackfillCount] = useState(50)
  // WB
  const [wbRaw, setWbRaw] = useState('')
  const [wbKeywords, setWbKeywords] = useState('')
  const [wbMode, setWbMode] = useState<WbMode>('relevant')

  const parsed = parseLinks(draft.url)
  const recognized = parsed.filter((p) => p.platform)
  const canSubmit = recognized.length > 0
  const now = new Date()
  const monthStart = `01.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`
  const [backfillDate, setBackfillDate] = useState(monthStart)
  const curatorOpts = fbCuratorOpts().filter(([v]) => v !== 'all')
  const { valid: wbValid, invalid: wbInvalid } = parseWbArticles(wbRaw)

  const submit = () => {
    if (!canSubmit) return
    const parsedKws = wbKeywords.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
    store.setDraft({ wbKeywords: parsedKws, wbMode })
    const newCreator = store.createFromDraft()
    if (wbValid.length > 0) store.setArticles(newCreator.h, wbValid)
    navigate('/app/creators/add/parsing')
  }

  // ── Шаг 2 ────────────────────────────────────────────────────────────────────
  if (step === 2) {
    return (
      <AddModalFrame width={700}>
        <AddHead
          step="Шаг 2 из 2"
          title="Настройки"
          sub="Всё опционально — пропустите то, что не нужно сейчас."
          onClose={() => navigate('/app/creators')}
        />

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <SubSection label="Команда" open={teamOpen} onToggle={() => setTeamOpen((v) => !v)}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, paddingTop: 10 }}>
              <div>
                <FieldLabel>Куратор</FieldLabel>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)' }}>
                  <Av name={draft.curator || curatorOpts[0]?.[1] || ''} size={24} />
                  <select
                    value={draft.curator || curatorOpts[0]?.[1] || ''}
                    onChange={(e) => store.setDraft({ curator: e.target.value })}
                    style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', fontSize: 13, color: 'var(--ink)', cursor: 'pointer', appearance: 'none' as const }}
                  >
                    {curatorOpts.length === 0 && <option value="">Не назначен</option>}
                    {curatorOpts.map(([, label]) => <option key={label} value={label}>{label}</option>)}
                  </select>
                  <Ic n="chevDn" size={12} />
                </div>
              </div>
              <div>
                <FieldLabel>Доступ креатора</FieldLabel>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9, paddingTop: 3 }}>
                  {([
                    { key: 'creds', label: 'Логин и пароль', checked: credAccess, set: setCredAccess },
                    { key: 'invite', label: 'Инвайт-ссылка', checked: inviteAccess, set: setInviteAccess },
                  ] as const).map(({ key, label, checked, set }) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', minHeight: 20 }}>
                      <button type="button" role="switch" aria-checked={checked} onClick={() => set((v) => !v)}
                        style={{ position: 'relative', width: 32, height: 18, borderRadius: 999, border: 'none', padding: 0, cursor: 'pointer', flex: '0 0 auto', background: checked ? 'var(--accent)' : 'var(--fill-3)', transition: 'background .18s' }}>
                        <span style={{ position: 'absolute', top: 2, left: checked ? 15 : 2, width: 14, height: 14, borderRadius: 999, background: checked ? '#06231D' : 'var(--ink-3)', transition: 'left .18s' }} />
                      </button>
                      <span style={{ fontSize: 12, color: checked ? 'var(--ink-2)' : 'var(--ink-4)' }}>{label}</span>
                    </label>
                  ))}
                  <div style={{ fontSize: 10, color: 'var(--ink-4)', marginTop: 2 }}>Данные появятся в карточке после создания</div>
                </div>
              </div>
            </div>
          </SubSection>

          <SubSection label="Сбор контента" open={contentOpen} onToggle={() => setContentOpen((v) => !v)}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 10 }}>
              <div>
                <FieldLabel optional>Теги</FieldLabel>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, padding: '8px 11px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)', minHeight: 42, alignItems: 'center' }}>
                  {(draft.tags ?? []).map((t) => (
                    <span key={t} className="chip" style={{ height: 22, fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {t}
                      <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--ink-4)', lineHeight: 1, fontSize: 13 }} onClick={() => store.setDraft({ tags: (draft.tags ?? []).filter((x) => x !== t) })}>×</button>
                    </span>
                  ))}
                  <input value={tagInput} onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ',') && tagInput.trim()) { e.preventDefault(); const tag = tagInput.trim().replace(/,+$/, ''); if (tag && !(draft.tags ?? []).includes(tag)) store.setDraft({ tags: [...(draft.tags ?? []), tag] }); setTagInput('') } }}
                    placeholder={(draft.tags ?? []).length === 0 ? 'Тег, Enter для добавления…' : ''}
                    style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: 12, minWidth: 120, flex: 1, color: 'var(--ink)', padding: '2px 0' }} />
                </div>
                {tagInput.length > 0 && tagSuggestions.filter((s) => s.toLowerCase().includes(tagInput.toLowerCase()) && !(draft.tags ?? []).includes(s)).length > 0 && (
                  <div style={{ marginTop: 3, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden', position: 'relative', zIndex: 10 }}>
                    {tagSuggestions.filter((s) => s.toLowerCase().includes(tagInput.toLowerCase()) && !(draft.tags ?? []).includes(s)).slice(0, 5).map((s) => (
                      <button key={s} type="button" style={{ width: '100%', textAlign: 'left' as const, padding: '8px 12px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: 'var(--ink-2)' }} onClick={() => { store.setDraft({ tags: [...(draft.tags ?? []), s] }); setTagInput('') }}>{s}</button>
                    ))}
                  </div>
                )}
              </div>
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
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>Собрать старый контент</div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 1 }}>Бэкфилл за прошлые периоды</div>
                  </div>
                  <button type="button" role="switch" aria-checked={backfillEnabled} onClick={() => setBackfillEnabled((v) => !v)}
                    style={{ position: 'relative', width: 36, height: 20, borderRadius: 999, border: 'none', padding: 0, cursor: 'pointer', flex: '0 0 auto', background: backfillEnabled ? 'var(--accent)' : 'var(--fill-3)', transition: 'background .18s' }}>
                    <span style={{ position: 'absolute', top: 2.5, left: backfillEnabled ? 18 : 2.5, width: 15, height: 15, borderRadius: 999, background: backfillEnabled ? '#06231D' : 'var(--ink-3)', transition: 'left .18s' }} />
                  </button>
                </div>
                {backfillEnabled && (
                  <div style={{ marginTop: 8, padding: '10px 14px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-2)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {(['date', 'count', 'all'] as const).map((mode) => (
                      <label key={mode} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13 }}>
                        <input type="radio" name="backfill-mode" checked={backfillMode === mode} onChange={() => setBackfillMode(mode)} style={{ accentColor: 'var(--accent)', flexShrink: 0 }} />
                        <span style={{ flex: 1 }}>{mode === 'date' ? 'По дате' : mode === 'count' ? 'N последних публикаций' : 'Весь архив'}</span>
                        {mode === 'date' && backfillMode === 'date' && <input type="date" value={backfillDate} onChange={(e) => setBackfillDate(e.target.value)} style={{ fontSize: 12, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--line-3)', background: 'var(--fill-1)', color: 'var(--ink)', outline: 'none' }} />}
                        {mode === 'count' && backfillMode === 'count' && <input type="number" min={10} max={500} value={backfillCount} onChange={(e) => setBackfillCount(Number(e.target.value))} style={{ width: 70, fontSize: 12, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--line-3)', background: 'var(--fill-1)', color: 'var(--ink)', outline: 'none', textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' }} />}
                      </label>
                    ))}
                    {backfillMode === 'all' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: 'rgba(255,180,0,0.08)', border: '1px solid rgba(255,180,0,0.22)', fontSize: 12, color: 'var(--warn)' }}>
                        <Ic n="alert" size={13} />
                        Превышает лимит тарифа Trial · Подключите Pro для сбора всего архива
                      </div>
                    )}
                    <BackfillRow plan="trial" used={14} />
                  </div>
                )}
              </div>
            </div>
          </SubSection>

          <SubSection label="WB-аналитика" open={wbOpen} onToggle={() => setWbOpen((v) => !v)}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <FieldLabel>Артикулы WB</FieldLabel>
                  <textarea rows={3} value={wbRaw} onChange={(e) => setWbRaw(e.target.value)} placeholder={'ww12345\n1234567890\nww98765'} style={{ ...INPUT_STYLE, resize: 'none' as const, fontFamily: 'monospace', fontSize: 12, padding: '10px 12px', lineHeight: 1.6 }} />
                  {wbRaw.trim().length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6, alignItems: 'center' }}>
                      {wbValid.map((a) => <span key={a} className="chip accent" style={{ height: 19, fontSize: 10 }}>{a}</span>)}
                      {wbInvalid.map((a) => <span key={a} className="chip" style={{ height: 19, fontSize: 10, borderColor: 'var(--bad,#f44)', color: 'var(--bad,#f44)' }}>✕ {a}</span>)}
                      {wbValid.length > 0 && <span className="muted" style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{wbValid.length} распознано</span>}
                    </div>
                  )}
                </div>
                <div>
                  <FieldLabel>Ключевые слова</FieldLabel>
                  <textarea rows={3} value={wbKeywords} onChange={(e) => setWbKeywords(e.target.value)} placeholder={'крем для лица\nуход за кожей\nбьюти'} style={{ ...INPUT_STYLE, resize: 'none' as const, fontSize: 12, padding: '10px 12px', lineHeight: 1.6 }} />
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  Режим сборки
                  <span title='«Все + разметка» позволяет сравнить видео с упоминанием WB-артикула и без' style={{ display: 'inline-flex', cursor: 'help', color: 'var(--ink-4)' }}><Ic n="alert" size={11} /></span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {(['relevant', 'all'] as const).map((m) => {
                    const active = wbMode === m
                    return (
                      <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 13px', borderRadius: 10, border: `1px solid ${active ? 'var(--accent)' : 'var(--line-3)'}`, background: active ? 'var(--accent-soft)' : 'var(--fill-1)', cursor: 'pointer' }}>
                        <input type="radio" name="wb-mode" checked={active} onChange={() => setWbMode(m)} style={{ accentColor: 'var(--accent)', flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 500 }}>{m === 'relevant' ? 'Только релевантные' : 'Все + разметка'}</div>
                          <div className="muted" style={{ fontSize: 10, marginTop: 1 }}>{m === 'relevant' ? 'Видео с упоминанием' : 'A/B — всё + маркировка'}</div>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </div>
            </div>
          </SubSection>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6 }}>
          <button className="btn ghost" onClick={() => setStep(1)}>
            <span style={{ display: 'inline-flex', transform: 'rotate(180deg)' }}><Ic n="chevron" size={13} /></span>
            Назад
          </button>
          <button className="btn primary" disabled={!canSubmit} aria-disabled={!canSubmit} onClick={submit}>
            Добавить <Ic n="arrow" size={14} />
          </button>
        </div>
      </AddModalFrame>
    )
  }

  // ── Шаг 1 ────────────────────────────────────────────────────────────────────
  return (
    <AddModalFrame width={700}>
      <AddHead
        step="Новый креатор · Шаг 1 из 2"
        title="Добавить креатора"
        sub="Вставьте ссылки на площадки — это всё, что нужно. Имя подтянем из профиля."
        onClose={() => navigate('/app/creators')}
      />

      <div>
        <div className="upper" style={{ marginBottom: 10 }}>
          Имя <span style={{ color: 'var(--ink-4)', textTransform: 'none', letterSpacing: 0 }}>· необязательно</span>
        </div>
        <input
          value={draft.name}
          onChange={(e) => store.setDraft({ name: e.target.value })}
          placeholder="Оставьте пустым — возьмём из профиля"
          style={INPUT_STYLE}
        />
      </div>

      <div>
        <div className="upper" style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
          Ссылки на площадки
          <span className="chip accent" style={{ height: 18, fontSize: 9 }}>обязательно</span>
        </div>
        <MultiLinkInput value={draft.url} onChange={(v) => store.setDraft({ url: v })} autoFocus />
        {parsed.length === 0 && (
          <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
            Поддержка: TikTok · YouTube · Instagram · VK · Threads · Pinterest
          </div>
        )}
        {recognized.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 10, background: 'var(--accent-soft)', color: 'var(--accent-2)', fontSize: 12, marginTop: 12 }}>
            <Ic n="sparkle" size={13} />
            <span>
              ~{recognized.length * 2} кред. на профили · ~30–60 кред. на видео
              <span className="muted" style={{ marginLeft: 6, color: 'var(--ink-4)' }}>
                (1 видео = 1 кред.)
              </span>
            </span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
        <button className="btn ghost" onClick={() => navigate('/app/creators')}>
          Отмена
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn ghost" disabled={!canSubmit} aria-disabled={!canSubmit} onClick={() => setStep(2)}>
            Настроить детали
            <Ic n="arrow" size={13} />
          </button>
          <button className="btn primary" disabled={!canSubmit} aria-disabled={!canSubmit} onClick={submit}>
            Добавить и запустить парсинг
            <Ic n="arrow" size={14} />
          </button>
        </div>
      </div>
    </AddModalFrame>
  )
}

export function AppAddParsing() {
  const navigate = useNavigate()
  const c = store.getLastCreated() ?? { name: 'Новый креатор', h: '@creator', plats: [] as import('@/data/types').Platform[] }
  const plats = ('plats' in c && c.plats.length > 0) ? c.plats : (['TT', 'YT'] as import('@/data/types').Platform[])
  const done = plats.slice(0, Math.max(1, plats.length - 1))
  const progress = Math.round((done.length / plats.length) * 100)
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div style={{ filter: 'brightness(0.35) blur(2px)', position: 'absolute', inset: 0 }}>
        <AppCreators />
      </div>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(18px)' }} />
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 40 }}>
        <div className="glass" style={{ width: 620, padding: 36, display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <Av name={c.name} size={56} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>{c.name} добавлен</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                Собираем данные с площадок — это займёт около минуты
              </div>
            </div>
            <div className="ring" style={{ width: 22, height: 22 }} />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 12 }}>
              <span className="muted">Прогресс парсинга</span>
              <span className="num">{done.length} / {plats.length} {plats.length === 1 ? 'площадка' : 'площадки'}</span>
            </div>
            <div className="prog">
              <div style={{ width: progress + '%' }} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {plats.map((p, i) => (
              <div key={p} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface-solid)' }}>
                <Plat p={p} lg />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{PLAT_MAP[p].name}</div>
                  <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                    {i < done.length ? 'Данные получены' : 'Собираем данные…'}
                  </div>
                </div>
                {i < done.length ? (
                  <span className="ps ok">
                    <Ic n="check" size={11} />
                    Готово
                  </span>
                ) : (
                  <span className="ps parsing">
                    <span className="dot" />
                    Парсинг
                  </span>
                )}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted" style={{ fontSize: 11 }}>
              Можно закрыть — продолжим в фоне
            </span>
            <button className="btn primary" onClick={() => navigate('/app/profile/' + c.h.replace('@', ''))}>
              Перейти к креатору <Ic n="arrow" size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
