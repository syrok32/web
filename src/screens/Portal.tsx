// Portal.tsx — lightweight creator portal. From dark-auth.jsx (CreatorPortal).

import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { fmt } from '@/lib/format'
import { CREATORS, VIDEOS } from '@/data'
import { useToast } from '@/lib/toast'
import { parseLinks, store } from '@/data/store'
import { useAuth } from '@/lib/auth'
import { apiCreatorLoginByToken } from '@/api/client'
import { PortalShell } from '@/components/Shell'
import { DonutGauge, Ic, ParseStatus, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT, Spark, VideoMini } from '@/components/ui'
import type { Platform } from '@/data/types'

// single source for the share donut + legend so colours/order always match
const PORTAL_SHARE: Array<[Platform, string, number]> = [
  ['TT', '6,2M', 73],
  ['YT', '1,8M', 21],
  ['TH', '480K', 6],
]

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
  const c = CREATORS[0]
  const toast = useToast()
  const { login, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [submitOpen, setSubmitOpen] = useState(false)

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
          onSubmit={() => {
            setSubmitOpen(false)
            toast.success('Ссылка отправлена куратору — в очереди на парсинг')
          }}
        />
      )}
      <div className="topstrip">
        <div style={{ flex: 1 }}>
          <div className="upper" style={{ marginBottom: 8 }}>
            Кабинет креатора
          </div>
          <h1 className="disp" style={{ fontSize: 40 }}>
            Привет, <span className="it muted">Дима</span>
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
            ['Подписчики', fmt(c.followers), c.growth, 'users', [6, 7, 7, 8, 9, 9, 11, 12, 13, 14]],
            ['Просмотры · 30д', fmt(c.views), '+34%', 'eye', [5, 6, 6, 8, 9, 11, 13, 14, 17, 19]],
            ['Ролики', String(c.videos), '+8', 'video', [4, 5, 6, 6, 8, 9, 10, 11, 12, 13]],
            ['Репосты', fmt(c.reposts), '+18%', 'repost', [4, 5, 5, 6, 7, 8, 8, 9, 10, 11]],
            ['Ср. ER', c.er, '+0,4 пп', 'zap', [9, 8, 9, 10, 9, 11, 10, 12, 11, 12]],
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
          {(
            [
              { p: 'TT', n: '@dimaloseff', st: 'ok' },
              { p: 'YT', n: '@dimaloseff.tech', st: 'error' },
              { p: 'TH', n: '@dimaloseff', st: 'ok' },
            ] as const
          ).map((r, i) => (
            <div key={r.p} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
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
              center="8,4M"
              sub="Просмотров"
              data={PORTAL_SHARE.map(([p, , pct]) => ({ name: PLAT_MAP[p].name, c: PLAT_SHARE_COLOR[p], pct }))}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
            {PORTAL_SHARE.map(([p, v2, pct]) => (
              <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 12 }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: PLAT_SHARE_DOT[p], flex: '0 0 auto' }} />
                <span style={{ color: 'var(--ink-2)' }}>{PLAT_MAP[p].name}</span>
                <span style={{ flex: 1 }} />
                <span className="num" style={{ fontWeight: 600 }}>
                  {v2}
                </span>
                <span className="num" style={{ color: 'var(--ink-4)', width: 38, textAlign: 'right' }}>
                  {pct}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 500 }}>Мои последние ролики</div>
            <span className="chip">{c.today} новых сегодня</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
            {VIDEOS.filter((v) => v.a === 'Дима Лосев')
              .concat(VIDEOS)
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
