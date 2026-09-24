// Creators.tsx — creators list with filter bar + table, loaded via the api layer.
// From dark-app1.jsx (AppCreators).

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
// fmtFull — таблица сравнивает конкретных креаторов по метрикам, округление
// («8,4M» у всех в диапазоне 8,35–8,44M) прятало реальную разницу между ними.
import { fmtFull } from '@/lib/format'
import { useApi } from '@/lib/useApi'
import { ApiError, deleteCreatorApi, getArchivedCreators, getCreator, getCreators, getCuratorOptions, MutationCommittedError, restoreCreatorApi, startParsing, updateCreatorApi } from '@/api/client'
import { canStartParsing, useAuth } from '@/lib/auth'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, Ic, ParseStatus, Plat } from '@/components/ui'
import { FB_PARSE, FB_PLATFORM, FilterBar, fbCuratorOpts, fbTagOpts, filterCreators } from '@/components/Filters'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { useToast } from '@/lib/toast'
import { exportCsv } from '@/lib/exportCsv'
import type { Creator } from '@/data/types'
import { EditCreatorModal } from '@/components/EditCreatorModal'
import { parsingErrorMessage } from '@/lib/parsing-workflow'
import { DataTable, type DataColumn } from '@/components/data-table/DataTable'
import { useUrlParam } from '@/components/data-table/url-state'

// ── Inline curator dropdown ───────────────────────────────────────────────────
function CuratorCell({ c, curators, onChanged }: { c: Creator; curators: Array<{ id: string; name: string }>; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const toast = useToast()
  // F15: PATCH /creators/{id} принимает только curator_id — список берём из участников команды.
  const curatorOpts = curators.map((m) => m.name)
  const pick = async (name: string) => {
    const m = curators.find((x) => x.name === name)
    if (!m) return
    try {
      await updateCreatorApi(c.id, { curator_id: m.id })
      toast.success(`Куратор изменён на ${m.name}`)
      onChanged()
    } catch (error) {
      if (error instanceof MutationCommittedError) {
        onChanged()
        toast.error('Куратор изменён, но актуальный список не загрузился. Обновите страницу.')
      } else {
        toast.error(error instanceof ApiError ? parsingErrorMessage(error) : 'Не удалось сменить куратора')
      }
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: 'none',
          border: 'none',
          padding: '3px 6px 3px 3px',
          borderRadius: 8,
          cursor: 'pointer',
          transition: 'background .12s',
        }}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        title="Сменить куратора"
      >
        <Av name={c.curator} size={22} />
        <span style={{ color: 'var(--ink-2)', fontSize: 12, whiteSpace: 'nowrap' }}>{c.curator}</span>
        <Ic n="chevDn" size={10} />
      </button>
      {open && (
        <>
          <div onClick={(e) => { e.stopPropagation(); setOpen(false) }} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div className="fpop" style={{ zIndex: 50, minWidth: 180 }} onClick={(e) => e.stopPropagation()}>
            <div className="fpop-sec">Выбрать куратора</div>
            {curatorOpts.map((name) => (
              <button
                key={name}
                className={'fopt' + (name === c.curator ? ' sel' : '')}
                onClick={(e) => {
                  e.stopPropagation()
                  setOpen(false)
                  pick(name)
                }}
              >
                <Av name={name} size={18} />
                <span>{name}</span>
                {name === c.curator && <span className="fo-check"><Ic n="check" size={12} /></span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// ── Per-row ⋯ actions menu ────────────────────────────────────────────────────
function RowMenu({ c, canParse, onNavigate, onEdit, onChanged }: { c: Creator; canParse: boolean; onNavigate: () => void; onEdit: () => void; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const toast = useToast()

  return (
    <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="iconbtn"
        style={{ width: 28, height: 28, cursor: 'pointer' }}
        aria-label="Действия"
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v) }}
      >
        <Ic n="dots" size={13} />
      </button>
      {open && (
        <>
          <div onClick={(e) => { e.stopPropagation(); setOpen(false) }} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div className="fpop right" style={{ zIndex: 50, minWidth: 188 }} onClick={(e) => e.stopPropagation()}>
            <button className="fopt" onClick={() => { setOpen(false); onNavigate() }}>
              <Ic n="user" size={14} />
              Открыть карточку
            </button>
            <button className="fopt" onClick={() => { setOpen(false); onEdit() }}>
              <Ic n="edit" size={14} />
              Редактировать
            </button>
            {canParse && <button
              className="fopt"
              onClick={async () => {
                setOpen(false)
                try {
                  const full = await getCreator(c.id)
                  if (!full?.accounts.length) throw new Error('У креатора нет активных площадок')
                  const results = await Promise.allSettled(
                    full.accounts.map((account) => startParsing(account.id, { platform: account.platform })),
                  )
                  const started = results.filter((result) => result.status === 'fulfilled').length
                  const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
                  if (started === 0 && failed) throw failed.reason
                  await getCreator(c.id)
                  onChanged()
                  if (failed) toast.error(`Запущено ${started} из ${results.length}: ${parsingErrorMessage(failed.reason instanceof ApiError ? failed.reason : { message: String(failed.reason) })}`)
                  else toast.success(`Парсинг запущен для ${c.name}`)
                } catch (error) {
                  toast.error(error instanceof ApiError ? parsingErrorMessage(error) : 'Не удалось запустить парсинг')
                }
              }}
            >
              <Ic n="refresh" size={14} />
              Запустить парсинг
            </button>}
            <button
              className="fopt"
              style={{ color: 'var(--bad)' }}
              onClick={async () => {
                setOpen(false)
                if (!window.confirm(`Архивировать ${c.name}? Аккаунты перестанут собираться.`)) return
                let archived = false
                try {
                  await deleteCreatorApi(c.id)
                  archived = true
                  await getCreators()
                  onChanged()
                  toast.success(c.name + ' архивирован')
                } catch (error) {
                  toast.error(archived
                    ? `${c.name} архивирован, но список не обновился. Обновите страницу.`
                    : error instanceof ApiError ? parsingErrorMessage(error) : 'Не удалось архивировать')
                }
              }}
            >
              <Ic n="box" size={14} />
              Архивировать
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ── Platform cell with aggregate account health ───────────────────────────────
function PlatCell({ c }: { c: Creator }) {
  const hasBanned = c.accounts?.some((a) => a.status === 'banned')
  const hasError = !hasBanned && c.accounts?.some((a) => a.status === 'error')

  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
      {c.plats.map((p) => {
        const acc = c.accounts?.find((a) => a.platform === p)
        const dot = acc?.status === 'banned' ? 'var(--bad)' : acc?.status === 'error' ? 'var(--warn)' : null
        return (
          <span key={p} style={{ position: 'relative', display: 'inline-flex' }}>
            <Plat p={p} />
            {dot && (
              <span style={{
                position: 'absolute',
                bottom: -1,
                right: -1,
                width: 6,
                height: 6,
                borderRadius: 999,
                background: dot,
                border: '1px solid var(--fill-1)',
              }} />
            )}
          </span>
        )
      })}
      {(hasBanned || hasError) && (
        <span title={hasBanned ? 'Есть забаненный аккаунт' : 'Есть ошибка аккаунта'}>
          <span style={{ color: hasBanned ? 'var(--bad)' : 'var(--warn)', display: 'inline-flex' }}><Ic n="alert" size={11} /></span>
        </span>
      )}
    </div>
  )
}

// ER приходит строкой «4,2%» — для сортировки нужно число.
const erNum = (er: string): number => Number.parseFloat(String(er).replace(',', '.')) || 0

export function AppCreators() {
  const navigate = useNavigate()
  const toast = useToast()
  // Владелец видит всё пространство; менеджер и куратор — только закреплённых
  // за ними креаторов (ADR-004). От этого зависит заголовок и пустое состояние.
  const { user } = useAuth()
  const canParse = canStartParsing(user?.teamRole)
  const scoped = user?.teamRole === 'manager' || user?.teamRole === 'curator'
    // Архив — это тот же список с is_active=false: удаление у нас мягкое.
  const [archivedParam, setArchivedParam] = useUrlParam('archived', '')
  const archived = archivedParam === 'yes'
  const { data: creators, loading, error, reload } = useApi(
    () => (archived ? getArchivedCreators() : getCreators()),
    [archived],
  )
  const { data: curatorOptions } = useApi(getCuratorOptions, [])
  // Фильтры живут в URL (ADR-003: видом таблицы можно поделиться ссылкой).
  const [q, setQ] = useUrlParam('q')
  const [platform, setPlatform] = useUrlParam('platform', 'all')
  const [curator, setCurator] = useUrlParam('curator', 'all')
  const [parse, setParse] = useUrlParam('status', 'all')
  const [tag, setTag] = useUrlParam('tag', 'all')
  const [editCreator, setEditCreator] = useState<Creator | null>(null)
  const rows = filterCreators(creators ?? [], { q, platform, curator, parse, tag })
  const reset = () => {
    setQ('')
    setPlatform('all')
    setCurator('all')
    setParse('all')
    setTag('all')
  }
  const quick: Array<[string, string]> = [
    ['all', 'Все'],
    ['ok', 'Обновлено'],
    ['parsing', 'Парсинг'],
    ['error', 'Внимание'],
  ]

  const num = (id: keyof Creator, label: string, render: (c: Creator) => string | number = (c) => fmtFull(Number(c[id]) || 0)): DataColumn<Creator> => ({
    id: String(id),
    header: label,
    accessorFn: (c: Creator) => Number(c[id]) || 0,
    cell: ({ row }) => render(row.original),
    sortDescFirst: true,
    meta: { label, numeric: true },
  })

  const columns: DataColumn<Creator>[] = [
    {
      id: 'name',
      header: 'Креатор',
      accessorFn: (c: Creator) => c.name,
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-3">
          <Av name={row.original.name} size={32} />
          <div className="min-w-0">
            <div className="truncate font-medium text-foreground">{row.original.name}</div>
            <div className="truncate font-mono text-xs text-muted-foreground">{row.original.h}</div>
          </div>
        </div>
      ),
      meta: { label: 'Креатор', hideable: false, className: 'min-w-56' },
    },
    {
      id: 'curator',
      header: 'Куратор',
      accessorFn: (c: Creator) => c.curator,
      cell: ({ row }) => (
        <div onClick={(e) => e.stopPropagation()}>
          <CuratorCell c={row.original} curators={curatorOptions ?? []} onChanged={reload} />
        </div>
      ),
      meta: { label: 'Куратор' },
    },
    {
      id: 'tags',
      header: 'Теги',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex flex-nowrap gap-1">
          {row.original.tags.slice(0, 2).map((t) => (
            <span key={t} className="chip" style={{ height: 20, fontSize: 11 }}>{t}</span>
          ))}
          {row.original.tags.length > 2 && (
            <span className="chip muted" style={{ height: 20, fontSize: 11 }}>+{row.original.tags.length - 2}</span>
          )}
        </div>
      ),
      meta: { label: 'Теги' },
    },
    { id: 'plats', header: 'Площадки', enableSorting: false, cell: ({ row }) => <PlatCell c={row.original} />, meta: { label: 'Площадки' } },
    num('followers', 'Подписчики'),
    num('videos', 'Ролики', (c) => c.videos),
    num('views', 'Просмотры'),
    num('likes', 'Лайки'),
    num('comments', 'Комм.'),
    num('shares', 'Репосты'),
    {
      id: 'er',
      header: 'ER',
      accessorFn: (c: Creator) => erNum(c.er),
      cell: ({ row }) => row.original.er,
      sortDescFirst: true,
      meta: { label: 'ER', numeric: true },
    },
    num('today', 'Сегодня', (c) => (c.today > 0 ? `+${c.today}` : '—')),
    {
      id: 'status',
      header: 'Обновление',
      enableSorting: false,
      cell: ({ row }) => <ParseStatus s={row.original.status} t={row.original.status === 'ok' ? row.original.updated : undefined} />,
      meta: { label: 'Обновление' },
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) => (
        <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', justifyContent: 'flex-end' }}>
          {archived ? (
            // В архиве остальные действия бессмысленны: сбор по креатору не идёт.
            <button
              type="button"
              className="btn sm ghost"
              style={{ height: 28, fontSize: 11 }}
              onClick={async () => {
                let restored = false
                try {
                  await restoreCreatorApi(row.original.id)
                  restored = true
                  await getArchivedCreators()
                  reload()
                  toast.success(row.original.name + ' вернулся в работу')
                } catch (error) {
                  toast.error(restored
                    ? `${row.original.name} возвращён, но архив не обновился. Обновите страницу.`
                    : error instanceof ApiError ? parsingErrorMessage(error) : 'Не удалось вернуть из архива')
                }
              }}
            >
              Вернуть в работу
            </button>
          ) : (
            <RowMenu c={row.original} canParse={canParse} onNavigate={() => navigate('/app/profile/' + row.original.id)} onEdit={() => setEditCreator(row.original)} onChanged={reload} />
          )}
        </div>
      ),
      meta: { hideable: false },
    },
  ]

  return (
    <Shell active="creators">
      {editCreator && (
        <EditCreatorModal
          c={editCreator}
          onClose={() => setEditCreator(null)}
          onSaved={reload}
        />
      )}
      <Topstrip
        actions={
          <>
            <button
              className="btn sm ghost"
              onClick={() => {
                exportCsv(
                  'creators',
                  [
                    { key: 'name', label: 'Креатор' },
                    { key: 'h', label: 'Ник' },
                    { key: 'curator', label: 'Куратор' },
                    { key: 'followers', label: 'Подписчики' },
                    { key: 'videos', label: 'Ролики' },
                    { key: 'views', label: 'Просмотры' },
                    { key: 'er', label: 'ER' },
                  ],
                  rows,
                )
                toast.success('Выгрузка готова — creators.csv')
              }}
            >
              <Ic n="download" size={12} />
              Выгрузка
            </button>
            {canParse && (
              <button className="btn sm primary" onClick={() => navigate('/app/creators/add')}>
                <Ic n="plus" size={12} />
                Добавить креатора
              </button>
            )}
          </>
        }
      />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <div className="upper" style={{ marginBottom: 12 }}>
            Креаторы · {creators?.length ?? 0}
          </div>
          {/* «Все креаторы команды» — правда только для владельца. Менеджеру и
              куратору бэкенд отдаёт лишь закреплённых за ними (ADR-004), и
              пустой список читался как «у команды нет креаторов»: менеджер шёл
              заводить тех, кто в пространстве уже есть. */}
          <h1 className="disp" style={{ fontSize: 30 }}>
            {scoped ? (
              <>Ваши<span className="muted"> креаторы</span></>
            ) : (
              <>Все креаторы<span className="muted"> команды</span></>
            )}
          </h1>
        </div>
        <div className="tabs">
          {quick.map(([v, l]) => (
            <button key={v} className={parse === v ? 'on' : ''} onClick={() => setParse(v)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <FilterBar
        q={q}
        onQ={setQ}
        placeholder="Поиск по имени, нику, тегам…"
        controls={[
          { label: 'Площадка', value: platform, options: FB_PLATFORM, onChange: setPlatform },
          { label: 'Куратор', value: curator, options: fbCuratorOpts(), onChange: setCurator },
          { label: 'Статус', value: parse, options: FB_PARSE, onChange: setParse },
          { label: 'Теги', value: tag, options: fbTagOpts(), onChange: setTag },
        ]}
        count={rows.length}
        total={creators?.length}
        onReset={reset}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: -4 }}>
        <button
          type="button"
          className={'chip' + (archived ? ' accent' : '')}
          style={{ height: 26, fontSize: 11, cursor: 'pointer' }}
          onClick={() => setArchivedParam(archived ? '' : 'yes')}
          title="Архив — креаторы, снятые с работы; их данные и ролики сохранены"
        >
          {archived ? 'Показан архив' : 'Показать архив'}
        </button>
        {archived && (
          <span className="muted" style={{ fontSize: 11.5 }}>
            Сбор по ним не идёт. Вернуть в работу можно кнопкой в строке.
          </span>
        )}
      </div>

      {loading ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <RowsSkeleton rows={7} />
        </div>
      ) : error ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <ErrorState desc="Не получилось получить список креаторов с сервера." onRetry={reload} />
        </div>
      ) : (
        <DataTable
          tableId="creators"
          columns={columns}
          data={rows}
          getRowId={(c) => c.id}
          defaultSort={{ id: 'views', desc: true }}
          onRowClick={(c) => navigate('/app/profile/' + c.id)}
          empty={
            (creators?.length ?? 0) === 0 ? (
              <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
                <EmptyState
                  icon="users"
                  title={scoped ? 'За вами пока никто не закреплён' : 'Пока ни одного креатора'}
                  desc={
                    scoped
                      ? 'В пространстве могут быть другие креаторы — вы видите только закреплённых за вами. Попросите владельца или менеджера назначить креатора.'
                      : 'Добавьте первого по ссылке на профиль или ролик — площадка определится сама.'
                  }
                  action={canParse ? (
                    <button className="btn primary" style={{ marginTop: 6 }} onClick={() => navigate('/app/creators/add')}>
                      <Ic n="plus" size={14} />
                      Добавить креатора
                    </button>
                  ) : undefined}
                />
              </div>
            ) : undefined
          }
          noResults="Никого нет под выбранные фильтры — сбросьте часть условий"
        />
      )}
    </Shell>
  )
}
