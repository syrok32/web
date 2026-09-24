// Portal.tsx — кабинет креатора.
// F6.9: экран переведён на собственные роуты креатора (`/creator/*`, F4.7).
// Раньше он звал `/creators/{id}` и `/creators/{id}/content` — это роуты
// сотрудника, креатору они отдают 403, и портал оставался пустым.

import { useState } from 'react'
import { accountParseState, fmt, fmtFull, kpiFontSize } from '@/lib/format'
import { useToast } from '@/lib/toast'
import { safeApiErrorMessage } from '@/lib/safe-errors'
import { parseLinks } from '@/data/store'
import { useAuth } from '@/lib/auth'
import { useApi } from '@/lib/useApi'
import { addMyAccount, getMyAccounts, getMyCreatorProfile, getMyHistory, getMyResults, ApiError } from '@/api/client'
import { getMyKpiHistory, rollingKpiMonths } from '@/api/plan'
import { CreatorKpiPanel } from '@/components/CreatorKpiPanel'
import { PortalShell } from '@/components/Shell'
import { AreaChart, DonutGauge, Ic, ParseStatus, Plat, PLAT_MAP, PLAT_SHARE_COLOR, PLAT_SHARE_DOT, VideoMini } from '@/components/ui'
import { EmptyState } from '@/components/States'

/** Креатор отправляет ссылку на свой профиль или ролик — площадка определится сама. */
function SubmitLinkModal({ onClose, onSubmit, busy }: { onClose: () => void; onSubmit: (url: string) => void; busy: boolean }) {
  const [url, setUrl] = useState('')
  const detected = parseLinks(url).find((p) => p.platform)?.platform
  const valid = detected !== undefined && detected !== null
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)' }} onClick={onClose}>
      <div className="glass" style={{ width: 480, padding: 28, display: 'flex', flexDirection: 'column', gap: 18 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="upper" style={{ marginBottom: 8 }}>Новая площадка</div>
            <h2 className="disp" style={{ fontSize: 26 }}>Отправить ссылку</h2>
          </div>
          <button className="iconbtn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="Закрыть">
            <Ic n="cross" size={13} />
          </button>
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          Вставьте ссылку на профиль или ролик — аккаунт добавится к вам и встанет в очередь на сбор.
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
          <button className="btn primary" disabled={!valid || busy} aria-disabled={!valid || busy} onClick={() => valid && onSubmit(url.trim())}>
            {busy ? 'Отправляем…' : 'Добавить площадку'}
          </button>
        </div>
      </div>
    </div>
  )
}

const shortDate = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}.${m[2]}` : iso
}

export function CreatorPortal() {
  const toast = useToast()
  const { user } = useAuth()
  const [submitOpen, setSubmitOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const { data: profile } = useApi(getMyCreatorProfile, [])
  const { data: accounts, reload: reloadAccounts } = useApi(getMyAccounts, [])
  const { data: videos } = useApi(getMyResults, [])
  const { data: history } = useApi(getMyHistory, [])
  const { data: kpiHistory, loading: kpiLoading, error: kpiError, reload: reloadKpi } = useApi(getMyKpiHistory, [])

  const accs = accounts ?? []
  // Строка на аккаунт, а не на площадку: у креатора бывает две площадки одной
  // сети. Ключом идёт id аккаунта — по имени площадки React ругался на дубль
  // ключа, и один сегмент диаграммы мог не отрисоваться.
  const shareRows = accs.map((a) => ({ id: a.id, p: a.platform, nick: a.username, views: a.stats.views }))
  const shareTotal = shareRows.reduce((s, x) => s + x.views, 0) || 1
  const points = history ?? []
  // Бэкенд отдаёт 30 точек всегда, в том числе все нулевые. Плоская линия по нулям
  // выглядит как «данные есть», хотя их нет — рисуем график только когда есть что показать.
  const hasChart = points.length >= 2 && points.some((p) => p.views > 0 || p.followers > 0)
  const currentKpi = kpiHistory?.find((row) => row.planMonth === rollingKpiMonths(1)[0])

  const submit = (url: string) => {
    setBusy(true)
    addMyAccount(url)
      .then(() => {
        setSubmitOpen(false)
        toast.success('Площадка добавлена — она в очереди на сбор')
        reloadAccounts()
      })
      .catch((e) => toast.error(safeApiErrorMessage(e instanceof ApiError ? e : undefined, 'Не удалось добавить площадку')))
      .finally(() => setBusy(false))
  }

  return (
    <PortalShell active="home">
      {submitOpen && <SubmitLinkModal onClose={() => setSubmitOpen(false)} onSubmit={submit} busy={busy} />}

      <div className="topstrip">
        <div style={{ flex: 1 }}>
          <div className="upper" style={{ marginBottom: 8 }}>Кабинет креатора</div>
          <h1 className="disp" style={{ fontSize: 40 }}>
            Привет, <span className="it muted">{(profile?.name ?? user?.name ?? 'креатор').split(' ')[0]}</span>
          </h1>
        </div>
        <button className="btn sm primary" onClick={() => setSubmitOpen(true)}>
          <Ic n="plus" size={12} />
          Добавить площадку
        </button>
      </div>

      <div id="portal-stats" className="kpi" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', scrollMarginTop: 16 }}>
        {(
          [
            // Дельты и спарклайны бэкенд не отдаёт — показываем только реальные значения (ADR-002).
            // Точные числа (fmtFull), не «8,4M»: это единственная страница, где креатор
            // видит именно свою статистику — округление здесь прячет реальные цифры.
            ['Подписчики', fmtFull(profile?.followers ?? 0), 'users'],
            ['Просмотры', fmtFull(profile?.views ?? 0), 'eye'],
            ['Ролики', String(profile?.videos ?? 0), 'video'],
            ['Репосты', fmtFull(profile?.shares ?? 0), 'share'],
            ['Ср. ER', profile?.er ?? '—', 'zap'],
          ] as Array<[string, string, string]>
        ).map(([l, v, ic]) => (
          <div className="kpi-cell" key={l}>
            <div className="ktop">
              <span className="kico"><Ic n={ic} size={15} /></span>
              <span className="l">{l}</span>
            </div>
            <div className="v" style={{ fontSize: kpiFontSize(v) }}>{v}</div>
          </div>
        ))}
      </div>

      <div id="portal-plan" style={{ scrollMarginTop: 16 }}>
        <CreatorKpiPanel
          current={currentKpi ?? (kpiHistory === undefined ? undefined : null)}
          history={kpiHistory ?? []}
          loading={kpiLoading}
          error={kpiError ? safeApiErrorMessage(kpiError instanceof ApiError ? kpiError : undefined, 'Не удалось загрузить KPI') : undefined}
          onRetry={reloadKpi}
          showMoney={false}
        />
      </div>

      {/* ── Динамика по дням (F4.2: GET /creator/results/history) ───────────── */}
      <div id="portal-dynamics" className="glass" style={{ padding: 0, overflow: 'hidden', scrollMarginTop: 16 }}>
        <div style={{ padding: '24px 28px 0' }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Динамика</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Просмотры по дням · снимки метрик</div>
        </div>
        {hasChart ? (
          <div style={{ padding: '12px 20px 20px' }}>
            <AreaChart
              data={points.map((p) => p.views)}
              labels={points.map((p) => shortDate(p.date))}
              xLabel={(i) => points[i]?.date ?? ''}
              h={180}
              yFmt={fmt}
              series={[
                { name: 'Просмотры', color: 'var(--accent-2)', data: points.map((p) => p.views), fmt },
                { name: 'Лайки', color: '#f2c94c', data: points.map((p) => p.likes), fmt },
                { name: 'Комментарии', color: '#7aa2ff', data: points.map((p) => p.comments), fmt },
                { name: 'Подписчики', color: 'var(--accent)', data: points.map((p) => p.followers), fmt },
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

      {/* Пропорции колонок живут в CSS: на узком экране ряд складывается в одну
          колонку, иначе карточки сжимались до 116 px и кнопка «Добавить
          площадку» обрезалась на полуслове. */}
      <div id="portal-links" className="portal-cards" style={{ display: 'grid', gap: 16, scrollMarginTop: 16 }}>
        <div className="glass" style={{ padding: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 16 }}>Мои площадки</div>
          {accs.length === 0 && (
            <div className="muted" style={{ fontSize: 12.5, padding: '10px 0' }}>Площадки ещё не добавлены.</div>
          )}
          {accs.map((a, i) => {
            const st = accountParseState(a)
            return (
              <div
                key={a.id}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                  padding: st === 'error' ? '12px 10px' : '12px 0',
                  margin: st === 'error' ? '0 -10px' : undefined,
                  borderRadius: st === 'error' ? 10 : undefined,
                  background: st === 'error' ? 'rgba(255,94,94,0.07)' : undefined,
                  borderTop: i ? '1px solid var(--line)' : 'none',
                }}
              >
                <Plat p={a.platform} lg />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{PLAT_MAP[a.platform].name}</div>
                  <div className="num" style={{ fontSize: 11, color: 'var(--ink-4)' }}>{a.username}</div>
                  {/* F4.6: почему площадка не собралась — текст последней упавшей задачи */}
                  {a.lastError?.message && (
                    <div style={{ fontSize: 11, color: 'var(--bad)', marginTop: 3, lineHeight: 1.35 }}>{a.lastError.message}</div>
                  )}
                </div>
                <ParseStatus s={st} t={a.lastParsingDate ?? undefined} />
              </div>
            )
          })}
          <button className="btn sm ghost" style={{ marginTop: 14, width: '100%', justifyContent: 'center' }} onClick={() => setSubmitOpen(true)}>
            <Ic n="plus" size={12} />
            Добавить площадку
          </button>
        </div>

        <div className="glass" style={{ padding: 24, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Доля площадок</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Просмотры · за всё время</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, marginTop: 6 }}>
            <DonutGauge
              size={176}
              center={fmt(profile?.views ?? 0)}
              sub="Просмотров"
              data={shareRows.map((x) => ({ id: x.id, name: PLAT_MAP[x.p].name, c: PLAT_SHARE_COLOR[x.p], pct: (x.views / shareTotal) * 100 }))}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
            {shareRows.length === 0 && <div className="muted" style={{ fontSize: 12 }}>Нет данных по площадкам.</div>}
            {shareRows.map((x) => (
              <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 12 }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: PLAT_SHARE_DOT[x.p], flex: '0 0 auto' }} />
                <span style={{ color: 'var(--ink-2)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {PLAT_MAP[x.p].name}
                  {shareRows.filter((y) => y.p === x.p).length > 1 && (
                    <span style={{ color: 'var(--ink-4)' }}> · @{x.nick.replace(/^@/, '')}</span>
                  )}
                </span>
                <span style={{ flex: 1 }} />
                <span className="num" style={{ fontWeight: 600 }}>{fmtFull(x.views)}</span>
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
            <span className="chip">{videos?.length ?? 0} всего</span>
          </div>
          {(videos ?? []).length === 0 ? (
            <div className="muted" style={{ fontSize: 12.5 }}>
              Роликов пока нет — они появятся после первого сбора по вашим площадкам.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
              {(videos ?? []).slice(0, 4).map((v, i) => (
                <VideoMini key={v.link ?? i} v={v} />
              ))}
            </div>
          )}
        </div>
      </div>
    </PortalShell>
  )
}
