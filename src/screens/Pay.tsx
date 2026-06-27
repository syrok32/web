// Pay.tsx — ЮKassa checkout flow (select → checkout → success/error) + trial ending.
// Modals overlay the blurred billing page. From dark-mvp2.jsx.

import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Ic } from '@/components/ui'
import { store } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { priceNum } from '@/lib/format'
import { DATALENS_PRICE } from '@/data/mock'
import { AppBilling } from './Account'

function PayModal({ children, width = 560 }: { children: ReactNode; width?: number }) {
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div style={{ filter: 'brightness(0.35) blur(2px)', position: 'absolute', inset: 0 }}>
        <AppBilling />
      </div>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(18px)' }} />
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 40 }}>
        <div className="glass" style={{ width, padding: 32, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {children}
        </div>
      </div>
    </div>
  )
}

function YkBadge() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--ink-3)' }}>
      <span style={{ width: 18, height: 18, borderRadius: 5, background: '#6A4CF5', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700 }}>Ю</span>
      Оплата через ЮKassa
    </span>
  )
}

// 1 · select tier
export function AppPaySelect() {
  const navigate = useNavigate()
  const tiers = useStore(() => store.getTiers()).filter((t) => t.k !== 'free')
  const draft = useStore(() => store.getPayDraft())
  const tier = draft.tier === 'free' ? 'pro' : draft.tier
  const addon = draft.dataLens
  const selected = tiers.find((t) => t.k === tier) ?? tiers[0]
  const total = priceNum(selected.pr) + (addon ? DATALENS_PRICE : 0)
  return (
    <PayModal width={620}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div className="upper" style={{ marginBottom: 10 }}>
            Оформление · шаг 1 из 2
          </div>
          <h2 className="disp" style={{ fontSize: 30 }}>
            Выберите тариф
          </h2>
        </div>
        <button className="iconbtn" style={{ width: 36, height: 36 }} onClick={() => navigate('/app/billing')} aria-label="Закрыть">
          <Ic n="cross" size={14} />
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {tiers.map((t) => {
          const k = t.k
          const n = t.n
          const p = t.pr
          const s = `${t.videosPerMonth.toLocaleString('ru-RU')} видео · AI ${t.aiPerMonth === null ? '∞' : t.aiPerMonth.toLocaleString('ru-RU')}`
          return (
          <button
            key={k}
            onClick={() => store.setPayDraft({ tier: k })}
            style={{
              textAlign: 'left',
              cursor: 'pointer',
              padding: '16px 18px',
              borderRadius: 14,
              background: 'var(--fill-1)',
              border: tier === k ? '1px solid var(--accent)' : '1px solid var(--line)',
              boxShadow: tier === k ? '0 0 0 3px var(--accent-soft)' : 'none',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{n}</span>
              <span
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 999,
                  border: '1px solid ' + (tier === k ? 'var(--accent)' : 'var(--line-3)'),
                  background: tier === k ? 'var(--accent)' : 'transparent',
                  display: 'grid',
                  placeItems: 'center',
                  color: '#06231D',
                }}
              >
                {tier === k && <Ic n="check" size={11} sw={3} />}
              </span>
            </div>
            <div className="disp num" style={{ fontSize: 22, marginTop: 8 }}>
              {p}
              <span className="muted" style={{ fontSize: 12 }}>
                {' '}
                /мес
              </span>
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
              {s}
            </div>
          </button>
          )
        })}
      </div>
      <button
        onClick={() => store.setPayDraft({ dataLens: !addon })}
        style={{ textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 13, padding: '14px 16px', borderRadius: 14, background: 'var(--fill-1)', border: '1px solid var(--line)' }}
      >
        <span
          style={{
            width: 20,
            height: 20,
            borderRadius: 6,
            border: '1px solid ' + (addon ? 'var(--accent)' : 'var(--line-3)'),
            background: addon ? 'var(--accent)' : 'transparent',
            display: 'grid',
            placeItems: 'center',
            color: '#06231D',
            flex: '0 0 auto',
          }}
        >
          {addon && <Ic n="check" size={12} sw={3} />}
        </span>
        <span style={{ width: 34, height: 34, borderRadius: 9, display: 'grid', placeItems: 'center', background: 'var(--accent-soft)', color: 'var(--accent-2)', flex: '0 0 auto' }}>
          <Ic n="chart" size={15} />
        </span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 500 }}>DataLens add-on</div>
          <div className="muted" style={{ fontSize: 11 }}>
            Расширенная аналитика — отдельно
          </div>
        </div>
        <span className="num" style={{ fontSize: 13, fontWeight: 600 }}>
          +6 900 ₽
        </span>
      </button>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--line)', paddingTop: 18 }}>
        <div>
          <div className="muted" style={{ fontSize: 11 }}>
            Итого в месяц
          </div>
          <div className="disp num" style={{ fontSize: 30 }}>
            {total.toLocaleString('ru-RU')} ₽
          </div>
        </div>
        <button className="btn primary lg" onClick={() => navigate('/app/billing/pay/checkout')}>
          К оплате <Ic n="arrow" size={14} />
        </button>
      </div>
      <YkBadge />
    </PayModal>
  )
}

// 2 · checkout
export function AppPayCheckout() {
  const navigate = useNavigate()
  const tiers = useStore(() => store.getTiers())
  const draft = useStore(() => store.getPayDraft())
  const selected = tiers.find((t) => t.k === draft.tier) ?? tiers[2]
  const total = priceNum(selected.pr) + (draft.dataLens ? DATALENS_PRICE : 0)
  const rows: Array<[string, string]> = [[`Тариф ${selected.n}`, selected.pr]]
  if (draft.dataLens) rows.push(['DataLens add-on', `${DATALENS_PRICE.toLocaleString('ru-RU')} ₽`])
  return (
    <PayModal>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div className="upper" style={{ marginBottom: 10 }}>
            Оформление · шаг 2 из 2
          </div>
          <h2 className="disp" style={{ fontSize: 30 }}>
            Оплата
          </h2>
        </div>
        <button className="iconbtn" style={{ width: 36, height: 36 }} onClick={() => navigate('/app/billing')} aria-label="Закрыть">
          <Ic n="cross" size={14} />
        </button>
      </div>
      <div style={{ padding: '16px 18px', borderRadius: 14, background: 'var(--fill-1)', border: '1px solid var(--line)' }}>
        {rows.map(([l, v]) => (
          <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', fontSize: 13 }}>
            <span className="muted">{l}</span>
            <span className="num">{v}</span>
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0 2px', marginTop: 6, borderTop: '1px solid var(--line)' }}>
          <span style={{ fontWeight: 600 }}>Итого / мес</span>
          <span className="num" style={{ fontWeight: 700 }}>
            {total.toLocaleString('ru-RU')} ₽
          </span>
        </div>
      </div>
      <div style={{ padding: '20px 18px', borderRadius: 14, border: '1px solid var(--line)', textAlign: 'center', background: 'linear-gradient(120deg, rgba(106,76,245,0.08), transparent)' }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, margin: '0 auto 12px', background: '#6A4CF5', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 700 }}>Ю</div>
        <div style={{ fontSize: 14, fontWeight: 500 }}>Защищённая оплата ЮKassa</div>
        <div className="muted" style={{ fontSize: 12, marginTop: 6, maxWidth: '40ch', marginInline: 'auto' }}>
          Картой МИР / Visa / Mastercard, SberPay или по счёту для юрлиц. Вы перейдёте на форму ЮKassa.
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn ghost" onClick={() => navigate('/app/billing/pay')}>
          Назад
        </button>
        <button className="btn primary lg" style={{ flex: 1, justifyContent: 'center' }} onClick={() => navigate('/app/billing/pay/success')}>
          Перейти к оплате · {total.toLocaleString('ru-RU')} ₽
        </button>
      </div>
    </PayModal>
  )
}

// 3 · success · 4 · error
function PayResult({ ok }: { ok: boolean }) {
  const navigate = useNavigate()
  const tiers = useStore(() => store.getTiers())
  const draft = useStore(() => store.getPayDraft())
  const selected = tiers.find((t) => t.k === draft.tier) ?? tiers[2]
  // commit the selection to the active plan on a successful payment
  useEffect(() => {
    if (ok) store.applyPay()
  }, [ok])
  const detail: Array<[string, string]> = [
    [`Тариф ${selected.n}`, 'до 1 июля'],
    ...(draft.dataLens ? ([['DataLens add-on', 'активен']] as Array<[string, string]>) : []),
    ...selected.q.slice(0, 2),
  ]
  return (
    <PayModal width={520}>
      <div style={{ textAlign: 'center', padding: '8px 4px' }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 18,
            margin: '0 auto 18px',
            display: 'grid',
            placeItems: 'center',
            background: ok ? 'rgba(31,168,110,0.14)' : 'rgba(224,69,47,0.13)',
            color: ok ? 'var(--good)' : 'var(--bad)',
          }}
        >
          <Ic n={ok ? 'check' : 'alert'} size={30} />
        </div>
        <h2 className="disp" style={{ fontSize: 30 }}>
          {ok ? 'Оплата прошла' : 'Платёж не прошёл'}
        </h2>
        <div className="muted" style={{ fontSize: 14, marginTop: 10, maxWidth: '42ch', marginInline: 'auto' }}>
          {ok
            ? `Тариф ${selected.n}${draft.dataLens ? ' и DataLens' : ''} активны. Чек отправлен на anna@seasilk.ru, следующее списание — 1 июля 2026.`
            : 'ЮKassa отклонила платёж: недостаточно средств или банк отклонил операцию. Деньги не списаны — попробуйте другую карту.'}
        </div>
        {ok ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 20, textAlign: 'left' }}>
            {detail.map(([l, v]) => (
              <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 14px', borderRadius: 10, background: 'var(--fill-1)', fontSize: 12 }}>
                <span className="muted">{l}</span>
                <span className="num" style={{ fontWeight: 600 }}>
                  {v}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        <div style={{ display: 'flex', gap: 10, marginTop: 22, justifyContent: 'center' }}>
          {ok ? (
            <button className="btn primary lg" onClick={() => navigate('/app/dashboard')}>
              Перейти в кабинет <Ic n="arrow" size={14} />
            </button>
          ) : (
            <>
              <button className="btn ghost" onClick={() => navigate('/app/billing/pay')}>
                Изменить карту
              </button>
              <button className="btn primary lg" onClick={() => navigate('/app/billing/pay/success')}>
                Повторить оплату
              </button>
            </>
          )}
        </div>
      </div>
      {!ok && <YkBadge />}
    </PayModal>
  )
}

export function AppPaySuccess() {
  return <PayResult ok={true} />
}
export function AppPayError() {
  return <PayResult ok={false} />
}

// 5 · trial ending
export function AppTrialEnding() {
  const navigate = useNavigate()
  return (
    <PayModal width={560}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span style={{ width: 46, height: 46, borderRadius: 13, display: 'grid', placeItems: 'center', background: 'rgba(230,169,60,0.16)', color: '#E6A93C', flex: '0 0 auto' }}>
          <Ic n="clock" size={22} />
        </span>
        <div>
          <div className="upper" style={{ marginBottom: 6 }}>
            Trial заканчивается
          </div>
          <h2 className="disp" style={{ fontSize: 28 }}>
            Осталось 2 дня
          </h2>
        </div>
      </div>
      <div className="muted" style={{ fontSize: 14, lineHeight: 1.55 }}>
        Пробный период закончится 16 июня. Чтобы не потерять креаторов, историю метрик и план/факт — перейдите на Pro. Данные сохранятся.
      </div>
      <div style={{ padding: '14px 16px', borderRadius: 14, background: 'var(--fill-1)', border: '1px solid var(--line)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 9 }}>
          <span className="muted">Креаторы в пространстве</span>
          <span className="num" style={{ color: '#E6A93C', fontWeight: 600 }}>
            3 из 3 · лимит trial
          </span>
        </div>
        <div style={{ height: 7, borderRadius: 999, background: 'var(--fill-2)', overflow: 'hidden' }}>
          <div style={{ width: '100%', height: '100%', background: '#E6A93C' }} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn ghost" onClick={() => navigate('/app/dashboard')}>
          Напомнить позже
        </button>
        <button className="btn primary lg" style={{ flex: 1, justifyContent: 'center' }} onClick={() => navigate('/app/billing/pay')}>
          Перейти на Pro <Ic n="arrow" size={14} />
        </button>
      </div>
      <YkBadge />
    </PayModal>
  )
}
