// Creators.tsx — creators list with filter bar + table, loaded via the api layer.
// From dark-app1.jsx (AppCreators).

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fmt, fmtFull } from '@/lib/format'
import { useApi } from '@/lib/useApi'
import { getCreators, getCreator, reparseBlogger, deleteCreatorApi, updateCreatorApi, getCuratorOptions, ApiError } from '@/api/client'
import { store } from '@/data/store'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, Ic, ParseStatus, Plat } from '@/components/ui'
import { FB_PARSE, FB_PLATFORM, FilterBar, fbCuratorOpts, fbTagOpts, filterCreators } from '@/components/Filters'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { useToast } from '@/lib/toast'
import { exportCsv } from '@/lib/exportCsv'
import type { Creator } from '@/data/types'
import { EditCreatorModal } from '@/components/EditCreatorModal'

// ── Inline curator dropdown ───────────────────────────────────────────────────
function CuratorCell({ c, curators, onChanged }: { c: Creator; curators: Array<{ id: string; name: string }>; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const toast = useToast()
  // F15: PATCH /creators/{id} принимает только curator_id — список берём из участников команды.
  const curatorOpts = curators.map((m) => m.name)
  const pick = (name: string) => {
    const m = curators.find((x) => x.name === name)
    if (!m) return
    updateCreatorApi(c.id, { curator_id: m.id })
      .then(() => {
        store.updateCreator(c.h, { curator: m.name, curatorId: m.id })
        toast.success(`Куратор изменён на ${m.name}`)
        onChanged()
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось сменить куратора'))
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
function RowMenu({ c, onNavigate, onEdit }: { c: Creator; onNavigate: () => void; onEdit: () => void }) {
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
            <button
              className="fopt"
              onClick={() => {
                getCreator(c.id).then((full) => (full?.accounts ?? []).forEach((a) => a.bloggerId && reparseBlogger(a.bloggerId).catch(() => {}))).catch(() => {})
                store.updateCreator(c.h, { status: 'parsing', updated: 'парсинг…' })
                toast.success('Парсинг запущен для ' + c.name)
                setOpen(false)
              }}
            >
              <Ic n="refresh" size={14} />
              Запустить парсинг
            </button>
            <button
              className="fopt"
              style={{ color: 'var(--bad)' }}
              onClick={() => {
                setOpen(false)
                if (!window.confirm(`Архивировать ${c.name}? Аккаунты перестанут собираться.`)) return
                // F14: реальный DELETE /creators/{id}; deleteCreatorApi сам убирает креатора из store.
                deleteCreatorApi(c.id)
                  .then(() => toast.success(c.name + ' архивирован'))
                  .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось архивировать'))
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

export function AppCreators() {
  const navigate = useNavigate()
  const toast = useToast()
  const { data: creators, loading, error, reload } = useApi(getCreators, [])
  const { data: curatorOptions } = useApi(getCuratorOptions, [])
  // tick to force re-render after inline curator change (store pub/sub handles this via useApi)
  const [q, setQ] = useState('')
  const [platform, setPlatform] = useState('all')
  const [curator, setCurator] = useState('all')
  const [parse, setParse] = useState('all')
  const [tag, setTag] = useState('all')
  const [sort, setSort] = useState('views')
  const [editCreator, setEditCreator] = useState<Creator | null>(null)
  const rows = filterCreators(creators ?? [], { q, platform, curator, parse, tag }, sort)
  const reset = () => {
    setQ('')
    setPlatform('all')
    setCurator('all')
    setParse('all')
    setTag('all')
    setSort('views')
  }
  const quick: Array<[string, string]> = [
    ['all', 'Все'],
    ['ok', 'Обновлено'],
    ['parsing', 'Парсинг'],
    ['error', 'Внимание'],
  ]
  const isEmpty = !loading && !error && (creators?.length ?? 0) === 0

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
            <button className="btn sm primary" onClick={() => navigate('/app/creators/add')}>
              <Ic n="plus" size={12} />
              Добавить креатора
            </button>
          </>
        }
      />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <div className="upper" style={{ marginBottom: 12 }}>
            Креаторы · {creators?.length ?? 0}
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Все креаторы<span className="muted"> команды</span>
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
        sort={sort}
        onSort={setSort}
        sortOptions={[
          ['views', 'Просмотры'],
          ['followers', 'Подписчики'],
          ['videos', 'Ролики'],
          ['er', 'ER'],
          ['today', 'Новые сегодня'],
        ]}
        count={rows.length}
        total={creators?.length}
        onReset={reset}
      />

      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <RowsSkeleton rows={7} />
        ) : error ? (
          <ErrorState desc="Не получилось получить список креаторов с сервера." onRetry={reload} />
        ) : isEmpty ? (
          <EmptyState
            icon="users"
            title="Пока ни одного креатора"
            desc="Добавьте первого по ссылке на профиль или ролик — площадка определится сама."
            action={
              <button className="btn primary" style={{ marginTop: 6 }} onClick={() => navigate('/app/creators/add')}>
                <Ic n="plus" size={14} />
                Добавить креатора
              </button>
            }
          />
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Креатор</th>
                <th>Куратор</th>
                <th>Теги</th>
                <th>Площадки</th>
                <th className="right">Подписчики</th>
                <th className="right">Ролики</th>
                <th className="right">Просмотры</th>
                <th className="right">Лайки</th>
                <th className="right">Комм.</th>
                <th className="right">Репосты</th>
                <th className="right">ER</th>
                <th className="right">Сегодня</th>
                <th>Обновление</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={15}>
                    <div className="muted" style={{ padding: '40px 24px', textAlign: 'center', fontSize: 13 }}>
                      Никого нет под выбранные фильтры — сбросьте часть условий
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((c) => (
                  <tr key={c.id} data-href onClick={() => navigate('/app/profile/' + c.id)}>
                    <td>
                      <div className="author">
                        <Av name={c.name} size={32} />
                        <div>
                          <div className="name">{c.name}</div>
                          <div className="handle">{c.h}</div>
                        </div>
                      </div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <CuratorCell c={c} curators={curatorOptions ?? []} onChanged={reload} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {c.tags.slice(0, 2).map((t) => (
                          <span key={t} className="chip" style={{ height: 20, fontSize: 11 }}>{t}</span>
                        ))}
                        {c.tags.length > 2 && (
                          <span className="chip muted" style={{ height: 20, fontSize: 11 }}>+{c.tags.length - 2}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <PlatCell c={c} />
                    </td>
                    <td className="num right">{fmt(c.followers)}</td>
                    <td className="num right">{c.videos}</td>
                    <td className="num right">{fmt(c.views)}</td>
                    <td className="num right">{fmt(c.likes)}</td>
                    <td className="num right">{fmt(c.comments)}</td>
                    <td className="num right">{fmt(c.shares)}</td>
                    <td className="num right">{c.er}</td>
                    <td className="num right">
                      {c.today > 0 ? (
                        <span className="chip accent" style={{ height: 20 }}>+{c.today}</span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <ParseStatus s={c.status} t={c.status === 'ok' ? c.updated : undefined} />
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <RowMenu c={c} onNavigate={() => navigate('/app/profile/' + c.id)} onEdit={() => setEditCreator(c)} />
                        <Ic n="chevron" size={14} />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </Shell>
  )
}
