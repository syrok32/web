// Admin.tsx — консоль админа платформы (F6.1, ADR-004): воркспейсы, пользователи, задачи парсинга.
// Доступ — только users.is_superuser (RequireSuperuser + SuperuserDep на бэкенде).
import { useState } from 'react'
import { Shell, Topstrip } from '@/components/Shell'
import { useApi } from '@/lib/useApi'
import { useToast } from '@/lib/toast'
import { useAuth } from '@/lib/auth'
import { ApiError } from '@/api/client'
import { listAdminJobs, listAdminUsers, listAdminWorkspaces, patchAdminUser, refillWorkspace, setWorkspaceActive } from '@/api/admin'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui-kit/table'
import { Button } from '@/components/ui-kit/button'
import { Badge } from '@/components/ui-kit/badge'
import { Input } from '@/components/ui-kit/input'
import { Plat } from '@/components/ui'
import { safeApiErrorMessage } from '@/lib/safe-errors'

type Tab = 'workspaces' | 'users' | 'jobs'
const ROLE_LABEL: Record<string, string> = { owner: 'Владелец', manager: 'Менеджер', curator: 'Куратор', creator: 'Креатор' }
const JOB_LABEL: Record<string, string> = {
  queued: 'в очереди', pending: 'отправлена', running: 'идёт', finishing: 'завершается', finished: 'готово', failed: 'ошибка',
}
const errText = (e: unknown, fallback: string) => safeApiErrorMessage(e instanceof ApiError ? e : undefined, fallback)
const num = (n: number) => n.toLocaleString('ru-RU')

function Empty({ children }: { children: string }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">{children}</TableCell>
    </TableRow>
  )
}

function Workspaces() {
  const toast = useToast()
  const [q, setQ] = useState('')
  const { data, loading, error, reload } = useApi(() => listAdminWorkspaces(q), [q])
  const toggle = (id: string, name: string, active: boolean) => {
    if (!window.confirm(active ? `Разблокировать «${name}»?` : `Заблокировать «${name}»? Все его пользователи потеряют доступ.`)) return
    setWorkspaceActive(id, active)
      .then(() => { toast.success(active ? 'Воркспейс разблокирован' : 'Воркспейс заблокирован'); reload() })
      .catch((e) => toast.error(errText(e, 'Не удалось изменить статус')))
  }
  const refill = (id: string, name: string) => {
    const raw = window.prompt(`Сколько кредитов начислить «${name}»? (1–1 000 000)`, '500')
    if (!raw) return
    const amount = Number(raw.replace(/\s/g, ''))
    if (!Number.isInteger(amount) || amount < 1 || amount > 1_000_000) return toast.error('Введите целое число от 1 до 1 000 000')
    refillWorkspace(id, amount)
      .then(() => { toast.success(`Начислено ${num(amount)} кредитов`); reload() })
      .catch((e) => toast.error(errText(e, 'Не удалось начислить')))
  }
  return (
    <div className="flex flex-col gap-3" data-slot="admin-workspaces">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по названию или email владельца…" className="max-w-md" />
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              <TableHead>Воркспейс</TableHead>
              <TableHead>Владелец</TableHead>
              <TableHead className="text-right">Креаторы</TableHead>
              <TableHead className="text-right">Аккаунты</TableHead>
              <TableHead className="text-right">Кредиты</TableHead>
              <TableHead>Создан</TableHead>
              <TableHead>Статус</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && !data ? <Empty>Загружаем…</Empty> : error ? <Empty>Не удалось загрузить воркспейсы</Empty> : (data?.items.length ?? 0) === 0 ? <Empty>Ничего не найдено</Empty> : data!.items.map((w) => (
              <TableRow key={w.id}>
                <TableCell className="font-medium">{w.name}</TableCell>
                <TableCell className="font-mono text-xs">{w.ownerEmail}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{w.creators}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{w.accounts}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{num(w.tokens)}</TableCell>
                <TableCell className="text-muted-foreground">{w.createdAt}</TableCell>
                <TableCell>{w.isActive ? <Badge variant="secondary">активен</Badge> : <Badge variant="destructive">заблокирован</Badge>}</TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  <Button size="sm" variant="outline" onClick={() => refill(w.id, w.name)}>Начислить</Button>{' '}
                  <Button size="sm" variant={w.isActive ? 'ghost' : 'secondary'} onClick={() => toggle(w.id, w.name, !w.isActive)}>
                    {w.isActive ? 'Заблокировать' : 'Разблокировать'}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {data && <div className="text-xs text-muted-foreground">Показано {data.items.length} из {data.total}</div>}
    </div>
  )
}

function Users() {
  const toast = useToast()
  const { user } = useAuth()
  const [q, setQ] = useState('')
  const { data, loading, error, reload } = useApi(() => listAdminUsers(q), [q])
  const patch = (id: string, p: { is_active?: boolean; is_superuser?: boolean }, ok: string) =>
    patchAdminUser(id, p).then(() => { toast.success(ok); reload() }).catch((e) => toast.error(errText(e, 'Не удалось сохранить')))
  return (
    <div className="flex flex-col gap-3" data-slot="admin-users">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по email или имени…" className="max-w-md" />
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              <TableHead>Пользователь</TableHead>
              <TableHead>Роль</TableHead>
              <TableHead>Воркспейс</TableHead>
              <TableHead>Создан</TableHead>
              <TableHead>Статус</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && !data ? <Empty>Загружаем…</Empty> : error ? <Empty>Не удалось загрузить пользователей</Empty> : (data?.items.length ?? 0) === 0 ? <Empty>Ничего не найдено</Empty> : data!.items.map((u) => {
              const self = u.id === user?.id
              return (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="font-medium">{u.name || u.email}</div>
                    <div className="font-mono text-xs text-muted-foreground">{u.email}</div>
                  </TableCell>
                  <TableCell>
                    {ROLE_LABEL[u.role] ?? u.role}
                    {u.isSuperuser && <Badge className="ml-2" variant="outline">админ платформы</Badge>}
                  </TableCell>
                  <TableCell>{u.workspace}</TableCell>
                  <TableCell className="text-muted-foreground">{u.createdAt}</TableCell>
                  <TableCell>{u.isActive ? <Badge variant="secondary">активен</Badge> : <Badge variant="destructive">отключён</Badge>}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button size="sm" variant="ghost" disabled={self} title={self ? 'Себя изменить нельзя' : undefined}
                      onClick={() => patch(u.id, { is_superuser: !u.isSuperuser }, u.isSuperuser ? 'Права админа сняты' : 'Выданы права админа')}>
                      {u.isSuperuser ? 'Снять админа' : 'Сделать админом'}
                    </Button>{' '}
                    <Button size="sm" variant="outline" disabled={self} title={self ? 'Себя изменить нельзя' : undefined}
                      onClick={() => {
                        if (u.isActive && !window.confirm(`Отключить ${u.email}? Вход будет закрыт.`)) return
                        void patch(u.id, { is_active: !u.isActive }, u.isActive ? 'Пользователь отключён' : 'Пользователь включён')
                      }}>
                      {u.isActive ? 'Отключить' : 'Включить'}
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      {data && <div className="text-xs text-muted-foreground">Показано {data.items.length} из {data.total}</div>}
    </div>
  )
}

function Jobs() {
  const [status, setStatus] = useState('')
  const { data, loading, error, reload } = useApi(() => listAdminJobs(status), [status])
  return (
    <div className="flex flex-col gap-3" data-slot="admin-jobs">
      <div className="flex flex-wrap items-center gap-2">
        {([['', 'Все'], ['running', 'Идут'], ['failed', 'С ошибкой'], ['finished', 'Готовые'], ['queued', 'В очереди']] as const).map(([v, l]) => (
          <Button key={v} size="sm" variant={status === v ? 'secondary' : 'ghost'} onClick={() => setStatus(v)}>{l}</Button>
        ))}
        <Button size="sm" variant="outline" className="ml-auto" onClick={reload}>Обновить</Button>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              <TableHead>Создана</TableHead>
              <TableHead>Воркспейс</TableHead>
              <TableHead>Аккаунт</TableHead>
              <TableHead>Статус</TableHead>
              <TableHead className="text-right">Сохранено</TableHead>
              <TableHead className="text-right">Кредиты</TableHead>
              <TableHead>Ошибка</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && !data ? <Empty>Загружаем…</Empty> : error ? <Empty>Не удалось загрузить задачи</Empty> : (data?.items.length ?? 0) === 0 ? <Empty>Задач нет</Empty> : data!.items.map((j) => (
              <TableRow key={j.id}>
                <TableCell className="whitespace-nowrap text-muted-foreground">{j.createdAt}</TableCell>
                <TableCell>{j.workspace}</TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-2"><Plat p={j.platform === '—' ? null : j.platform} /> <span className="font-mono text-xs">{j.username}</span></span>
                </TableCell>
                <TableCell>
                  <Badge variant={j.status === 'failed' ? 'destructive' : j.status === 'finished' ? 'secondary' : 'outline'}>{JOB_LABEL[j.status] ?? j.status}</Badge>
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">{j.saved}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{j.tokens}</TableCell>
                <TableCell className="max-w-72 truncate text-xs text-muted-foreground" title={j.errorMessage ?? undefined}>
                  {j.errorCode ? `${j.errorCode}: ${j.errorMessage ?? ''}` : '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {data && <div className="text-xs text-muted-foreground">Показано {data.items.length} из {data.total}</div>}
    </div>
  )
}

export function AppAdmin() {
  const [tab, setTab] = useState<Tab>('workspaces')
  return (
    <Shell active="admin">
      <Topstrip search="Поиск…" />
      <div>
        <div className="upper" style={{ marginBottom: 12 }}>Платформа</div>
        <h1 className="disp" style={{ fontSize: 30 }}>Админ-консоль</h1>
      </div>
      <div className="tabs" style={{ alignSelf: 'flex-start' }}>
        <button className={tab === 'workspaces' ? 'on' : ''} onClick={() => setTab('workspaces')}>Воркспейсы</button>
        <button className={tab === 'users' ? 'on' : ''} onClick={() => setTab('users')}>Пользователи</button>
        <button className={tab === 'jobs' ? 'on' : ''} onClick={() => setTab('jobs')}>Задачи парсинга</button>
      </div>
      {tab === 'workspaces' ? <Workspaces /> : tab === 'users' ? <Users /> : <Jobs />}
    </Shell>
  )
}
