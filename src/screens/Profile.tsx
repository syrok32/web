// Profile.tsx — creator profile page. From dark-app2.jsx (AppProfile).

import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { accountParseState, fmt, fmtFull, fmtR, plural } from '@/lib/format'
import { ApiError, addCreatorArticle, archiveAccount, deleteCreatorApi, deleteCreatorArticle, getAccountSchedule, getBloggerParsing, getCreator, getCreatorAccounts, getCreatorArticles, getCreatorContent, getCreatorHistory, getCreatorKeywords, getParsingJob, getParsingJobs, replaceCreatorKeywords, resetAccountSchedule, restoreAccount, saveAccountSchedule, setBloggerParsing, startParsing } from '@/api/client'
import type { ArticleSearchMode } from '@/api/client'
import { assignCreatorPlan, createPlanCategory, getCreatorPlan, getPlanCategories } from '@/api/plan'
import type { PlanProgressMetric } from '@/api/plan'
import { store } from '@/data/store'
import { useAuth } from '@/lib/auth'
import { useStore } from '@/lib/useStore'
import { useApi } from '@/lib/useApi'
import { useToast } from '@/lib/toast'
import { Shell, Topstrip } from '@/components/Shell'
import { AreaChart, Av, DonutGauge, Ic, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT, ParseStatus, Plat } from '@/components/ui'
import { EmptyState } from '@/components/States'
import { MvpTgChannel } from '@/components/Mvp'
import { PlanStatusCard } from '@/components/PlanCard'
import { FEATURES } from '@/lib/flags'
import { EditCreatorModal } from '@/components/EditCreatorModal'
import { ParsingJobStatus } from '@/components/ParsingJobStatus'
import { StartParsingModal } from '@/components/StartParsingModal'
import { isTerminalParsingJob, parsingErrorMessage, type ParsingJob } from '@/lib/parsing-workflow'
import { DAY_LABELS, fmtNextRun, scheduleSummary } from '@/lib/schedule'
import { DataTable, type DataColumn } from '@/components/data-table/DataTable'
import type { Creator, HistoryPoint, Platform, Schedule, SocialAccount, Video, WbMode } from '@/data/types'

// ── WB substitute articles + keywords + mode ─────────────────────────────────
// ── План/KPI креатора (F45) ───────────────────────────────────────────────────
// Категория — набор целей на месяц (просмотры/ролики), статус — по темпу месяца,
// не «план минус факт». Денежной «ставки» нет — см. спеку 2026-09-13.
function PlanSection({ c }: { c: Creator }) {
  const toast = useToast()
  const { user } = useAuth()
  const canManageCategories = user?.teamRole === 'owner' || user?.teamRole === 'manager'
  const { data: status, reload: reloadStatus } = useApi(() => getCreatorPlan(c.id), [c.id])
  const { data: categories, reload: reloadCategories } = useApi(getPlanCategories, [])
  const [busy, setBusy] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMetric, setNewMetric] = useState<PlanProgressMetric>('views')
  const [newTarget, setNewTarget] = useState('')

  if (!status) return null // ручки плана ещё нет на бэкенде (или ещё грузится) — секция не показывается, не ломается

  const assign = (categoryId: string) => {
    setBusy(true)
    assignCreatorPlan(c.id, categoryId || null)
      .then(() => {
        toast.success(categoryId ? 'План назначен' : 'План снят')
        reloadStatus()
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось изменить план'))
      .finally(() => setBusy(false))
  }

  const createCategory = async () => {
    if (!newName.trim() || !newTarget.trim()) return
    try {
      const created = await createPlanCategory({
        name: newName.trim(),
        progressMetric: newMetric,
        planViews: newMetric === 'views' ? Number(newTarget) : undefined,
        planVideos: newMetric === 'videos' ? Number(newTarget) : undefined,
      })
      setNewName('')
      setNewTarget('')
      setNewOpen(false)
      await reloadCategories()
      assign(created.id)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Не удалось создать категорию')
    }
  }

  return (
    <PlanStatusCard
      status={status}
      title="План"
      actions={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select
            value={status.category?.id ?? ''}
            disabled={busy}
            onChange={(e) => assign(e.target.value)}
            style={{ height: 30, borderRadius: 8, border: '1px solid var(--line-3)', background: 'var(--fill-1)', color: 'var(--ink)', fontSize: 12.5, padding: '0 8px' }}
          >
            <option value="">— без плана —</option>
            {(categories ?? []).filter((cat) => cat.isActive || cat.id === status.category?.id).map((cat) => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
          {canManageCategories && (
            <button type="button" className="btn sm ghost" style={{ height: 30 }} onClick={() => setNewOpen((v) => !v)}>
              <Ic n="plus" size={12} />
              Категория
            </button>
          )}
        </div>
      }
    >
      {newOpen && (
        <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Название категории"
            style={{ flex: 1, minWidth: 140, height: 32, borderRadius: 8, border: '1px solid var(--line-3)', background: 'var(--fill-1)', color: 'var(--ink)', fontSize: 12.5, padding: '0 10px' }}
          />
          <select
            value={newMetric}
            onChange={(e) => setNewMetric(e.target.value as PlanProgressMetric)}
            style={{ height: 32, borderRadius: 8, border: '1px solid var(--line-3)', background: 'var(--fill-1)', color: 'var(--ink)', fontSize: 12.5, padding: '0 8px' }}
          >
            <option value="views">Просмотры</option>
            <option value="videos">Ролики</option>
          </select>
          <input
            value={newTarget}
            onChange={(e) => setNewTarget(e.target.value.replace(/\D/g, ''))}
            inputMode="numeric"
            placeholder="Цель за месяц"
            style={{ width: 120, height: 32, borderRadius: 8, border: '1px solid var(--line-3)', background: 'var(--fill-1)', color: 'var(--ink)', fontSize: 12.5, padding: '0 10px' }}
          />
          <button type="button" className="btn sm primary" style={{ height: 32 }} disabled={!newName.trim() || !newTarget.trim()} onClick={createCategory}>
            Создать и назначить
          </button>
        </div>
      )}
    </PlanStatusCard>
  )
}

function WbSection({ c }: { c: Creator }) {
  const toast = useToast()
  const { data: itemsData, reload: reloadArticles } = useApi(() => getCreatorArticles(c.id), [c.id])
  const items = itemsData ?? []
  const { data: kwData } = useApi(() => getCreatorKeywords(c.id), [c.id])
  const [art, setArt] = useState('')
  const [product, setProduct] = useState('')
  // Черновик поверх загруженных слов: пока пользователь не правил поле, показываем
  // то, что пришло с сервера. Без эффекта и без лишнего цикла отрисовки.
  const [keywordsDraft, setKeywords] = useState<string | null>(null)
  const keywords = keywordsDraft ?? (kwData ? kwData.map((k) => k.keyword).join('\n') : '')
  // Режим сборки живёт у площадки на бэкенде. Показываем настоящий — с первой
  // площадки креатора, — а не запомненный в браузере: иначе экран уверял, что
  // выбран один режим, а сбор шёл по другому.
  const firstAccountId = (c.accounts ?? [])[0]?.id
  const { data: parsing } = useApi(
    () => (firstAccountId ? getBloggerParsing(firstAccountId) : Promise.resolve(null)),
    [firstAccountId],
  )
  const serverMode: WbMode | null = parsing ? (parsing.articleSearchMode === 'TAG' ? 'all' : 'relevant') : null
  const [modeDraft, setMode] = useState<WbMode | null>(null)
  const mode = modeDraft ?? serverMode ?? c.wbMode ?? 'relevant'
  const canAdd = art.trim().length >= 3 && product.trim().length >= 2
  const inp = { boxSizing: 'border-box' as const, padding: '10px 13px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)', fontSize: 13, color: 'var(--ink)', outline: 'none' }

  const addArticle = async () => {
    if (!canAdd) return
    try {
      await addCreatorArticle(c.id, art)
      setArt('')
      setProduct('')
      reloadArticles()
      toast.success('Артикул привязан')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Не удалось привязать артикул')
    }
  }

  // Режим сборки — настройка сбора, а не вид экрана: он решает, сохранять ли
  // ролики без артикула. Раньше переключатель писал только в store браузера,
  // рапортовал «сохранено» и до парсера не доезжал — сбор оставался прежним.
  // Режим живёт у площадки, поэтому применяем ко всем площадкам креатора.
  const accounts = c.accounts ?? []
  const saveSettings = async () => {
    const kws = keywords.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
    const articleSearchMode: ArticleSearchMode = mode === 'all' ? 'TAG' : 'FILTER'
    try {
      await replaceCreatorKeywords(c.id, kws)
      await Promise.all(
        accounts.map((a) =>
          setBloggerParsing(a.id, { article_search_mode: articleSearchMode, is_search_articles: true }),
        ),
      )
      store.updateCreator(c.h, { wbMode: mode })
      toast.success(
        accounts.length > 0
          ? `Настройки WB сохранены · режим применён к ${accounts.length} ${plural(accounts.length, 'площадке', 'площадкам', 'площадкам')}`
          : 'Настройки WB сохранены',
      )
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Не удалось сохранить настройки')
    }
  }

  return (
    <div className="glass" style={{ padding: 28 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Подменные артикулы WB</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Привязка контента к продажам Wildberries — заказы, выкупы, CAC/CPM по артикулу
          </div>
        </div>
        <span className="chip" style={{ height: 24, fontSize: 11 }}>{items.length} шт</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {items.length === 0 && (
          <div className="muted" style={{ fontSize: 12.5, padding: '14px 16px', border: '1px dashed var(--line-3)', borderRadius: 12 }}>
            Пока нет артикулов — добавьте первый, чтобы связать ролики с товаром WB.
          </div>
        )}
        {items.map((a) => (
          <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--fill-1)' }}>
            <span style={{ width: 30, height: 30, borderRadius: 8, flex: '0 0 auto', display: 'grid', placeItems: 'center', background: 'var(--fill-2)', color: 'var(--ink-3)' }}>
              <Ic n="box" size={14} />
            </span>
            <span className="num" style={{ fontSize: 12.5, color: 'var(--ink-2)', width: 110 }}>{a.art}</span>
            <span style={{ fontSize: 13, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.product}</span>
            <button type="button" className="iconbtn" style={{ width: 28, height: 28 }} onClick={async () => { await deleteCreatorArticle(c.id, a.id); reloadArticles(); toast.success('Артикул убран') }} aria-label="Убрать артикул">
              <Ic n="cross" size={11} />
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <input value={art} onChange={(e) => setArt(e.target.value.replace(/\D/g, '').slice(0, 12))} placeholder="Артикул WB" inputMode="numeric" style={{ ...inp, width: 130, fontFamily: 'var(--ff-mono)' }} onKeyDown={(e) => e.key === 'Enter' && addArticle()} />
        <input value={product} onChange={(e) => setProduct(e.target.value)} placeholder="Название товара" style={{ ...inp, flex: 1 }} onKeyDown={(e) => e.key === 'Enter' && addArticle()} />
        <button className="btn sm primary" disabled={!canAdd} aria-disabled={!canAdd} onClick={addArticle}>
          <Ic n="plus" size={12} />
          Привязать
        </button>
      </div>

      <div style={{ borderTop: '1px solid var(--line)', marginTop: 20, paddingTop: 20, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <div>
          <div className="upper" style={{ marginBottom: 8 }}>Ключевые слова <span style={{ textTransform: 'none', letterSpacing: 0, color: 'var(--ink-4)', fontSize: 10 }}>· по одному на строку</span></div>
          <textarea
            rows={4}
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            placeholder={'крем для лица\nуход за кожей\nбьюти'}
            style={{ ...inp, width: '100%', resize: 'none', fontSize: 12, padding: '9px 11px', lineHeight: 1.6 }}
          />
        </div>
        <div>
          <div className="upper" style={{ marginBottom: 8 }}>Режим сборки</div>
          <div className="muted" style={{ fontSize: 11, marginBottom: 8, lineHeight: 1.5 }}>
            Применяется ко всем площадкам креатора при сохранении
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(['relevant', 'all'] as const).map((m) => {
              const active = mode === m
              return (
                <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '11px 14px', borderRadius: 10, border: `1px solid ${active ? 'var(--accent)' : 'var(--line-3)'}`, background: active ? 'var(--accent-soft)' : 'var(--fill-1)', cursor: 'pointer' }}>
                  <input type="radio" name="wb-mode-profile" checked={active} onChange={() => setMode(m)} style={{ accentColor: 'var(--accent)', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{m === 'relevant' ? 'Только релевантные' : 'Все + разметка'}</div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{m === 'relevant' ? 'Видео с упоминанием артикула/ключа' : 'A/B — все видео + маркировка'}</div>
                  </div>
                </label>
              )
            })}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
        <button className="btn sm primary" onClick={saveSettings}>Сохранить настройки</button>
      </div>
    </div>
  )
}

// ── Ролики креатора ─────────────────────────────────────────────────────────
// F6.3: та же таблица кабинета, что на «Роликах» и «Креаторах» (ADR-005):
// сортировка кликом по заголовку, выбор колонок, пагинация.
type CreatorVideoRow = Video & { rid: string }

function CreatorVideos({ videos, total, onAll }: { videos: Video[]; total: number; onAll: () => void }) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const toggle = (k: string) =>
    setExpanded((s) => {
      const n = new Set(s)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })
  const rows: CreatorVideoRow[] = videos.map((v, i) => ({ ...v, rid: `${v.link || v.ti}::${i}` }))

  const num = (id: 'views' | 'likes' | 'comments' | 'shares', label: string): DataColumn<CreatorVideoRow> => ({
    id,
    header: label,
    accessorFn: (v: CreatorVideoRow) => v[id],
    cell: ({ row }) => <span style={{ fontWeight: id === 'views' ? 600 : 400 }}>{id === 'views' ? fmtR(row.original.views) : fmt(row.original[id])}</span>,
    sortDescFirst: true,
    meta: { label, numeric: true },
  })

  const columns: DataColumn<CreatorVideoRow>[] = [
    {
      id: 'platform',
      header: 'Площадка',
      accessorFn: (v: CreatorVideoRow) => v.pl ?? '',
      cell: ({ row }) =>
        row.original.pl ? (
          <span className="chip" style={{ height: 22, fontSize: 11 }}>
            <Plat p={row.original.pl} />
            {PLAT_MAP[row.original.pl].name}
          </span>
        ) : (
          // pl === null — площадку определить не удалось; подставлять «по умолчанию» нельзя.
          <span className="muted" style={{ fontSize: 12 }} title="Площадку определить не удалось">
            —
          </span>
        ),
      meta: { label: 'Площадка' },
    },
    {
      id: 'title',
      header: 'Ролик',
      accessorFn: (v: CreatorVideoRow) => v.ti,
      cell: ({ row }) => {
        const v = row.original
        const isOpen = expanded.has(v.rid)
        return (
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium text-foreground">{v.ti}</span>
              {/* F4.1: ремикс/дуэт чужого ролика — метрики у него чужие, это важно видеть в ленте */}
              {v.isRemix && (
                <span className="chip" style={{ height: 18, fontSize: 10, flex: '0 0 auto' }} title="Ремикс или дуэт чужого ролика">
                  ремикс
                </span>
              )}
            </div>
            {v.description && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  toggle(v.rid)
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  marginTop: 3,
                  cursor: 'pointer',
                  color: 'var(--ink-4)',
                  fontSize: 11,
                  lineHeight: 1.5,
                  textAlign: 'left',
                  display: 'block',
                  width: '100%',
                  whiteSpace: isOpen ? 'normal' : 'nowrap',
                  overflow: 'hidden',
                  textOverflow: isOpen ? 'unset' : 'ellipsis',
                }}
                title={isOpen ? 'Свернуть описание' : 'Показать описание целиком'}
              >
                {isOpen ? v.description : v.description.length > 48 ? v.description.slice(0, 48) + '…' : v.description}
              </button>
            )}
          </div>
        )
      },
      meta: { label: 'Ролик', hideable: false, className: 'min-w-64' },
    },
    {
      id: 'date',
      header: 'Дата',
      accessorFn: (v: CreatorVideoRow) => {
        const t = new Date(v.d).getTime()
        return Number.isNaN(t) ? 0 : t
      },
      cell: ({ row }) => (
        <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>
          {row.original.d.replace(' назад', '')}
        </span>
      ),
      sortDescFirst: true,
      meta: { label: 'Дата' },
    },
    num('views', 'Просмотры'),
    num('likes', 'Лайки'),
    num('comments', 'Комм.'),
    num('shares', 'Репосты'),
    {
      id: 'er',
      header: 'ER',
      accessorFn: (v: CreatorVideoRow) => parseFloat(v.er.replace(',', '.')) || 0,
      cell: ({ row }) => (
        <span className="chip accent" style={{ height: 18, fontSize: 11 }}>
          {row.original.er}
        </span>
      ),
      sortDescFirst: true,
      meta: { label: 'ER', numeric: true },
    },
    {
      id: 'open',
      header: '',
      enableSorting: false,
      cell: ({ row }) =>
        row.original.link ? (
          <a
            className="iconbtn"
            style={{ width: 26, height: 26 }}
            href={row.original.link}
            target="_blank"
            rel="noopener noreferrer"
            title="Перейти к ролику"
            aria-label="Перейти к ролику"
            onClick={(e) => e.stopPropagation()}
          >
            <Ic n="link" size={11} />
          </a>
        ) : (
          <span className="iconbtn" style={{ width: 26, height: 26, opacity: 0.4, cursor: 'default', color: 'var(--ink-4)' }} title="Ссылка не пришла с бэкенда" aria-disabled="true">
            <Ic n="link" size={11} />
          </span>
        ),
      meta: { label: 'Ссылка', numeric: true, hideable: false },
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Ролики</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            {total} всего{videos.length < total ? ` · показаны последние ${videos.length}` : ''}
          </div>
        </div>
        <button type="button" className="btn sm ghost" onClick={onAll}>
          Все ролики <Ic n="arrow" size={12} />
        </button>
      </div>
      <DataTable
        tableId="creator-videos"
        columns={columns}
        data={rows}
        getRowId={(v) => v.rid}
        defaultSort={{ id: 'date', desc: true }}
        // Это превью среза, а не вся лента: подвал со страницами считал бы
        // только выданные строки и спорил с «{total} всего» в заголовке.
        hideFooter
        empty={
          <div className="glass" style={{ padding: '22px 24px' }}>
            <span className="muted" style={{ fontSize: 12.5 }}>
              Роликов пока нет — они появятся после первого успешного парсинга площадок креатора.
            </span>
          </div>
        }
      />
    </div>
  )
}

/** «2026-09-10» → «10.09» для подписи оси графика. */
const fmtDay = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}.${m[2]}` : iso
}

// ── Расписание отдельной площадки (F4.3, ADR-008) ───────────────────────────
// Своё правило перекрывает правило пространства целиком, включая выключение сбора.
// Пока своего правила нет, показываем унаследованное и помечаем это явно.
// ── Глубина сбора площадки ───────────────────────────────────────────────────
// Дата начала сбора — единственный способ забрать старые ролики: без неё первый
// проход берёт только 30 свежих (ADR-012). Задать её можно было лишь в мастере
// подключения, и пропустивший этот шаг оператор глубину уже не возвращал.
function AccountDepthModal({ accountId, title, onClose }: { accountId: string; title: string; onClose: () => void }) {
  const toast = useToast()
  const { data, loading, error, reload } = useApi(() => getBloggerParsing(accountId), [accountId])
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const value = draft ?? data?.firstParsingDate ?? ''
  const today = new Date().toISOString().slice(0, 10)

  const save = () => {
    setBusy(true)
    setBloggerParsing(accountId, { first_parsing_date: value || null })
      .then(() => {
        toast.success(value ? `Сбор пойдёт с ${value}` : 'Дата снята — сбор ограничен свежими роликами')
        onClose()
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось сохранить дату'))
      .finally(() => setBusy(false))
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)' }}
      onClick={onClose}
    >
      <div className="glass" style={{ width: 440, maxWidth: '100%', padding: 28, display: 'flex', flexDirection: 'column', gap: 16 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div className="upper" style={{ marginBottom: 8 }}>Глубина сбора</div>
            <h2 className="disp" style={{ fontSize: 24 }}>{title}</h2>
          </div>
          <button className="iconbtn" style={{ width: 34, height: 34, flex: '0 0 auto' }} onClick={onClose} aria-label="Закрыть">
            <Ic n="cross" size={13} />
          </button>
        </div>

        {loading && !data ? (
          <div className="muted" style={{ fontSize: 12.5 }}>Загружаем настройки…</div>
        ) : error ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span className="muted" style={{ fontSize: 12.5 }}>Не получилось загрузить настройки.</span>
            <button className="btn sm ghost" onClick={reload}>Повторить</button>
          </div>
        ) : (
          <>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>
              Без даты сбор берёт только 30 свежих роликов — столько стоит подключение площадки.
              Укажите дату, чтобы догрузить архив: повторно присланные ролики кредитов не списывают,
              платными будут только новые.
            </div>
            <div>
              <div className="upper" style={{ marginBottom: 8 }}>Собирать с</div>
              <input
                type="date"
                value={value}
                max={today}
                onChange={(e) => setDraft(e.target.value)}
                style={{ boxSizing: 'border-box', width: '100%', padding: '10px 13px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)', fontSize: 13, color: 'var(--ink)', outline: 'none' }}
              />
            </div>
            {data?.lastParsingDate && (
              <div className="muted" style={{ fontSize: 11.5 }}>Последний сбор — {data.lastParsingDate}</div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
              {value && (
                <button className="btn sm ghost" disabled={busy} aria-disabled={busy} onClick={() => setDraft('')}>
                  Снять дату
                </button>
              )}
              <button className="btn sm primary" disabled={busy} aria-disabled={busy} onClick={save}>
                Сохранить
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function AccountScheduleModal({ accountId, title, onClose }: { accountId: string; title: string; onClose: () => void }) {
  const toast = useToast()
  const { data, loading, error, reload } = useApi(() => getAccountSchedule(accountId), [accountId])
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
    patch({
      days: s?.days.includes(day) ? s.days.filter((d) => d !== day) : [...(s?.days ?? []), day].sort((a, b) => a - b),
    })

  const save = () => {
    if (!s) return
    if (s.frequency === 'weekly' && s.days.length === 0) {
      toast.error('Выберите хотя бы один день недели')
      return
    }
    setBusy(true)
    saveAccountSchedule(accountId, s)
      .then((saved) => {
        setDraft(saved)
        toast.success('Расписание площадки сохранено')
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось сохранить расписание'))
      .finally(() => setBusy(false))
  }

  const reset = () => {
    setBusy(true)
    resetAccountSchedule(accountId)
      .then((inheritedRule) => {
        setDraft(inheritedRule)
        toast.success('Площадка снова идёт по расписанию пространства')
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : 'Не удалось сбросить правило'))
      .finally(() => setBusy(false))
  }

  const nextRun = fmtNextRun(s?.nextRunAt)

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)' }}
      onClick={onClose}
    >
      <div className="glass" style={{ width: 480, padding: 28, display: 'flex', flexDirection: 'column', gap: 16 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="upper" style={{ marginBottom: 8 }}>Расписание сбора</div>
            <h2 className="disp" style={{ fontSize: 24 }}>{title}</h2>
          </div>
          <button className="iconbtn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="Закрыть">
            <Ic n="cross" size={13} />
          </button>
        </div>

        {loading && !s ? (
          <div className="muted" style={{ fontSize: 12.5 }}>Загружаем правило…</div>
        ) : error ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="muted" style={{ fontSize: 12.5 }}>Не получилось загрузить расписание.</span>
            <button className="btn sm ghost" onClick={reload}>Повторить</button>
          </div>
        ) : s ? (
          <>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>
              {s.inherited
                ? 'Сейчас площадка идёт по расписанию пространства. Сохраните правило, чтобы задать ей своё.'
                : 'У площадки своё правило — оно перекрывает расписание пространства.'}
              {s.enabled && nextRun ? ` Следующий сбор — ${nextRun}.` : ''}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ fontSize: 13 }}>Автоматический сбор</span>
              <button
                type="button"
                className={'chip' + (s.enabled ? ' accent' : '')}
                style={{ height: 26, fontSize: 11, cursor: 'pointer' }}
                onClick={() => patch({ enabled: !s.enabled })}
              >
                {s.enabled ? 'включён' : 'выключен'}
              </button>
            </div>

            <div className="tabs">
              {(
                [
                  ['daily', 'Ежедневно'],
                  ['weekly', 'По дням'],
                  ['manual', 'Вручную'],
                ] as Array<[Schedule['frequency'], string]>
              ).map(([key, label]) => (
                <button key={key} type="button" className={s.frequency === key ? 'active' : ''} onClick={() => patch({ frequency: key })}>
                  {label}
                </button>
              ))}
            </div>

            {s.frequency === 'weekly' && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {DAY_LABELS.map(([day, label]) => (
                  <button
                    key={day}
                    type="button"
                    className={'chip' + (s.days.includes(day) ? ' accent' : '')}
                    style={{ height: 26, fontSize: 11, cursor: 'pointer' }}
                    onClick={() => toggleDay(day)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {s.frequency !== 'manual' && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ fontSize: 13 }}>Время запуска <span className="muted" style={{ fontSize: 11 }}>· по Москве</span></span>
                <label className="vsearch" style={{ width: 130, minWidth: 0 }}>
                  <input type="time" value={s.time} onChange={(e) => patch({ time: e.target.value || '06:00' })} />
                </label>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, paddingTop: 4 }}>
              <button className="btn sm ghost" disabled={busy || s.inherited} onClick={reset} title={s.inherited ? 'У площадки и так нет своего правила' : 'Вернуть правило пространства'}>
                Вернуть правило пространства
              </button>
              <button className={'btn sm primary' + (busy ? ' is-loading' : '')} disabled={busy} onClick={save}>
                Сохранить
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}

export function AppProfile() {
  const { handle } = useParams()
  const { data: fetched, reload: reloadCreator } = useApi(() => getCreator(handle ?? ''), [handle])
  const cached = useStore(() => store.getCreator(handle ?? ''))
  // В списке креаторов привязок нет — только счётчик и коды площадок, поэтому
  // запись из кэша неполная: экран писал «нет привязанных аккаунтов» рядом с
  // двумя тысячами просмотров в шапке. Привязки берём из детального ответа.
  const c = cached ? { ...cached, accounts: fetched?.accounts?.length ? fetched.accounts : cached.accounts } : fetched
  const navigate = useNavigate()
  const toast = useToast()
  const [menuOpen, setMenuOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [accountMenu, setAccountMenu] = useState<string | null>(null)
  const [schedFor, setSchedFor] = useState<{ id: string; name: string } | null>(null)
  const [depthFor, setDepthFor] = useState<{ id: string; name: string } | null>(null)
  const [jobs, setJobs] = useState<Record<string, ParsingJob>>({})
  const [targetFor, setTargetFor] = useState<{ id: string; platform: Platform; title: string } | null>(null)
  const [jobPollError, setJobPollError] = useState('')
  const accountIdsKey = (c?.accounts ?? []).map((account) => account.id).sort().join(',')

  useEffect(() => {
    const accountIds = accountIdsKey ? accountIdsKey.split(',') : []
    if (accountIds.length === 0) return
    let cancelled = false
    let timer = 0
    const loadHistory = async () => {
      try {
        const history = await Promise.all(accountIds.map(getParsingJobs))
        if (cancelled) return
        const serverJobs = history.flat()
        setJobPollError('')
        setJobs((current) => ({
          ...current,
          ...Object.fromEntries(serverJobs.map((job) => [job.id, job])),
        }))
      } catch (error) {
        if (cancelled) return
        setJobPollError(parsingErrorMessage(error instanceof ApiError ? error : { message: error instanceof Error ? error.message : String(error) }))
        timer = window.setTimeout(loadHistory, 5000)
      }
    }
    void loadHistory()
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [accountIdsKey])

  useEffect(() => {
    const active = Object.values(jobs).filter((job) => !isTerminalParsingJob(job.status))
    if (active.length === 0) return
    let cancelled = false
    let timer = 0
    const refresh = async () => {
      const settled = await Promise.allSettled(active.map((job) => getParsingJob(job.id)))
      if (cancelled) return
      const refreshed = settled.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])
      const failed = settled.find((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (refreshed.length > 0) {
        setJobPollError('')
        setJobs((current) => ({
          ...current,
          ...Object.fromEntries(refreshed.map((job) => [job.id, job])),
        }))
      }
      if (failed) setJobPollError(parsingErrorMessage(failed.reason instanceof ApiError ? failed.reason : { message: String(failed.reason) }))
      if (!cancelled) timer = window.setTimeout(refresh, 2500)
    }
    timer = window.setTimeout(refresh, 2500)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [jobs])

  const globalSched = useStore(() => store.getSchedule())
  // Подпись из реального правила: лимит — это аккаунты за запуск, а не «видео»,
  // и частота бывает недельной, поэтому жёсткое «ежедневно» врало (ADR-002).
  const schedSummary = scheduleSummary(globalSched)

  // Videos — real content for this creator (empty on a fresh workspace)
  const { data: content } = useApi(() => (c ? getCreatorContent(c.id) : Promise.resolve<Video[]>([])), [c?.id])
  // Архив площадок: удаление мягкое, поэтому список тот же, но с is_active=false.
  const { data: archivedAccounts, reload: reloadArchived } = useApi(
    () => (c ? getCreatorAccounts(c.id, false) : Promise.resolve<SocialAccount[]>([])),
    [c?.id],
  )
  // F4.2: дневные снимки метрик — источник графика «Динамика»
  const { data: history } = useApi(() => (c ? getCreatorHistory(c.id) : Promise.resolve<HistoryPoint[]>([])), [c?.id])

  if (!c) {
    return (
      <Shell active="creators">
        <Topstrip />
        <div className="glass" style={{ padding: 48, textAlign: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>Креатор не найден</div>
          <div className="muted" style={{ fontSize: 13 }}>Возможно, он ещё не загрузился или был архивирован.</div>
          <button className="btn sm ghost" style={{ marginTop: 16 }} onClick={() => navigate('/app/creators')}>
            <Ic n="arrowL" size={12} /> К креаторам
          </button>
        </div>
      </Shell>
    )
  }

  const launchAccount = async (accountId: string, platform: Platform, targetUrls: readonly string[] = []) => {
    try {
      const job = await startParsing(accountId, { platform, targetUrls })
      setJobs((current) => ({ ...current, [job.id]: job }))
      await getCreator(c.id)
      reloadCreator()
      toast.success(`Задача принята: ${PLAT_MAP[platform].name}`)
      return true
    } catch (error) {
      toast.error(parsingErrorMessage(error instanceof ApiError ? error : { message: error instanceof Error ? error.message : String(error) }))
      return false
    }
  }

  const launchAllAccounts = async () => {
    setMenuOpen(false)
    if (!c.accounts?.length) {
      toast.error('У креатора нет активных площадок')
      return
    }
    const settled = await Promise.allSettled(
      c.accounts.map((account) => startParsing(account.id, { platform: account.platform })),
    )
    const started = settled.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])
    setJobs((current) => ({
      ...current,
      ...Object.fromEntries(started.map((job) => [job.id, job])),
    }))
    await getCreator(c.id).catch(() => undefined)
    reloadCreator()
    const failed = settled.find((result): result is PromiseRejectedResult => result.status === 'rejected')
    if (failed) {
      toast.error(`Запущено ${started.length} из ${settled.length}: ${parsingErrorMessage(failed.reason instanceof ApiError ? failed.reason : { message: String(failed.reason) })}`)
    } else {
      toast.success(`Запущено задач: ${started.length}`)
    }
  }

  // Platform breakdown from the creator's real social accounts (empty → 0)
  const platRows = (c.accounts ?? []).map((a) => ({
    p: a.platform,
    accountId: a.id,
    // Ник нужен в строке: у креатора бывает две площадки одного типа (личная
    // страница и сообщество ВКонтакте), и без ника строки неразличимы.
    nick: a.username,
    bloggerId: a.bloggerId,
    fol: fmtR(a.followers),
    vid: a.stats.videos,
    views: fmtR(a.stats.views),
    viewsN: a.stats.views,
    likes: fmt(a.stats.likes),
    com: fmt(a.stats.comments),
    rep: fmt(a.stats.shares),
    er: a.stats.er,
    upd: a.lastParsingDate ?? '—',
    err: a.lastError?.message ?? null,
    st: accountParseState(a),
  }))
  // Сумма и делитель разведены: раньше `|| 1` защищал от деления на ноль, но эта
  // же единица утекала в центр доната — пустой профиль показывал «1,0M» просмотров.
  const platTotal = platRows.reduce((s, r) => s + r.viewsN, 0)
  const platDiv = platTotal || 1
  const donutData = platRows.map((r) => ({
    // id, а не имя: у креатора бывает две площадки одной сети, и два сегмента
    // «YouTube» давали React дубль ключа — сегмент мог пропасть с диаграммы.
    id: r.accountId,
    name: PLAT_MAP[r.p].name,
    c: PLAT_SHARE_COLOR[r.p] ?? '#888',
    pct: (r.viewsN / platDiv) * 100,
  }))
  // Адаптивный формат вместо жёстких миллионов: две тысячи просмотров
  // показывались как «0,0M» — то же, что чинили на дашборде.
  const fmtM = (v: number) => (v > 0 ? fmt(v) : '0')
  const rawRows = (content ?? []).slice(0, 12)

  // Единственные реальные «события» по креатору — состояние парсинга его аккаунтов
  // (SocialAccount.parsingStatus / lastParsingDate / status). Аудит-лога у API нет.
  const PARSE_LOOK: Record<string, { ic: string; bg: string; fg: string; label: string }> = {
    done: { ic: 'check', bg: 'rgba(91,227,166,0.12)', fg: 'var(--good)', label: 'Парсинг завершён' },
    parsing: { ic: 'refresh', bg: 'var(--fill-2)', fg: 'var(--ink-2)', label: 'Идёт парсинг' },
    pending: { ic: 'clock', bg: 'var(--fill-2)', fg: 'var(--ink-3)', label: 'В очереди на парсинг' },
    error: { ic: 'alert', bg: 'rgba(255,94,94,0.12)', fg: 'var(--bad)', label: 'Ошибка парсинга' },
  }
  const UNKNOWN_LOOK = { ic: 'clock', bg: 'var(--fill-2)', fg: 'var(--ink-3)', label: 'Статус парсинга не пришёл' }
  const parseLog = (c.accounts ?? []).map((a) => {
    const look = PARSE_LOOK[a.parsingStatus] ?? UNKNOWN_LOOK
    const flags = [
      a.status === 'banned' ? 'аккаунт заблокирован' : '',
      a.status === 'error' ? 'аккаунт с ошибкой' : '',
      a.isActive ? '' : 'сбор на паузе',
      // F4.6: почему именно не собралось — текст последней упавшей задачи
      a.lastError?.message ? `ошибка: ${a.lastError.message}` : '',
    ].filter(Boolean)
    return {
      key: a.id,
      look,
      label: look.label,
      title: `${PLAT_MAP[a.platform]?.name ?? a.platform} · @${a.username.replace(/^@/, '')}`,
      when: a.lastParsingDate,
      note: flags.join(' · '),
    }
  })

  return (
    <Shell active="creators">
      {editOpen && <EditCreatorModal c={c} onClose={() => setEditOpen(false)} onSaved={reloadCreator} />}
      {schedFor && <AccountScheduleModal accountId={schedFor.id} title={schedFor.name} onClose={() => setSchedFor(null)} />}
      {depthFor && <AccountDepthModal accountId={depthFor.id} title={depthFor.name} onClose={() => setDepthFor(null)} />}
      {targetFor && (
        <StartParsingModal
          platform={targetFor.platform}
          title={targetFor.title}
          onClose={() => setTargetFor(null)}
          onStart={(targetUrls) => launchAccount(targetFor.id, targetFor.platform, targetUrls)}
        />
      )}

      <Topstrip
        search="Поиск…"
        actions={
          <button className="btn sm ghost" onClick={async () => {
            try {
              await getCreator(c.id)
              reloadCreator()
              toast.success('Данные обновлены')
            } catch (error) {
              toast.error(error instanceof ApiError ? parsingErrorMessage(error) : 'Не удалось обновить данные')
            }
          }}>
            <Ic n="refresh" size={12} />
            Обновить
          </button>
        }
      />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ fontSize: 12, color: 'var(--ink-4)', display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--ink-4)', fontSize: 12 }} onClick={() => navigate('/app/creators')}>
            Креаторы
          </button>
          <Ic n="chevron" size={11} />
          <span style={{ color: 'var(--ink-2)' }}>{c.name}</span>
        </div>
        {/* Фильтр периода убран: на этой странице он ничего не фильтровал — метрики
            аккаунтов приходят агрегатами за всё время, и подпись «30 дней» их врала.
            Вернуть, когда у API появятся метрики с параметром периода. */}
      </div>

      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 32 }}>
        <div style={{ display: 'flex', gap: 26, alignItems: 'flex-start' }}>
          <Av name={c.name} size={96} />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div className="disp" style={{ fontSize: 32, whiteSpace: 'nowrap' }}>{c.name}</div>
              {/* Без реальной даты не приписываем «Обновлено · —» — пилюля сама скажет статус. */}
              <ParseStatus s={c.status} t={c.updated && c.updated !== '—' ? 'Обновлено · ' + c.updated : undefined} />
              <span className="chip" style={{ height: 26, color: globalSched.enabled ? 'var(--ink-2)' : 'var(--ink-4)' }} title="Глобальное расписание сбора — настройки пространства">
                <Ic n="clock" size={11} />
                Автосбор: {schedSummary}
              </span>
            </div>
            {/* Города в модели креатора нет — «Москва» была подставлена вручную. */}
            <div className="num" style={{ color: 'var(--ink-3)', fontSize: 13, marginTop: 8 }}>
              {c.h}
              {c.curator && c.curator !== '—' && <span style={{ color: 'var(--ink-4)' }}> · куратор {c.curator}</span>}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 16 }}>
              {c.plats.map((p) => (
                <span key={p} className="chip solid" style={{ height: 30 }}>
                  <Plat p={p} />
                  {PLAT_MAP[p].name}
                </span>
              ))}
            </div>
            {c.tags.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                {c.tags.map((t) => (
                  <span key={t} className="chip" style={{ height: 24, fontSize: 11 }}>{t}</span>
                ))}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn sm ghost" onClick={() => setEditOpen(true)}>
              <Ic n="edit" size={12} />
              Редактировать
            </button>
            <div style={{ position: 'relative' }}>
              <button type="button" className="btn sm ghost" aria-label="Ещё" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
                <Ic n="dots" size={14} />
              </button>
              {menuOpen && (
                <>
                  <div onClick={() => setMenuOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
                  <div className="fpop right" style={{ minWidth: 200 }}>
                    <button className="fopt" onClick={launchAllAccounts}>
                      <Ic n="refresh" size={14} />
                      Запустить парсинг
                    </button>
                    <button
                      className="fopt"
                      style={{ color: 'var(--bad)' }}
                      onClick={() => {
                        setMenuOpen(false)
                        if (!window.confirm(`Архивировать ${c.name}? Аккаунты перестанут собираться.`)) return
                        // F14: реальный DELETE /creators/{id}; из store креатора убирает deleteCreatorApi.
                        deleteCreatorApi(c.id)
                          .then(() => { toast.success(c.name + ' архивирован'); navigate('/app/creators') })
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
          </div>
        </div>

        {/* KPI grid */}
        {/* Семь жёстких колонок резали длинные числа («1 215 349» → «1 215 3»).
            Колонки подстраиваются по ширине, а размер числа — по месту.
            Одного clamp() по ширине окна мало: у крупного канала числа девяти-
            десятизначные («407 207 738»), и на 32 px они всё равно вылезали из
            колонки, а соседняя ячейка закрашивала хвост — на экране оставалось
            «407 207 7». Размер считаем от ширины самой ячейки (cqi, контейнер
            объявлен у .mcell) и от длины строки: 0.62em на знак — ширина цифры
            в дисплейном шрифте с табличными цифрами. Ellipsis страхует остаток:
            если число всё же не влезло, обрезка хотя бы видна. */}
        <div className="mgrid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(132px, 1fr))', marginTop: 30 }}>
          {(
            [
              ['Подписчики', fmtFull(c.followers), c.growth],
              ['Ролики', String(c.videos), c.today ? '+' + c.today : ''],
              ['Просмотры', fmtFull(c.views), ''],
              ['Лайки', fmtFull(c.likes), ''],
              ['Комментарии', fmtFull(c.comments), ''],
              ['Репосты', fmtFull(c.shares), ''],
              ['Ср. ER', c.er, ''],
            ] as Array<[string, string, string]>
          ).map(([l, v, d]) => {
            // «+0» — не прирост, а отсутствие данных: рисовать зелёную стрелку нельзя.
            const delta = d && d !== '+0' && d !== '0' && d !== '+0%' ? d : ''
            return (
              <div className="mcell" key={l}>
                <div className="l">{l}</div>
                <div
                  className="v disp"
                  style={{
                    fontSize: `clamp(15px, ${(100 / (v.length * 0.62)).toFixed(2)}cqi, 32px)`,
                    letterSpacing: '-0.03em',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                  title={v}
                >
                  {v}
                </div>
                {delta && <div className="d up">↗ {delta}</div>}
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', gap: 20, marginTop: 16, fontSize: 12, color: 'var(--ink-3)' }}>
          {c.today > 0 && <span style={{ color: 'var(--accent)' }}><Ic n="sparkle" size={12} /> +{c.today} новых сегодня</span>}
          {/* Время следующего сбора берём из реального расписания, а не «через 2 ч». */}
          <span>
            <Ic n="clock" size={12} />{' '}
            {globalSched.enabled
              ? fmtNextRun(globalSched.nextRunAt)
                ? `Следующий сбор — ${fmtNextRun(globalSched.nextRunAt)}`
                : `Автосбор: ${schedSummary}`
              : 'Автосбор выключен'}
          </span>
        </div>
      </div>

      {Object.keys(jobs).length > 0 && (
        <div className="glass" style={{ padding: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Задачи парсинга</div>
          {jobPollError && <div role="alert" style={{ color: 'var(--bad)', fontSize: 12, marginBottom: 10 }}>{jobPollError}. Повторная проверка будет выполнена автоматически.</div>}
          <div style={{ display: 'grid', gap: 10 }}>
            {Object.values(jobs).map((job) => {
              const account = c.accounts?.find((item) => item.id === job.accountId)
              return (
                <ParsingJobStatus
                  key={job.id}
                  job={job}
                  onRetry={account ? async (targetUrls) => { await launchAccount(account.id, account.platform, targetUrls) } : undefined}
                />
              )
            })}
          </div>
        </div>
      )}

      {/* ── Access + Telegram ────────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>Доступ и канал</div>
          <MvpTgChannel c={c} compact />
        </div>
      </div>

      {/* ── Динамика ────────────────────────────────────────────────────────── */}
      {/* График убран: пять «серий» были одним литеральным массивом, умноженным на
          разные константы, с осью «март · апрель · май». Снимков метрик аккаунта
          по дням бэкенд не хранит, поэтому рисовать здесь нечего. */}
      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '24px 28px 0' }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Динамика</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Просмотры по дням · снимки метрик</div>
        </div>
        {(history ?? []).length >= 2 && (history ?? []).some((p) => p.views > 0 || p.followers > 0) ? (
          <div style={{ padding: '12px 20px 20px' }}>
            <AreaChart
              data={(history ?? []).map((p) => p.views)}
              labels={(history ?? []).map((p) => fmtDay(p.date))}
              xLabel={(i) => (history ?? [])[i]?.date ?? ''}
              h={200}
              yFmt={fmt}
              series={[
                { name: 'Просмотры', color: 'var(--accent-2)', data: (history ?? []).map((p) => p.views), fmt },
                { name: 'Лайки', color: '#f2c94c', data: (history ?? []).map((p) => p.likes), fmt },
                { name: 'Комментарии', color: '#7aa2ff', data: (history ?? []).map((p) => p.comments), fmt },
                { name: 'Подписчики', color: 'var(--accent)', data: (history ?? []).map((p) => p.followers), fmt },
              ]}
            />
          </div>
        ) : (
          <EmptyState
            icon="chart"
            title="Снимков пока мало"
            desc="График появится, когда наберётся хотя бы два дня наблюдений: метрики сохраняются раз в сутки после сбора."
          />
        )}
      </div>

      {/* ── По площадкам ────────────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 0 }}>
          {/* Donut */}
          <div style={{ padding: '24px 28px 24px', borderRight: '1px solid var(--line)', flexShrink: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Доля площадок</div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 16 }}>Доля просмотров · за всё время</div>
            <DonutGauge
              size={196}
              center={fmtM(platTotal)}
              sub="просмотров"
              data={donutData}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
              {platRows.map((r) => (
                <div key={r.accountId} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: PLAT_SHARE_DOT[r.p as Platform], flex: '0 0 auto' }} />
                  <span style={{ fontSize: 12, color: 'var(--ink-2)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {PLAT_MAP[r.p].name}
                    {r.nick && <span style={{ color: 'var(--ink-4)' }}> · @{r.nick}</span>}
                  </span>
                  <span className="num" style={{ fontSize: 12, color: 'var(--ink-4)' }}>{Math.round((r.viewsN / platDiv) * 100)}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* Table */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ padding: '12px 0 6px' }}>
              <div className="pbrow phead">
                <span>Площадка</span>
                <span className="r">Ролики</span>
                <span className="r">Просмотры</span>
                <span className="r">Доля</span>
                <span className="r">Лайки</span>
                <span className="r">Комм.</span>
                <span className="r">Репосты</span>
                <span className="r">ER</span>
                <span className="r">Синк</span>
                <span className="r"></span>
              </div>
              {platRows.map((r) => {
                const pct = Math.round((r.viewsN / platDiv) * 100)
                // Ключ меню — по аккаунту, а не по коду площадки: у креатора бывает
                // два аккаунта одной площадки (личная страница и сообщество
                // ВКонтакте), и по общему ключу меню открывалось у первой строки,
                // а действие уходило в её аккаунт — архивировалась не та площадка.
                const menuKey = r.accountId
                return (
                  <div key={r.accountId} className="pbrow">
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <Plat p={r.p} />
                      <span style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap' }}>{PLAT_MAP[r.p].name}</span>
                      {r.nick && (
                        <span className="num" style={{ fontSize: 11, color: 'var(--ink-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={'@' + r.nick}>
                          @{r.nick}
                        </span>
                      )}
                      <span className="num" style={{ fontSize: 11, color: 'var(--ink-4)', flex: '0 0 auto' }}>{r.fol}</span>
                    </span>
                    <span className="r num">{r.vid}</span>
                    <span className="r num" style={{ fontWeight: 600 }}>{r.views}</span>
                    <span className="r">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 28, height: 4, borderRadius: 999, background: 'var(--fill-2)', overflow: 'hidden' }}>
                          <span style={{ display: 'block', height: '100%', width: pct + '%', background: PLAT_SHARE_DOT[r.p as Platform], borderRadius: 999 }} />
                        </span>
                        <span className="num" style={{ fontSize: 11, color: 'var(--ink-3)', width: 28, textAlign: 'right' }}>{pct}%</span>
                      </span>
                    </span>
                    <span className="r num">{r.likes}</span>
                    <span className="r num">{r.com}</span>
                    <span className="r num">{r.rep}</span>
                    <span className="r num" style={{ fontWeight: 600 }}>{r.er}</span>
                    <span className="r">
                      <ParseStatus s={r.st} t={r.upd} />
                      {/* F4.6: текст ошибки последней задачи парсинга — иначе «Внимание» без причины */}
                      {r.err && (
                        // Длинная причина раньше выводилась целиком и растягивала
                        // строку таблицы на пол-экрана. Показываем две строки,
                        // остальное — в подсказке.
                        <span
                          style={{
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            fontSize: 10.5,
                            color: 'var(--bad)',
                            marginTop: 3,
                            maxWidth: 170,
                            lineHeight: 1.35,
                            textAlign: 'right',
                          }}
                          title={r.err}
                        >
                          {r.err}
                        </span>
                      )}
                    </span>
                    <span className="r">
                      <div style={{ position: 'relative', display: 'inline-block' }}>
                        <button
                          type="button"
                          className="iconbtn"
                          style={{ width: 26, height: 26 }}
                          aria-label="Действия с площадкой"
                          onClick={(e) => { e.stopPropagation(); setAccountMenu(accountMenu === menuKey ? null : menuKey) }}
                        >
                          <Ic n="dots" size={12} />
                        </button>
                        {accountMenu === menuKey && (
                          <>
                            <div onClick={() => setAccountMenu(null)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
                            <div className="fpop right" style={{ zIndex: 50, minWidth: 196 }}>
                              <button className="fopt" onClick={() => {
                                setAccountMenu(null)
                                setTargetFor({ id: r.accountId, platform: r.p, title: `${PLAT_MAP[r.p].name} · @${r.nick.replace(/^@/, '')}` })
                              }}>
                                <Ic n="refresh" size={14} />
                                Запустить парсинг
                              </button>
                              <button
                                className="fopt"
                                onClick={() => {
                                  setAccountMenu(null)
                                  // С ником: у креатора бывает две площадки одной
                                  // сети, и один «YouTube» в заголовке не говорит,
                                  // какую из них правит оператор.
                                  setSchedFor({ id: r.accountId, name: `${PLAT_MAP[r.p].name} · @${r.nick.replace(/^@/, '')}` })
                                }}
                              >
                                <Ic n="calendar" size={14} />
                                Расписание сбора
                              </button>
                              <button
                                className="fopt"
                                onClick={() => {
                                  setAccountMenu(null)
                                  setDepthFor({ id: r.accountId, name: `${PLAT_MAP[r.p].name} · @${r.nick.replace(/^@/, '')}` })
                                }}
                              >
                                <Ic n="clock" size={14} />
                                Глубина сбора
                              </button>
                              {/* Мягкое удаление: DELETE /bloggers/{id} снимает is_active,
                                  собранные ролики остаются, сбор прекращается. */}
                              <button
                                className="fopt"
                                style={{ color: 'var(--bad)' }}
                                onClick={async () => {
                                  setAccountMenu(null)
                                  if (!window.confirm(`Архивировать ${PLAT_MAP[r.p].name}? Сбор по площадке прекратится, собранные ролики останутся.`)) return
                                  let archived = false
                                  try {
                                    await archiveAccount(r.accountId)
                                    archived = true
                                    await Promise.all([getCreator(c.id), getCreatorAccounts(c.id, false)])
                                    reloadCreator()
                                    reloadArchived()
                                    toast.success(`${PLAT_MAP[r.p].name} в архиве`)
                                  } catch (error) {
                                    toast.error(archived
                                      ? `${PLAT_MAP[r.p].name} архивирован, но актуальные данные не загрузились. Обновите страницу.`
                                      : error instanceof ApiError ? parsingErrorMessage(error) : 'Не удалось архивировать площадку')
                                  }
                                }}
                              >
                                <Ic n="cross" size={14} />
                                Архивировать площадку
                              </button>

                            </div>
                          </>
                        )}
                      </div>
                    </span>
                  </div>
                )
              })}
            </div>
            {platRows.length === 0 && (
              <div className="muted" style={{ fontSize: 12.5, margin: '4px 16px 20px', padding: '14px 16px', border: '1px dashed var(--line-3)', borderRadius: 12 }}>
                У креатора ещё нет привязанных аккаунтов — добавьте площадку, чтобы здесь появились её метрики.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Архив площадок ──────────────────────────────────────────────────── */}
      {(archivedAccounts ?? []).length > 0 && (
        <div className="glass" style={{ padding: '20px 24px' }}>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Архив площадок</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4, marginBottom: 12 }}>
            Сбор по ним не идёт. Собранные ролики и метрики сохранены — площадку можно вернуть в работу.
          </div>
          {(archivedAccounts ?? []).map((a, i) => (
            <div
              key={a.id}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}
            >
              <Plat p={a.platform} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{PLAT_MAP[a.platform]?.name ?? a.platform}</div>
                <div className="num" style={{ fontSize: 11, color: 'var(--ink-4)' }}>@{a.username.replace(/^@/, '')}</div>
              </div>
              <span className="muted" style={{ fontSize: 11 }}>
                {a.lastParsingDate ? `последний сбор ${a.lastParsingDate}` : 'сбора не было'}
              </span>
              <button
                type="button"
                className="btn sm ghost"
                style={{ height: 28, fontSize: 11 }}
                onClick={async () => {
                  let restored = false
                  try {
                    await restoreAccount(a.id)
                    restored = true
                    await Promise.all([getCreator(c.id), getCreatorAccounts(c.id, false)])
                    reloadCreator()
                    reloadArchived()
                    toast.success(`${PLAT_MAP[a.platform]?.name ?? a.platform} вернулась в работу`)
                  } catch (error) {
                    toast.error(restored
                      ? `${PLAT_MAP[a.platform]?.name ?? a.platform} возвращена, но актуальные данные не загрузились. Обновите страницу.`
                      : error instanceof ApiError ? parsingErrorMessage(error) : 'Не удалось вернуть площадку')
                  }
                }}
              >
                Вернуть в работу
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ── WB артикулы ─────────────────────────────────────────────────────── */}
      <PlanSection c={c} />

      {FEATURES.wb && <WbSection c={c} />}

      <CreatorVideos videos={rawRows} total={c.videos} onAll={() => navigate('/app/videos')} />

      {/* ── История обновлений ──────────────────────────────────────────────── */}
      {/* Семь «событий» здесь были захардкожены и совпадали у каждого креатора.
          Аудит-лога у бэкенда нет, поэтому показываем то, что реально приходит в
          SocialAccount: статус и дату последнего парсинга каждой площадки. */}
      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '24px 24px 0' }}>
          <div style={{ fontSize: 14, fontWeight: 500 }}>История обновлений</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Последний парсинг по каждой площадке — других событий бэкенд пока не отдаёт
          </div>
        </div>
        {parseLog.length === 0 ? (
          <EmptyState
            icon="clock"
            title="Событий пока нет"
            desc="Журнала действий по креатору бэкенд не ведёт. Как только у аккаунтов появится статус и дата парсинга, они окажутся здесь."
          />
        ) : (
          <div style={{ padding: '4px 24px 20px' }}>
            {parseLog.map((e, i) => (
              <div key={e.key} style={{ display: 'flex', gap: 12, padding: '12px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, display: 'grid', placeItems: 'center', flex: '0 0 auto', background: e.look.bg, color: e.look.fg }}>
                  <Ic n={e.look.ic} size={14} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{e.label}</div>
                  <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                    {e.title}
                    {' · '}
                    {e.when ? e.when : 'дата парсинга не пришла'}
                    {e.note && ` · ${e.note}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Shell>
  )
}
