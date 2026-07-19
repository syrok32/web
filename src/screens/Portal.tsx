// Portal.tsx — lightweight creator portal. From dark-auth.jsx (CreatorPortal).

import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { fmt } from '@/lib/format'
import { useToast } from '@/lib/toast'
import { parseLinks, store } from '@/data/store'
import { useAuth } from '@/lib/auth'
import { useApi } from '@/lib/useApi'
import { addCreatorAccount, apiCreatorLoginByToken, getCreator, getCreatorContent } from '@/api/client'
import { PortalShell } from '@/components/Shell'
import { DonutGauge, Ic, ParseStatus, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT, Spark, VideoMini } from '@/components/ui'
import type { Video } from '@/data/types'
import type { ParseState } from '@/lib/format'

// creator submits a new video/profile link for parsing (mock)
function SubmitLinkModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (url: string) => void }) {
  const [url, setUrl] = useState('')
  const detected = parseLinks(url).find((p) => p.platform)?.platform
  const valid = url.trim().length > 6
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)' }} onClick={onClose}>
      <div className="glass" style={{ width: 480, padding: 28, display: 'flex', flexDirection: 'column', gap: 18 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="upper" style={{ marginBottom: 8 }}>Новый ролик</div>
            <h2 className="disp" style={{ fontSize: 26 }}>Отправить ссылку</h2>
          </div>
          <button className="iconbtn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="Закрыть">
            <Ic n="cross" size={13} />
          </button>
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          Вставьте ссылку на ролик или профиль — куратор увидит её в очереди на парсинг.
        </div>
        <div className="url-big" style={{ height: 56 }}>
          <Ic n="link" size={16} />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://tiktok.com/@you/video/…"
            autoFocus
            style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'var(--ink)', fontFamily: 'var(--ff-mono)', fontSize: 15, minWidth: 0 }}
          />
          {detected ? (
            <span className="ps ok"><span className="dot" />{PLAT_MAP[detected].name}</span>
          ) : (
            <span className="ps queued"><span className="dot" />Площадка?</span>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button className="btn ghost" onClick={onClose}>Отмена</button>
          <button className="btn primary" disabled={!valid} aria-disabled={!valid} onClick={() => valid && onSubmit(url.trim())}>
            Отправить куратору
          </button>
        </div>
      </div>
    </div>
  )
}

export function CreatorPortal() {
  const toast = useToast()
  const { user, login, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [submitOpen, setSubmitOpen] = useState(false)

  // The signed-in user is a creator; user.id is their creator id.
  const creatorId = user?.id
  const { data: fetched } = useApi(() => (creatorId ? getCreator(creatorId) : Promise.resolve(undefined)), [creatorId])
  const c = fetched ?? (creatorId ? store.getCreator(creatorId) : undefined)
  const { data: videos } = useApi<Video[]>(() => (creatorId ? getCreatorContent(creatorId) : Promise.resolve([])), [creatorId])

  const myAccounts = (c?.accounts ?? []).map((a) => ({
    p: a.platform,
    n: a.username,
    st: (a.status === 'active' ? 'ok' : 'error') as ParseState,
  }))
  const shareRows = (c?.accounts ?? []).map((a) => ({ p: a.platform, views: a.stats.views }))
  const shareTotal = shareRows.reduce((s, x) => s + x.views, 0) || 1

  // Auto-login via token URL (?t=TOKEN) — sends creator straight in without PIN
  useEffect(() => {
    const token = new URLSearchParams(location.search).get('t')
    if (!token || isAuthenticated) return
    apiCreatorLoginByToken(token)
      .then((user) => { login(user); navigate('/portal', { replace: true }) })
      .catch(() => { toast.error('Ссылка недействительна или отозвана'); navigate('/creator-login', { replace: true }) })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <PortalShell active="home">
      {submitOpen && (
        <SubmitLinkModal
          onClose={() => setSubmitOpen(false)}
          onSubmit={(url) => {
            setSubmitOpen(false)
            if (!creatorId) { toast.error('Не удалось определить креатора'); return }
            addCreatorAccount(creatorId, url)
              .then(() => toast.success('Ссылка отправлена — в очереди на парсинг'))
              .catch((e) => toast.error(e instanceof Error ? e.message : 'Не удалось отправить ссылку'))
          }}
        />
      )}
      <div className="topstrip">
        <div style={{ flex: 1 }}>
          <div className="upper" style={{ marginBottom: 8 }}>
            Кабинет креатора
          </div>
          <h1 className="disp" style={{ fontSize: 40 }}>
            Привет, <span className="it muted">{(user?.name ?? c?.name ?? 'креатор').split(' ')[0]}</span>
          </h1>
        </div>
        <span className="chip">
          <Ic n="refresh" size={11} />
          Обновлено 4 мин назад
        </span>
        <button className="btn sm primary" onClick={() => setSubmitOpen(true)}>
          <Ic n="plus" size={12} />
          Добавить ссылку
        </button>
      </div>

      <div id="portal-stats" className="kpi" style={{ gridTemplateColumns: 'repeat(5, 1fr)', scrollMarginTop: 16 }}>
        {(
          [
            ['Подписчики', fmt(c?.followers ?? 0), c?.growth ?? '+0%', 'users', [6, 7, 7, 8, 9, 9, 11, 12, 13, 14]],
            ['Просмотры · 30д', fmt(c?.views ?? 0), '+34%', 'eye', [5, 6, 6, 8, 9, 11, 13, 14, 17, 19]],
            ['Ролики', String(c?.videos ?? 0), '+8', 'video', [4, 5, 6, 6, 8, 9, 10, 11, 12, 13]],
            ['Репосты', fmt(c?.shares ?? 0), '+18%', 'share', [4, 5, 5, 6, 7, 8, 8, 9, 10, 11]],
            ['Ср. ER', c?.er ?? '—', '+0,4 пп', 'zap', [9, 8, 9, 10, 9, 11, 10, 12, 11, 12]],
          ] as Array<[string, string, string, string, number[]]>
        ).map(([l, v, d, ic, sp]) => (
          <div className="kpi-cell" key={l}>
            <div className="ktop">
              <span className="kico">
                <Ic n={ic} size={15} />
              </span>
              <span className="l">{l}</span>
            </div>
            <div className="v">{v}</div>
            <div className="kbot">
              <span className="dpill">↗ {d}</span>
              <div className="kspark">
                <Spark data={sp} h={22} color="var(--ink-3)" />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div id="portal-links" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr', gap: 16, scrollMarginTop: 16 }}>
        <div className="glass" style={{ padding: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 16 }}>Мои площадки</div>
          {myAccounts.length === 0 && (
            <div className="muted" style={{ fontSize: 12.5, padding: '10px 0' }}>Площадки ещё не добавлены.</div>
          )}
          {myAccounts.map((r, i) => (
            <div
              key={r.p}
              style={{
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                padding: r.st === 'error' ? '12px 10px' : '12px 0',
                margin: r.st === 'error' ? '0 -10px' : undefined,
                borderRadius: r.st === 'error' ? 10 : undefined,
                background: r.st === 'error' ? 'rgba(255,94,94,0.07)' : undefined,
                borderTop: i ? '1px solid var(--line)' : 'none',
              }}
            >
              <Plat p={r.p} lg />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{PLAT_MAP[r.p].name}</div>
                <div className="num" style={{ fontSize: 11, color: 'var(--ink-4)' }}>
                  {r.n}
                </div>
              </div>
              <ParseStatus s={r.st} t={r.st === 'ok' ? 'Принято' : 'Ошибка'} />
            </div>
          ))}
          <button className="btn sm ghost" style={{ marginTop: 14, width: '100%', justifyContent: 'center' }} onClick={() => setSubmitOpen(true)}>
            <Ic n="plus" size={12} />
            Добавить ссылку
          </button>
        </div>

        <div className="glass" style={{ padding: 24, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Доля площадок</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Просмотры · 30 дней
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, marginTop: 6 }}>
            <DonutGauge
              size={176}
              center={fmt(c?.views ?? 0)}
              sub="Просмотров"
              data={shareRows.map((x) => ({ name: PLAT_MAP[x.p].name, c: PLAT_SHARE_COLOR[x.p], pct: (x.views / shareTotal) * 100 }))}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
            {shareRows.length === 0 && (
              <div className="muted" style={{ fontSize: 12 }}>Нет данных по площадкам.</div>
            )}
            {shareRows.map((x) => (
              <div key={x.p} style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 12 }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: PLAT_SHARE_DOT[x.p], flex: '0 0 auto' }} />
                <span style={{ color: 'var(--ink-2)' }}>{PLAT_MAP[x.p].name}</span>
                <span style={{ flex: 1 }} />
                <span className="num" style={{ fontWeight: 600 }}>
                  {fmt(x.views)}
                </span>
                <span className="num" style={{ color: 'var(--ink-4)', width: 38, textAlign: 'right' }}>
                  {Math.round((x.views / shareTotal) * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 500 }}>Мои последние ролики</div>
            <span className="chip">{c?.today ?? 0} новых сегодня</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
            {(videos ?? [])
              .slice(0, 2)
              .map((v, i) => (
                <VideoMini key={i} v={v} />
              ))}
          </div>
        </div>
      </div>
    </PortalShell>
  )
}
