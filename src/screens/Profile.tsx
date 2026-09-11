// Profile.tsx — creator profile page. From dark-app2.jsx (AppProfile).

import { Fragment, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fmt, fmtFull, fmtR } from '@/lib/format'
import type { ParseState } from '@/lib/format'
import {
  getCreator,
  getCreatorContent,
  getCreatorArticles,
  addCreatorArticle,
  deleteCreatorArticle,
  getCreatorKeywords,
  replaceCreatorKeywords,
  reparseBlogger,
  deleteCreatorApi,
  ApiError,
} from '@/api/client'
import { store } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { useApi } from '@/lib/useApi'
import { useToast } from '@/lib/toast'
import { Shell, Topstrip } from '@/components/Shell'
import { Av, DonutGauge, Ic, ParseStatus, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT } from '@/components/ui'
import { EmptyState } from '@/components/States'
import { MvpTgChannel } from '@/components/Mvp'
import { FEATURES } from '@/lib/flags'
import { EditCreatorModal } from '@/components/EditCreatorModal'
import type { Creator, Platform, Video, WbMode } from '@/data/types'

// ── WB substitute articles + keywords + mode ─────────────────────────────────
function WbSection({ c }: { c: Creator }) {
  const toast = useToast()
  const { data: itemsData, reload: reloadArticles } = useApi(() => getCreatorArticles(c.id), [c.id])
  const items = itemsData ?? []
  const { data: kwData } = useApi(() => getCreatorKeywords(c.id), [c.id])
  const [art, setArt] = useState('')
  const [product, setProduct] = useState('')
  const [keywords, setKeywords] = useState('')
  useEffect(() => {
    if (kwData) setKeywords(kwData.map((k) => k.keyword).join('\n'))
  }, [kwData])
  const [mode, setMode] = useState<WbMode>(c.wbMode ?? 'relevant')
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

  const saveSettings = async () => {
    const kws = keywords.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
    try {
      await replaceCreatorKeywords(c.id, kws)
      store.updateCreator(c.h, { wbMode: mode })
      toast.success('Настройки WB сохранены')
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

export function AppProfile() {
  const { handle } = useParams()
  const { data: fetched } = useApi(() => getCreator(handle ?? ''), [handle])
  const c = useStore(() => store.getCreator(handle ?? '')) ?? fetched
  const navigate = useNavigate()
  const toast = useToast()
  const [menuOpen, setMenuOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [accountMenu, setAccountMenu] = useState<string | null>(null)
  const [vsort, setVSort] = useState('date')
  const [vsortDir, setVSortDir] = useState<'asc' | 'desc'>('desc')
  const [vExpand, setVExpand] = useState<Set<string>>(new Set())

  const globalSched = useStore(() => store.getSchedule())
  const schedSummary = globalSched.enabled
    ? `${globalSched.time} · ежедневно · ${globalSched.perDay} видео`
    : 'выключен'

  // Videos — real content for this creator (empty on a fresh workspace)
  const { data: content } = useApi(() => (c ? getCreatorContent(c.id) : Promise.resolve<Video[]>([])), [c?.id])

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

  // Platform breakdown from the creator's real social accounts (empty → 0)
  const platRows = (c.accounts ?? []).map((a) => ({
    p: a.platform,
    bloggerId: a.bloggerId,
    fol: fmtR(a.followers),
    vid: a.stats.videos,
    views: fmtR(a.stats.views),
    viewsN: a.stats.views / 1_000_000,
    likes: fmt(a.stats.likes),
    com: fmt(a.stats.comments),
    rep: fmt(a.stats.shares),
    er: a.stats.er,
    upd: a.lastParsingDate ?? '—',
    st: (a.status === 'active' ? 'ok' : 'error') as ParseState,
  }))
  // Сумма и делитель разведены: раньше `|| 1` защищал от деления на ноль, но эта
  // же единица утекала в центр доната — пустой профиль показывал «1,0M» просмотров.
  const platTotal = platRows.reduce((s, r) => s + r.viewsN, 0)
  const platDiv = platTotal || 1
  const donutData = platRows.map((r) => ({
    name: PLAT_MAP[r.p].name,
    c: PLAT_SHARE_COLOR[r.p] ?? '#888',
    pct: (r.viewsN / platDiv) * 100,
  }))
  const fmtM = (v: number) => (v > 0 ? v.toFixed(1).replace('.', ',') + 'M' : '0')
  const rawRows = (content ?? []).slice(0, 12)
  const sortedVideos = [...rawRows].sort((a, b) => {
    const cmp = (() => {
      if (vsort === 'views') return b.views - a.views
      if (vsort === 'likes') return b.likes - a.likes
      if (vsort === 'comments') return b.comments - a.comments
      if (vsort === 'shares') return b.shares - a.shares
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
                    <button className="fopt" onClick={() => { setMenuOpen(false); (c.accounts ?? []).forEach((a) => a.bloggerId && reparseBlogger(a.bloggerId).catch(() => {})); store.updateCreator(c.h, { status: 'parsing', updated: 'парсинг…' }); toast.success('Парсинг запущен'); }}>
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
        <div className="mgrid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', marginTop: 30 }}>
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
                <div className="v disp" style={{ fontSize: 34, letterSpacing: '-0.03em' }}>{v}</div>
                {delta && <div className="d up">↗ {delta}</div>}
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', gap: 20, marginTop: 16, fontSize: 12, color: 'var(--ink-3)' }}>
          {c.today > 0 && <span style={{ color: 'var(--accent)' }}><Ic n="sparkle" size={12} /> +{c.today} новых сегодня</span>}
          {/* Время следующего сбора берём из реального расписания, а не «через 2 ч». */}
          <span><Ic n="clock" size={12} /> {globalSched.enabled ? `Следующий сбор — в ${globalSched.time}` : 'Автосбор выключен'}</span>
        </div>
      </div>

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
        </div>
        <EmptyState
          icon="chart"
          title="Графика пока нет"
          desc="Динамика появится, когда бэкенд начнёт сохранять ежедневные снимки метрик аккаунта. Сейчас таких данных нет — и мы не рисуем выдуманный график."
        />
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
                <div key={r.p} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: PLAT_SHARE_DOT[r.p as Platform], flex: '0 0 auto' }} />
                  <span style={{ fontSize: 12, color: 'var(--ink-2)', flex: 1 }}>{PLAT_MAP[r.p].name}</span>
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
                              <button className="fopt" onClick={() => { if (r.bloggerId) reparseBlogger(r.bloggerId).catch(() => {}); toast.success(`Парсинг запущен: ${PLAT_MAP[r.p].name}`); setAccountMenu(null) }}>
                                <Ic n="refresh" size={14} />
                                Запустить парсинг
                              </button>
                              {/* «Обновить сейчас» (тост) и «Архивировать аккаунт» (только store) убраны:
                                  в API нет DELETE /creators/{id}/accounts/{id} — см. F14 ⛔ в списке работ */}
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
                <th className="r" style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => toggleVSort('shares')}>Репосты{arrow('shares')}</th>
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
                        {/* pl === null — площадку определить не удалось; подставлять
                            «по умолчанию» нельзя, показываем прочерк. */}
                        {v.pl ? (
                          <span className="chip" style={{ height: 22, fontSize: 11 }}>
                            <Plat p={v.pl} />
                            {PLAT_MAP[v.pl].name}
                          </span>
                        ) : (
                          <span className="muted" style={{ fontSize: 12 }} title="Площадку определить не удалось">—</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {v.link ? (
                            <a
                              className="vchip"
                              href={v.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Открыть ролик"
                              style={{ background: `linear-gradient(150deg, hsl(${v.hue || (i * 47) % 360} 30% 38%), #0a0a0c)`, cursor: 'pointer', width: 36, height: 36, minWidth: 36 }}
                            >
                              <Ic n="play" size={9} />
                            </a>
                          ) : (
                            <span className="vchip" style={{ background: `linear-gradient(150deg, hsl(${v.hue || (i * 47) % 360} 30% 38%), #0a0a0c)`, opacity: 0.5, width: 36, height: 36, minWidth: 36 }} title="Ссылка не пришла с бэкенда">
                              <Ic n="play" size={9} />
                            </span>
                          )}
                          <span style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>{v.ti}</span>
                        </div>
                      </td>
                      <td><span className="num" style={{ fontSize: 12, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>{v.d.replace(' назад', '')}</span></td>
                      <td className="r num" style={{ fontWeight: 600 }}>{fmtR(v.views)}</td>
                      <td className="r num">{fmt(v.likes)}</td>
                      <td className="r num">{fmt(v.comments)}</td>
                      <td className="r num">{fmt(v.shares)}</td>
                      <td className="r"><span className="chip accent" style={{ height: 18, fontSize: 11 }}>{v.er}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                          {v.link ? (
                            <a className="iconbtn" style={{ width: 26, height: 26 }} href={v.link} target="_blank" rel="noopener noreferrer" title="Перейти к ролику" aria-label="Перейти к ролику">
                              <Ic n="link" size={11} />
                            </a>
                          ) : (
                            <span className="iconbtn" style={{ width: 26, height: 26, opacity: 0.4, cursor: 'default', color: 'var(--ink-4)' }} title="Ссылка не пришла с бэкенда" aria-disabled="true">
                              <Ic n="link" size={11} />
                            </span>
                          )}
                          {v.description ? (
                            <button type="button" className="iconbtn" style={{ width: 26, height: 26 }} title={expanded ? 'Свернуть' : 'Описание'} onClick={() => toggleExpand(key)}>
                              <Ic n={expanded ? 'chevron' : 'chevDn'} size={11} />
                            </button>
                          ) : null}
                        </div>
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
              {sortedVideos.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ padding: '22px 24px' }}>
                    <span className="muted" style={{ fontSize: 12.5 }}>
                      Роликов пока нет — они появятся после первого успешного парсинга площадок креатора.
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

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
