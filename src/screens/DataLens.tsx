// DataLens.tsx — advanced analytics + connection states + empty/loading/error gallery.
// From dark-app3.jsx (AppDataLens, AppStates) and dark-mvp2.jsx (AppDataLensStates).

import { useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shell, Topstrip } from '@/components/Shell'
import { useToast } from '@/lib/toast'
import { Ic, ParseStatus, PLAT_MAP, PLAT_SHARE_DOT, Spark } from '@/components/ui'
import { ErrorState } from '@/components/States'
import { useApi } from '@/lib/useApi'
import { useStore } from '@/lib/useStore'
import { getAnalyticsSummary, getCreators } from '@/api/client'
import { store } from '@/data/store'
import { fmt, fmtR } from '@/lib/format'
import { downloadTextPdf } from '@/lib/pdf'

// ── 06 · DataLens (advanced layer) ──────────────────────────────────────────
const DL_TABS = ['Сводка', 'Когорты', 'Площадки', 'Креаторы']
const CHART_TYPES = ['Линия', 'Бары', 'Накопит.']

export function AppDataLens() {
  const toast = useToast()
  const [activeTab, setActiveTab] = useState(0)
  const [chartType, setChartType] = useState(0)
  const { data: summary, loading, error, reload } = useApi(getAnalyticsSummary, [])
  const { loading: creatorsLoading } = useApi(getCreators, [])
  const creators = useStore(() => store.getCreators())

  // ── real data (empty backend → zeros/empty; render gracefully, never faked) ──
  const totalViews = summary?.totalViews ?? 0
  const growthPct = summary?.growthPct ?? 0
  const avgEr = summary?.avgEr ?? 0
  const platforms = summary?.platforms ?? []
  const seriesViews = summary?.series.map((p) => p.views) ?? []

  const engagement = creators.reduce((s, c) => s + c.likes + c.comments + c.shares, 0)
  const accounts = creators.reduce((s, c) => s + c.accounts.length, 0)

  const signPct = (n: number) => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(1).replace('.', ',') + '%'
  const erStr = avgEr > 0 ? avgEr.toFixed(1).replace('.', ',') + '%' : '—'
  const platformShares = platforms.map((p) => `${PLAT_MAP[p.pl]?.name ?? p.pl} ${Math.round(p.share)}%`).join(' · ')

  // KPI cells map to real aggregates; metrics with no backing endpoint show "—".
  const kpis: Array<[string, string, string, boolean?]> = [
    ['Просмотры', totalViews > 0 ? fmt(totalViews) : '—', totalViews > 0 ? signPct(growthPct) : ''],
    ['Вовлечённость', engagement > 0 ? fmt(engagement) : '—', ''],
    ['Ср. ER', erStr, ''],
    ['Рост базы', '—', ''],
    ['Активных площадок', accounts > 0 ? String(accounts) : '—', ''],
    ['Стоимость просмотра', '—', '', true],
  ]

  // Top creators by reach — replaces the old hand-seeded "контакты" list.
  const contacts = [...creators]
    .sort((a, b) => b.followers - a.followers)
    .slice(0, 5)
    .map((c) => ({ name: c.name, role: c.h, reach: fmtR(c.followers), er: c.er, pl: c.plats[0] }))

  return (
    <Shell active="analytics">
      <Topstrip
        search="Поиск отчётов, метрик…"
        actions={
          <>
            <button className="btn sm ghost" onClick={() => toast.info('Диапазон: Q2 2026')}>
              <Ic n="clock" size={12} />
              Q2 2026
            </button>
            <button
              className="btn sm ghost"
              onClick={() => {
                downloadTextPdf('datalens-q2-2026.pdf', 'DataLens · отчёт Q2 2026', [
                  `Просмотры всего: ${totalViews > 0 ? fmt(totalViews) : '—'}`,
                  `Прирост: ${totalViews > 0 ? signPct(growthPct) : '—'}`,
                  `Средний ER: ${erStr}`,
                  `Активных креаторов: ${creators.length}`,
                  '',
                  `Доли площадок: ${platformShares || 'нет данных'}`,
                ])
                toast.success('Отчёт скачан — datalens-q2-2026.pdf')
              }}
            >
              <Ic n="download" size={12} />
              PDF
            </button>
            <button className="btn sm primary" onClick={() => toast.success('Ссылка на отчёт скопирована')}>
              <Ic n="link" size={12} />
              Поделиться
            </button>
          </>
        }
      />

      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <div className="upper" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            DataLens{' '}
            <span className="ps ok">
              <span className="dot" />
              Подключено
            </span>
          </div>
          <h1 className="disp" style={{ fontSize: 44 }}>
            Расширенная <span className="it muted">аналитика</span>
          </h1>
          <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>
            Глубокие отчёты поверх данных SMIP · обновляется ежедневно в 06:00
          </div>
        </div>
        <div className="tabs">
          {DL_TABS.map((t, i) => (
            <button key={t} className={activeTab === i ? 'on' : ''} onClick={() => setActiveTab(i)}>
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="kpi">
        {kpis.map(([l, v, d, f]) => (
          <div className={'kpi-cell' + (f ? ' featured' : '')} key={l}>
            <div className="l">{l}</div>
            <div className="v">{v}</div>
            {d && <div className="d up">↗ {d}</div>}
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16 }}>
        <div className="glass" style={{ padding: 28 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 22 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 500 }}>Просмотры и вовлечённость</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Q2 · по неделям
              </div>
            </div>
            <div className="tabs">
              {CHART_TYPES.map((t, i) => (
                <button key={t} className={chartType === i ? 'on' : ''} onClick={() => setChartType(i)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          {error ? (
            <ErrorState desc="Не удалось загрузить аналитику." onRetry={reload} />
          ) : loading ? (
            <div className="sk" style={{ width: '100%', height: 220, borderRadius: 12 }} />
          ) : seriesViews.length >= 2 ? (
            <Spark data={seriesViews} h={220} fill />
          ) : (
            <div className="muted" style={{ height: 220, display: 'grid', placeItems: 'center', fontSize: 13 }}>
              Пока нет данных за период
            </div>
          )}
        </div>
        <div className="glass" style={{ padding: 28 }}>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 18 }}>Доля площадок</div>
          {platforms.length ? (
            platforms.map((p, i) => (
              <div key={p.pl} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
                <i style={{ width: 10, height: 10, borderRadius: 3, background: PLAT_SHARE_DOT[p.pl], display: 'inline-block' }} />
                <span style={{ flex: 1, fontSize: 13 }}>{PLAT_MAP[p.pl]?.name ?? p.pl}</span>
                <span className="num" style={{ fontWeight: 600 }}>
                  {Math.round(p.share)}%
                </span>
              </div>
            ))
          ) : (
            <div className="muted" style={{ fontSize: 13, padding: '11px 0' }}>Нет данных</div>
          )}
        </div>
      </div>

      <div className="glass" style={{ padding: 28 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 6 }}>Когорты по нишам · эффективность</div>
        <div className="muted" style={{ fontSize: 12, marginBottom: 18 }}>
          ER по диапазонам аудитории
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          {['Бьюти', 'Мода', 'Техно', 'Лайфстайл', 'Еда', 'Фитнес'].map((d, r) => (
            <div key={d} style={{ display: 'grid', gridTemplateColumns: '110px repeat(12, 1fr)', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{d}</span>
              {Array.from({ length: 12 }).map((_, i) => {
                const v = (Math.sin(i * 1.4 + r * 2.1) + 1) / 2
                const op = 0.08 + v * 0.85
                const acc = v > 0.85
                return <div key={i} style={{ height: 44, borderRadius: 8, background: acc ? 'var(--accent)' : `rgba(255,255,255,${op * 0.3})` }} />
              })}
            </div>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: '110px repeat(12, 1fr)', gap: 8, marginTop: 4 }}>
            <span />
            {['10K', '', '50K', '', '100K', '', '200K', '', '500K', '', '1M', ''].map((t, i) => (
              <span key={i} style={{ fontSize: 10, color: 'var(--ink-4)', textAlign: 'center' }}>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="glass" style={{ padding: 28 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 6 }}>Контакты по медиа-эффективности</div>
        <div className="muted" style={{ fontSize: 12, marginBottom: 18 }}>
          Топ-креаторы по reach и engagement rate
        </div>
        <div style={{ display: 'grid', gap: 0 }}>
          {contacts.length ? (
            contacts.map((contact, i) => (
              <div key={contact.name + i} style={{ display: 'grid', gridTemplateColumns: '1fr 150px 100px 80px 60px', gap: 16, padding: '12px 0', alignItems: 'center', borderTop: i ? '1px solid var(--line)' : 'none' }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{contact.name}</div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{contact.role}</div>
                </div>
                <span style={{ fontSize: 13 }}>{contact.reach}</span>
                <span className="num" style={{ fontWeight: 600, fontSize: 13 }}>{contact.er}</span>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--accent)' }}>{contact.pl ? PLAT_MAP[contact.pl]?.name ?? contact.pl : '—'}</span>
              </div>
            ))
          ) : (
            <div className="muted" style={{ fontSize: 13, padding: '12px 0' }}>
              {creatorsLoading ? 'Загрузка…' : 'Нет данных'}
            </div>
          )}
        </div>
      </div>
    </Shell>
  )
}

// ── 07 · States gallery (empty / loading / error / partial) ─────────────────
export function AppStates() {
  const navigate = useNavigate()
  const toast = useToast()
  return (
    <Shell active="creators">
      <div>
        <div className="upper" style={{ marginBottom: 12 }}>
          Состояния экранов
        </div>
        <h1 className="disp" style={{ fontSize: 40 }}>
          Empty · Loading · Error
        </h1>
        <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>
          Как кабинет ведёт себя, пока данных нет, они грузятся или площадка отвалилась
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Empty */}
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--line)', fontSize: 13, fontWeight: 500 }}>Пусто — нет креаторов</div>
          <div className="state-block">
            <div className="state-ico">
              <Ic n="users" size={28} />
            </div>
            <div className="disp" style={{ fontSize: 24 }}>
              Пока ни одного креатора
            </div>
            <div className="muted" style={{ fontSize: 13, maxWidth: '34ch' }}>
              Добавьте первого по ссылке на профиль или ролик — площадка определится сама.
            </div>
            <button className="btn primary" style={{ marginTop: 6 }} onClick={() => navigate('/app/creators/add')}>
              <Ic n="plus" size={14} />
              Добавить креатора
            </button>
          </div>
        </div>

        {/* Loading skeleton */}
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Загрузка данных</span>
            <span className="ps parsing">
              <span className="dot" />
              Парсинг
            </span>
          </div>
          <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div className="sk" style={{ width: 34, height: 34, borderRadius: 999 }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="sk" style={{ width: '40%', height: 12 }} />
                  <div className="sk" style={{ width: '24%', height: 10 }} />
                </div>
                <div className="sk" style={{ width: 60, height: 12 }} />
                <div className="sk" style={{ width: 80, height: 24, borderRadius: 999 }} />
              </div>
            ))}
          </div>
        </div>

        {/* Error */}
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Ошибка площадки</span>
            <span className="ps error">
              <span className="dot" />
              Ошибка
            </span>
          </div>
          <div className="state-block">
            <div className="state-ico bad">
              <Ic n="alert" size={28} />
            </div>
            <div className="disp" style={{ fontSize: 24 }}>
              Не удалось обновить YouTube
            </div>
            <div className="muted" style={{ fontSize: 13, maxWidth: '38ch' }}>
              Канал закрыл доступ к статистике или сменил URL. Данные показаны на момент последнего успешного синка (2 ч назад).
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <button className="btn primary" onClick={() => toast.info('Переподключаем YouTube…')}>
                <Ic n="refresh" size={13} />
                Переподключить
              </button>
              <button className="btn ghost" onClick={() => navigate('/app/creators')}>Подробнее</button>
            </div>
          </div>
        </div>

        {/* Partial */}
        <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Частичные данные</span>
            <span className="ps partial">
              <span className="dot" />
              Частично
            </span>
          </div>
          <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', background: 'rgba(255,200,90,0.05)', display: 'flex', gap: 12, alignItems: 'center' }}>
              <Ic n="alert" size={16} />
              <div className="muted" style={{ fontSize: 12, flex: 1 }}>
                Threads обновлён частично — лимит API, без части метрик. Остальные площадки актуальны.
              </div>
            </div>
            {(
              [
                ['TikTok', 'ok', '4 мин'],
                ['YouTube', 'ok', '9 мин'],
                ['Threads', 'partial', '2 ч'],
              ] as Array<['TikTok' | 'YouTube' | 'Threads', 'ok' | 'partial', string]>
            ).map(([n, st, t]) => (
              <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
                <span style={{ flex: 1 }}>{n}</span>
                <ParseStatus s={st} t={st === 'ok' ? t : 'Частично'} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Shell>
  )
}

// ── DataLens paywall — locked / preview / connecting / paid ─────────────────
function DLPreview({ blur }: { blur?: boolean }) {
  return (
    <div style={{ position: 'relative', filter: blur ? 'blur(3px)' : 'none', opacity: blur ? 0.5 : 1, pointerEvents: 'none' }}>
      <div className="kpi" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {(
          [
            ['Просмотры', '64,2M'],
            ['Вовлечённость', '3,9M'],
            ['Ср. ER', '6,1%'],
          ] as Array<[string, string]>
        ).map(([l, v]) => (
          <div className="kpi-cell" key={l}>
            <div className="l">{l}</div>
            <div className="v">{v}</div>
            <div className="d up">↗ +18%</div>
          </div>
        ))}
      </div>
      <div className="glass" style={{ padding: 24, marginTop: 14 }}>
        <Spark data={[12, 14, 13, 16, 18, 17, 22, 24, 21, 26, 28, 27, 32, 34, 36, 40, 38, 42, 46]} h={120} fill />
      </div>
    </div>
  )
}

function DLStateCard({ tag, tagTone, title, children }: { tag: string; tagTone: string; title: string; children: ReactNode }) {
  const toneCls = tagTone === 'good' ? 'ps ok' : tagTone === 'warn' ? 'ps partial' : tagTone === 'parsing' ? 'ps parsing' : 'ps'
  return (
    <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ padding: '16px 22px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, fontWeight: 500 }}>{title}</span>
        <span className={toneCls}>
          <span className="dot" />
          {tag}
        </span>
      </div>
      <div style={{ padding: 22 }}>{children}</div>
    </div>
  )
}

export function AppDataLensStates() {
  const toast = useToast()
  const navigate = useNavigate()
  return (
    <Shell active="analytics">
      <div>
        <div className="upper" style={{ marginBottom: 12 }}>
          DataLens · add-on
        </div>
        <h1 className="disp" style={{ fontSize: 40 }}>
          Состояния подключения
        </h1>
        <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>
          DataLens — продвинутый слой поверх SMIP. Подключается отдельно: заблокирован → превью → подключение → оплачено.
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* Locked */}
        <DLStateCard title="Заблокирован" tag="Не подключён" tagTone="">
          <div style={{ position: 'relative' }}>
            <DLPreview blur />
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
              <div className="glass" style={{ padding: 24, textAlign: 'center', maxWidth: 300 }}>
                <div style={{ width: 46, height: 46, borderRadius: 13, margin: '0 auto 12px', display: 'grid', placeItems: 'center', background: 'var(--accent-soft)', color: 'var(--accent-2)' }}>
                  <Ic n="lock" size={20} />
                </div>
                <div style={{ fontSize: 15, fontWeight: 600 }}>DataLens отключён</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                  Add-on +6 900 ₽ / мес к вашему тарифу
                </div>
                <button className="btn primary" style={{ marginTop: 14, width: '100%', justifyContent: 'center' }} onClick={() => navigate('/app/billing')}>
                  Подключить
                </button>
              </div>
            </div>
          </div>
        </DLStateCard>

        {/* Preview */}
        <DLStateCard title="Превью" tag="Демо-данные" tagTone="warn">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, background: 'rgba(230,169,60,0.1)', color: '#E6A93C', fontSize: 12, marginBottom: 14 }}>
            <Ic n="eye" size={14} />
            Демо-режим — показаны примерные данные, чтобы оценить отчёты
          </div>
          <DLPreview />
          <button className="btn primary" style={{ marginTop: 14, width: '100%', justifyContent: 'center' }} onClick={() => navigate('/app/billing')}>
            Подключить на своих данных <Ic n="arrow" size={13} />
          </button>
        </DLStateCard>

        {/* Connecting */}
        <DLStateCard title="Подключение" tag="Идёт" tagTone="parsing">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div className="ring" style={{ width: 26, height: 26 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 500 }}>Готовим витрину данных</div>
                <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                  Собираем дашборды из метрик SMIP — около 2 минут
                </div>
              </div>
            </div>
            <div className="prog">
              <div style={{ width: '48%' }} />
            </div>
            {(
              [
                ['Оплата add-on', 'ok'],
                ['Витрина данных', 'parsing'],
                ['Дашборды', ''],
              ] as Array<[string, string]>
            ).map(([t, st]) => (
              <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13 }}>
                <span style={{ flex: 1 }}>{t}</span>
                {st === 'ok' ? (
                  <span className="ps ok">
                    <Ic n="check" size={11} />
                    Готово
                  </span>
                ) : st === 'parsing' ? (
                  <span className="ps parsing">
                    <span className="dot" />
                    Идёт
                  </span>
                ) : (
                  <span className="muted" style={{ fontSize: 12 }}>
                    в очереди
                  </span>
                )}
              </div>
            ))}
          </div>
        </DLStateCard>

        {/* Paid */}
        <DLStateCard title="Оплачено · подключено" tag="Активно" tagTone="good">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: 12, background: 'rgba(31,168,110,0.1)', marginBottom: 14 }}>
            <span style={{ width: 38, height: 38, borderRadius: 10, display: 'grid', placeItems: 'center', background: 'var(--good)', color: '#06231D', flex: '0 0 auto' }}>
              <Ic n="check" size={18} />
            </span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>DataLens активен</div>
              <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                Обновление ежедневно в 06:00 · след. счёт 1 июля
              </div>
            </div>
            <button className="btn sm primary" style={{ height: 32 }} onClick={() => navigate('/app/datalens')}>
              Открыть <Ic n="arrow" size={12} />
            </button>
          </div>
          <DLPreview />
        </DLStateCard>
      </div>
    </Shell>
  )
}
