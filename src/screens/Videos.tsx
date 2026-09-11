// Videos.tsx — content feed (searchable table), loaded via the api layer.
// From dark-app2.jsx (AppVideos).

import { Fragment, useState } from 'react'
import { fmt } from '@/lib/format'
import { useApi } from '@/lib/useApi'
import { getCreators, getVideos } from '@/api/client'
import { Shell, Topstrip } from '@/components/Shell'
import { Ic, Plat, PLAT_MAP } from '@/components/ui'
import { FB_PARSE, FB_PERIOD, FB_PLATFORM, FilterBar, fbCreatorOpts, fbCuratorOpts, fbTagOpts, filterVideos } from '@/components/Filters'
import { ErrorState, RowsSkeleton } from '@/components/States'
import { AiAnalysisModal } from '@/components/AiAnalysis'
import { useToast } from '@/lib/toast'
import { exportCsv } from '@/lib/exportCsv'
import { FEATURES } from '@/lib/flags'
import type { Video } from '@/data/types'

export function AppVideos() {
  const { data: videos, loading, error, reload } = useApi(getVideos, [])
  const { data: creators } = useApi(getCreators, [])
  const toast = useToast()
  const [q, setQ] = useState('')
  const [platform, setPlatform] = useState('all')
  const [creator, setCreator] = useState('all')
  const [curator, setCurator] = useState('all')
  const [parse, setParse] = useState('all')
  const [tag, setTag] = useState('all')
  const [period, setPeriod] = useState('30')
  const [sort, setSort] = useState('date')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [aiVideo, setAiVideo] = useState<Video | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const toggleExpand = (key: string) => setExpanded((s) => { const n = new Set(s); n.has(key) ? n.delete(key) : n.add(key); return n })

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
    const days = parseInt(p, 10)
    if (!days) return true
    const from = new Date(todayStart)
    from.setDate(from.getDate() - (days - 1))
    return t >= from.getTime()
  }

  const rows = filterVideos(videos ?? [], { q, platform, creator, curator, parse, tag }, sort === 'date' ? undefined : sort).filter((v) =>
    inPeriod(v.d, period),
  )

  const reset = () => {
    setQ('')
    setPlatform('all')
    setCreator('all')
    setCurator('all')
    setParse('all')
    setTag('all')
    setPeriod('30')
    setSort('date')
    setSortDir('desc')
  }

  const toggleSort = (field: string) => {
    if (sort === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    } else {
      setSort(field)
      setSortDir('desc')
    }
  }

  const sortedRows = sort === 'date' ? rows : [...rows].sort((a, b) => {
    const cmp = (() => {
      if (sort === 'views') return b.views - a.views
      if (sort === 'likes') return b.likes - a.likes
      if (sort === 'comments') return b.comments - a.comments
      if (sort === 'shares') return b.shares - a.shares
      if (sort === 'er') return parseFloat(b.er.replace(',', '.')) - parseFloat(a.er.replace(',', '.'))
      return 0
    })()
    return sortDir === 'asc' ? -cmp : cmp
  })

  const sortArrow = (field: string) => sort === field ? (sortDir === 'desc' ? ' ↓' : ' ↑') : ''

  const PERIOD_LABEL: Record<string, string> = { today: 'сегодня', yesterday: 'вчера', '7': '7 дней', '30': '30 дней', '90': '90 дней', 'prev-month': 'прошлый месяц', custom: 'период' }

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
                sortedRows,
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
            Ролики · {sortedRows.length}
          </div>
          <h1 className="disp" style={{ fontSize: 30 }}>
            Лента контента<span className="muted"> · {PERIOD_LABEL[period] ?? period}</span>
          </h1>
        </div>
        {/* Переключатель «Сетка / Список» убран: сетка не была реализована (F9) */}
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
        count={sortedRows.length}
        total={videos?.length}
        onReset={reset}
      />

      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, padding: '22px 28px 18px' }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 500 }}>Все ролики</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              Полная база роликов. Верхние фильтры и поиск применяются к этой таблице тоже.
            </div>
          </div>
        </div>

        {loading ? (
          <RowsSkeleton rows={8} />
        ) : error ? (
          <ErrorState desc="Не получилось загрузить ленту роликов." onRetry={reload} />
        ) : (
          <div className="dtwrap">
            <table className="dtable" style={{ minWidth: 1240 }}>
              <thead>
                <tr>
                  <th style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleSort('date')}>Дата{sortArrow('date')}</th>
                  <th style={{ minWidth: 180 }}>Ролик</th>
                  <th>Креатор</th>
                  <th>Username</th>
                  <th>Платформа</th>
                  <th>Артикул</th>
                  <th>Куратор</th>
                  <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleSort('views')}>Просмотры{sortArrow('views')}</th>
                  <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleSort('likes')}>Лайки{sortArrow('likes')}</th>
                  <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleSort('comments')}>Комм.{sortArrow('comments')}</th>
                  <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleSort('shares')}>Репосты{sortArrow('shares')}</th>
                  <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleSort('er')}>ER{sortArrow('er')}</th>
                  {FEATURES.ai && <th className="r">AI</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sortedRows.length === 0 ? (
                  <tr>
                    <td colSpan={FEATURES.ai ? 14 : 13}>
                      <div className="muted" style={{ padding: '40px 24px', textAlign: 'center', fontSize: 13 }}>
                        Ничего не нашлось под фильтры — сбросьте часть условий
                      </div>
                    </td>
                  </tr>
                ) : (
                  sortedRows.map((v, i) => {
                    const cr = (creators ?? []).find((c) => c.name === v.a)
                    const rowKey = v.ti + i
                    const isExpanded = expanded.has(rowKey)
                    return (
                      <Fragment key={rowKey}>
                        <tr>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                              {fmtVideoDate(v.d)}
                            </span>
                          </td>
                          <td>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.ti}</div>
                              {v.description && (
                                <button
                                  type="button"
                                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--ink-4)', fontSize: 11, marginTop: 3, textAlign: 'left', display: 'block', width: '100%', overflow: 'hidden', textOverflow: isExpanded ? 'unset' : 'ellipsis', whiteSpace: isExpanded ? 'normal' : 'nowrap', lineHeight: 1.5 }}
                                  onClick={() => toggleExpand(rowKey)}
                                >
                                  {isExpanded ? v.description : (v.description.length > 44 ? v.description.slice(0, 44) + '…' : v.description)}
                                </button>
                              )}
                            </div>
                          </td>
                          <td>
                            <span style={{ fontSize: 12 }}>{v.a}</span>
                          </td>
                          <td>
                            <span className="num" style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                              {/* хэндл аккаунта, снявшего ролик; хэндл креатора — лишь запасной */}
                              {v.u ? (v.u.startsWith('@') ? v.u : '@' + v.u) : cr ? cr.h : '—'}
                            </span>
                          </td>
                          <td>
                            {v.pl ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Plat p={v.pl} />
                                <span className="num" style={{ fontSize: 11, color: 'var(--ink-3)' }}>{v.pl}</span>
                              </div>
                            ) : (
                              <span className="muted" style={{ fontSize: 12 }} title="Площадку определить не удалось">
                                —
                              </span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                              {v.art.split(',').map((a) => a.trim()).filter(Boolean).map((a) => (
                                <span key={a} className="num" style={{ fontSize: 11, color: 'var(--ink-4)', whiteSpace: 'nowrap' }}>{a}</span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                              {cr ? cr.curator : '—'}
                            </span>
                          </td>
                          <td className="r num" style={{ fontWeight: 600 }}>
                            {fmt(v.views)}
                          </td>
                          <td className="r num">{fmt(v.likes)}</td>
                          <td className="r num">{fmt(v.comments)}</td>
                          <td className="r num">{fmt(v.shares)}</td>
                          <td className="r">
                            <span className="chip accent" style={{ height: 20, fontSize: 11 }}>
                              {v.er}
                            </span>
                          </td>
                          {FEATURES.ai && (
                            <td className="r">
                              <button
                                type="button"
                                className="iconbtn"
                                style={{ width: 30, height: 30, cursor: 'pointer' }}
                                onClick={() => setAiVideo(v)}
                                aria-label="AI-разбор ролика"
                                title="AI-разбор ролика"
                              >
                                <Ic n="sparkle" size={13} />
                              </button>
                            </td>
                          )}
                          <td className="r">
                            {v.link ? (
                              <a
                                href={v.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn sm ghost"
                                style={{ height: 28, fontSize: 11, gap: 4, textDecoration: 'none' }}
                                title="Открыть ролик на площадке"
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
                            )}
                          </td>
                        </tr>
                      </Fragment>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Shell>
  )
}
