// Account.tsx — Команда · Оплата · Настройки. From dark-pages.jsx.

import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { DATALENS_PRICE, TIERS } from '@/data'

// Эндпоинта истории счетов в API нет — список пуст, пока не подключена оплата (F3).
const INVOICES: Array<{ d: string; n: string; sum: string; st: string }> = []
import type { Invite, InviteRole, Platform, Schedule } from '@/data'
import { useApi } from '@/lib/useApi'
import { ApiError, createInvite as apiCreateInvite, deleteTeamMember, getInvites, getSchedule, getTeam, revokeInvite as apiRevokeInvite, saveSchedule, setCuratorManager } from '@/api/client'
import { useAuth } from '@/lib/auth'
import { priceNum } from '@/lib/format'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, Ic, Plat, statusChip } from '@/components/ui'
import { DataLensAddon, TierCard } from '@/components/Tiers'
import { SheetsImport, TgIcon } from '@/components/Mvp'
import { useToast } from '@/lib/toast'
import { useSettings } from '@/lib/settings'
import { downloadTextPdf } from '@/lib/pdf'
import { store } from '@/data/store'
import { DAY_LABELS, fmtNextRun } from '@/lib/schedule'
import { disconnectWbCredential, getWbCredentialStatus, setWbCredential, syncWbNow } from '@/api/wb'
import { DataTable, type DataColumn } from '@/components/data-table/DataTable'
import type { TeamMember } from '@/data/types'
import type { PaymentMethod } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { copy } from '@/lib/clipboard'

const INVITE_ROLE_LABEL: Record<InviteRole, string> = { manager: 'Менеджер', curator: 'Куратор', creator: 'Креатор' }
const INVITE_ROLE_HINT: Record<InviteRole, string> = {
  manager: 'Ведёт кураторов и их креаторов, видит аналитику своей части команды, выдаёт доступы.',
  curator: 'Ведёт своих креаторов: добавляет аккаунты, запускает парсинг, смотрит их аналитику.',
  creator: 'Лёгкий портал: свои ролики и метрики, свои ссылки.',
}

// Единственный источник правды по площадкам на этом экране: и список в
// «Настройках», и счётчик «Площадки» в «Оплате» считаются отсюда — иначе они
// разъезжаются (Pinterest уже показывался «Подключено», хотя парсера под него нет).
const PARSE_PLATFORM_ROWS: ReadonlyArray<readonly [Platform, string, string]> = [
  // Статус «здоровья» площадки бэкенд не отдаёт — пишем только факт поддержки, без зелёного «OK».
  ['TT', 'TikTok', 'Поддерживается парсером'],
  ['YT', 'YouTube', 'Поддерживается парсером'],
  ['IG', 'Instagram', 'Поддерживается парсером'],
  ['VK', 'VK Видео', 'Поддерживается парсером'],
  ['TH', 'Threads', 'Поддерживается парсером'],
  ['LK', 'Likee', 'Поддерживается парсером'],
  ['DZ', 'Дзен', 'Поддерживается парсером'],
]


// ── helpers ─────────────────────────────────────────────────────────────────
function Toggle({ on, onClick, disabled, title, label }: { on: boolean; onClick?: () => void; disabled?: boolean; title?: string; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      title={title}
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
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.45 : 1,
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
const INVITE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
function InviteModal({ onClose, onCreate }: { onClose: () => void; onCreate: (role: InviteRole, ttlDays: number, email: string) => void }) {
  const [role, setRole] = useState<InviteRole>('creator')
  const [ttl, setTtl] = useState(30)
  // Живой контракт требует email получателя (иначе 422) — инвайт именной.
  const [email, setEmail] = useState('')
  const emailOk = INVITE_EMAIL_RE.test(email.trim())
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
            <button className={role === 'curator' ? 'on' : ''} onClick={() => setRole('curator')}>
              Куратор
            </button>
            <button className={role === 'creator' ? 'on' : ''} onClick={() => setRole('creator')}>
              Креатор
            </button>
          </div>
          <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
            {INVITE_ROLE_HINT[role]}
          </div>
        </div>

        <div>
          <div className="upper" style={{ marginBottom: 10 }}>
            Email получателя
          </div>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.ru"
            autoFocus
            style={{ width: '100%', boxSizing: 'border-box', padding: '11px 13px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)', fontSize: 13, color: 'var(--ink)', outline: 'none' }}
          />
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
          <button className="btn primary" disabled={!emailOk} title={emailOk ? undefined : 'Укажите email получателя'} onClick={() => onCreate(role, ttl, email.trim())}>
            <Ic n="link" size={13} />
            Создать и скопировать
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Таблица команды ─────────────────────────────────────────────────────────
// F6.5: тот же DataTable, что на «Креаторах» и «Роликах» — сортировка кликом,
// выбор колонок, пагинация и состояние в URL. Свою вёрстку таблицы убрали.
function TeamTable({
  members,
  managers,
  isOwner,
  onChanged,
}: {
  members: TeamMember[]
  managers: TeamMember[]
  isOwner: boolean
  onChanged: () => void
}) {
  const toast = useToast()

  const columns: DataColumn<TeamMember>[] = [
    {
      id: 'name',
      header: 'Участник',
      accessorFn: (m: TeamMember) => m.name,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-3">
          <Av name={row.original.name} size={32} />
          <div className="min-w-0">
            <div className="truncate font-medium text-foreground">{row.original.name}</div>
            <div className="truncate font-mono text-xs text-muted-foreground">{row.original.mail}</div>
          </div>
        </div>
      ),
      meta: { label: 'Участник', hideable: false, className: 'min-w-56' },
    },
    {
      id: 'role',
      header: 'Роль',
      accessorFn: (m: TeamMember) => m.role,
      cell: ({ row }) => roleChip(row.original.role),
      meta: { label: 'Роль' },
    },
    {
      id: 'manager',
      header: 'Менеджер',
      accessorFn: (m: TeamMember) => managers.find((mg) => mg.id === m.managerId)?.name ?? '',
      cell: ({ row }) => {
        const m = row.original
        if (m.roleKey !== 'curator') return <span className="muted">—</span>
        if (!isOwner) return <span style={{ fontSize: 12 }}>{managers.find((mg) => mg.id === m.managerId)?.name ?? '—'}</span>
        return (
          // ADR-004: куратор закреплён за менеджером — менеджер видит его креаторов.
          <select
            aria-label={`Менеджер куратора ${m.name}`}
            value={m.managerId ?? ''}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const next = e.target.value || null
              setCuratorManager(m.id, next)
                .then(() => {
                  toast.success(next ? 'Куратор закреплён за менеджером' : 'Куратор откреплён')
                  onChanged()
                })
                .catch((err) => toast.error(err instanceof ApiError ? err.message : 'Не удалось сохранить'))
            }}
            style={{ background: 'var(--fill-1)', border: '1px solid var(--line-3)', borderRadius: 8, padding: '5px 8px', fontSize: 12, color: 'var(--ink)' }}
          >
            <option value="">Без менеджера</option>
            {managers.map((mg) => (
              <option key={mg.id} value={mg.id}>
                {mg.name}
              </option>
            ))}
          </select>
        )
      },
      meta: { label: 'Менеджер' },
    },
    {
      id: 'creators',
      header: 'Креаторы',
      accessorFn: (m: TeamMember) => m.creators,
      cell: ({ row }) => <span style={{ fontWeight: 600 }}>{row.original.creators}</span>,
      sortDescFirst: true,
      meta: { label: 'Креаторы', numeric: true },
    },
    {
      id: 'last',
      header: 'Последняя активность',
      accessorFn: (m: TeamMember) => m.last,
      cell: ({ row }) => (
        <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
          {row.original.last}
        </span>
      ),
      meta: { label: 'Последняя активность' },
    },
    {
      id: 'status',
      header: 'Статус',
      enableSorting: false,
      cell: ({ row }) => statusChip(row.original.st),
      meta: { label: 'Статус' },
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) => {
        const m = row.original
        const isOwnerRow = m.roleKey === 'owner'
        return (
          // F18: реальный DELETE /team/members/{id}; владельца удалить нельзя
          <button
            type="button"
            className="iconbtn"
            style={{ width: 30, height: 30, cursor: isOwnerRow ? 'not-allowed' : 'pointer', opacity: isOwnerRow ? 0.4 : 1 }}
            title={isOwnerRow ? 'Владельца пространства удалить нельзя' : 'Удалить из команды'}
            disabled={isOwnerRow}
            onClick={(e) => {
              e.stopPropagation()
              if (!window.confirm(`Удалить ${m.name} из команды? Доступ в кабинет будет закрыт.`)) return
              deleteTeamMember(m.id)
                .then(() => {
                  toast.success(`${m.name} удалён из команды`)
                  onChanged()
                })
                .catch((err) => toast.error(err instanceof ApiError ? err.message : 'Не удалось удалить участника'))
            }}
          >
            <Ic n="cross" size={14} />
          </button>
        )
      },
      meta: { label: 'Действия', numeric: true, hideable: false },
    },
  ]

  return (
    <DataTable
      tableId="team"
      columns={columns}
      data={members}
      getRowId={(m) => m.id}
      defaultSort={{ id: 'creators', desc: true }}
      empty={
        <div className="muted" style={{ padding: '32px 24px', textAlign: 'center', fontSize: 13 }}>
          В команде пока только вы — пригласите менеджера или куратора по ссылке ниже.
        </div>
      }
    />
  )
}

// ── 07a · Команда ───────────────────────────────────────────────────────────
export function AppTeam() {
  const toast = useToast()
  const { data: teamData, reload: reloadTeam } = useApi(getTeam, [])
  const members = teamData ?? []
  const { user } = useAuth()
  const isOwner = user?.teamRole === 'owner'
  const managers = members.filter((x) => x.roleKey === 'manager')
  const { data: invitesData, reload: reloadInvites } = useApi(getInvites, [])
  const invites = useMemo(() => (invitesData ?? []).filter((i) => !i.revoked), [invitesData])
  const [inviteOpen, setInviteOpen] = useState(false)

  const copyInvite = async (inv: Invite) => {
    // Ссылку с токеном бэкенд показывает один раз — при создании. В списке её нет,
    // и собирать её из id инвайта нельзя: такая ссылка не открывается.
    if (!inv.url) {
      toast.error('Ссылка показывается один раз — при создании. Выпустите новую.')
      return
    }
    const ok = await copy(inv.url)
    if (ok) toast.success('Ссылка-приглашение скопирована')
    else toast.error('Не удалось скопировать')
  }

  return (
    <Shell active="team">
      {inviteOpen && (
        <InviteModal
          onClose={() => setInviteOpen(false)}
          onCreate={async (role, ttl, email) => {
            setInviteOpen(false)
            try {
              const inv = await apiCreateInvite(role, ttl, email)
              reloadInvites()
              copyInvite(inv)
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'Не удалось создать приглашение')
            }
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
            Команда<span className="muted"> · {members.length}</span>
          </h1>
        </div>
        {/* F44: «3 места свободно в тарифе Pro» — литерал без источника; лимит мест API не отдаёт */}
      </div>

      <TeamTable members={members} managers={managers} isOwner={isOwner} onChanged={reloadTeam} />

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
                  {inv.url ?? inv.email ?? 'приглашение выписано'}
                </span>
                {!inv.url && (
                  <span className="muted" style={{ fontSize: 11 }} title="Токен приглашения хранится только у бэкенда и показывается один раз">
                    ссылка выдана один раз
                  </span>
                )}
                <span className="muted" style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Ic n="calendar" size={11} />
                  до {inv.expiresAt}
                </span>
                <span className="muted" style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Ic n="user" size={11} />
                  присоединилось: {inv.joined}
                </span>
                <button
                  type="button"
                  className="iconbtn"
                  style={{ width: 30, height: 30, cursor: inv.url ? 'pointer' : 'not-allowed', opacity: inv.url ? 1 : 0.4 }}
                  onClick={() => copyInvite(inv)}
                  disabled={!inv.url}
                  aria-label="Скопировать ссылку"
                  title={inv.url ? 'Скопировать ссылку' : 'Ссылка была показана при создании'}
                >
                  <Ic n="copy" size={13} />
                </button>
                <button
                  type="button"
                  className="btn sm ghost"
                  style={{ height: 30 }}
                  onClick={() => {
                    apiRevokeInvite(inv.id).then(reloadInvites).catch(() => {})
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

      {/* Роли и видимость — ADR-004; настоящие права проверяет бэкенд (access_scope). */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        {(
          [
            ['Владелец', 'Всё пространство: команда, оплата и квота, все креаторы и аналитика'],
            ['Менеджер', 'Креаторы своих кураторов и свои: добавляет, запускает парсинг, приглашает кураторов и креаторов'],
            ['Куратор', 'Только свои креаторы: аккаунты, парсинг, аналитика; приглашает креаторов в портал'],
            ['Креатор', 'Портал: свои ролики и метрики по всем площадкам'],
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
  // Подписка через useStore: иначе экран рендерился до ответа /me/quota и не обновлялся.
  const quota = useStore(() => store.getQuota())
  const quotaColor = quota.pct >= 90 ? 'var(--red, #ff6b6b)' : quota.pct >= 70 ? '#f2c94c' : 'var(--accent-2)'
  return (
    <Shell active="billing">
      {payOpen && <PaymentModal current={billing.payment} onClose={() => setPayOpen(false)} onSave={(pm) => { store.setPayment(pm); setPayOpen(false); toast.success('Способ оплаты обновлён') }} />}
      <Topstrip search="Поиск…" />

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
                Оплата на сайте подключится позже — тариф пока назначает менеджер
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
            {/* Единственная реальная цифра здесь — квота из /me/quota; «64 % видео» и «41 % AI» были литералами */}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 8 }}>
              <span className="muted" title="Месячный лимит плюс купленные кредиты">
                Кредиты · пул
              </span>
              <span className="num" style={{ whiteSpace: 'nowrap' }}>
                {quota.used.toLocaleString('ru-RU')} из {quota.pool.toLocaleString('ru-RU')}
              </span>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: 'var(--fill-2)', overflow: 'hidden' }}>
              <div style={{ width: `${Math.min(quota.pct, 100)}%`, height: '100%', borderRadius: 999, background: 'var(--accent)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, margin: '18px 0 0' }}>
              <span className="muted">Площадки</span>
              <span className="num">все {PARSE_PLATFORM_ROWS.length}</span>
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
                {!billing.payment.label ? 'Не задан' : billing.payment.kind === 'card' ? `•• ${billing.payment.label}` : `Счёт · ${billing.payment.label}`}
              </div>
              <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                {billing.payment.kind === 'card' ? 'Банковская карта' : 'Оплата по счёту для юрлиц'}
              </div>
            </div>
            <button className="btn sm ghost" style={{ marginLeft: 'auto', height: 30 }} onClick={() => setPayOpen(true)}>
              Изменить
            </button>
          </div>
          <div className="muted" style={{ fontSize: 12, lineHeight: 1.6, marginTop: 16 }}>
            Оплата на сайте подключится позже. Пока счета и чеки — через менеджера.
          </div>
        </div>
      </div>

      <div className="glass" style={{ padding: 24, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div className="upper" style={{ fontSize: 11, marginBottom: 6 }}>Квота этого месяца</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span className="disp" style={{ fontSize: 32 }}>{quota.used.toLocaleString('ru')}</span>
              <span className="muted" style={{ fontSize: 14 }}>/ {quota.pool.toLocaleString('ru')} кредитов</span>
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
            // Пул, а не месячный лимит: воркспейс без тарифа, но с купленными
            // кредитами показывал «0 из 0» рядом с «500 / 500» в меню.
            ['Использовано', 'кредитов за цикл', quota.used],
            ['Лимит', 'месяц + купленные', quota.pool],
            ['Осталось', String(quota.remaining) + ' кред.', quota.remaining],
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
            {INVOICES.length === 0 && (
              <tr>
                <td colSpan={5} className="muted" style={{ padding: '18px 28px', fontSize: 12.5 }}>
                  Счета появятся после подключения оплаты на сайте.
                </td>
              </tr>
            )}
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
                        'Пространство: SMIP',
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

// ── Wildberries — ключ поставщика (ADR-014) ─────────────────────────────────
// Сам ключ с бэкенда не возвращается — только факт «настроен» и статус синка.
function WildberriesCard() {
  const toast = useToast()
  const { user } = useAuth()
  const canEdit = user?.teamRole === 'owner' || user?.teamRole === 'manager'
  const { data: status, reload } = useApi(getWbCredentialStatus, [])
  const [keyInput, setKeyInput] = useState('')
  const [busy, setBusy] = useState(false)

  const save = () => {
    if (!keyInput.trim()) return
    setBusy(true)
    setWbCredential(keyInput.trim())
      .then(() => {
        setKeyInput('')
        toast.success('Ключ сохранён — запустите синхронизацию, чтобы проверить')
        reload()
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось сохранить ключ'))
      .finally(() => setBusy(false))
  }

  const disconnect = () => {
    if (!window.confirm('Отключить Wildberries? Уже собранные продажи останутся, новые перестанут обновляться.')) return
    setBusy(true)
    disconnectWbCredential()
      .then(() => {
        toast.success('Wildberries отключён')
        reload()
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось отключить'))
      .finally(() => setBusy(false))
  }

  const syncNow = () => {
    setBusy(true)
    syncWbNow()
      .then((result) => {
        if (result.ok) {
          toast.success(
            result.nmIdsSynced > 0
              ? `Синхронизировано: ${result.rowsWritten} строк по ${result.nmIdsSynced} товарам`
              : 'Синхронизация прошла, но у продуктов пока нет настоящих (не подменных) артикулов WB',
          )
        } else {
          toast.error(`Не получилось: ${result.errorMessage ?? 'неизвестная ошибка'}`)
        }
        reload()
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось запустить синхронизацию'))
      .finally(() => setBusy(false))
  }

  return (
    <div className="glass" style={{ padding: 24, marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Wildberries</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Ключ категории «Аналитика» — заказы, выкупы, корзины по вашим товарам
          </div>
        </div>
        {status && (
          <span
            className="chip"
            style={{
              height: 24, fontSize: 11, border: 'none',
              background: status.connected ? 'rgba(91,227,166,0.14)' : status.configured ? 'rgba(255,94,94,0.12)' : 'var(--fill-2)',
              color: status.connected ? 'var(--good)' : status.configured ? 'var(--bad)' : 'var(--ink-3)',
            }}
          >
            {status.connected ? 'подключено' : status.configured ? 'ключ сохранён, не проверен' : 'не подключено'}
          </span>
        )}
      </div>

      {status?.lastSyncAt && (
        <div className="muted" style={{ fontSize: 11.5, marginTop: 10 }}>
          Последняя синхронизация: {new Date(status.lastSyncAt).toLocaleString('ru-RU')}
          {status.lastSyncStatus === 'error' && status.lastErrorMessage && (
            <span style={{ color: 'var(--bad)' }}> — {status.lastErrorMessage}</span>
          )}
        </div>
      )}

      {!canEdit ? (
        <div className="muted" style={{ fontSize: 12, marginTop: 14 }}>
          Ключ настраивает владелец или менеджер пространства.
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder={status?.configured ? 'Новый ключ — заменит текущий' : 'Ключ поставщика (категория «Аналитика»)'}
            style={{ flex: 1, minWidth: 220, height: 34, borderRadius: 8, border: '1px solid var(--line-3)', background: 'var(--fill-1)', color: 'var(--ink)', fontSize: 12.5, padding: '0 10px' }}
          />
          <button type="button" className="btn sm primary" disabled={busy || !keyInput.trim()} onClick={save}>
            Сохранить ключ
          </button>
          {status?.configured && (
            <>
              <button type="button" className="btn sm ghost" disabled={busy} onClick={syncNow}>
                Синхронизировать сейчас
              </button>
              <button type="button" className="btn sm ghost" style={{ color: 'var(--bad)' }} disabled={busy} onClick={disconnect}>
                Отключить
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

// ── Расписание сбора пространства (F4.3, ADR-008) ───────────────────────────
function WorkspaceScheduleCard() {
  const toast = useToast()
  const { user } = useAuth()
  // Менять расписание пространства может владелец или менеджер — так же решает бэкенд.
  const canEdit = user?.teamRole === 'owner' || user?.teamRole === 'manager'
  const { data, loading, error, reload } = useApi(getSchedule, [])
  const [draft, setDraft] = useState<Schedule | null>(null)
  const [busy, setBusy] = useState(false)

  // Черновик поверх загруженного правила, без эффекта: пока пользователь ничего не
  // трогал, показываем пришедшее с сервера. Запись состояния в эффекте давала лишний
  // цикл отрисовки (react-hooks/set-state-in-effect).
  const s = draft ?? data ?? null
  // База для правки — черновик, а если его ещё нет, загруженные данные. Иначе первая
  // же правка до появления черновика молча терялась бы.
  const patch = (p: Partial<Schedule>) =>
    setDraft((prev) => {
      const base = prev ?? data
      return base ? { ...base, ...p } : prev
    })
  const toggleDay = (day: number) =>
    patch({ days: s?.days.includes(day) ? s.days.filter((d) => d !== day) : [...(s?.days ?? []), day].sort() })

  const save = () => {
    if (!s) return
    if (s.frequency === 'weekly' && s.days.length === 0) {
      toast.error('Выберите хотя бы один день недели')
      return
    }
    setBusy(true)
    saveSchedule(s)
      .then((saved) => {
        setDraft(saved)
        toast.success(saved.enabled ? 'Расписание сохранено' : 'Автосбор выключен')
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось сохранить расписание'))
      .finally(() => setBusy(false))
  }

  const nextRun = fmtNextRun(s?.nextRunAt)

  return (
    <div className="glass" style={{ padding: '20px 28px 6px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 500 }}>Автосбор</div>
        {s?.enabled && nextRun ? (
          <span className="chip accent" style={{ height: 24, fontSize: 11 }}>
            <span className="dot" />
            Следующий сбор — {nextRun}
          </span>
        ) : (
          <span className="chip muted" style={{ height: 24, fontSize: 11 }}>
            <span className="dot" />
            Выключен
          </span>
        )}
      </div>
      <div className="muted" style={{ fontSize: 12, lineHeight: 1.65, padding: '2px 0 14px' }}>
        Общее правило пространства: когда запускать сбор по всем аккаунтам. Отдельному аккаунту можно задать своё
        правило в карточке креатора — оно перекрывает общее.
      </div>

      {loading && !s ? (
        <div className="muted" style={{ fontSize: 12.5, padding: '8px 0 16px' }}>Загружаем расписание…</div>
      ) : error ? (
        <div style={{ padding: '8px 0 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="muted" style={{ fontSize: 12.5 }}>Не получилось загрузить расписание.</span>
          <button className="btn sm ghost" onClick={reload}>Повторить</button>
        </div>
      ) : s ? (
        <div style={{ opacity: canEdit ? 1 : 0.6 }}>
          <SettingRow t="Автоматический сбор" s="Запускать парсинг по расписанию, без ручного запуска">
            <Toggle
              on={s.enabled}
              disabled={!canEdit}
              title={canEdit ? undefined : 'Менять расписание пространства может владелец или менеджер'}
              onClick={() => patch({ enabled: !s.enabled })}
            />
          </SettingRow>

          <SettingRow t="Частота" s="Каждый день или по выбранным дням недели">
            <div className="tabs">
              {(
                [
                  ['daily', 'Ежедневно'],
                  ['weekly', 'По дням'],
                  ['manual', 'Вручную'],
                ] as Array<[Schedule['frequency'], string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={s.frequency === key ? 'active' : ''}
                  disabled={!canEdit}
                  onClick={() => patch({ frequency: key })}
                >
                  {label}
                </button>
              ))}
            </div>
          </SettingRow>

          {s.frequency === 'weekly' && (
            <SettingRow t="Дни недели" s="В какие дни запускать сбор">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {DAY_LABELS.map(([day, label]) => (
                  <button
                    key={day}
                    type="button"
                    className={'chip' + (s.days.includes(day) ? ' accent' : '')}
                    style={{ height: 26, fontSize: 11, cursor: canEdit ? 'pointer' : 'not-allowed' }}
                    disabled={!canEdit}
                    onClick={() => toggleDay(day)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </SettingRow>
          )}

          {s.frequency !== 'manual' && (
            <SettingRow t="Время запуска" s="Московское время">
              <label className="vsearch" style={{ width: 120, minWidth: 0 }}>
                <input
                  type="time"
                  value={s.time}
                  disabled={!canEdit}
                  onChange={(e) => patch({ time: e.target.value || '06:00' })}
                />
              </label>
            </SettingRow>
          )}

          <SettingRow t="Не больше аккаунтов за запуск" s="0 — без ограничения; бережёт кредиты на больших командах">
            <label className="vsearch" style={{ width: 120, minWidth: 0 }}>
              <input
                type="number"
                min={0}
                max={500}
                value={s.perDay}
                disabled={!canEdit}
                onChange={(e) => patch({ perDay: Math.max(0, Math.min(500, Number(e.target.value) || 0)) })}
              />
            </label>
          </SettingRow>

          <div style={{ padding: '14px 0 16px', borderTop: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: 12 }}>
            <button className={'btn sm primary' + (busy ? ' is-loading' : '')} disabled={!canEdit || busy} onClick={save}>
              Сохранить расписание
            </button>
            {!canEdit && (
              <span className="muted" style={{ fontSize: 11.5 }}>
                Менять расписание пространства может владелец или менеджер
              </span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function AppSettings() {
  const toast = useToast()
  const { values, set } = useSettings()

  // На этом экране нет ни одной настройки с серверным API: всё, что здесь есть,
  // useSettings кладёт в localStorage и применяет сразу. Кнопка сверху поэтому
  // говорит именно это, а не «сохранено» вообще.
  return (
    <Shell active="settings">
      <Topstrip
        search="Поиск…"
        actions={
          <button
            className="btn sm primary"
            title="Настройки этого экрана хранятся в браузере и применяются сразу"
            onClick={() => toast.success('Настройки сохранены в этом браузере')}
          >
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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12 }}>
              <div style={{ fontSize: 15, fontWeight: 500 }}>Пространство</div>
              {/* поля из useSettings живут в localStorage — на сервер не уходят */}
              <span className="muted" style={{ fontSize: 11 }}>Хранится в этом браузере</span>
            </div>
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

          <WorkspaceScheduleCard />
          <WildberriesCard />

          <div className="glass" style={{ padding: '20px 28px 6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 12 }}>
              <div style={{ fontSize: 15, fontWeight: 500 }}>Уведомления</div>
              <span className="muted" style={{ fontSize: 11 }}>Хранится в этом браузере</span>
            </div>
            <SettingRow t="Всплески просмотров" s="Письмо при росте > 2× от среднего за день">
              <Toggle label="Всплески просмотров" on={values.alertSpikes} onClick={() => set('alertSpikes', !values.alertSpikes)} />
            </SettingRow>
            <SettingRow t="Ошибки парсинга" s="Сразу, в Telegram и на почту">
              <Toggle label="Ошибки парсинга" on={values.alertErrors} onClick={() => set('alertErrors', !values.alertErrors)} />
            </SettingRow>
            <SettingRow t="Еженедельный дайджест" s="Понедельник, 09:00 — сводка по команде">
              <Toggle label="Еженедельный дайджест" on={values.weeklyDigest} onClick={() => set('weeklyDigest', !values.weeklyDigest)} />
            </SettingRow>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="glass" style={{ padding: '20px 28px 6px' }}>
            <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>Площадки парсинга</div>
            {PARSE_PLATFORM_ROWS.map(([p, n, s]) => (
              <SettingRow key={p} t={n} s={s}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <Plat p={p} />
                  <span className="chip" style={{ height: 24, fontSize: 11 }}>
                    доступна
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
