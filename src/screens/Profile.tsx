// Profile.tsx — creator profile page. From dark-app2.jsx (AppProfile).

import { Fragment, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fmt, fmtFull, fmtR } from '@/lib/format'
import { VIDEOS } from '@/data'
import { store } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { useToast } from '@/lib/toast'
import { copy } from '@/lib/clipboard'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, AreaChart, DonutGauge, Ic, ParseStatus, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT } from '@/components/ui'
import { BackfillRow, MvpTgChannel, TgIcon } from '@/components/Mvp'
import { FEATURES } from '@/lib/flags'
import { EditCreatorModal } from '@/components/EditCreatorModal'
import { FB_PERIOD, FilterDrop } from '@/components/Filters'
import type { Creator, Platform, WbMode } from '@/data/types'

// ── WB substitute articles + keywords + mode ─────────────────────────────────
function WbSection({ c }: { c: Creator }) {
  const toast = useToast()
  const items = useStore(() => store.getArticles(c.h))
  const [art, setArt] = useState('')
  const [product, setProduct] = useState('')
  const [keywords, setKeywords] = useState((c.wbKeywords ?? []).join('\n'))
  const [mode, setMode] = useState<WbMode>(c.wbMode ?? 'relevant')
  const canAdd = art.trim().length >= 3 && product.trim().length >= 2
  const inp = { boxSizing: 'border-box' as const, padding: '10px 13px', borderRadius: 10, border: '1px solid var(--line-3)', background: 'var(--fill-1)', fontSize: 13, color: 'var(--ink)', outline: 'none' }

  const addArticle = () => {
    if (!canAdd) return
    store.addArticle(c.h, art, product)
    setArt('')
    setProduct('')
    toast.success('Артикул привязан')
  }

  const saveSettings = () => {
    const kws = keywords.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
    store.updateCreator(c.h, { wbKeywords: kws, wbMode: mode })
    toast.success('Настройки WB сохранены')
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
            <button type="button" className="iconbtn" style={{ width: 28, height: 28 }} onClick={() => { store.removeArticle(c.h, a.id); toast.success('Артикул убран') }} aria-label="Убрать артикул">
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

const PLAT_ROWS = [
  { p: 'TT', fol: '1,12M', vid: 248, views: '6,2M', viewsN: 6.2, likes: '482K', com: '24K', rep: '18K', er: '8,4%', upd: '4 мин', st: 'ok' },
  { p: 'YT', fol: '320K', vid: 86, views: '1,8M', viewsN: 1.8, likes: '128K', com: '12K', rep: '5,1K', er: '5,2%', upd: '9 мин', st: 'ok' },
  { p: 'TH', fol: '46K', vid: 22, views: '480K', viewsN: 0.48, likes: '38K', com: '3,1K', rep: '1,4K', er: '6,8%', upd: '14 мин', st: 'ok' },
] as const

export function AppProfile() {
  const { handle } = useParams()
  const c = useStore(() => store.getCreator(handle ?? '') ?? store.getCreators()[0])
  const navigate = useNavigate()
  const toast = useToast()
  const [period, setPeriod] = useState('30')
  const [periodOpen, setPeriodOpen] = useState<string | null>(null)
  const [compactShown, setCompactShown] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [accountMenu, setAccountMenu] = useState<string | null>(null)
  const [vsort, setVSort] = useState('date')
  const [vsortDir, setVSortDir] = useState<'asc' | 'desc'>('desc')
  const [vExpand, setVExpand] = useState<Set<string>>(new Set())

  const PERIOD_LABEL: Record<string, string> = { today: 'сегодня', '7': '7 дней', '30': '30 дней', '90': '90 дней' }
  const periodLabel = (p: string) => PERIOD_LABEL[p] ?? `${p} дней`

  const globalSched = useStore(() => store.getSchedule())
  const schedSummary = globalSched.enabled
    ? `${globalSched.time} · ежедневно · ${globalSched.perDay} видео`
    : 'выключен'

  const doCopy = (text: string, label: string) => {
    void copy(text).then((ok) => (ok ? toast.success(label + ' скопирован') : toast.error('Не удалось скопировать')))
  }

  // Donut data from platform rows
  const platTotal = PLAT_ROWS.reduce((s, r) => s + r.viewsN, 0)
  const donutData = PLAT_ROWS.map((r) => ({
    name: PLAT_MAP[r.p].name,
    c: PLAT_SHARE_COLOR[r.p] ?? '#888',
    pct: (r.viewsN / platTotal) * 100,
  }))
  const fmtM = (v: number) => v.toFixed(1).replace('.', ',') + 'M'

  // Videos
  const rawRows = VIDEOS.filter((v) => v.a === c.name).concat(VIDEOS).slice(0, 12)
  const sortedVideos = [...rawRows].sort((a, b) => {
    const cmp = (() => {
      if (vsort === 'views') return b.views - a.views
      if (vsort === 'likes') return b.likes - a.likes
      if (vsort === 'comments') return b.comments - a.comments
      if (vsort === 'reposts') return b.reposts - a.reposts
      if (vsort === 'er') return parseFloat(b.er.replace(',', '.')) - parseFloat(a.er.replace(',', '.'))
      return 0
    })()
    return vsortDir === 'asc' ? -cmp : cmp
  })
  const toggleVSort = (field: string) => {
    if (vsort === field) setVSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    else { setVSort(field); setVSortDir('desc') }
  }
  const arrow = (f: string) => vsort === f ? (vsortDir === 'desc' ? ' ↓' : ' ↑') : ''
  const toggleExpand = (key: string) => setVExpand((s) => {
    const next = new Set(s); next.has(key) ? next.delete(key) : next.add(key); return next
  })

  return (
    <Shell active="creators">
      {editOpen && <EditCreatorModal c={c} onClose={() => setEditOpen(false)} onSaved={() => {}} />}

      <Topstrip
        search="Поиск…"
        actions={
          <button className="btn sm ghost" onClick={() => toast.success('Данные обновлены')}>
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
        <div style={{ position: 'relative' }}>
          {periodOpen != null && <div onClick={() => setPeriodOpen(null)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />}
          <FilterDrop
            label="Период"
            value={period}
            options={FB_PERIOD.filter(([v]) => v !== 'today' && v !== 'custom')}
            onChange={setPeriod}
            open={periodOpen}
            setOpen={setPeriodOpen}
            alignRight
          />
        </div>
      </div>

      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 32 }}>
        <div style={{ display: 'flex', gap: 26, alignItems: 'flex-start' }}>
          <Av name={c.name} size={96} />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div className="disp" style={{ fontSize: 32, whiteSpace: 'nowrap' }}>{c.name}</div>
              <ParseStatus s="ok" t={'Обновлено · ' + c.updated} />
              <span className="chip" style={{ height: 26, color: globalSched.enabled ? 'var(--ink-2)' : 'var(--ink-4)' }} title="Глобальное расписание сбора — настройки пространства">
                <Ic n="clock" size={11} />
                Автосбор: {schedSummary}
              </span>
            </div>
            <div className="num" style={{ color: 'var(--ink-3)', fontSize: 13, marginTop: 8 }}>
              {c.h} · Москва
              {c.tags.length > 0 && <span style={{ color: 'var(--ink-4)' }}> · {c.tags.join(' · ')}</span>}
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
                    <button className="fopt" onClick={() => { setMenuOpen(false); store.updateCreator(c.h, { status: 'parsing', updated: 'парсинг…' }); toast.success('Парсинг запущен'); }}>
                      <Ic n="refresh" size={14} />
                      Запустить парсинг
                    </button>
                    <button className="fopt" style={{ color: 'var(--bad)' }} onClick={() => { setMenuOpen(false); store.archiveCreator(c.h); toast.success(c.name + ' архивирован'); navigate('/app/creators'); }}>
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
        <div className="mgrid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', marginTop: 30 }}>
          {(
            [
              ['Подписчики', fmtFull(c.followers), c.growth],
              ['Ролики', String(c.videos), '+' + c.today],
              ['Просмотры', fmtFull(c.views), '+34%'],
              ['Лайки', fmtFull(c.likes), '+12%'],
              ['Комментарии', fmtFull(c.comments), '+8%'],
              ['Репосты', fmtFull(c.reposts), '+18%'],
              ['Ср. ER', c.er, '+0,4 пп'],
            ] as Array<[string, string, string]>
          ).map(([l, v, d]) => (
            <div className="mcell" key={l}>
              <div className="l">{l}</div>
              <div className="v disp" style={{ fontSize: 34, letterSpacing: '-0.03em' }}>{v}</div>
              <div className="d up">↗ {d}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 20, marginTop: 16, fontSize: 12, color: 'var(--ink-3)' }}>
          <span style={{ color: 'var(--accent)' }}><Ic n="sparkle" size={12} /> +{c.today} новых сегодня</span>
          <span><Ic n="clock" size={12} /> Следующий синк через 2 ч</span>
        </div>
      </div>

      {/* ── Access + Telegram ────────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>Доступ и канал</div>
          <MvpTgChannel c={c} compact />
          <div style={{ borderTop: '1px solid var(--line)', margin: '4px 0 14px' }} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Доступ в портал</span>
            {c.access.status === 'active' ? (
              <span className="chip good" style={{ height: 22, fontSize: 11 }}><span className="dot" />Активен</span>
            ) : (
              <span className="chip" style={{ height: 22, fontSize: 11, color: '#E6A93C' }}><span className="dot" style={{ background: '#E6A93C' }} />Ожидает</span>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--fill-1)' }}>
              <Ic n="user" size={13} />
              <span className="num" style={{ fontSize: 12, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.access.login}</span>
              <button type="button" className="iconbtn" style={{ width: 26, height: 26 }} title="Скопировать логин" onClick={() => doCopy(c.access.login, 'Логин')}>
                <Ic n="copy" size={12} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--fill-1)' }}>
              <Ic n="lock" size={13} />
              <span className="num" style={{ fontSize: 12, flex: 1, letterSpacing: compactShown ? '0' : '0.16em' }}>{compactShown ? 'Smip-7Kq2' : '••••••••'}</span>
              <button type="button" className="iconbtn" style={{ width: 26, height: 26 }} title={compactShown ? 'Скрыть' : 'Показать'} onClick={() => setCompactShown((s) => !s)}>
                <Ic n={compactShown ? 'eyeoff' : 'eye'} size={12} />
              </button>
              <button type="button" className="iconbtn" style={{ width: 26, height: 26 }} title="Скопировать пароль" onClick={() => doCopy('Smip-7Kq2', 'Пароль')}>
                <Ic n="copy" size={12} />
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button type="button" className="btn sm primary" style={{ flex: 1, justifyContent: 'center', height: 32 }} onClick={() => toast.success('Доступ отправлен в Telegram')}>
              <TgIcon size={12} />
              Отправить
            </button>
            <button type="button" className="btn sm ghost" style={{ height: 32 }} onClick={() => toast.success('Пароль перевыпущен')}>
              <Ic n="refresh" size={12} />
              Перевыпустить
            </button>
          </div>
        </div>
      </div>

      {/* ── Динамика ────────────────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Динамика</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>По метрикам · {periodLabel(period)}</div>
          </div>
        </div>
        <AreaChart
          data={[6, 8, 7, 10, 9, 12, 11, 14, 13, 17, 16, 20, 22, 21, 26, 28, 26, 32, 34, 38, 42, 40, 46, 48, 52, 56]}
          h={186}
          labels={['март', 'апрель', 'май']}
          series={[
            { name: 'Просмотры', color: 'var(--accent-2)', data: [6, 8, 7, 10, 9, 12, 11, 14, 13, 17, 16, 20, 22, 21, 26, 28, 26, 32, 34, 38, 42, 40, 46, 48, 52, 56].map((v) => v * 600000) },
            { name: 'Лайки', color: 'var(--warn)', data: [6, 8, 7, 10, 9, 12, 11, 14, 13, 17, 16, 20, 22, 21, 26, 28, 26, 32, 34, 38, 42, 40, 46, 48, 52, 56].map((v) => Math.round(v * 3800)) },
            { name: 'Комм.', color: 'var(--good)', data: [6, 8, 7, 10, 9, 12, 11, 14, 13, 17, 16, 20, 22, 21, 26, 28, 26, 32, 34, 38, 42, 40, 46, 48, 52, 56].map((v) => Math.round(v * 180)) },
            { name: 'Репосты', color: 'var(--lav-2)', data: [6, 8, 7, 10, 9, 12, 11, 14, 13, 17, 16, 20, 22, 21, 26, 28, 26, 32, 34, 38, 42, 40, 46, 48, 52, 56].map((v) => Math.round(v * 320)) },
            { name: 'Подписчики', color: 'var(--ink-3)', data: [6, 8, 7, 10, 9, 12, 11, 14, 13, 17, 16, 20, 22, 21, 26, 28, 26, 32, 34, 38, 42, 40, 46, 48, 52, 56].map((v) => Math.round(v * 1800)) },
          ]}
          sumLabel="Сумма"
        />
      </div>

      {/* ── По площадкам ────────────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 0 }}>
          {/* Donut */}
          <div style={{ padding: '24px 28px 24px', borderRight: '1px solid var(--line)', flexShrink: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Доля площадок</div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 16 }}>Доля просмотров · {periodLabel(period)}</div>
            <DonutGauge
              size={196}
              center={fmtM(platTotal)}
              sub="просмотров"
              data={donutData}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
              {PLAT_ROWS.map((r) => (
                <div key={r.p} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: PLAT_SHARE_DOT[r.p as Platform], flex: '0 0 auto' }} />
                  <span style={{ fontSize: 12, color: 'var(--ink-2)', flex: 1 }}>{PLAT_MAP[r.p].name}</span>
                  <span className="num" style={{ fontSize: 12, color: 'var(--ink-4)' }}>{Math.round((r.viewsN / platTotal) * 100)}%</span>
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
              {PLAT_ROWS.map((r) => {
                const pct = Math.round((r.viewsN / platTotal) * 100)
                const menuKey = r.p
                return (
                  <div key={r.p} className="pbrow">
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <Plat p={r.p} />
                      <span style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap' }}>{PLAT_MAP[r.p].name}</span>
                      <span className="num" style={{ fontSize: 11, color: 'var(--ink-4)' }}>{r.fol}</span>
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
                    <span className="r"><ParseStatus s={r.st} t={r.upd} /></span>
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
                              <button className="fopt" onClick={() => { toast.success(`Парсинг запущен: ${PLAT_MAP[r.p].name}`); setAccountMenu(null) }}>
                                <Ic n="refresh" size={14} />
                                Запустить парсинг
                              </button>
                              <button className="fopt" onClick={() => { toast.success('Обновление запущено'); setAccountMenu(null) }}>
                                <Ic n="sparkle" size={14} />
                                Обновить сейчас
                              </button>
                              <button className="fopt" style={{ color: 'var(--bad)' }} onClick={() => { store.removeCreatorPlatform(c.h, r.p as Platform); toast.success(`${PLAT_MAP[r.p].name} архивирован`); setAccountMenu(null) }}>
                                <Ic n="box" size={14} />
                                Архивировать аккаунт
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
            <div style={{ padding: '0 16px 20px' }}>
              <BackfillRow plan="pro" used={186} />
            </div>
          </div>
        </div>
      </div>

      {/* ── WB артикулы ─────────────────────────────────────────────────────── */}
      {FEATURES.wb && <WbSection c={c} />}

      {/* ── Ролики ──────────────────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '20px 24px 14px' }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 500 }}>Ролики</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{c.videos} всего</div>
          </div>
          <button type="button" className="btn sm ghost" onClick={() => navigate('/app/videos')}>
            Все ролики <Ic n="arrow" size={12} />
          </button>
        </div>
        <div className="dtwrap">
          <table className="dtable" style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th>Площадка</th>
                <th style={{ minWidth: 200 }}>Ролик</th>
                <th>Дата</th>
                <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleVSort('views')}>Просмотры{arrow('views')}</th>
                <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleVSort('likes')}>Лайки{arrow('likes')}</th>
                <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleVSort('comments')}>Комм.{arrow('comments')}</th>
                <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleVSort('reposts')}>Репосты{arrow('reposts')}</th>
                <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleVSort('er')}>ER{arrow('er')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sortedVideos.map((v, i) => {
                const key = v.ti + i
                const expanded = vExpand.has(key)
                return (
                  <Fragment key={key}>
                    <tr>
                      <td>
                        <span className="chip" style={{ height: 22, fontSize: 11 }}>
                          <Plat p={v.pl} />
                          {PLAT_MAP[v.pl].name}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span className="vchip" style={{ background: `linear-gradient(150deg, hsl(${v.hue || (i * 47) % 360} 30% 38%), #0a0a0c)`, cursor: 'pointer', width: 36, height: 36, minWidth: 36 }}>
                            <Ic n="play" size={9} />
                          </span>
                          <span style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>{v.ti}</span>
                        </div>
                      </td>
                      <td><span className="num" style={{ fontSize: 12, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>{v.d.replace(' назад', '')}</span></td>
                      <td className="r num" style={{ fontWeight: 600 }}>{fmtR(v.views)}</td>
                      <td className="r num">{fmt(v.likes)}</td>
                      <td className="r num">{fmt(v.comments)}</td>
                      <td className="r num">{fmt(v.reposts)}</td>
                      <td className="r"><span className="chip accent" style={{ height: 18, fontSize: 11 }}>{v.er}</span></td>
                      <td>
                        {v.description ? (
                          <button type="button" className="iconbtn" style={{ width: 26, height: 26 }} title={expanded ? 'Свернуть' : 'Описание'} onClick={() => toggleExpand(key)}>
                            <Ic n={expanded ? 'chevron' : 'chevDn'} size={11} />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                    {expanded && v.description && (
                      <tr>
                        <td colSpan={9} style={{ padding: '0 16px 14px 56px' }}>
                          <div style={{ fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.6, maxWidth: 680 }}>{v.description}</div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── История обновлений ──────────────────────────────────────────────── */}
      <div className="glass" style={{ padding: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 16 }}>История обновлений</div>
        {(
          [
            { t: 'Найдено 3 новых ролика', s: 'TikTok · 4 мин назад', ic: 'video' },
            { t: 'Подписчики +1 240', s: 'все площадки · 4 мин назад', ic: 'trend' },
            { t: 'Доступ креатора отправлен в Telegram', s: 'куратор · 1 ч назад', ic: 'check' },
            { t: 'Полный парсинг завершён', s: 'сегодня в 06:00', ic: 'check' },
            { t: 'Добавлена площадка YouTube', s: 'менеджер · вчера в 14:22', ic: 'plus' },
            { t: 'Обновлены артикулы WB', s: 'менеджер · вчера в 13:10', ic: 'box' },
            { t: 'Создан аккаунт в пространстве', s: '14.06.2026', ic: 'check' },
          ] as const
        ).map((e, i) => (
          <div key={i} style={{ display: 'flex', gap: 12, padding: '12px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, display: 'grid', placeItems: 'center', flex: '0 0 auto', background: 'rgba(91,227,166,0.12)', color: 'var(--good)' }}>
              <Ic n={e.ic} size={14} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>{e.t}</div>
              <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>{e.s}</div>
            </div>
          </div>
        ))}
      </div>
    </Shell>
  )
}
