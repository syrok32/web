// Videos.tsx — лента контента: фильтры сверху + общая таблица кабинета.
// F6.4: экран переведён на DataTable (тот же компонент, что на «Креаторах»),
// поэтому здесь появились сортировка кликом по заголовку, выбор колонок,
// пагинация и состояние в URL. Свой самописный сорт удалён (ADR-005).

import { useMemo, useState } from 'react'
// fmtFull — таблица роликов сравнивает конкретные ролики, округление здесь
// прятало разницу («2,3M» и у ролика с 2 250 000, и у ролика с 2 349 999).
import { fmtFull } from '@/lib/format'
import { useApi } from '@/lib/useApi'
import { getCreators, getVideos } from '@/api/client'
import { getProducts } from '@/api/products'
import { Shell, Topstrip } from '@/components/Shell'
import { Ic, Plat } from '@/components/ui'
import { FB_PARSE, FB_PERIOD, FB_PLATFORM, FilterBar, fbCreatorOpts, fbCuratorOpts, fbTagOpts, filterVideos } from '@/components/Filters'
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/States'
import { AiAnalysisModal } from '@/components/AiAnalysis'
import { useToast } from '@/lib/toast'
import { exportCsv } from '@/lib/exportCsv'
import { FEATURES } from '@/lib/flags'
import { DataTable, type DataColumn } from '@/components/data-table/DataTable'
import type { Video } from '@/data/types'
import { safeExternalHttpUrl } from '@/lib/safe-url'

/** Строка ленты: ролик + стабильный ключ (у контента с бэкенда своего id нет). */
type VideoRow = Video & { rid: string }

/**
 * Дата ролика → «28.08.26».
 *
 * С бэкенда приходит ISO (`content_date`), но функция изначально писалась под
 * мок с относительными строками («2 дня назад») и просто брала из строки
 * первое число. На ISO это ловило «2026» и отматывало 2026 дней назад — то
 * есть КАЖДАЯ дата в ленте была неверной. Сначала пробуем разобрать дату,
 * относительный формат остаётся запасным для демо-данных лендинга.
 */
const fmtVideoDate = (raw: string) => {
  if (!raw) return '—'
  const dmy = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(2)}`

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1].slice(2)}`

  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime())) return dmy(parsed)

  // Относительная строка вида «2 дня назад» — только демо-данные.
  const m = raw.match(/(\d+)/)
  if (!m) return raw.replace(' назад', '')
  const date = new Date()
  date.setDate(date.getDate() - parseInt(m[1]))
  return dmy(date)
}

/** Дата ролика в миллисекундах — для сортировки колонки «Дата». */
const dateValue = (raw: string) => {
  const t = new Date(raw).getTime()
  return Number.isNaN(t) ? 0 : t
}

/**
 * Фильтр «Период» по дате ролика (ISO `content_date`). Раньше он менял только
 * заголовок и ничего не фильтровал. Неразобранную дату не прячем.
 */
const inPeriod = (iso: string, p: string) => {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return true
  const now = new Date()
  const todayStart = new Date(now)
  todayStart.setHours(0, 0, 0, 0)
  if (p === 'today') return t >= todayStart.getTime()
  if (p === 'yesterday') {
    const y = new Date(todayStart)
    y.setDate(y.getDate() - 1)
    return t >= y.getTime() && t < todayStart.getTime()
  }
  if (p === 'prev-month') {
    const a = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime()
    const b = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    return t >= a && t < b
  }
  if (p === 'all') return true
  const days = parseInt(p, 10)
  if (!days) return true
  const from = new Date(todayStart)
  from.setDate(from.getDate() - (days - 1))
  return t >= from.getTime()
}

const PERIOD_LABEL: Record<string, string> = {
  all: 'всё время',
  today: 'сегодня',
  yesterday: 'вчера',
  '7': '7 дней',
  '30': '30 дней',
  '90': '90 дней',
  'prev-month': 'прошлый месяц',
  custom: 'период',
}

const erValue = (er: string) => parseFloat(er.replace(',', '.')) || 0

export function AppVideos() {
  const { data: videos, loading, error, reload } = useApi(getVideos, [])
  const { data: creators } = useApi(getCreators, [])
  // Справочник продуктов: артикул в ролике сам по себе ничего не говорит —
  // название продукта берём из него. null = витрины ещё нет, колонка молчит.
  const { data: products } = useApi(getProducts, [])
  const productByArticle = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of products ?? []) for (const a of p.articles) m.set(a.art.toLowerCase(), p.name)
    return m
  }, [products])
  const toast = useToast()
  const [q, setQ] = useState('')
  const [platform, setPlatform] = useState('all')
  const [creator, setCreator] = useState('all')
  const [curator, setCurator] = useState('all')
  const [parse, setParse] = useState('all')
  const [tag, setTag] = useState('all')
  const [period, setPeriod] = useState('30')
  const [aiVideo, setAiVideo] = useState<Video | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const toggleExpand = (key: string) =>
    setExpanded((s) => {
      const n = new Set(s)

      if (n.has(key)) n.delete(key)

      else n.add(key)
      return n
    })

  const rows: VideoRow[] = useMemo(
    () =>
      filterVideos(videos ?? [], { q, platform, creator, curator, parse, tag })
        .filter((v) => inPeriod(v.d, period))
        .map((v, i) => ({ ...v, rid: `${v.link || v.ti}::${v.d}::${i}` })),
    [videos, q, platform, creator, curator, parse, tag, period],
  )

  /** Куратор ролика ищется по имени креатора: в ленте с бэкенда его нет. */
  const curatorOf = (v: Video) => (creators ?? []).find((c) => c.name === v.a)?.curator ?? '—'

  const reset = () => {
    setQ('')
    setPlatform('all')
    setCreator('all')
    setCurator('all')
    setParse('all')
    setTag('all')
    // Именно 'all', а не дефолтные 30 дней: «Сбросить» должно снимать фильтры,
    // а не возвращать к другому фильтру. Раньше кнопка оставалась подсвеченной
    // и после нажатия — период всё ещё был выставлен.
    setPeriod('all')
  }

  const num = (id: 'views' | 'likes' | 'comments' | 'shares', label: string): DataColumn<VideoRow> => ({
    id,
    header: label,
    accessorFn: (v: VideoRow) => v[id] ?? Number.NEGATIVE_INFINITY,
    cell: ({ row }) => <span style={{ fontWeight: id === 'views' ? 600 : 400 }}>{fmtFull(row.original[id])}</span>,
    sortDescFirst: true,
    meta: { label, numeric: true },
  })

  const columns: DataColumn<VideoRow>[] = [
    {
      id: 'date',
      header: 'Дата',
      accessorFn: (v: VideoRow) => dateValue(v.d),
      cell: ({ row }) => (
        <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>
          {fmtVideoDate(row.original.d)}
        </span>
      ),
      sortDescFirst: true,
      meta: { label: 'Дата', hideable: false },
    },
    {
      id: 'title',
      header: 'Ролик',
      accessorFn: (v: VideoRow) => v.ti,
      cell: ({ row }) => {
        const v = row.original
        const isExpanded = expanded.has(v.rid)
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
            {/* У ролика нет своего заголовка — там уже стоит описание. Показывать
                его второй строкой значит печатать один и тот же текст дважды. */}
            {v.description && v.description.trim() !== v.ti.trim() && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleExpand(v.rid)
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
                  whiteSpace: isExpanded ? 'normal' : 'nowrap',
                  overflow: 'hidden',
                  textOverflow: isExpanded ? 'unset' : 'ellipsis',
                }}
                title={isExpanded ? 'Свернуть описание' : 'Показать описание целиком'}
              >
                {isExpanded ? v.description : v.description.length > 44 ? v.description.slice(0, 44) + '…' : v.description}
              </button>
            )}
          </div>
        )
      },
      meta: { label: 'Ролик', hideable: false, className: 'min-w-64' },
    },
    {
      id: 'creator',
      header: 'Креатор',
      accessorFn: (v: VideoRow) => v.a,
      cell: ({ row }) => <span style={{ fontSize: 12 }}>{row.original.a}</span>,
      meta: { label: 'Креатор' },
    },
    {
      id: 'username',
      header: 'Аккаунт',
      accessorFn: (v: VideoRow) => v.u ?? '',
      cell: ({ row }) => {
        const v = row.original
        // хэндл аккаунта, снявшего ролик; хэндл креатора — лишь запасной
        const cr = (creators ?? []).find((c) => c.name === v.a)
        const handle = v.u ? (v.u.startsWith('@') ? v.u : '@' + v.u) : cr ? cr.h : '—'
        return (
          <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
            {handle}
          </span>
        )
      },
      meta: { label: 'Аккаунт' },
    },
    {
      id: 'platform',
      header: 'Площадка',
      accessorFn: (v: VideoRow) => v.pl ?? '',
      cell: ({ row }) =>
        row.original.pl ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Plat p={row.original.pl} />
            <span className="num" style={{ fontSize: 11, color: 'var(--ink-3)' }}>
              {row.original.pl}
            </span>
          </div>
        ) : (
          <span className="muted" style={{ fontSize: 12 }} title="Площадку определить не удалось">
            —
          </span>
        ),
      meta: { label: 'Площадка' },
    },
    {
      id: 'article',
      header: 'Артикул',
      enableSorting: false,
      cell: ({ row }) => {
        const arts = row.original.art
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean)
        if (arts.length === 0) return <span className="muted">—</span>
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {arts.map((a) => (
              <span key={a} className="num" style={{ fontSize: 11, color: 'var(--ink-4)', whiteSpace: 'nowrap' }}>
                {a}
              </span>
            ))}
          </div>
        )
      },
      meta: { label: 'Артикул' },
    },
    {
      id: 'product',
      header: 'Продукт',
      enableSorting: false,
      // Один ролик может упоминать несколько продуктов — показываем все,
      // а артикул вне справочника честно молчит, а не выдаёт себя за продукт.
      cell: ({ row }) => {
        const names = Array.from(
          new Set(
            row.original.art
              .split(',')
              .map((a) => productByArticle.get(a.trim().toLowerCase()))
              .filter((n): n is string => Boolean(n)),
          ),
        )
        if (names.length === 0) return <span className="muted">—</span>
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {names.map((n) => (
              <span key={n} style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                {n}
              </span>
            ))}
          </div>
        )
      },
      meta: { label: 'Продукт' },
    },
    {
      id: 'curator',
      header: 'Куратор',
      accessorFn: (v: VideoRow) => curatorOf(v),
      cell: ({ row }) => (
        <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
          {curatorOf(row.original)}
        </span>
      ),
      meta: { label: 'Куратор' },
    },
    num('views', 'Просмотры'),
    num('likes', 'Лайки'),
    num('comments', 'Комм.'),
    num('shares', 'Репосты'),
    {
      id: 'er',
      header: 'ER',
      accessorFn: (v: VideoRow) => erValue(v.er),
      cell: ({ row }) => (
        <span className="chip accent" style={{ height: 20, fontSize: 11 }}>
          {row.original.er}
        </span>
      ),
      sortDescFirst: true,
      meta: { label: 'ER', numeric: true },
    },
    ...(FEATURES.ai
      ? [
          {
            id: 'ai',
            header: 'AI',
            enableSorting: false,
            cell: ({ row }: { row: { original: VideoRow } }) => (
              <button
                type="button"
                className="iconbtn"
                style={{ width: 30, height: 30, cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation()
                  setAiVideo(row.original)
                }}
                aria-label="AI-разбор ролика"
                title="AI-разбор ролика"
              >
                <Ic n="sparkle" size={13} />
              </button>
            ),
            meta: { label: 'AI', numeric: true },
          } as DataColumn<VideoRow>,
        ]
      : []),
    {
      id: 'open',
      header: '',
      enableSorting: false,
      cell: ({ row }) => {
        const safeLink = safeExternalHttpUrl(row.original.link)
        return safeLink ? (
          <a
            href={safeLink}
            target="_blank"
            rel="noopener noreferrer"
            className="btn sm ghost"
            style={{ height: 28, fontSize: 11, gap: 4, textDecoration: 'none' }}
            title="Открыть ролик на площадке"
            onClick={(e) => e.stopPropagation()}
          >
            Перейти
            <Ic n="arrow" size={10} />
          </a>
        ) : (
          // Мёртвая кнопка хуже отсутствия кнопки: без ссылки честно гасим её.
          <span
            className="btn sm ghost"
            style={{ height: 28, fontSize: 11, gap: 4, opacity: 0.4, cursor: 'not-allowed' }}
            title="Ссылка не пришла с бэкенда"
            aria-disabled="true"
          >
            Перейти
            <Ic n="arrow" size={10} />
          </span>
        )
      },
      meta: { label: 'Ссылка', numeric: true, hideable: false },
    },
  ]

  return (
    <Shell active="videos">
      {FEATURES.ai && aiVideo && <AiAnalysisModal v={aiVideo} onClose={() => setAiVideo(null)} />}
      <Topstrip
        search="Поиск роликов, креаторов, площадок…"
        actions={
          <button
            className="btn sm ghost"
            onClick={() => {
              exportCsv(
                'videos',
                [
                  { key: 'ti', label: 'Ролик' },
                  { key: 'a', label: 'Креатор' },
                  { key: 'pl', label: 'Площадка' },
                  { key: 'views', label: 'Просмотры' },
                  { key: 'likes', label: 'Лайки' },
                  { key: 'comments', label: 'Комм.' },
                  { key: 'shares', label: 'Репосты' },
                  { key: 'er', label: 'ER' },
                ],
                rows,
              )
              toast.success('Выгрузка готова — videos.csv')
            }}
          >
            <Ic n="download" size={12} />
            Выгрузка
          </button>
        }
      />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <div className="upper" style={{ marginBottom: 12 }}>
            Ролики · {rows.length}
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Лента контента<span className="muted"> · {PERIOD_LABEL[period] ?? period}</span>
          </h1>
        </div>
      </div>

      <FilterBar
        q={q}
        onQ={setQ}
        placeholder="Поиск по названию, креатору, площадке…"
        controls={[
          { label: 'Период', value: period, options: FB_PERIOD, onChange: setPeriod },
          { label: 'Площадка', value: platform, options: FB_PLATFORM, onChange: setPlatform },
          { label: 'Креатор', value: creator, options: fbCreatorOpts(), onChange: setCreator },
          { label: 'Куратор', value: curator, options: fbCuratorOpts(), onChange: setCurator },
          { label: 'Статус', value: parse, options: FB_PARSE, onChange: setParse },
          { label: 'Теги', value: tag, options: fbTagOpts(), onChange: setTag },
        ]}
        count={rows.length}
        total={videos?.length}
        onReset={reset}
      />

      {loading ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <RowsSkeleton rows={8} />
        </div>
      ) : error ? (
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <ErrorState desc="Не получилось загрузить ленту роликов." onRetry={reload} />
        </div>
      ) : (
        <DataTable
          tableId="videos"
          columns={columns}
          data={rows}
          getRowId={(v) => v.rid}
          defaultSort={{ id: 'date', desc: true }}
          empty={
            <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
              <EmptyState
                icon="video"
                title="Роликов пока нет"
                desc="Как только парсинг закончит первый аккаунт, ролики появятся здесь."
              />
            </div>
          }
          noResults={
            <div className="muted" style={{ padding: '40px 24px', textAlign: 'center', fontSize: 13 }}>
              Ничего не нашлось под фильтры — сбросьте часть условий
            </div>
          }
        />
      )}
    </Shell>
  )
}
