import { useNavigate } from 'react-router-dom'
import { AccessibleDialog } from '@/components/AccessibleDialog'

function PaymentUnavailable({ context }: { context: string }) {
  const navigate = useNavigate()
  const close = () => navigate('/app/billing', { replace: true })

  return (
    <div className="dk" style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'var(--bg)' }} />
      <AccessibleDialog titleId="payment-unavailable-title" descriptionId="payment-unavailable-description" onClose={close} panelStyle={{ width: 520, padding: 28 }}>
        <div className="upper" style={{ marginBottom: 10 }}>Оплата</div>
        <h1 id="payment-unavailable-title" className="disp" style={{ fontSize: 30, margin: 0 }}>
          Онлайн-оплата пока недоступна
        </h1>
        <p id="payment-unavailable-description" className="muted" style={{ fontSize: 14, lineHeight: 1.6, margin: '14px 0 20px' }}>
          {context} Тариф назначает менеджер; этот экран не выполняет списаний и не меняет подписку.
        </p>
        <button type="button" className="btn primary" onClick={close}>Вернуться к тарифу</button>
      </AccessibleDialog>
    </div>
  )
}

export function AppPaySelect() {
  return <PaymentUnavailable context="Выбор и подключение тарифа на сайте ещё не подключены." />
}

export function AppPayCheckout() {
  return <PaymentUnavailable context="Переход к платёжному провайдеру ещё не подключён." />
}

export function AppPaySuccess() {
  return <PaymentUnavailable context="Статус оплаты нельзя подтвердить без ответа платёжного сервера." />
}

export function AppPayError() {
  return <PaymentUnavailable context="Повтор платежа нельзя запустить без платёжного сервера." />
}

export function AppTrialEnding() {
  return <PaymentUnavailable context="Продление пробного периода через кабинет ещё не подключено." />
}
