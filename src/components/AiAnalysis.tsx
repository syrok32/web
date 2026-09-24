// AiAnalysis.tsx — AI breakdown of a video (viral score, hook/CTA, retention,
// remake ideas, transcript). Upsell: gated behind the DataLens add-on — if not
// connected, shows a promo instead of the analysis. All metrics are mock but
// derived deterministically from the video so they feel real and stable.

import { useNavigate } from 'react-router-dom'
import type { Video } from '@/data/types'
import { store } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { Ic, Plat, PLAT_MAP } from './ui'

function erNum(er: string): number {
  return parseFloat(er.replace(',', '.')) || 0
}
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

function Ring({ score }: { score: number }) {
  const r = 34
  const c = 2 * Math.PI * r
  const tone = score >= 80 ? 'var(--good)' : score >= 60 ? 'var(--accent-2)' : 'var(--warn)'
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" style={{ flex: '0 0 auto' }}>
      <circle cx="44" cy="44" r={r} fill="none" stroke="var(--fill-2)" strokeWidth="8" />
      <circle cx="44" cy="44" r={r} fill="none" stroke={tone} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 44 44)" />
      <text x="44" y="48" textAnchor="middle" className="num" fontSize="22" fontWeight="600" fill="var(--ink)">{score}</text>
    </svg>
  )
}

export function AiAnalysisModal({ v, onClose }: { v: Video; onClose: () => void }) {
  const navigate = useNavigate()
  const connected = useStore(() => store.getBilling().dataLens)

  const er = erNum(v.er)
  const score = v.views == null ? null : clamp(Math.round(48 + er * 2.4 + v.views / 60000), 12, 98)
  const hook = clamp(Math.round(55 + er * 1.6), 20, 99)
  const retention = clamp(Math.round(34 + er * 1.2), 10, 92)
  const ctaStrong = er >= 10
  const ideas = [
    `Перемонтируй хук: вынеси результат в первые 2 сек («${v.ti.slice(0, 22)}…»)`,
    `Сделай серию: 3 коротких на тему «${v.prod || 'продукт'}» с разными болями`,
    `Добавь явный CTA${v.pl ? ` на ${PLAT_MAP[v.pl].name}` : ''} — оффер + артикул в описании`,
  ]

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)' }} onClick={onClose}>
      <div className="glass" style={{ width: 560, padding: 28, display: 'flex', flexDirection: 'column', gap: 18, maxHeight: '88vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div className="upper" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Ic n="sparkle" size={12} /> AI-разбор ролика
            </div>
            <h2 className="disp" style={{ fontSize: 22 }}>{v.ti}</h2>
            <div className="muted" style={{ fontSize: 12, marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {v.pl ? (
                <span className="chip" style={{ height: 22, fontSize: 11 }}>
                  <Plat p={v.pl} />
                  {PLAT_MAP[v.pl].name}
                </span>
              ) : (
                <span className="muted" title="Площадку определить не удалось">—</span>
              )}
              {v.a}
            </div>
          </div>
          <button className="iconbtn" style={{ width: 34, height: 34, flex: '0 0 auto' }} onClick={onClose} aria-label="Закрыть">
            <Ic n="cross" size={13} />
          </button>
        </div>

        {!connected ? (
          <div style={{ padding: 22, borderRadius: 14, border: '1px dashed var(--line-3)', background: 'linear-gradient(120deg, var(--accent-soft), transparent 70%)', textAlign: 'center' }}>
            <div style={{ width: 48, height: 48, borderRadius: 13, margin: '0 auto 12px', display: 'grid', placeItems: 'center', background: 'var(--accent-soft)', color: 'var(--accent-2)' }}>
              <Ic n="sparkle" size={22} />
            </div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>AI-разбор — в DataLens</div>
            <div className="muted" style={{ fontSize: 13, marginTop: 6, maxWidth: '40ch', marginInline: 'auto' }}>
              Viral score, разбор хука и CTA, удержание и идеи ремейков. Подключается как add-on к любому тарифу.
            </div>
            <button
              className="btn primary"
              style={{ marginTop: 16 }}
              onClick={() => {
                store.setPayDraft({ dataLens: true })
                navigate('/app/billing/pay')
              }}
            >
              <Ic n="chart" size={14} />
              Подключить DataLens · +6 900 ₽/мес
            </button>
          </div>
        ) : (
          <>
            {/* Score + hook/CTA/retention */}
            <div style={{ display: 'flex', gap: 18, alignItems: 'center', padding: '16px 18px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--fill-1)' }}>
              {score == null ? <span className="muted" style={{ fontSize: 22 }}>—</span> : <Ring score={score} />}
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>Viral score · {score == null ? 'недоступен' : score >= 80 ? 'высокий' : score >= 60 ? 'хороший' : 'средний'}</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Оценка вирального потенциала по хуку, удержанию и вовлечению (ER {v.er}).
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              {(
                [
                  ['Хук · 3 сек', hook + '/100', hook >= 70 ? 'Цепляет сразу' : 'Можно сильнее'],
                  ['Удержание', retention + '%', retention >= 50 ? 'Выше среднего' : 'Проседает к середине'],
                  ['CTA', ctaStrong ? 'Чёткий' : 'Слабый', ctaStrong ? 'Есть призыв' : 'Добавь оффер'],
                ] as Array<[string, string, string]>
              ).map(([l, val, note]) => (
                <div key={l} style={{ padding: '12px 14px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--fill-1)' }}>
                  <div className="upper" style={{ fontSize: 10 }}>{l}</div>
                  <div className="num" style={{ fontSize: 18, fontWeight: 600, marginTop: 6 }}>{val}</div>
                  <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{note}</div>
                </div>
              ))}
            </div>

            {/* Remake ideas */}
            <div>
              <div className="upper" style={{ marginBottom: 10 }}>Идеи ремейков</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {ideas.map((idea, i) => (
                  <div key={i} style={{ display: 'flex', gap: 11, alignItems: 'flex-start', padding: '11px 14px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--fill-1)' }}>
                    <span style={{ width: 22, height: 22, borderRadius: 7, flex: '0 0 auto', display: 'grid', placeItems: 'center', background: 'var(--accent-soft)', color: 'var(--accent-2)', fontSize: 11, fontWeight: 700 }}>{i + 1}</span>
                    <span style={{ fontSize: 13, lineHeight: 1.45 }}>{idea}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Transcript excerpt */}
            <div>
              <div className="upper" style={{ marginBottom: 10 }}>Транскрипт · фрагмент</div>
              <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.6, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--fill-1)' }}>
                «Сразу к делу — за неделю собрал всё по {v.prod || 'этой теме'}. Главное, что зашло… а в конце покажу, как повторить за вечер. Ставь лайк, артикул в описании.»
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
