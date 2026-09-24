// AddFlow.tsx — add-creator flow (links → preview → settings → parsing).
// Перевёрстан по дизайн-файлу «Добавить креатора.dc.html» (Claude Design):
// шаг 1 = форма + живой предпросмотр, шаг 2 = карточки-секции, sticky-футер.
// Настройки шага 2, которые API создания креатора не принимает (куратор,
// частота, инвайт, бэкфилл), помечены как неотправляемые — не изображаем работу.

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Av, Ic, Plat, PLAT_MAP } from '@/components/ui'
import { MultiLinkInput } from '@/components/MultiLinkInput'
import { ParsingJobStatus } from '@/components/ParsingJobStatus'
import { AppCreators } from './Creators'
import { store, parseLinks } from '@/data/store'
import { ApiError, createCreatorFromDraft, getCreator, getParsingJob, PartialCreatorWorkflowError, startParsing } from '@/api/client'
import { useStore } from '@/lib/useStore'
import { useToast } from '@/lib/toast'
import { plural } from '@/lib/format'
import { parseWbArticles } from '@/lib/wb'
import type { ParsingStatus, WbMode } from '@/data/types'
import { isTerminalParsingJob, parsingErrorMessage, type ParsingJob } from '@/lib/parsing-workflow'
import { safeApiErrorMessage } from '@/lib/safe-errors'
import { canStartParsing, useAuth } from '@/lib/auth'

/** YYYY-MM-DD для <input type="date"> (локальная дата, без сдвига в UTC) */
const isoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const daysAgoIso = (days: number): string => {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return isoDate(d)
}

/** Пресеты бэкфилла — все сводятся к одной дате: параметр парсера единственный. */
const BACKFILL_PRESETS: Array<[number, string]> = [[30, '30 дней'], [90, '90 дней'], [365, 'Год']]

const INPUT_STYLE = {
  width: '100%',
  boxSizing: 'border-box' as const,
  padding: '13px 16px',
  borderRadius: 14,
  border: '1.5px solid var(--line-3)',
  background: 'var(--fill-1)',
  fontSize: 14,
  color: 'var(--ink)',
  outline: 'none',
}

const SECTION_STYLE = {
  border: '1.5px solid var(--line)',
  borderRadius: 18,
  background: 'var(--fill-1)',
  padding: '20px 24px',
}

/** Заголовок поля: «Имя · необязательно» */
function LabelRow({ children, optional, required, note }: { children: ReactNode; optional?: boolean; required?: boolean; note?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>{children}</span>
      {optional && <span style={{ fontSize: 12.5, color: 'var(--ink-4)' }}>необязательно</span>}
      {required && <span className="chip accent" style={{ height: 18, fontSize: 9 }}>обязательно</span>}
      {note}
    </div>
  )
}

/** Заголовок секции шага 2: иконка в квадрате + капс-титул */
function SectionHead({ icon, title, right }: { icon: string; title: string; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
      <span style={{ width: 26, height: 26, borderRadius: 8, background: 'var(--fill-2)', color: 'var(--ink-3)', display: 'grid', placeItems: 'center', flex: '0 0 auto' }}>
        <Ic n={icon} size={13} />
      </span>
      <span className="upper" style={{ fontSize: 11, flex: 1 }}>{title}</span>
      {right}
    </div>
  )
}

/** Тумблер в стиле дизайна (трек 44×26, тёмная шайба) */
function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      style={{ position: 'relative', width: 44, height: 26, borderRadius: 999, border: 'none', padding: 0, cursor: 'pointer', flex: '0 0 auto', background: on ? 'var(--accent)' : 'var(--fill-3)', transition: 'background .18s' }}
    >
      <span style={{ position: 'absolute', top: 3, left: 3, width: 20, height: 20, borderRadius: 999, background: on ? '#06231D' : 'var(--ink-3)', transition: 'transform .18s cubic-bezier(.3,.9,.3,1)', transform: on ? 'translateX(18px)' : 'none' }} />
    </button>
  )
}

/** Кастомная радио-точка из дизайна */
function RadioDot({ on }: { on: boolean }) {
  return (
    <span style={{ width: 18, height: 18, borderRadius: 999, flex: '0 0 auto', display: 'grid', placeItems: 'center', border: `2px solid ${on ? 'var(--accent)' : 'var(--line-3)'}`, background: 'var(--fill-1)', transition: 'border-color .15s' }}>
      <span style={{ width: 8, height: 8, borderRadius: 999, background: on ? 'var(--accent)' : 'transparent', transition: 'background .15s' }} />
    </span>
  )
}

/** Оболочка модалки: блюр-фон + карточка (header / скролл-тело / sticky-футер) */
function AddModalFrame({
  step,
  title,
  sub,
  onClose,
  footer,
  children,
}: {
  step: string
  title: ReactNode
  sub: string
  onClose: () => void
  footer: ReactNode
  children: ReactNode
}) {
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div style={{ filter: 'brightness(0.35) blur(2px)', position: 'absolute', inset: 0 }}>
        <AppCreators />
      </div>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(18px)' }} />
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 32 }}>
        <div className="glass acc-modal-in" style={{ width: 860, maxWidth: '94vw', maxHeight: '88vh', padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: 26 }}>
          {/* header */}
          <div style={{ padding: '30px 38px 14px', position: 'relative', flex: 'none' }}>
            <button className="iconbtn" style={{ position: 'absolute', top: 26, right: 32, width: 36, height: 36 }} onClick={onClose} aria-label="Закрыть">
              <Ic n="cross" size={14} />
            </button>
            <div className="upper" style={{ marginBottom: 12 }}>{step}</div>
            <h2 className="disp" style={{ fontSize: 38, letterSpacing: '-0.02em' }}>{title}</h2>
            <div className="muted" style={{ fontSize: 14, marginTop: 8, maxWidth: 560 }}>{sub}</div>
          </div>
          {/* body (скроллится) */}
          <div className="om-body" style={{ flex: 1, overflowY: 'auto', padding: '8px 38px 12px' }}>
            {children}
          </div>
          {/* footer (sticky) */}
          <div style={{ flex: 'none', borderTop: '1px solid var(--line)', padding: '16px 38px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
            {footer}
          </div>
        </div>
      </div>
    </div>
  )
}

export function AppAddName() {
  const navigate = useNavigate()
  const toast = useToast()
  const { user } = useAuth()
  const canParse = canStartParsing(user?.teamRole)
  const draft = useStore(() => store.getDraft())
  const [step, setStep] = useState<1 | 2>(1)
  // Шаг 2: WB-секция сворачиваемая (Команда/Сбор всегда открыты — по дизайну)
  const [wbOpen, setWbOpen] = useState(false)
  // Команда
  // Сбор контента
  const [tagInput, setTagInput] = useState('')
  const [tagSuggestions] = useState<string[]>(() => store.allTags())
  // Единственный параметр истории у парсера — нижняя отсечка по дате (after_date):
  // «N последних» и «весь архив» он не умеет, поэтому режим сбора здесь один.
  const [backfillEnabled, setBackfillEnabled] = useState(false)
  // WB
  const [wbRaw, setWbRaw] = useState('')
  const [wbKeywords, setWbKeywords] = useState('')
  const [wbMode, setWbMode] = useState<WbMode>('relevant')
  const [submitting, setSubmitting] = useState(false)

  const parsed = parseLinks(draft.url)
  const recognized = parsed.filter((p) => p.platform)
  const canSubmit = canParse && recognized.length > 0 && recognized.length === parsed.length && recognized.length <= 20 && !submitting
  const now = new Date()
  const todayIso = isoDate(now)
  // input[type=date] понимает только YYYY-MM-DD — раньше сюда клали DD.MM.YYYY и поле было пустым
  const [backfillDate, setBackfillDate] = useState(() => isoDate(new Date(now.getFullYear(), now.getMonth(), 1)))
  const { valid: wbValid, invalid: wbInvalid } = parseWbArticles(wbRaw)

  // Предпросмотр: имя из поля или из @handle первой ссылки (реальное поведение сабмита)
  const firstHandle = parsed.find((p) => p.handle)?.handle
  const previewName = draft.name.trim() || (firstHandle ? firstHandle.replace(/^@/, '') : '')
  const wbHint = wbValid.length > 0
    ? `${wbValid.length} ${plural(wbValid.length, 'артикул', 'артикула', 'артикулов')}`
    : wbKeywords.trim() ? 'настроено' : 'Не настроено'

  const submit = async () => {
    if (!canParse || !canSubmit) return
    setSubmitting(true)
    const parsedKws = wbKeywords.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
    store.setDraft({ wbKeywords: parsedKws, wbMode })
    try {
      // «Все + разметка» — это режим TAG: ролики без артикула тоже сохраняются,
      // совпавшие помечаются. Раньше сюда уезжал только булев флаг, и бэкенд
      // выводил из него FILTER — выбор режима в мастере не значил ничего.
      const isSearchArticles = wbMode === 'all' || wbValid.length > 0
      const { creator: newCreator, attached, errors, jobs } = await createCreatorFromDraft(store.getDraft(), {
        isSearchArticles,
        articleSearchMode: isSearchArticles ? (wbMode === 'all' ? 'TAG' : 'FILTER') : 'OFF',
        firstParsingDate: backfillEnabled ? backfillDate : undefined,
      })
      if (wbValid.length > 0) store.setArticles(newCreator.h, wbValid)
      store.resetDraft()
      if (errors.length > 0) {
        const quotaError = /credit|кредит/i.test(errors[0])
        const msg = quotaError
          ? attached > 0
            ? 'Площадки привязаны, но часть задач не запущена: недостаточно кредитов.'
            : 'Недостаточно кредитов — площадки не привязаны.'
          : `Операция завершена частично: ${errors[0]}`
        toast.error(msg)
      }
      // Ни одна площадка не привязалась — парсинг не стартовал, экран
      // «идёт парсинг» был бы враньём; ведём в список к созданному креатору.
      if (attached === 0 || jobs.length === 0) {
        if (attached > 0 && jobs.length === 0) toast.error('Площадки добавлены, но сервер не подтвердил запуск парсинга')
        navigate('/app/creators')
        return
      }
      navigate('/app/creators/add/parsing', { state: { jobs } })
    } catch (e) {
      if (e instanceof PartialCreatorWorkflowError) {
        toast.error('Креатор создан частично. Обновите список и завершите настройку площадок.')
        navigate('/app/creators')
      } else {
        toast.error(safeApiErrorMessage(e instanceof ApiError ? e : undefined, 'Не удалось добавить креатора'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  // ── Шаг 2 ────────────────────────────────────────────────────────────────────
  if (step === 2) {
    return (
      <AddModalFrame
        step="Новый креатор · Шаг 2 из 2"
        title="Настройки"
        sub="Всё опционально — пропустите то, что не нужно сейчас."
        onClose={() => navigate('/app/creators')}
        footer={
          <>
            <button className="btn ghost" onClick={() => setStep(1)}>
              <span style={{ display: 'inline-flex', transform: 'rotate(180deg)' }}><Ic n="chevron" size={13} /></span>
              Назад
            </button>
            <button className={'btn primary' + (submitting ? ' is-loading' : '')} disabled={!canSubmit} aria-disabled={!canSubmit} onClick={submit}>
              {submitting ? 'Добавляем…' : 'Добавить'} <span className="acc-nudge"><Ic n="arrow" size={14} /></span>
            </button>
          </>
        }
      >
        <div className="acc-fade-swap" style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 6 }}>

          {/* F19: секция «Команда» (куратор, инвайт-тогл) убрана — POST /creators не принимает
              curator_id по имени, а инвайт-ссылки при создании нет. Куратор назначается в карточке. */}

          {/* ── Сбор контента ── */}
          <section style={SECTION_STYLE}>
            <SectionHead icon="video" title="Сбор контента" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* теги */}
              <div>
                <LabelRow optional>Теги</LabelRow>
                <div className="add-inp" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '8px 12px', borderRadius: 14, border: '1.5px solid var(--line-3)', background: 'var(--fill-1)', minHeight: 44, alignItems: 'center', boxSizing: 'border-box' }}>
                  {(draft.tags ?? []).map((t) => (
                    <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 7px 5px 12px', borderRadius: 999, background: 'var(--fill-2)', fontSize: 12.5, color: 'var(--ink)' }}>
                      {t}
                      <button
                        type="button"
                        aria-label={`Убрать тег ${t}`}
                        style={{ border: 'none', background: 'var(--fill-3)', width: 17, height: 17, borderRadius: 999, cursor: 'pointer', fontSize: 10, color: 'var(--ink-3)', display: 'grid', placeItems: 'center', lineHeight: 1, padding: 0 }}
                        onClick={() => store.setDraft({ tags: (draft.tags ?? []).filter((x) => x !== t) })}
                      >
                        ✕
                      </button>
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
                      } else if (e.key === 'Backspace' && !tagInput && (draft.tags ?? []).length > 0) {
                        store.setDraft({ tags: (draft.tags ?? []).slice(0, -1) })
                      }
                    }}
                    placeholder={(draft.tags ?? []).length === 0 ? 'Тег, Enter для добавления…' : ''}
                    style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: 13, minWidth: 140, flex: 1, color: 'var(--ink)', padding: '2px 0' }}
                  />
                </div>
                {tagInput.length > 0 && tagSuggestions.filter((s) => s.toLowerCase().includes(tagInput.toLowerCase()) && !(draft.tags ?? []).includes(s)).length > 0 && (
                  <div style={{ marginTop: 4, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 10, overflow: 'hidden', position: 'relative', zIndex: 10 }}>
                    {tagSuggestions.filter((s) => s.toLowerCase().includes(tagInput.toLowerCase()) && !(draft.tags ?? []).includes(s)).slice(0, 5).map((s) => (
                      <button key={s} type="button" style={{ width: '100%', textAlign: 'left' as const, padding: '8px 12px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 12.5, color: 'var(--ink-2)' }} onClick={() => { store.setDraft({ tags: [...(draft.tags ?? []), s] }); setTagInput('') }}>{s}</button>
                    ))}
                  </div>
                )}
              </div>

              {/* F19: «Частота обновления» убрана — на уровне креатора её в API нет (расписание — B4). */}

              {/* бэкфилл */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 16px', borderRadius: 16, border: '1.5px solid var(--line-3)', background: 'var(--fill-1)' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>Собрать старый контент</div>
                    {/* Подпись про «единственный режим» устарела с ADR-012: теперь
                        выключенный тумблер — это не «всё», а первые 30 роликов.
                        Оператор должен понимать, за что платит при подключении. */}
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                      {backfillEnabled
                        ? 'Соберём всё с выбранной даты — платным будет каждый новый ролик'
                        : 'Без даты соберём 30 свежих роликов — столько стоит подключение'}
                    </div>
                  </div>
                  <Toggle on={backfillEnabled} onClick={() => setBackfillEnabled((v) => !v)} />
                </div>
                {backfillEnabled && (
                  <div className="acc-fade-swap" style={{ marginTop: 8, border: '1.5px solid var(--line-3)', borderRadius: 16, background: 'var(--fill-1)', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Собирать с даты</span>
                      <div style={{ display: 'inline-flex', gap: 4, padding: 4, borderRadius: 999, background: 'var(--fill-2)' }}>
                        {BACKFILL_PRESETS.map(([days, label]) => {
                          const on = backfillDate === daysAgoIso(days)
                          return (
                            <button
                              key={days}
                              type="button"
                              onClick={() => setBackfillDate(daysAgoIso(days))}
                              style={{ padding: '6px 13px', borderRadius: 999, border: 'none', cursor: 'pointer', fontSize: 12.5, fontWeight: on ? 600 : 500, fontFamily: 'inherit', background: on ? 'var(--surface-solid)' : 'transparent', color: on ? 'var(--ink)' : 'var(--ink-3)', boxShadow: on ? '0 1px 4px rgba(0,0,0,.18)' : 'none', transition: 'all .15s' }}
                            >
                              {label}
                            </button>
                          )
                        })}
                      </div>
                      <input
                        type="date"
                        value={backfillDate}
                        max={todayIso}
                        aria-label="Дата начала сбора"
                        onChange={(e) => setBackfillDate(e.target.value)}
                        style={{ fontSize: 12.5, padding: '7px 10px', borderRadius: 10, border: '1.5px solid var(--line-3)', background: 'var(--fill-2)', color: 'var(--ink)', outline: 'none', fontFamily: 'var(--ff-mono)' }}
                      />
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.55 }}>
                      Сбор пойдёт с выбранной даты: <span className="num">after_date</span> — единственный параметр истории у парсера,
                      «N последних роликов» и «весь архив» он не поддерживает.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ── WB-аналитика (сворачиваемая) ── */}
          <section style={{ ...SECTION_STYLE, padding: 0, overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setWbOpen((v) => !v)}
              style={{ width: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 10, padding: '20px 24px', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}
            >
              <span style={{ width: 26, height: 26, borderRadius: 8, background: 'var(--fill-2)', color: 'var(--ink-3)', display: 'grid', placeItems: 'center', flex: '0 0 auto' }}>
                <Ic n="chart" size={13} />
              </span>
              <span className="upper" style={{ fontSize: 11, flex: 1 }}>WB-аналитика</span>
              <span className="muted" style={{ fontSize: 12.5 }}>{wbHint}</span>
              <span style={{ display: 'inline-flex', color: 'var(--ink-4)', transform: wbOpen ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>
                <Ic n="chevDn" size={12} />
              </span>
            </button>
            {wbOpen && (
              <div className="acc-fade-swap" style={{ padding: '0 24px 22px', display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div>
                    <LabelRow>Артикулы WB</LabelRow>
                    <textarea rows={3} className="add-inp" value={wbRaw} onChange={(e) => setWbRaw(e.target.value)} placeholder={'ww12345\n1234567890\nww98765'} style={{ ...INPUT_STYLE, resize: 'none' as const, fontFamily: 'var(--ff-mono)', fontSize: 12.5, padding: '11px 13px', lineHeight: 1.6 }} />
                    {wbRaw.trim().length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 7, alignItems: 'center' }}>
                        {wbValid.map((a) => <span key={a} className="chip accent" style={{ height: 19, fontSize: 10 }}>{a}</span>)}
                        {wbInvalid.map((a) => <span key={a} className="chip" style={{ height: 19, fontSize: 10, borderColor: 'var(--bad,#f44)', color: 'var(--bad,#f44)' }}>✕ {a}</span>)}
                        {wbValid.length > 0 && <span className="muted" style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{wbValid.length} распознано</span>}
                      </div>
                    )}
                  </div>
                  <div>
                    <LabelRow>Ключевые слова</LabelRow>
                    <textarea rows={3} className="add-inp" value={wbKeywords} onChange={(e) => setWbKeywords(e.target.value)} placeholder={'крем для лица\nуход за кожей\nбьюти'} style={{ ...INPUT_STYLE, resize: 'none' as const, fontSize: 12.5, padding: '11px 13px', lineHeight: 1.6 }} />
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Режим сборки</span>
                    <span title="«Все + разметка» позволяет сравнить видео с упоминанием WB-артикула и без" style={{ display: 'inline-flex', cursor: 'help', color: 'var(--ink-4)' }}><Ic n="alert" size={11} /></span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {(['relevant', 'all'] as const).map((m) => {
                      const active = wbMode === m
                      return (
                        <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 14px', borderRadius: 14, border: `1.5px solid ${active ? 'var(--accent)' : 'var(--line-3)'}`, background: active ? 'var(--accent-soft)' : 'var(--fill-1)', cursor: 'pointer', transition: 'all .15s' }}>
                          <input type="radio" name="wb-mode" checked={active} onChange={() => setWbMode(m)} style={{ display: 'none' }} />
                          <RadioDot on={active} />
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: 600 }}>{m === 'relevant' ? 'Только релевантные' : 'Все + разметка'}</div>
                            <div className="muted" style={{ fontSize: 10.5, marginTop: 1 }}>{m === 'relevant' ? 'Видео с упоминанием' : 'A/B — всё + маркировка'}</div>
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </AddModalFrame>
    )
  }

  // ── Шаг 1 ────────────────────────────────────────────────────────────────────
  return (
    <AddModalFrame
      step="Новый креатор · Шаг 1 из 2"
      title="Добавить креатора"
      sub="Вставьте ссылки на площадки — это всё, что нужно. Имя подтянем из профиля."
      onClose={() => navigate('/app/creators')}
      footer={
        <>
          <button className="btn ghost" onClick={() => navigate('/app/creators')}>
            Отмена
          </button>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn ghost" disabled={!canSubmit} aria-disabled={!canSubmit} onClick={() => setStep(2)}>
              Настроить детали
              <Ic n="arrow" size={13} />
            </button>
            <button className="btn primary" disabled={!canSubmit} aria-disabled={!canSubmit} onClick={submit}>
              Добавить и запустить парсинг
              <span className="acc-nudge"><Ic n="arrow" size={14} /></span>
            </button>
          </div>
        </>
      }
    >
      <div className="acc-fade-swap" style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 28, alignItems: 'start', paddingBottom: 8 }}>
        {/* левая колонка — форма */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div>
            <LabelRow optional>Имя</LabelRow>
            <input
              className="add-inp"
              value={draft.name}
              onChange={(e) => store.setDraft({ name: e.target.value })}
              placeholder="Оставьте пустым — возьмём из профиля"
              style={INPUT_STYLE}
            />
          </div>

          <div>
            <LabelRow required>Ссылки на площадки</LabelRow>
            <MultiLinkInput value={draft.url} onChange={(v) => store.setDraft({ url: v })} autoFocus />
            {parsed.length === 0 && (
              <div className="muted" style={{ fontSize: 12, marginTop: 10 }}>
                Поддержка: TikTok · YouTube · Instagram · VK · Threads · Likee · Дзен
              </div>
            )}
          </div>
        </div>

        {/* правая колонка — живой предпросмотр */}
        <div style={{ position: 'sticky', top: 0, border: '1.5px solid var(--line)', borderRadius: 20, background: 'var(--fill-1)', padding: '18px 18px 20px' }}>
          <div className="upper" style={{ fontSize: 10, marginBottom: 16 }}>Предпросмотр</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 48, height: 48, borderRadius: 999, background: 'var(--accent-soft)', color: 'var(--accent-2)', display: 'grid', placeItems: 'center', fontSize: 20, fontWeight: 700, flex: '0 0 auto' }}>
              {previewName ? previewName[0].toUpperCase() : '?'}
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: previewName ? 'var(--ink)' : 'var(--ink-4)' }}>
                {previewName || 'Имя подтянется из профиля'}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                {recognized.length > 0
                  ? `${recognized.length} ${plural(recognized.length, 'площадка', 'площадки', 'площадок')}`
                  : 'Пока нет площадок'}
              </div>
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--line)', margin: '16px 0 14px' }} />

          {recognized.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recognized.map((p, i) => (
                <div key={p.url + i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 12, background: 'var(--fill-2)', border: '1px solid var(--line)' }}>
                  {p.platform && <Plat p={p.platform} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.15 }}>{p.platform ? PLAT_MAP[p.platform].name : '—'}</div>
                    <div className="muted num" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.handle || p.url}</div>
                  </div>
                </div>
              ))}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, padding: '9px 12px', borderRadius: 10, background: 'var(--accent-soft)', color: 'var(--accent-2)', fontSize: 11.5 }}>
                <Ic n="sparkle" size={12} />
                {/* 2 кредита за привязку площадки — единственная задокументированная цена (profile discovery) */}
                <span>{recognized.length * 2} кред. — привязка площадок, по 2 за профиль</span>
              </div>
            </div>
          ) : (
            <div className="muted" style={{ padding: '14px 6px', textAlign: 'center', fontSize: 12.5, lineHeight: 1.5 }}>
              Добавьте ссылку — площадки появятся здесь.
            </div>
          )}
        </div>
      </div>
    </AddModalFrame>
  )
}

/** Подписи под реальный parsing_status аккаунта (никаких выдуманных «готово») */
const PARSE_UI: Record<ParsingStatus, { sub: string; chip: string; cls: string }> = {
  done: { sub: 'Данные получены', chip: 'Готово', cls: 'ok' },
  parsing: { sub: 'Собираем данные…', chip: 'Парсинг', cls: 'parsing' },
  pending: { sub: 'Ожидает очереди', chip: 'В очереди', cls: 'queued' },
  error: { sub: 'Не удалось собрать', chip: 'Ошибка', cls: 'error' },
}

export function AppAddParsing() {
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const { user } = useAuth()
  const canParse = canStartParsing(user?.teamRole)
  // F20: опрашиваем GET /creators/{id} каждые 5 с, пока все аккаунты не done/error,
  // максимум 3 минуты — дальше честно говорим, что сбор идёт дольше обычного.
  const [created, setCreated] = useState(() => store.getLastCreated())
  const [slow, setSlow] = useState(false)
  const [jobs, setJobs] = useState<ParsingJob[]>(() => {
    const state = location.state as { jobs?: unknown } | null
    return Array.isArray(state?.jobs) ? state.jobs as ParsingJob[] : []
  })
  const [jobPollError, setJobPollError] = useState('')
  useEffect(() => {
    if (!created?.id) return
    const id = created.id
    const startedAt = Date.now()
    let stopped = false
    const finished = (accs: { parsingStatus: ParsingStatus }[]) =>
      accs.length > 0 && accs.every((a) => a.parsingStatus === 'done' || a.parsingStatus === 'error')
    const tick = async () => {
      if (stopped) return
      try {
        const full = await getCreator(id)
        if (stopped) return
        if (full) setCreated(full)
        if (full && finished(full.accounts ?? [])) return
      } catch {
        /* сеть моргнула — следующий тик повторит */
      }
      if (Date.now() - startedAt > 3 * 60_000) { setSlow(true); return }
      timer = window.setTimeout(tick, 5000)
    }
    let timer = window.setTimeout(tick, 5000)
    return () => { stopped = true; window.clearTimeout(timer) }
  }, [created?.id])
  useEffect(() => {
    const active = jobs.filter((job) => !isTerminalParsingJob(job.status))
    if (active.length === 0) return
    let stopped = false
    let timer = 0
    const tick = async () => {
      const settled = await Promise.allSettled(active.map((job) => getParsingJob(job.id)))
      if (stopped) return
      const refreshed = settled.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])
      const failed = settled.find((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (refreshed.length > 0) {
        setJobPollError('')
        setJobs((current) => current.map((job) => refreshed.find((next) => next.id === job.id) ?? job))
      }
      if (failed) {
        setJobPollError(parsingErrorMessage(failed.reason instanceof ApiError ? failed.reason : {}))
      }
      if (!stopped) timer = window.setTimeout(tick, 5000)
    }
    timer = window.setTimeout(tick, 5000)
    return () => { stopped = true; window.clearTimeout(timer) }
  }, [jobs])
  // Прогресс — из parsing_status привязанных аккаунтов, а не «n−1 из n готово».
  const accounts = created?.accounts ?? []
  const doneCount = accounts.filter((a) => a.parsingStatus === 'done').length
  const progress = accounts.length > 0 ? Math.round((doneCount / accounts.length) * 100) : 0
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div style={{ filter: 'brightness(0.35) blur(2px)', position: 'absolute', inset: 0 }}>
        <AppCreators />
      </div>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(18px)' }} />
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 40 }}>
        <div className="glass acc-modal-in" style={{ width: 620, padding: 36, display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <Av name={created?.name ?? 'Креатор'} size={56} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>{created ? `${created.name} добавлен` : 'Креатор добавлен'}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                {slow
                  ? 'Сбор идёт дольше обычного — статус обновится в карточке креатора'
                  : accounts.length > 0 && accounts.every((a) => a.parsingStatus === 'done' || a.parsingStatus === 'error')
                    ? 'Сбор завершён'
                    : 'Парсинг запущен — статус обновляется каждые 5 секунд'}
              </div>
            </div>
            {!slow && !(accounts.length > 0 && accounts.every((a) => a.parsingStatus === 'done' || a.parsingStatus === 'error')) && (
              <div className="ring" style={{ width: 22, height: 22 }} />
            )}
          </div>

          {accounts.length > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 12 }}>
                <span className="muted">Собрано площадок</span>
                <span className="num">{doneCount} / {accounts.length} {plural(accounts.length, 'площадка', 'площадки', 'площадок')}</span>
              </div>
              <div className="prog">
                <div style={{ width: progress + '%' }} />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {accounts.map((a) => {
              const ui = PARSE_UI[a.parsingStatus]
              return (
                <div key={a.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface-solid)' }}>
                  <Plat p={a.platform} lg />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{PLAT_MAP[a.platform].name}</div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ui.sub}
                    </div>
                  </div>
                  <span className={'ps ' + ui.cls}>
                    {a.parsingStatus === 'done' ? <Ic n="check" size={11} /> : <span className="dot" />}
                    {ui.chip}
                  </span>
                </div>
              )
            })}
            {accounts.length === 0 && (
              <div className="muted" style={{ padding: '14px 6px', textAlign: 'center', fontSize: 12.5, lineHeight: 1.5 }}>
                Список площадок и их статусы — в карточке креатора.
              </div>
            )}
          </div>

          {jobPollError && <div role="alert" style={{ color: 'var(--bad)', fontSize: 12 }}>{jobPollError}. Повторная проверка будет выполнена автоматически.</div>}
          {jobs.length > 0 && (
            <div style={{ display: 'grid', gap: 10 }}>
              {jobs.map((job) => {
                const account = accounts.find((item) => item.id === job.accountId)
                return (
                  <ParsingJobStatus
                    key={job.id}
                    job={job}
                    onRetry={canParse && account ? async (targetUrls) => {
                      try {
                        const retried = await startParsing(account.id, { platform: account.platform, targetUrls })
                        setJobs((current) => [retried, ...current])
                        toast.success('Повторная задача принята')
                      } catch (error) {
                        toast.error(parsingErrorMessage(error instanceof ApiError ? error : {}))
                      }
                    } : undefined}
                  />
                )
              })}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="muted" style={{ fontSize: 11 }}>
              Можно закрыть — сбор идёт на бэкенде
            </span>
            <button className="btn primary" onClick={() => navigate(created ? '/app/profile/' + created.id : '/app/creators')}>
              {created ? 'Перейти к креатору' : 'К списку креаторов'} <span className="acc-nudge"><Ic n="arrow" size={14} /></span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
