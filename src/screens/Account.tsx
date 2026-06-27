// Account.tsx — Команда · Оплата · Настройки. From dark-pages.jsx.

import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { DATALENS_PRICE, INVOICES, TEAM, TIERS } from '@/data'
import type { Invite, InviteRole } from '@/data'
import { priceNum } from '@/lib/format'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, Ic, Plat, statusChip } from '@/components/ui'
import { DataLensAddon, TierCard } from '@/components/Tiers'
import { SheetsImport, TgIcon } from '@/components/Mvp'
import { useToast } from '@/lib/toast'
import { useSettings } from '@/lib/settings'
import { exportCsv } from '@/lib/exportCsv'
import { downloadTextPdf } from '@/lib/pdf'
import { store, INVITE_BASE } from '@/data/store'
import type { PaymentMethod } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { copy } from '@/lib/clipboard'

const INVITE_ROLE_LABEL: Record<InviteRole, string> = { manager: 'Менеджер', creator: 'Креатор' }

// ── helpers ─────────────────────────────────────────────────────────────────
function Toggle({ on, onClick }: { on: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      style={{
        position: 'relative',
        width: 38,
        height: 21,
        borderRadius: 999,
        flex: '0 0 auto',
        display: 'inline-block',
        border: 'none',
        padding: 0,
        cursor: 'pointer',
        background: on ? 'var(--accent)' : 'var(--fill-3)',
        transition: 'background .2s',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 2.5,
          left: on ? 19.5 : 2.5,
          width: 16,
          height: 16,
          borderRadius: 999,
          background: on ? '#06231D' : 'var(--ink-3)',
          transition: 'left .2s',
        }}
      />
    </button>
  )
}

function roleChip(r: string) {
  if (r === 'Владелец')
    return (
      <span className="chip accent" style={{ height: 24, fontSize: 11 }}>
        {r}
      </span>
    )
  return (
    <span className="chip" style={{ height: 24, fontSize: 11 }}>
      {r}
    </span>
  )
}

// ── Invite modal ──────────────────────────────────────────────────────────
function InviteModal({ onClose, onCreate }: { onClose: () => void; onCreate: (role: InviteRole, ttlDays: number) => void }) {
  const [role, setRole] = useState<InviteRole>('creator')
  const [ttl, setTtl] = useState(30)
  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)' }}
      onClick={onClose}
    >
      <div className="glass" style={{ width: 460, padding: 28, display: 'flex', flexDirection: 'column', gap: 20 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="upper" style={{ marginBottom: 8 }}>
              Приглашение в команду
            </div>
            <h2 className="disp" style={{ fontSize: 26 }}>
              Новая ссылка
            </h2>
          </div>
          <button className="iconbtn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="Закрыть">
            <Ic n="cross" size={13} />
          </button>
        </div>

        <div>
          <div className="upper" style={{ marginBottom: 10 }}>
            Роль
          </div>
          <div className="tabs">
            <button className={role === 'manager' ? 'on' : ''} onClick={() => setRole('manager')}>
              Менеджер
            </button>
            <button className={role === 'creator' ? 'on' : ''} onClick={() => setRole('creator')}>
              Креатор
            </button>
          </div>
          <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
            {role === 'manager' ? 'Добавляет и удаляет креаторов, видит всю аналитику, выдаёт доступы.' : 'Лёгкий портал: свои метрики, личный план и свои ссылки.'}
          </div>
        </div>

        <div>
          <div className="upper" style={{ marginBottom: 10 }}>
            Срок действия
          </div>
          <div className="tabs">
            {[7, 30, 90].map((d) => (
              <button key={d} className={ttl === d ? 'on' : ''} onClick={() => setTtl(d)}>
                {d} дней
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button className="btn ghost" onClick={onClose}>
            Отмена
          </button>
          <button className="btn primary" onClick={() => onCreate(role, ttl)}>
            <Ic n="link" size={13} />
            Создать и скопировать
          </button>
        </div>
      </div>
    </div>
  )
}

// ── 07a · Команда ───────────────────────────────────────────────────────────
export function AppTeam() {
  const toast = useToast()
  const allInvites = useStore(() => store.getInvites())
  const invites = useMemo(() => allInvites.filter((i) => !i.revoked), [allInvites])
  const [inviteOpen, setInviteOpen] = useState(false)

  const copyInvite = async (token: string) => {
    const ok = await copy(INVITE_BASE + token)
    ok ? toast.success('Ссылка-приглашение скопирована') : toast.error('Не удалось скопировать')
  }

  return (
    <Shell active="team">
      {inviteOpen && (
        <InviteModal
          onClose={() => setInviteOpen(false)}
          onCreate={(role, ttl) => {
            const inv = store.createInvite(role, ttl)
            setInviteOpen(false)
            copyInvite(inv.token)
          }}
        />
      )}
      <Topstrip
        search="Поиск по команде…"
        actions={
          <button className="btn sm primary" onClick={() => setInviteOpen(true)}>
            <Ic n="plus" size={12} />
            Пригласить
          </button>
        }
      />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <div className="upper" style={{ marginBottom: 12 }}>
            Аккаунт
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Команда<span className="muted"> · 5</span>
          </h1>
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          3 места свободно в тарифе Pro
        </div>
      </div>

      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="dtwrap">
          <table className="dtable">
            <thead>
              <tr>
                <th style={{ minWidth: 260 }}>Участник</th>
                <th>Роль</th>
                <th className="r">Креаторы</th>
                <th>Последняя активность</th>
                <th>Статус</th>
                <th className="r"></th>
              </tr>
            </thead>
            <tbody>
              {TEAM.map((m) => (
                <tr key={m.mail}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                      <Av name={m.name} size={36} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap' }}>{m.name}</div>
                        <div className="num" style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 2 }}>
                          {m.mail}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>{roleChip(m.role)}</td>
                  <td className="r num" style={{ fontWeight: 600 }}>
                    {m.creators}
                  </td>
                  <td>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {m.last}
                    </span>
                  </td>
                  <td>{statusChip(m.st)}</td>
                  <td className="r">
                    <button type="button" className="iconbtn" style={{ width: 30, height: 30, cursor: 'pointer' }} onClick={() => toast.info('Меню участника · ' + m.name)}>
                      <Ic n="dots" size={14} />
                    </button>
                  </td>
                </tr>
              ))}
              <tr>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                    <div className="av" style={{ width: 36, height: 36, fontSize: 13, borderStyle: 'dashed', color: 'var(--ink-4)', background: 'transparent' }}>
                      <Ic n="mail" size={15} />
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink-3)' }}>kirill@seasilk.ru</div>
                      <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                        Приглашение отправлено · 2 дня назад
                      </div>
                    </div>
                  </div>
                </td>
                <td>{roleChip('Менеджер')}</td>
                <td className="r num" style={{ color: 'var(--ink-4)' }}>
                  —
                </td>
                <td>
                  <span className="muted" style={{ fontSize: 12 }}>
                    —
                  </span>
                </td>
                <td>
                  <span className="chip" style={{ height: 24, fontSize: 11 }}>
                    <span className="dot" />
                    Ожидает
                  </span>
                </td>
                <td className="r">
                  <button type="button" className="btn sm ghost" style={{ height: 30 }} onClick={() => toast.success('Приглашение отозвано')}>
                    Отозвать
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="glass" style={{ padding: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 500 }}>Ссылки-приглашения</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
              Отправьте ссылку — человек присоединится в нужной роли. Доступы к аккаунтам не нужны.
            </div>
          </div>
          <button className="btn sm ghost" onClick={() => setInviteOpen(true)}>
            <Ic n="plus" size={12} />
            Новая ссылка
          </button>
        </div>
        {invites.length === 0 ? (
          <div className="muted" style={{ fontSize: 12, padding: '8px 0' }}>
            Активных приглашений нет — создайте ссылку для куратора или креатора.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {invites.map((inv: Invite) => (
              <div
                key={inv.token}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--fill-1)' }}
              >
                <span className="chip accent" style={{ height: 24, fontSize: 11 }}>
                  {INVITE_ROLE_LABEL[inv.role]}
                </span>
                <span className="num" style={{ fontSize: 12, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {INVITE_BASE}
                  {inv.token}
                </span>
                <span className="muted" style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Ic n="calendar" size={11} />
                  до {inv.expiresAt}
                </span>
                <span className="muted" style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Ic n="user" size={11} />
                  присоединилось: {inv.joined}
                </span>
                <button type="button" className="iconbtn" style={{ width: 30, height: 30, cursor: 'pointer' }} onClick={() => copyInvite(inv.token)} aria-label="Скопировать ссылку">
                  <Ic n="copy" size={13} />
                </button>
                <button
                  type="button"
                  className="btn sm ghost"
                  style={{ height: 30 }}
                  onClick={() => {
                    store.revokeInvite(inv.token)
                    toast.success('Приглашение отозвано')
                  }}
                >
                  Отозвать
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
        {(
          [
            ['Владелец', 'Полный доступ: тариф и оплата, команда, все креаторы и отчёты'],
            ['Менеджер', 'Добавляет и удаляет креаторов, видит всю аналитику, выдаёт доступы'],
            ['Креатор', 'Лёгкий портал: свои метрики, личный план/факт, свои ссылки'],
          ] as Array<[string, string]>
        ).map(([r, d]) => (
          <div className="glass" key={r} style={{ padding: 22 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ fontSize: 14, fontWeight: 500 }}>{r}</div>
              <Ic n="lock" size={14} />
            </div>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.55 }}>
              {d}
            </div>
          </div>
        ))}
      </div>
    </Shell>
  )
}

// ── Payment-method modal (mock: card last-4 / company invoice) ───────────────
function PaymentModal({ current, onClose, onSave }: { current: PaymentMethod; onClose: () => void; onSave: (pm: PaymentMethod) => void }) {
  const [kind, setKind] = useState(current.kind)
  const [label, setLabel] = useState(current.label)
  const valid = kind === 'card' ? /^\d{4}$/.test(label.trim()) : label.trim().length >= 2
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)' }} onClick={onClose}>
      <div className="glass" style={{ width: 440, padding: 28, display: 'flex', flexDirection: 'column', gap: 20 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="upper" style={{ marginBottom: 8 }}>Оплата</div>
            <h2 className="disp" style={{ fontSize: 26 }}>Способ оплаты</h2>
          </div>
          <button className="iconbtn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="Закрыть">
            <Ic n="cross" size={13} />
          </button>
        </div>
        <div className="tabs">
          <button className={kind === 'card' ? 'on' : ''} onClick={() => { setKind('card'); setLabel('') }}>Карта</button>
          <button className={kind === 'invoice' ? 'on' : ''} onClick={() => { setKind('invoice'); setLabel('') }}>Счёт для юрлиц</button>
        </div>
        <div>
          <div className="upper" style={{ marginBottom: 10 }}>{kind === 'card' ? 'Последние 4 цифры' : 'Название компании'}</div>
          <input
            value={label}
            onChange={(e) => setLabel(kind === 'card' ? e.target.value.replace(/\D/g, '').slice(0, 4) : e.target.value)}
            placeholder={kind === 'card' ? '4421' : 'ООО «Сисилк»'}
            autoFocus
            inputMode={kind === 'card' ? 'numeric' : 'text'}
            style={{ width: '100%', boxSizing: 'border-box', padding: '13px 16px', borderRadius: 12, border: '1px solid var(--line-3)', background: 'var(--fill-1)', fontSize: 14, color: 'var(--ink)', outline: 'none', fontFamily: kind === 'card' ? 'var(--ff-mono)' : 'inherit' }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button className="btn ghost" onClick={onClose}>Отмена</button>
          <button className="btn primary" disabled={!valid} aria-disabled={!valid} onClick={() => valid && onSave({ kind, label: label.trim() })}>
            Сохранить
          </button>
        </div>
      </div>
    </div>
  )
}

// ── 07b · Оплата ────────────────────────────────────────────────────────────
export function AppBilling() {
  const navigate = useNavigate()
  const toast = useToast()
  const billing = useStore(() => store.getBilling())
  const [payOpen, setPayOpen] = useState(false)
  const tier = TIERS.find((t) => t.k === billing.tier) ?? TIERS[2]
  const base = priceNum(tier.pr)
  const total = base + (billing.dataLens ? DATALENS_PRICE : 0)
  // the parse-cadence row from the active tier (label is "Обновление" or "Парсинг")
  const cadence = tier.q.find(([l]) => l === 'Обновление' || l === 'Парсинг')?.[1] ?? '—'
  const aiLimit = tier.aiPerMonth === null ? 'безлимит' : tier.aiPerMonth.toLocaleString('ru-RU')
  const quota = store.getQuota()
  const quotaColor = quota.pct >= 90 ? 'var(--red, #ff6b6b)' : quota.pct >= 70 ? '#f2c94c' : 'var(--accent-2)'
  return (
    <Shell active="billing">
      {payOpen && <PaymentModal current={billing.payment} onClose={() => setPayOpen(false)} onSave={(pm) => { store.setPayment(pm); setPayOpen(false); toast.success('Способ оплаты обновлён') }} />}
      <Topstrip
        search="Поиск…"
        actions={
          <button
            className="btn sm ghost"
            onClick={() => {
              exportCsv(
                'invoices',
                [
                  { key: 'd', label: 'Дата' },
                  { key: 'n', label: 'Номер' },
                  { key: 'sum', label: 'Сумма' },
                  { key: 'st', label: 'Статус' },
                ],
                INVOICES,
              )
              toast.success('Счета выгружены — invoices.csv')
            }}
          >
            <Ic n="download" size={12} />
            Все счета
          </button>
        }
      />

      <div>
        <div className="upper" style={{ marginBottom: 12 }}>
          Аккаунт
        </div>
        <h1 className="disp" style={{ fontSize: 30 }}>
          Оплата
        </h1>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 16 }}>
        <div className="glass" style={{ padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ fontSize: 15, fontWeight: 500, whiteSpace: 'nowrap' }}>Тариф {tier.n}</div>
                <span className="chip accent" style={{ height: 24, fontSize: 11 }}>
                  <span className="dot" />
                  Активен
                </span>
                {billing.dataLens && (
                  <span className="chip" style={{ height: 24, fontSize: 11 }}>
                    <span style={{ width: 14, height: 14, borderRadius: 4, background: 'var(--accent-soft)', color: 'var(--accent-2)', display: 'grid', placeItems: 'center', fontSize: 9 }}>
                      <Ic n="chart" size={9} />
                    </span>
                    + DataLens
                  </span>
                )}
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                Следующее списание — 1 июля 2026
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="dispn" style={{ fontSize: 34, letterSpacing: '-0.03em' }}>
                {total.toLocaleString('ru-RU')} ₽<span className="muted" style={{ fontSize: 15 }}> / мес</span>
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                {billing.dataLens ? `${tier.n} ${base.toLocaleString('ru-RU')} + DataLens ${DATALENS_PRICE.toLocaleString('ru-RU')}` : `Тариф ${tier.n}`}
              </div>
            </div>
          </div>
          <div style={{ marginTop: 26 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 8 }}>
              <span className="muted">Видео спарсено · мес</span>
              <span className="num" style={{ whiteSpace: 'nowrap' }}>
                {Math.round(tier.videosPerMonth * 0.64).toLocaleString('ru-RU')} из {tier.videosPerMonth.toLocaleString('ru-RU')}
              </span>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: 'var(--fill-2)', overflow: 'hidden' }}>
              <div style={{ width: '64%', height: '100%', borderRadius: 999, background: 'var(--accent)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, margin: '18px 0 8px' }}>
              <span className="muted">AI-запросы · мес</span>
              <span className="num" style={{ whiteSpace: 'nowrap' }}>
                {tier.aiPerMonth === null ? 'безлимит' : `${Math.round(tier.aiPerMonth * 0.41).toLocaleString('ru-RU')} из ${aiLimit}`}
              </span>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: 'var(--fill-2)', overflow: 'hidden' }}>
              <div style={{ width: tier.aiPerMonth === null ? '24%' : '41%', height: '100%', borderRadius: 999, background: 'var(--accent)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, margin: '18px 0 0' }}>
              <span className="muted">Площадки</span>
              <span className="num">все 6</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, margin: '12px 0 0' }}>
              <span className="muted">Частота обновления</span>
              <span className="num">{cadence}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
            <button className="btn sm primary" onClick={() => navigate('/app/billing/pay')}>
              Сменить тариф
            </button>
            <button className="btn sm ghost" onClick={() => navigate('/app/billing/pay')}>Управлять подпиской</button>
          </div>
        </div>

        <div className="glass" style={{ padding: 28, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 18 }}>Способ оплаты</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', borderRadius: 'var(--r-s)', background: 'var(--fill-1)', border: '1px solid var(--line)' }}>
            <div style={{ width: 42, height: 30, borderRadius: 6, background: 'var(--fill-3)', display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 700, letterSpacing: '0.06em' }}>
              {billing.payment.kind === 'card' ? 'MIR' : 'СЧ'}
            </div>
            <div>
              <div className="num" style={{ fontSize: 14 }}>
                {billing.payment.kind === 'card' ? `•• ${billing.payment.label}` : `Счёт · ${billing.payment.label}`}
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                {billing.payment.kind === 'card' ? 'Действует до 09/27' : 'Оплата по счёту для юрлиц'}
              </div>
            </div>
            <button className="btn sm ghost" style={{ marginLeft: 'auto', height: 30 }} onClick={() => setPayOpen(true)}>
              Изменить
            </button>
          </div>
          <div className="muted" style={{ fontSize: 12, lineHeight: 1.6, marginTop: 16 }}>
            Чеки уходят на anna@seasilk.ru. Оплата по счёту для юрлиц — в один клик из истории.
          </div>
        </div>
      </div>

      <div className="glass" style={{ padding: 24, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div className="upper" style={{ fontSize: 11, marginBottom: 6 }}>Квота этого месяца</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span className="disp" style={{ fontSize: 32 }}>{quota.used.toLocaleString('ru')}</span>
              <span className="muted" style={{ fontSize: 14 }}>/ {quota.limit.toLocaleString('ru')} кредитов</span>
            </div>
          </div>
          <span style={{ padding: '3px 10px', borderRadius: 999, background: quota.pct >= 70 ? quotaColor + '22' : 'var(--accent-soft)', color: quota.pct >= 70 ? quotaColor : 'var(--accent-2)', fontSize: 12, fontWeight: 600 }}>
            {quota.pct}%
          </span>
        </div>
        <div style={{ height: 8, borderRadius: 999, background: 'var(--line-2)', overflow: 'hidden', marginBottom: 20 }}>
          <div style={{ height: '100%', width: `${Math.min(quota.pct, 100)}%`, borderRadius: 999, background: quotaColor, transition: 'width 0.4s' }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          {([
            ['Видео', '1 кред. × 1 847', quota.used],
            ['Профили', '2 кред. × 0', 0],
            ['Осталось', String(quota.limit - quota.used) + ' кред.', quota.limit - quota.used],
          ] as [string, string, number][]).map(([l, sub, v]) => (
            <div key={l} style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '12px 14px' }}>
              <div className="muted" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{l}</div>
              <div className="num" style={{ fontSize: 20, fontWeight: 700 }}>{v.toLocaleString('ru')}</div>
              <div className="muted" style={{ fontSize: 10, marginTop: 3 }}>{sub}</div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <div className="upper" style={{ marginBottom: 10 }}>
              Тарифы
            </div>
            <h2 className="disp" style={{ fontSize: 30 }}>
              Выберите масштаб
            </h2>
          </div>
          <div className="muted" style={{ fontSize: 12, maxWidth: '36ch', textAlign: 'right' }}>
            Free навсегда · платные тарифы по объёму парсинга · DataLens подключается отдельно
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, alignItems: 'stretch' }}>
          {TIERS.map((t) => (
            <TierCard key={t.k} t={{ ...t, current: t.k === billing.tier }} />
          ))}
        </div>
        <div style={{ marginTop: 16 }}>
          <DataLensAddon />
        </div>
      </div>

      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '22px 28px 14px', fontSize: 15, fontWeight: 500 }}>История счетов</div>
        <table className="dtable">
          <thead>
            <tr>
              <th>Дата</th>
              <th>Номер</th>
              <th className="r">Сумма</th>
              <th>Статус</th>
              <th className="r"></th>
            </tr>
          </thead>
          <tbody>
            {INVOICES.map((v) => (
              <tr key={v.n}>
                <td>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {v.d}
                  </span>
                </td>
                <td>
                  <span className="num" style={{ fontSize: 12 }}>
                    {v.n}
                  </span>
                </td>
                <td className="r num" style={{ fontWeight: 600 }}>
                  {v.sum}
                </td>
                <td>
                  <span className="chip good" style={{ height: 24, fontSize: 11 }}>
                    <span className="dot" />
                    {v.st}
                  </span>
                </td>
                <td className="r">
                  <button
                    className="btn sm ghost"
                    style={{ height: 30 }}
                    onClick={() => {
                      downloadTextPdf(`${v.n}.pdf`, `Счёт ${v.n}`, [
                        'SMIP — аналитика контента',
                        'Пространство: SeaSilk Content',
                        '',
                        `Дата: ${v.d}`,
                        `Номер: ${v.n}`,
                        `Сумма: ${v.sum}`,
                        `Статус: ${v.st}`,
                        '',
                        'Спасибо за оплату.',
                      ])
                      toast.success(`Счёт ${v.n} скачан — ${v.n}.pdf`)
                    }}
                  >
                    <Ic n="download" size={12} />
                    PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  )
}

// ── 07c · Настройки ─────────────────────────────────────────────────────────
function SettingRow({ t, s, children }: { t: string; s?: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '15px 0', borderTop: '1px solid var(--line)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>{t}</div>
        {s && (
          <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
            {s}
          </div>
        )}
      </div>
      {children}
    </div>
  )
}

export function AppSettings() {
  const toast = useToast()
  const { values, set } = useSettings()
  return (
    <Shell active="settings">
      <Topstrip
        search="Поиск…"
        actions={
          <button className="btn sm primary" onClick={() => toast.success('Настройки сохранены')}>
            Сохранить
          </button>
        }
      />

      <div>
        <div className="upper" style={{ marginBottom: 12 }}>
          Аккаунт
        </div>
        <h1 className="disp" style={{ fontSize: 30 }}>
          Настройки
        </h1>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="glass" style={{ padding: 28 }}>
            <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 16 }}>Пространство</div>
            <div className="upper" style={{ fontSize: 10, marginBottom: 8 }}>
              Название
            </div>
            <label className="vsearch" style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }}>
              <input value={values.workspaceName} onChange={(e) => set('workspaceName', e.target.value)} />
            </label>
            <div className="upper" style={{ fontSize: 10, margin: '16px 0 8px' }}>
              Домен отчётов
            </div>
            <label className="vsearch" style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }}>
              <input value={values.reportDomain} onChange={(e) => set('reportDomain', e.target.value)} />
            </label>
          </div>

          <div className="glass" style={{ padding: '20px 28px 6px' }}>
            <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>Синхронизация</div>
            <SettingRow t="Частота обновления" s="Как часто собирать метрики площадок">
              <div className="tabs">
                <button className={values.syncFreq === '1h' ? 'on' : ''} onClick={() => set('syncFreq', '1h')}>
                  1 ч
                </button>
                <button className={values.syncFreq === '4h' ? 'on' : ''} onClick={() => set('syncFreq', '4h')}>
                  4 ч
                </button>
                <button className={values.syncFreq === '12h' ? 'on' : ''} onClick={() => set('syncFreq', '12h')}>
                  12 ч
                </button>
              </div>
            </SettingRow>
            <SettingRow t="Ночной полный парсинг" s="Глубокая проверка всех роликов в 06:00">
              <Toggle on={values.nightParse} onClick={() => set('nightParse', !values.nightParse)} />
            </SettingRow>
            <SettingRow t="Автодобавление новых роликов" s="Найденные ролики сразу попадают в ленту">
              <Toggle on={values.autoAdd} onClick={() => set('autoAdd', !values.autoAdd)} />
            </SettingRow>
          </div>

          <div className="glass" style={{ padding: '20px 28px 6px' }}>
            <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>Уведомления</div>
            <SettingRow t="Всплески просмотров" s="Письмо при росте > 2× от среднего за день">
              <Toggle on={values.alertSpikes} onClick={() => set('alertSpikes', !values.alertSpikes)} />
            </SettingRow>
            <SettingRow t="Ошибки парсинга" s="Сразу, в Telegram и на почту">
              <Toggle on={values.alertErrors} onClick={() => set('alertErrors', !values.alertErrors)} />
            </SettingRow>
            <SettingRow t="Еженедельный дайджест" s="Понедельник, 09:00 — сводка по команде">
              <Toggle on={values.weeklyDigest} onClick={() => set('weeklyDigest', !values.weeklyDigest)} />
            </SettingRow>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="glass" style={{ padding: '20px 28px 6px' }}>
            <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>Площадки парсинга</div>
            {(
              [
                ['TT', 'TikTok', 'Подключено · API'],
                ['YT', 'YouTube', 'Подключено · API'],
                ['IG', 'Instagram', 'Подключено · парсер'],
                ['VK', 'VK Видео', 'Подключено · API'],
                ['TH', 'Threads', 'Подключено · парсер'],
                ['PI', 'Pinterest', 'Подключено · парсер'],
              ] as const
            ).map(([p, n, s]) => (
              <SettingRow key={p} t={n} s={s}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <Plat p={p} />
                  <span className="chip good" style={{ height: 24, fontSize: 11 }}>
                    <span className="dot" />
                    OK
                  </span>
                </span>
              </SettingRow>
            ))}
            <SettingRow t="Telegram" s="Канал доставки доступа и уведомлений — не парс-площадка">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                <TgIcon size={16} />
                <span className="chip" style={{ height: 24, fontSize: 11 }}>
                  <span className="dot" />
                  Канал
                </span>
              </span>
            </SettingRow>
            <SheetsImport variant="row" />
          </div>

          <div className="glass" style={{ padding: 28 }}>
            <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 6 }}>Опасная зона</div>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.6, marginBottom: 16 }}>
              Удаление пространства стирает всех креаторов, ролики и историю метрик. Действие необратимо.
            </div>
            <button className="btn sm ghost" style={{ color: 'var(--bad)', borderColor: 'rgba(255,94,94,0.3)' }} onClick={() => toast.error('Подтвердите удаление — это необратимо. Обратитесь в поддержку.')}>
              Удалить пространство
            </button>
          </div>
        </div>
      </div>
    </Shell>
  )
}
