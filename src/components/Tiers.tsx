// Tiers.tsx — pricing tier card + DataLens add-on. Ported from dark-mvp2.jsx.

import { useNavigate } from 'react-router-dom'
import type { Tier } from '@/data/types'
import { store } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { Ic } from './ui'

export function TierCard({ t }: { t: Tier }) {
  const navigate = useNavigate()
  // open the Pay flow with this tier preselected — a real change, with confirmation
  const choose = () => {
    store.setPayDraft({ tier: t.k })
    navigate('/app/billing/pay')
  }
  return (
    <div
      className="glass"
      style={{
        padding: 28,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        position: 'relative',
        // featured card lets the "Рекомендуем" ribbon escape the top edge;
        // .glass defaults to overflow:hidden which would otherwise clip it.
        overflow: t.featured ? 'visible' : undefined,
        border: t.featured ? '1px solid var(--accent)' : undefined,
        boxShadow: t.featured ? '0 0 0 3px var(--accent-soft)' : undefined,
      }}
    >
      {t.featured && (
        <span className="chip accent" style={{ position: 'absolute', top: -12, left: 26, height: 24, fontSize: 11 }}>
          Рекомендуем
        </span>
      )}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{t.n}</div>
          {t.current && (
            <span className="chip good" style={{ height: 22, fontSize: 11 }}>
              <span className="dot" />
              Текущий
            </span>
          )}
          {t.badge && !t.current && (
            <span className="chip" style={{ height: 22, fontSize: 11 }}>
              {t.badge}
            </span>
          )}
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 5 }}>
          {t.sub}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
        <div className="dispn" style={{ fontSize: 38, letterSpacing: '-0.03em' }}>
          {t.pr}
        </div>
        {t.m && (
          <span className="muted" style={{ fontSize: 14 }}>
            {t.m}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0, borderTop: '1px solid var(--line)' }}>
        {t.q.map(([l, v]) => (
          <div
            key={l}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 0',
              borderBottom: '1px solid var(--line)',
            }}
          >
            <span className="muted" style={{ fontSize: 12 }}>
              {l}
            </span>
            <span className="num" style={{ fontSize: 12, fontWeight: 600 }}>
              {v}
            </span>
          </div>
        ))}
      </div>
      <button
        className={'btn ' + (t.tone === 'primary' ? 'primary' : 'ghost') + (t.current ? '' : ' lg')}
        style={{ justifyContent: 'center', marginTop: 'auto', opacity: t.current ? 0.6 : 1, pointerEvents: t.current ? 'none' : 'auto' }}
        disabled={t.current}
        onClick={choose}
      >
        {t.current ? 'Текущий тариф' : t.cta}
        {!t.current && <Ic n="arrow" size={14} />}
      </button>
    </div>
  )
}

export function DataLensAddon() {
  const navigate = useNavigate()
  const connected = useStore(() => store.getBilling().dataLens)
  return (
    <div
      className="glass"
      style={{
        padding: 28,
        display: 'grid',
        gridTemplateColumns: '1fr auto',
        gap: 20,
        alignItems: 'center',
        background: 'linear-gradient(120deg, var(--accent-soft), transparent 70%)',
      }}
    >
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <span
          style={{
            width: 48,
            height: 48,
            borderRadius: 13,
            display: 'grid',
            placeItems: 'center',
            background: 'var(--accent-soft)',
            color: 'var(--accent-2)',
            flex: '0 0 auto',
          }}
        >
          <Ic n="chart" size={22} />
        </span>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>DataLens</div>
            <span className="chip" style={{ height: 22, fontSize: 11 }}>
              add-on
            </span>
            {connected && (
              <span className="chip good" style={{ height: 22, fontSize: 11 }}>
                <span className="dot" />
                Подключено
              </span>
            )}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4, maxWidth: '52ch' }}>
            Продвинутая аналитика и клиентские дашборды — подключается отдельно к любому тарифу.
          </div>
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div className="dispn" style={{ fontSize: 26, letterSpacing: '-0.03em' }}>
          +6 900 ₽<span className="muted" style={{ fontSize: 13 }}> / мес</span>
        </div>
        {connected ? (
          <button className="btn sm ghost" style={{ marginTop: 10, justifyContent: 'center' }} onClick={() => navigate('/app/datalens')}>
            Открыть
          </button>
        ) : (
          <button
            className="btn sm primary"
            style={{ marginTop: 10, justifyContent: 'center' }}
            onClick={() => {
              store.setPayDraft({ dataLens: true })
              navigate('/app/billing/pay')
            }}
          >
            Подключить
          </button>
        )}
      </div>
    </div>
  )
}
