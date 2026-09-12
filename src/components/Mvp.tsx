import { ApiError, importSheet } from '@/api/client'
import { createPortal } from 'react-dom'
import type { SheetImportReport } from '@/api/client'
// Mvp.tsx — Telegram channel · creator access · backfill quota · Sheets bridge.
// Ported from dark-mvp.jsx.

import { useState } from 'react'
import type { JSX } from 'react'
import type { Creator, TgAccess } from '@/data/types'
import { store, PORTAL_BASE } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { useToast } from '@/lib/toast'
import { copy } from '@/lib/clipboard'
import { Ic } from './ui'
import { MvpToggle } from './PlanFact'

// ── Telegram icon ───────────────────────────────────────────────────────────
export function TgIcon({ size = 16 }: { size?: number }) {
  return (
    <span
      style={{
        width: size + 8,
        height: size + 8,
        borderRadius: 8,
        flex: '0 0 auto',
        display: 'grid',
        placeItems: 'center',
        background: 'linear-gradient(135deg,#2AABEE,#229ED9)',
      }}
    >
      <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff">
        <path d="M21.5 4.3 3.3 11.3c-1 .4-1 1.4-.2 1.7l4.6 1.4 1.8 5.6c.2.6.4.6.8.6l2.5-2.3 4.5 3.3c.8.4 1.4.2 1.6-.8l2.9-13.6c.3-1.2-.5-1.8-1.3-1.5z" />
      </svg>
    </span>
  )
}

// ── Telegram as a creator channel (not a parse platform) ────────────────────
export function MvpTgChannel({ c, compact }: { c: { tg: { access: TgAccess; notify: boolean } }; compact?: boolean }) {
  const toast = useToast()
  const s = c.tg.access
  const map: Record<TgAccess, { chip: JSX.Element; act: string }> = {
    active: {
      chip: (
        <span className="chip good" style={{ height: 24, fontSize: 11 }}>
          <span className="dot" />
          Подключён
        </span>
      ),
      act: 'Написать',
    },
    sent: {
      chip: (
        <span className="chip" style={{ height: 24, fontSize: 11, color: '#2AABEE' }}>
          <span className="dot" style={{ background: '#2AABEE' }} />
          Доступ отправлен
        </span>
      ),
      act: 'Напомнить',
    },
    none: {
      chip: (
        <span className="chip muted" style={{ height: 24, fontSize: 11 }}>
          <span className="dot" />
          Не подключён
        </span>
      ),
      act: 'Отправить доступ',
    },
  }
  const m = map[s]
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 13, padding: compact ? '0' : '14px 0' }}>
      <TgIcon size={18} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 500 }}>Telegram-канал</div>
        <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
          Доставка доступа · уведомления о плане
        </div>
      </div>
      {m.chip}
      {s === 'active' ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--ink-3)' }}>
          Уведомления <MvpToggle on={c.tg.notify} />
        </span>
      ) : (
        <button className="btn sm primary" style={{ height: 30 }} onClick={() => toast.success('Доступ отправлен в Telegram')}>
          <TgIcon size={12} />
          {m.act}
        </button>
      )}
    </div>
  )
}

// ── Creator access (token-URL · copy · revoke) ──────────────────────────────
export function AccessBlock({ c, reveal: _reveal }: { c: Creator; reveal?: boolean }) {
  const toast = useToast()
  const [access, setAccess] = useState(c.portalAccess ?? null)
  const doCopy = (text: string, label: string) => {
    void copy(text).then((ok) => (ok ? toast.success(label + ' скопирован') : toast.error('Не удалось скопировать')))
  }

  const generate = () => {
    const result = store.generatePortalAccess(c.h)
    setAccess({ token: result.token, url: result.url, issued: new Date().toLocaleDateString('ru-RU') })
    toast.success('Доступ создан')
  }

  const revoke = () => {
    store.revokePortalAccess(c.h)
    setAccess(null)
    toast.success('Доступ отозван')
  }

  if (!access) {
    return (
      <div className="glass" style={{ padding: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 8 }}>Доступ к порталу</div>
        <div className="muted" style={{ fontSize: 12, marginBottom: 16, lineHeight: 1.5 }}>
          Сгенерируйте ссылку — креатор откроет портал одним кликом.
        </div>
        <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} onClick={generate}>
          <Ic n="link" size={13} />
          Создать доступ
        </button>
      </div>
    )
  }

  const url = access.url ?? PORTAL_BASE + access.token

  return (
    <div className="glass" style={{ padding: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>Доступ к порталу</div>
        <span className="chip good" style={{ height: 24, fontSize: 11 }}>
          <span className="dot" />
          Активен · с {access.issued}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Token URL */}
        <div>
          <div className="upper" style={{ fontSize: 10, marginBottom: 7 }}>Ссылка — отправить в Telegram</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--fill-1)' }}>
            <Ic n="link" size={14} />
            <span className="num" style={{ fontSize: 12, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ink-3)' }}>
              {url}
            </span>
            <button type="button" className="iconbtn" style={{ width: 28, height: 28, cursor: 'pointer' }} title="Скопировать" onClick={() => doCopy(url, 'Ссылка')}>
              <Ic n="copy" size={13} />
            </button>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
        <button className="btn sm primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => doCopy(url, 'Ссылка')}>
          <TgIcon size={12} />
          Скопировать ссылку
        </button>
        <button className="btn sm ghost" onClick={generate}>
          <Ic n="refresh" size={12} />
          Перевыпустить
        </button>
        <button className="btn sm ghost" style={{ color: 'var(--bad)' }} onClick={revoke}>
          <Ic n="cross" size={12} />
          Отозвать
        </button>
      </div>
      <div className="muted" style={{ fontSize: 11, lineHeight: 1.5, marginTop: 12 }}>
        Ссылка открывает портал без пароля — отправьте её креатору в&nbsp;Telegram.
      </div>
    </div>
  )
}

// ── Backfill quota ──────────────────────────────────────────────────────────
const BACKFILL_QUOTA: Record<string, number> = { trial: 20, pro: 500, proplus: 3000 }

export function BackfillRow({ plan = 'trial', used = 6 }: { plan?: 'trial' | 'pro' | 'proplus'; used?: number }) {
  const limit = BACKFILL_QUOTA[plan]
  const left = Math.max(0, limit - used)
  const pct = Math.min(100, Math.round((used / limit) * 100))
  const planName = plan === 'trial' ? 'Trial' : plan === 'pro' ? 'Pro' : 'Pro+'
  const tight = left <= 5
  return (
    <div style={{ padding: '14px 16px', borderRadius: 14, border: '1px solid var(--line-3)', background: 'var(--fill-1)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
        <span
          style={{
            width: 32,
            height: 32,
            borderRadius: 9,
            display: 'grid',
            placeItems: 'center',
            background: 'var(--accent-soft)',
            color: 'var(--accent-2)',
            flex: '0 0 auto',
          }}
        >
          <Ic n="layers" size={15} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 500 }}>Спарсить все старые ролики</div>
          <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
            Бэкфилл истории аккаунта · тариф {planName}
          </div>
        </div>
        <span
          className="num"
          style={{ fontSize: 12, fontWeight: 600, color: tight ? '#E6A93C' : 'var(--ink-2)', whiteSpace: 'nowrap' }}
        >
          {left} из {limit} осталось
        </span>
      </div>
      <div style={{ position: 'relative', height: 6, borderRadius: 999, background: 'var(--fill-2)', overflow: 'hidden', marginTop: 12 }}>
        <div style={{ position: 'absolute', inset: 0, width: pct + '%', borderRadius: 999, background: tight ? '#E6A93C' : 'var(--accent)' }} />
      </div>
      {tight && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 10, fontSize: 11, color: '#E6A93C' }}>
          <Ic n="alert" size={12} />
          Квота почти исчерпана — на Pro лимит 500 роликов/мес
        </div>
      )}
    </div>
  )
}

// ── Google Sheets — quiet import bridge ─────────────────────────────────────
export function SheetsGlyph({ size = 18 }: { size?: number }) {
  return (
    <span
      style={{
        width: size + 10,
        height: size + 10,
        borderRadius: 8,
        flex: '0 0 auto',
        display: 'grid',
        placeItems: 'center',
        background: '#0F9D58',
      }}
    >
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 9h8M8 13h8M8 17h8M12 9v8" />
      </svg>
    </span>
  )
}

// ── Google Sheets import — честная заглушка ──────────────────────────────────
// Импорта таблиц в API кабинета нет (в api/client.ts нет ни одного эндпоинта
// под sheets/import). Раньше здесь был двухшаговый экран с придуманными
// «24 креатора · 58 ссылок · 3 дубля» и тостом «Импортировано» без единого
// запроса — теперь модалка честно говорит, что интеграция ещё не выведена.

type ImportStage = 'pick' | 'preview' | 'done'

/**
 * Мастер импорта листа «Блогеры» (F6.7, ADR-009).
 *
 * Файл читается в браузере как текст и уезжает на бэкенд целиком: разбор намеренно
 * на сервере, иначе правила чтения чужого формата разъедутся между браузером и API.
 * Сначала всегда предпросмотр (dry_run) — пользователь видит, что создастся, до того
 * как оно создастся. XLSX пока не принимаем и говорим об этом прямо.
 */
function SheetsImportModal({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const [stage, setStage] = useState<ImportStage>('pick')
  const [fileName, setFileName] = useState('')
  const [content, setContent] = useState('')
  const [report, setReport] = useState<SheetImportReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const preview = (text: string, name: string) => {
    setBusy(true)
    setError('')
    importSheet(text, true)
      .then((r) => {
        setContent(text)
        setFileName(name)
        setReport(r)
        setStage('preview')
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Не удалось разобрать файл'))
      .finally(() => setBusy(false))
  }

  const apply = () => {
    setBusy(true)
    setError('')
    importSheet(content, false)
      .then((r) => {
        setReport(r)
        setStage('done')
        toast.success(`Импорт завершён: креаторов ${r.creatorsCreated}, площадок ${r.accountsLinked}`)
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Не удалось выполнить импорт'))
      .finally(() => setBusy(false))
  }

  const onPick = (file: File | undefined) => {
    if (!file) return
    file
      .text()
      .then((text) => preview(text, file.name))
      .catch(() => setError('Не удалось прочитать файл'))
  }

  const skipped = (report?.rows ?? []).filter((r) => r.outcome === 'skipped')

  // Через портал в body: у карточки-предка задан backdrop-filter, а он создаёт
  // содержащий блок для position: fixed — окно центрировалось внутри карточки и
  // уезжало за правый край экрана.
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)' }} onClick={onClose}>
      <div className="glass" style={{ width: 560, maxHeight: '86vh', overflowY: 'auto', padding: 28, display: 'flex', flexDirection: 'column', gap: 18 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Импорт из Google Sheets">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="upper" style={{ marginBottom: 8 }}>Импорт</div>
            <h2 className="disp" style={{ fontSize: 26 }}>Лист «Блогеры»</h2>
          </div>
          <button className="iconbtn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="Закрыть">
            <Ic n="cross" size={13} />
          </button>
        </div>

        {stage === 'pick' && (
          <>
            <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.65 }}>
              Сохраните лист как CSV («Файл → Скачать → CSV») и выберите файл. Колонки читаются по порядку:
              ник или ссылка, ФИО, площадка, режим артикулов, дата подключения, id площадки. Первая строка —
              шапка. Ничего не создастся, пока вы не подтвердите: сначала покажем разбор.
            </div>
            <label className="btn primary" style={{ justifyContent: 'center', cursor: 'pointer' }}>
              <SheetsGlyph size={16} />
              {busy ? 'Читаем файл…' : 'Выбрать CSV'}
              <input
                type="file"
                accept=".csv,text/csv"
                style={{ display: 'none' }}
                onChange={(e) => onPick(e.target.files?.[0])}
              />
            </label>
            <div className="muted" style={{ fontSize: 11.5 }}>
              XLSX пока не принимаем: в кабинете нет разбора этого формата, и делать вид, что он есть, нечестно.
            </div>
          </>
        )}

        {stage !== 'pick' && report && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <SheetsGlyph size={16} />
              <span style={{ fontSize: 13.5, fontWeight: 500 }}>{fileName || 'лист'}</span>
              <span className="chip muted" style={{ height: 22, fontSize: 10, marginLeft: 'auto' }}>
                строк: {report.totalRows}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
              {(
                [
                  ['Креаторы', report.creatorsCreated],
                  ['Площадки', report.accountsLinked],
                  ['Настройки', report.settingsUpdated],
                  ['Пропущено', report.skipped],
                ] as Array<[string, number]>
              ).map(([label, value]) => (
                <div key={label} style={{ background: 'var(--fill-1)', borderRadius: 10, padding: '10px 12px' }}>
                  <div className="muted" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</div>
                  <div className="disp" style={{ fontSize: 22, fontWeight: 700 }}>{value}</div>
                </div>
              ))}
            </div>

            {skipped.length > 0 && (
              <div style={{ border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}>
                <div style={{ padding: '10px 14px', fontSize: 12, fontWeight: 500, borderBottom: '1px solid var(--line)' }}>
                  Пропущенные строки
                </div>
                {skipped.slice(0, 8).map((r) => (
                  <div key={r.line} style={{ display: 'flex', gap: 10, padding: '8px 14px', fontSize: 12, borderTop: '1px solid var(--line)' }}>
                    <span className="num" style={{ color: 'var(--ink-4)', minWidth: 34 }}>стр. {r.line}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>{r.fullName || r.handle || '—'}</span>
                    <span className="muted" style={{ textAlign: 'right' }}>{r.reason}</span>
                  </div>
                ))}
                {skipped.length > 8 && (
                  <div className="muted" style={{ padding: '8px 14px', fontSize: 11.5, borderTop: '1px solid var(--line)' }}>
                    и ещё {skipped.length - 8}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {error && (
          <div className="form-error">
            <Ic n="alert" size={13} />
            {error}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button className="btn ghost" onClick={onClose}>
            {stage === 'done' ? 'Закрыть' : 'Отмена'}
          </button>
          {stage === 'preview' && (
            <button className={'btn primary' + (busy ? ' is-loading' : '')} disabled={busy} onClick={apply}>
              Импортировать
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function SheetsImport({ variant = 'card' }: { variant?: 'card' | 'row' | 'inline' }) {
  const [open, setOpen] = useState(false)
  const modal = open && <SheetsImportModal onClose={() => setOpen(false)} />
  if (variant === 'row') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '15px 0', borderTop: '1px solid var(--line)' }}>
        {modal}
        <SheetsGlyph size={16} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            Импорт из Google Sheets
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
            Лист «Блогеры» из таблицы: креаторы, площадки и настройки сбора
          </div>
        </div>
        <button className="btn sm ghost" onClick={() => setOpen(true)}>Импортировать</button>
      </div>
    )
  }
  if (variant === 'inline') {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 9, fontSize: 12, color: 'var(--ink-3)' }}>
        {modal}
        <SheetsGlyph size={13} />
        <span>
          Много креаторов?{' '}
          <button
            type="button"
            style={{ background: 'none', border: 'none', padding: 0, color: 'var(--ink-2)', fontWeight: 500, borderBottom: '1px solid var(--line-3)', cursor: 'pointer', font: 'inherit', fontSize: 12 }}
            onClick={() => setOpen(true)}
          >
            Импорт из Google Sheets
          </button>{' '}
         
        </span>
      </div>
    )
  }
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '16px 18px',
        borderRadius: 14,
        border: '1px dashed var(--line-3)',
        background: 'var(--fill-1)',
      }}
    >
      {modal}
      <SheetsGlyph size={18} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          Импорт из Google Sheets
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
          Лист «Блогеры» из таблицы: креаторы, площадки и настройки сбора
        </div>
      </div>
      <button className="btn sm ghost" onClick={() => setOpen(true)}>Импортировать</button>
    </div>
  )
}

// ── Quota gauge ────────────────────────────────────────────────────────────────
export function QuotaGauge() {
  useStore(() => store.getVersion())
  const { used, limit, pct, remaining, purchased } = store.getQuota()
  const color = pct >= 90 ? 'var(--red, #ff6b6b)' : pct >= 70 ? '#f2c94c' : 'var(--accent-2)'
  const fmt2 = (n: number) => n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'K' : String(n)
  // Показываем ОСТАТОК всего пула: месячный лимит + купленные кредиты.
  // Раньше брали только месячный лимит, и воркспейс с купленными кредитами видел «0 / 0».
  const title = `Осталось ${remaining} кредитов: месячный лимит ${limit}, куплено ${purchased}. Списано ${used}.`
  return (
    <div style={{ padding: '10px 16px 12px', borderTop: '1px solid var(--line)' }} title={title}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ fontSize: 11, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Кредиты</span>
        <span className="num" style={{ fontSize: 11, color: pct >= 70 ? color : 'var(--ink-3)' }}>
          {fmt2(remaining)}{limit + purchased > 0 && <span style={{ color: 'var(--ink-4)' }}> / {fmt2(limit + purchased)}</span>}
        </span>
      </div>
      <div style={{ height: 5, borderRadius: 999, background: 'var(--line-2)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.min(pct, 100)}%`, borderRadius: 999, background: color, transition: 'width 0.4s' }} />
      </div>
      {pct >= 90 ? (
        <div style={{ fontSize: 10, color: color, marginTop: 5 }}>
          Кредиты почти закончились — пополните баланс
        </div>
      ) : purchased > 0 ? (
        <div style={{ fontSize: 10, color: 'var(--ink-4)', marginTop: 5 }}>
          из них куплено: {fmt2(purchased)}
        </div>
      ) : null}
    </div>
  )
}
