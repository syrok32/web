// CreatorAccess.tsx — issue creator portal access after adding. From dark-mvp2.jsx.

import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { store } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { Shell, Topstrip } from '@/components/Shell'
import { Ic } from '@/components/ui'
import { inviteCreatorToPortal, ApiError } from '@/api/client'
import { useToast } from '@/lib/toast'
import { copy } from '@/lib/clipboard'
import { safeApiErrorMessage } from '@/lib/safe-errors'

export function AppCreatorAccess() {
  // The creator just added (set by createCreatorFromDraft); fall back to the
  // first known creator, else render a neutral empty state.
  const [params] = useSearchParams()
  const wanted = params.get('creator')
  const c = useStore(() => (wanted ? store.getCreators().find((x) => x.id === wanted) : null) ?? store.getLastCreated() ?? null)
  const navigate = useNavigate()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [ttl, setTtl] = useState(14)
  const [busy, setBusy] = useState(false)
  const [issued, setIssued] = useState<{ url: string; expiresAt: string } | null>(null)
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const issue = async () => {
    if (!c || !emailOk || busy) return
    setBusy(true)
    try {
      const res = await inviteCreatorToPortal(c.id, email.trim(), ttl)
      setIssued(res)
      toast.success('Приглашение создано — отправьте ссылку креатору')
    } catch (e) {
      toast.error(safeApiErrorMessage(e instanceof ApiError ? e : undefined, 'Не удалось создать приглашение'))
    } finally {
      setBusy(false)
    }
  }

  if (!c) {
    return (
      <Shell active="creators">
        <Topstrip
          actions={
            <button className="btn sm ghost" onClick={() => navigate('/app/creators')}>
              <Ic n="arrowL" size={12} />
              К креаторам
            </button>
          }
        />
        <div className="glass" style={{ padding: 32, display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ width: 52, height: 52, borderRadius: 14, display: 'grid', placeItems: 'center', background: 'var(--fill-2)', color: 'var(--ink-3)', flex: '0 0 auto' }}>
            <Ic n="user" size={24} />
          </span>
          <div style={{ flex: 1 }}>
            <h1 className="disp" style={{ fontSize: 34 }}>
              Нет добавленного креатора
            </h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 8 }}>
              Сначала добавьте креатора — затем сможете выдать доступ к порталу.
            </div>
          </div>
        </div>
      </Shell>
    )
  }

  return (
    <Shell active="creators">
      <Topstrip
        actions={
          <>
            <button className="btn sm ghost" onClick={() => navigate('/app/profile')}>
              <Ic n="arrowL" size={12} />
              К креатору
            </button>
            <button className="btn sm primary" onClick={() => navigate('/app/creators')}>
              <Ic n="check" size={12} />
              Готово
            </button>
          </>
        }
      />

      <div style={{ fontSize: 12, color: 'var(--ink-4)', display: 'flex', gap: 8, alignItems: 'center' }}>
        <span>Креаторы</span>
        <Ic n="chevron" size={11} />
        <span>{c.name}</span>
        <Ic n="chevron" size={11} />
        <span style={{ color: 'var(--ink-2)' }}>Доступ</span>
      </div>

      <div className="glass" style={{ padding: 32, display: 'flex', gap: 16, alignItems: 'center' }}>
        <span style={{ width: 52, height: 52, borderRadius: 14, display: 'grid', placeItems: 'center', background: 'rgba(31,168,110,0.14)', color: 'var(--good)', flex: '0 0 auto' }}>
          <Ic n="check" size={24} />
        </span>
        <div style={{ flex: 1 }}>
          <h1 className="disp" style={{ fontSize: 34 }}>
            {c.name} добавлен <span className="it muted">— выдайте доступ</span>
          </h1>
          <div className="muted" style={{ fontSize: 14, marginTop: 8 }}>
            Креатор войдёт в лёгкий портал со своими роликами и метриками. Создайте ссылку-приглашение и отправьте её креатору удобным способом.
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 640px)', gap: 16, alignItems: 'start' }}>
        {/* Реальный доступ: POST /creators/{id}/invite — креатор задаёт пароль по ссылке и входит по email. */}
        <div className="glass" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Приглашение в портал</div>
          {issued ? (
            <>
              <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                Ссылка действует до {issued.expiresAt}. Показывается один раз — скопируйте и отправьте креатору.
              </div>
              <div className="num" style={{ fontSize: 12, padding: '10px 12px', borderRadius: 10, background: 'var(--fill-1)', border: '1px solid var(--line-3)', wordBreak: 'break-all' }}>
                {issued.url}
              </div>
              <button className="btn sm primary" style={{ alignSelf: 'flex-start' }} onClick={() => copy(issued.url).then(() => toast.success('Ссылка скопирована'))}>
                <Ic n="link" size={12} />
                Скопировать ссылку
              </button>
            </>
          ) : (
            <>
              <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                Укажите email креатора: по ссылке он задаст пароль и попадёт в свой портал со своими роликами и метриками.
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="creator@mail.ru"
                aria-label="Email креатора"
                style={{ width: '100%', boxSizing: 'border-box', padding: '11px 13px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)', fontSize: 13, color: 'var(--ink)', outline: 'none' }}
              />
              <div className="tabs" style={{ alignSelf: 'flex-start' }}>
                {[7, 14, 30].map((d) => (
                  <button key={d} className={ttl === d ? 'on' : ''} onClick={() => setTtl(d)}>
                    {d} дней
                  </button>
                ))}
              </div>
              <button className="btn sm primary" style={{ alignSelf: 'flex-start' }} disabled={!emailOk || busy} onClick={issue}>
                <Ic n="link" size={12} />
                {busy ? 'Создаём…' : 'Создать ссылку-приглашение'}
              </button>
            </>
          )}
        </div>
      </div>
    </Shell>
  )
}
