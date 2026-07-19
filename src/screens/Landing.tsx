// Landing.tsx — public marketing site. From dark-landing.jsx.

import { useState } from 'react'
import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { fmt } from '@/lib/format'
import { useAuth } from '@/lib/auth'
import { CREATORS, TIERS, VIDEOS } from '@/data'
import { Av, AreaChart, ChromeSmip, Ic, ParseStatus, Plat, PLAT_GLYPH, PLAT_MAP, SmipLogo, SmipWord, Spark, VideoMini } from '@/components/ui'
import type { ParseState } from '@/lib/format'

export function Landing() {
  const navigate = useNavigate()
  const { loginDemo } = useAuth()
  const demo = () => {
    loginDemo()
    navigate('/app/dashboard')
  }
  return (
    <div className="dk dk-scroll" style={{ background: 'var(--bg)' }}>
      <div style={{ position: 'sticky', top: 24, zIndex: 50, display: 'flex', justifyContent: 'center', paddingTop: 24, pointerEvents: 'none' }}>
        <div className="navpill" style={{ pointerEvents: 'auto' }}>
          <span className="close" onClick={() => navigate('/')}>
            <SmipLogo size={20} />
          </span>
          <span className="item active">Продукт</span>
          <span className="item">Возможности</span>
          <span className="item">Тарифы</span>
          <span className="item" onClick={demo}>
            Демо
          </span>
          <span className="cta" onClick={() => navigate('/signup')}>
            Попробовать <Ic n="arrow" size={12} />
          </span>
        </div>
      </div>

      <Hero />
      <PlatformsBand />
      <Problem />
      <Solution />
      <AddCreatorBlock />
      <ProfileBlock />
      <VideosBlock />
      <Audience />
      <FeatureGrid />
      <DataLensBlock />
      <Testimonials />
      <StatsBand />
      <Pricing />
      <Faq />
      <FinalCTA />
      <Foot />
    </div>
  )
}

// ── Hero ─────────────────────────────────────────────────────────────────────
function Hero() {
  const navigate = useNavigate()
  const { loginDemo } = useAuth()
  const demo = () => {
    loginDemo()
    navigate('/app/dashboard')
  }
  return (
    <section style={{ position: 'relative', padding: '140px 80px 50px', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: '58%', top: -280, width: 1150, height: 1150, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(143,224,206,0.22), transparent 70%)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', left: '-10%', top: 120, width: 720, height: 720, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(92,207,181,0.12), transparent 70%)', pointerEvents: 'none' }} />

      <div style={{ maxWidth: 1380, margin: '0 auto', display: 'grid', gridTemplateColumns: '1.05fr 0.95fr', gap: 56, alignItems: 'center' }}>
        <div>
          <div className="chip" style={{ marginBottom: 26 }}>
            <span className="dot" style={{ background: 'var(--accent)' }} />
            <span>Платформа для контент-команд и контент-ферм</span>
          </div>
          <h1 className="disp" style={{ fontSize: 72, lineHeight: 0.96, letterSpacing: '-0.04em' }}>
            Поймите, какие
            <br />
            креаторы и ролики
            <br />
            <span className="grad-teal">реально работают</span>
          </h1>
          <p style={{ fontSize: 17, color: 'var(--ink-3)', maxWidth: 520, marginTop: 26, lineHeight: 1.55 }}>
            SMIP собирает креаторов, ролики и social-метрики со всех площадок в один кабинет — вы сразу видите, кто растёт, кто просел и кто требует внимания.
          </p>
          <div style={{ display: 'flex', gap: 12, marginTop: 34 }}>
            <button className="btn primary lg" onClick={() => navigate('/signup')}>
              Попробовать <Ic n="arrow" size={14} />
            </button>
            <button className="btn lg ghost" onClick={demo}>
              <Ic n="play" size={12} /> Посмотреть демо
            </button>
          </div>
          <div style={{ marginTop: 22, fontSize: 12, color: 'var(--ink-4)' }}>7 дней бесплатно · без карты · добавление по ссылке</div>
        </div>

        <OrbitInfographic />
      </div>

      <div style={{ textAlign: 'center', marginTop: 80 }}>
        <div className="upper" style={{ marginBottom: 18 }}>
          Так выглядит рабочий кабинет
        </div>
      </div>
      <HeroMock />

      <div style={{ marginTop: 60, display: 'flex', gap: 48, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', opacity: 0.55 }}>
        <span className="upper">Команды на SMIP</span>
        {['SEASILK', 'STONE&WASH', 'MARINA', 'LAVKA', 'PRO X', 'NORD MEDIA'].map((b) => (
          <span key={b} style={{ fontSize: 17, fontWeight: 500, letterSpacing: '-0.01em' }}>
            {b}
          </span>
        ))}
      </div>
    </section>
  )
}

function Star({ s = 16, style }: { s?: number; style?: CSSProperties }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="var(--accent)" style={style}>
      <path d="M12 1l2.2 6.3L20.5 9.5l-6.3 2.2L12 18l-2.2-6.3L3.5 9.5l6.3-2.2z" />
    </svg>
  )
}

function PlatBubble({ p, x, y, size = 64, delay = 0, cls = 'floaty' }: { p: string; x: string; y: string; size?: number; delay?: number; cls?: string }) {
  return (
    <div className={'orbit-bubble ' + cls} style={{ left: x, top: y, width: size, height: size, transform: 'translate(-50%,-50%)', animationDelay: delay + 's' }}>
      <span className="plat lg" style={{ width: size * 0.5, height: size * 0.5, borderRadius: size * 0.18, background: PLAT_MAP[p].bg }}>
        {PLAT_GLYPH[p] ? PLAT_GLYPH[p](size * 0.3) : p}
      </span>
    </div>
  )
}

function MetricBubble({ v, l, x, y, delay = 0, cls = 'floatx', accent }: { v: string; l: string; x: string; y: string; delay?: number; cls?: string; accent?: boolean }) {
  return (
    <div
      className={'orbit-bubble ' + cls}
      style={{ left: x, top: y, transform: 'translate(-50%,-50%)', padding: '12px 16px', borderRadius: 16, display: 'block', animationDelay: delay + 's', background: accent ? 'linear-gradient(155deg, var(--accent) 0%, var(--accent-2) 100%)' : 'var(--surface-solid)', borderColor: accent ? 'rgba(255,255,255,0.35)' : 'var(--line-2)', boxShadow: accent ? '0 16px 36px -10px rgba(92,207,181,0.55), inset 0 1px 0 rgba(255,255,255,0.4)' : undefined }}
    >
      <div className="num" style={{ fontFamily: 'var(--ff-display)', fontSize: 22, letterSpacing: '-0.03em', lineHeight: 1, color: accent ? '#06231D' : 'var(--ink)' }}>
        {v}
      </div>
      <div style={{ fontSize: 11, marginTop: 4, color: accent ? 'rgba(6,35,29,0.7)' : 'var(--ink-4)' }}>{l}</div>
    </div>
  )
}

function OrbitInfographic() {
  return (
    <div className="orbit-wrap">
      <div className="orbit-ring" />
      <div className="orbit-ring dashed" style={{ inset: '14%' }} />
      <div className="orbit-ring" style={{ inset: '28%' }} />

      <div className="orbit-spin" style={{ position: 'absolute', inset: 0 }}>
        <div className="orbit-dot" style={{ left: '50%', top: '-1%', transform: 'translate(-50%,-50%)' }} />
        <div className="orbit-dot" style={{ left: '99%', top: '50%', transform: 'translate(-50%,-50%)', background: 'var(--ink-3)', width: 8, height: 8 }} />
      </div>
      <div className="orbit-spin-rev" style={{ position: 'absolute', inset: '14%' }}>
        <div className="orbit-dot" style={{ left: '8%', top: '20%', width: 8, height: 8, background: 'var(--accent-2)' }} />
      </div>

      <div className="orbit-glow" />
      <div className="orbit-core">
        <SmipLogo size={46} />
        <div style={{ marginTop: 2 }}>
          <SmipWord height={15} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="dot" style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--accent)', display: 'inline-block', animation: 'pulsedot 2s ease-in-out infinite' }} />
          <span style={{ fontSize: 11, color: 'var(--ink-4)' }}>обновляет данные</span>
        </div>
      </div>

      <PlatBubble p="TT" x="50%" y="3%" size={66} delay={0} />
      <PlatBubble p="YT" x="92%" y="30%" size={58} delay={1.2} />
      <PlatBubble p="IG" x="86%" y="76%" size={62} delay={0.6} cls="floatx" />
      <PlatBubble p="VK" x="16%" y="80%" size={56} delay={1.8} />
      <PlatBubble p="TH" x="8%" y="36%" size={60} delay={0.3} cls="floatx" />

      <MetricBubble v="+24K" l="подписчиков / нед" x="22%" y="10%" delay={0.4} />
      <MetricBubble v="7,2%" l="ER" x="96%" y="54%" delay={1.1} accent />
      <MetricBubble v="38,4M" l="просмотров" x="70%" y="96%" delay={0.8} />

      <Star s={20} style={{ position: 'absolute', left: '4%', top: '64%', animation: 'pulsedot 3s ease-in-out infinite' }} />
      <Star s={14} style={{ position: 'absolute', left: '64%', top: '14%', animation: 'pulsedot 2.4s ease-in-out infinite', animationDelay: '0.5s' }} />
      <Star s={16} style={{ position: 'absolute', left: '40%', top: '92%', animation: 'pulsedot 2.8s ease-in-out infinite', animationDelay: '1s' }} />
    </div>
  )
}

function HeroMock() {
  return (
    <div className="glass" style={{ maxWidth: 1480, margin: '72px auto 0', padding: 0, overflow: 'hidden', textAlign: 'left' }}>
      <div style={{ height: 38, display: 'flex', alignItems: 'center', gap: 6, padding: '0 16px', borderBottom: '1px solid var(--line)', background: 'var(--bg-2)' }}>
        <div style={{ width: 10, height: 10, borderRadius: 999, background: '#FF5F57' }} />
        <div style={{ width: 10, height: 10, borderRadius: 999, background: '#FEBC2E' }} />
        <div style={{ width: 10, height: 10, borderRadius: 999, background: '#28C840' }} />
        <div className="num" style={{ flex: 1, textAlign: 'center', fontSize: 11, color: 'var(--ink-4)' }}>
          app.smip.ru / dashboard
        </div>
      </div>

      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="kpi" style={{ borderRadius: 16 }}>
          {(
            [
              ['Креаторы', '142'],
              ['Подписчики', '14,2M'],
              ['Ролики', '1 248'],
              ['Просмотры', '38,4M'],
              ['Ср. ER', '6,1%'],
              ['Сегодня', '+11', true],
            ] as Array<[string, string, boolean?]>
          ).map(([l, v, f]) => (
            <div className={'kpi-cell' + (f ? ' featured' : '')} key={l} style={{ padding: '14px 18px' }}>
              <div className="l">{l}</div>
              <div className="v" style={{ fontSize: 24 }}>
                {v}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 16 }}>
          <div className="solid" style={{ padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>Рост просмотров</div>
                <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                  все площадки · 30 дней
                </div>
              </div>
              <span className="chip good">
                <span className="dot" />
                +18%
              </span>
            </div>
            <div className="dispn" style={{ fontSize: 40 }}>
              38,4M
            </div>
            <Spark data={[4, 5, 4, 6, 7, 6, 9, 11, 10, 13, 12, 15, 18, 17, 20, 22, 21, 25, 28, 30, 34, 38]} h={80} />
          </div>
          <div className="solid" style={{ padding: 22 }}>
            <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 14 }}>Топ креаторов</div>
            {CREATORS.slice(0, 4).map((c, i) => (
              <div key={c.h} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
                <Av name={c.name} size={28} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 500 }}>{c.name}</div>
                  <div className="num" style={{ fontSize: 10, color: 'var(--ink-4)' }}>
                    {fmt(c.followers)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 3 }}>
                  {c.plats.slice(0, 2).map((p) => (
                    <Plat key={p} p={p} />
                  ))}
                </div>
                <span className="num good" style={{ fontSize: 11 }}>
                  {c.growth}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
          {VIDEOS.slice(0, 2).map((v, i) => (
            <div key={i} className="hero-vrow">
              <span className="hero-vrow-plat">
                <Plat p={v.pl} />
              </span>
              <span className="hero-vrow-title">{v.ti}</span>
              <span className="num hero-vrow-views">{fmt(v.views)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function PlatformsBand() {
  const items: Array<[string, string, string]> = [
    ['TT', 'TikTok', 'Ролики, лайки, ER'],
    ['YT', 'YouTube', 'Видео, Shorts, подписки'],
    ['IG', 'Instagram', 'Reels, охваты'],
    ['VK', 'VK Видео', 'Клипы и сообщества'],
    ['TH', 'Threads', 'Посты и вовлечённость'],
  ]
  return (
    <section style={{ padding: '40px 80px 20px' }}>
      <div style={{ maxWidth: 1380, margin: '0 auto', textAlign: 'center' }}>
        <div className="upper" style={{ marginBottom: 28 }}>
          Все площадки в одном кабинете
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14 }}>
          {items.map(([p, n, s]) => (
            <div key={p} className="solid" style={{ padding: '22px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
              <Plat p={p} lg />
              <div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{n}</div>
                <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                  {s}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Problem() {
  return (
    <section className="section" style={{ paddingTop: 80, paddingBottom: 80 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 80, alignItems: 'flex-end', maxWidth: 1380, margin: '0 auto' }}>
        <div>
          <div className="upper" style={{ marginBottom: 22 }}>
            01 — Проблема
          </div>
          <h2 className="disp" style={{ fontSize: 60, maxWidth: '16ch' }}>
            Когда креаторов много, <span className="it muted">ручная сверка ломается</span>
          </h2>
        </div>
        <div style={{ fontSize: 15, color: 'var(--ink-3)', maxWidth: '50ch', lineHeight: 1.55, paddingBottom: 8 }}>
          Контент живёт в нескольких сетях, ролики идут постоянно, а менеджеру нужно быстро понимать: кто активен, кто обновился, где появились новые видео и где метрики уже просели.
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, maxWidth: 1380, margin: '56px auto 0' }}>
        {(
          [
            ['Ссылки разбросаны', 'Профили в одном файле, ссылки в другом, метрики — нигде.'],
            ['Часы на ручную сверку', 'Менеджер вручную сводит площадки, ролики и креаторов.'],
            ['Нет единой картины', 'Непонятно, что обновилось сегодня и где новые видео.'],
            ['Активность ≠ результат', 'Креаторы отчитываются роликами и просмотрами, а не динамикой.'],
            ['Видео сложно обработать', 'Ролики есть, но открыть и оценить каждый — долго.'],
            ['Сухие дашборды', 'BI-панели не связаны с контентом и людьми.'],
          ] as Array<[string, string]>
        ).map((c, i) => (
          <div key={i} className="solid" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="num" style={{ fontSize: 12, color: 'var(--ink-4)' }}>
              {String(i + 1).padStart(2, '0')}
            </div>
            <div style={{ fontSize: 17, fontWeight: 500 }}>{c[0]}</div>
            <div style={{ fontSize: 13, color: 'var(--ink-3)', lineHeight: 1.5 }}>{c[1]}</div>
          </div>
        ))}
      </div>
    </section>
  )
}

function UrlDemo() {
  return (
    <div style={{ background: 'var(--surface-solid)', borderRadius: 14, border: '1px solid var(--line)', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ height: 40, borderRadius: 10, border: '1px solid var(--line-2)', display: 'flex', alignItems: 'center', padding: '0 14px', gap: 8, background: 'var(--surface-3)' }}>
        <Ic n="link" size={13} />
        <span className="num" style={{ fontSize: 12, color: 'var(--ink-2)' }}>
          tiktok.com/@dimaloseff
        </span>
        <span style={{ flex: 1 }} />
        <span className="ps ok">
          <span className="dot" />
          TikTok
        </span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {Object.keys(PLAT_MAP).map((p) => (
          <span key={p} className="chip" style={{ height: 26 }}>
            <Plat p={p} />
          </span>
        ))}
      </div>
    </div>
  )
}
function ParseDemo() {
  return (
    <div style={{ background: 'var(--surface-solid)', borderRadius: 14, border: '1px solid var(--line)', padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {(
        [
          ['TikTok', 'ok', '248 роликов'],
          ['YouTube', 'ok', '86 роликов'],
          ['Threads', 'parsing', 'собираем…'],
        ] as Array<[string, ParseState, string]>
      ).map(([n, st, s]) => (
        <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <span style={{ flex: 1, color: 'var(--ink-2)' }}>{n}</span>
          <span className="muted" style={{ fontSize: 11 }}>
            {s}
          </span>
          <ParseStatus s={st} t={st === 'ok' ? 'Готово' : 'Парсинг'} />
        </div>
      ))}
      <div className="prog" style={{ marginTop: 4 }}>
        <div style={{ width: '66%' }} />
      </div>
    </div>
  )
}
function ManageDemo() {
  return (
    <div style={{ background: 'var(--surface-solid)', borderRadius: 14, border: '1px solid var(--line)', padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {CREATORS.slice(0, 3).map((c) => (
        <div key={c.h} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Av name={c.name} size={28} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 500 }}>{c.name}</div>
            <div className="num" style={{ fontSize: 10, color: 'var(--ink-4)' }}>
              {fmt(c.followers)} · {c.er}
            </div>
          </div>
          <ParseStatus s={c.status} t={c.status === 'ok' ? 'OK' : undefined} />
        </div>
      ))}
    </div>
  )
}

function Solution() {
  const steps = [
    { n: '01', h: 'Добавьте по ссылке', t: 'Вставьте URL профиля или ролика. SMIP определит площадку и начнёт парсинг.', demo: <UrlDemo /> },
    { n: '02', h: 'Дождитесь парсинга', t: 'Посмотрите найденные ролики и метрики по каждой площадке.', demo: <ParseDemo /> },
    { n: '03', h: 'Управляйте из кабинета', t: 'Креаторы, ролики и статусы — в одном месте. Видно, что обновилось.', demo: <ManageDemo /> },
  ]
  return (
    <section className="section" style={{ paddingTop: 60 }}>
      <div style={{ maxWidth: 1380, margin: '0 auto' }}>
        <div className="upper" style={{ marginBottom: 18 }}>
          02 — Решение
        </div>
        <h2 className="disp" style={{ fontSize: 60, maxWidth: '18ch' }}>
          Один кабинет для креаторов, <span className="muted">роликов и команды</span>
        </h2>
        <p style={{ fontSize: 15, color: 'var(--ink-3)', maxWidth: '56ch', marginTop: 22, lineHeight: 1.55 }}>
          SMIP объединяет креаторов, social-профили, видео, метрики и статусы обновления в одном менеджерском пространстве.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginTop: 56 }}>
          {steps.map((s) => (
            <div key={s.n} className="glass" style={{ padding: 0, display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '24px 24px 0', display: 'flex', alignItems: 'center', gap: 14 }}>
                <div className="num" style={{ fontSize: 12, color: 'var(--ink-4)' }}>
                  ШАГ {s.n}
                </div>
                <div style={{ height: 1, flex: 1, background: 'var(--line)' }} />
              </div>
              <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 className="disp" style={{ fontSize: 26 }}>
                  {s.h}
                </h3>
                <p style={{ fontSize: 14, color: 'var(--ink-3)', lineHeight: 1.5 }}>{s.t}</p>
              </div>
              <div style={{ padding: 16, paddingTop: 0 }}>{s.demo}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function AddCreatorBlock() {
  const navigate = useNavigate()
  return (
    <section className="section" style={{ paddingTop: 80, paddingBottom: 80 }}>
      <div style={{ maxWidth: 1380, margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: 80, alignItems: 'center' }}>
        <div>
          <div className="upper" style={{ marginBottom: 18 }}>
            03 — Добавление креатора
          </div>
          <h2 className="disp" style={{ fontSize: 56, maxWidth: '15ch' }}>
            Проще, чем <span className="it muted">заполнить таблицу</span>
          </h2>
          <p style={{ fontSize: 15, color: 'var(--ink-3)', maxWidth: '44ch', marginTop: 22, lineHeight: 1.55 }}>
            Вставьте ссылку на профиль или ролик. SMIP определит площадку, спарсит публичные метрики и объединит дубли в одного креатора.
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: '26px 0 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {['Авто-определение площадки по URL', 'Объединение дублей в один профиль', 'Подменные артикулы (для будущего WB-слоя)', 'Парсинг стартует за секунды'].map((t) => (
              <li key={t} style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 14, color: 'var(--ink-2)' }}>
                <span style={{ width: 22, height: 22, borderRadius: 999, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'grid', placeItems: 'center' }}>
                  <Ic n="check" size={11} sw={2} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="glass" style={{ padding: 32 }}>
          <div className="upper" style={{ marginBottom: 14 }}>
            Добавить креатора
          </div>
          <div className="url-big">
            <Ic n="link" size={18} />
            <span className="typed">https://tiktok.com/@dimaloseff</span>
            <span style={{ flex: 1 }} />
            <span className="ps ok">
              <span className="dot" />
              TikTok
            </span>
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            Платформа определится автоматически
          </div>
          <div style={{ marginTop: 20, padding: 18, background: 'var(--surface-solid)', borderRadius: 14, border: '1px solid var(--line)', display: 'flex', gap: 14, alignItems: 'center' }}>
            <Av name="Дима Лосев" size={48} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 500 }}>Дима Лосев</div>
              <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 12 }}>
                <span>
                  <b className="num">1,12M</b> <span className="muted">подп.</span>
                </span>
                <span>
                  <b className="num">7,2%</b> <span className="muted">ER</span>
                </span>
                <span>
                  <b className="num">342</b> <span className="muted">ролика</span>
                </span>
              </div>
            </div>
            <span className="chip accent">
              <Ic n="sparkle" size={10} />
              96%
            </span>
          </div>
          <button className="btn primary lg" style={{ width: '100%', justifyContent: 'center', marginTop: 18 }} onClick={() => navigate('/signup')}>
            Добавить и запустить <Ic n="arrow" size={14} />
          </button>
        </div>
      </div>
    </section>
  )
}

function ProfileBlock() {
  return (
    <section className="section" style={{ paddingTop: 60, paddingBottom: 80 }}>
      <div style={{ maxWidth: 1380, margin: '0 auto', display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 80, alignItems: 'center' }}>
        <div className="glass" style={{ padding: 28 }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 22 }}>
            <Av name="Анна Краснова" size={64} />
            <div style={{ flex: 1 }}>
              <div className="disp" style={{ fontSize: 28 }}>
                Анна Краснова
              </div>
              <div className="num" style={{ fontSize: 12, color: 'var(--ink-4)', marginTop: 2 }}>
                @anna.krasnova · Бьюти · Лайфстайл
              </div>
            </div>
            <ParseStatus s="ok" t="Обновлено 12 мин" />
          </div>
          <div className="mgrid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            {(
              [
                ['Подписчики', '480K', '+1,7%'],
                ['Просмотры', '3,2M', '+34%'],
                ['Лайки', '312K', '+12%'],
                ['Комментарии', '21,8K', '+8%'],
                ['Репосты', '9,4K', '+18%'],
                ['Ср. ER', '5,8%', '+0,4пп'],
              ] as Array<[string, string, string]>
            ).map(([l, v, d]) => (
              <div className="mcell" key={l}>
                <div className="l">{l}</div>
                <div className="v" style={{ fontSize: 22 }}>
                  {v}
                </div>
                <div className="d up">↗ {d}</div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 16 }}>
            {['YT', 'IG', 'TT'].map((p) => (
              <span key={p} className="chip solid" style={{ height: 28 }}>
                <Plat p={p} />
                {PLAT_MAP[p].name}
              </span>
            ))}
          </div>
        </div>
        <div>
          <div className="upper" style={{ marginBottom: 18 }}>
            04 — Страница креатора
          </div>
          <h2 className="disp" style={{ fontSize: 56, maxWidth: '14ch' }}>
            Одна страница <span className="it muted">вместо отчётов</span>
          </h2>
          <p style={{ fontSize: 15, color: 'var(--ink-3)', maxWidth: '44ch', marginTop: 22, lineHeight: 1.55 }}>
            Главная рабочая карточка менеджера: подписчики и рост, просмотры, лайки, комментарии, репосты и ER — суммарно и по каждой площадке. Плюс последние видео и статус обновления.
          </p>
        </div>
      </div>
    </section>
  )
}

function VideosBlock() {
  return (
    <section className="section" style={{ paddingTop: 60, paddingBottom: 80 }}>
      <div style={{ maxWidth: 1380, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 48 }}>
          <div>
            <div className="upper" style={{ marginBottom: 18 }}>
              05 — Ролики
            </div>
            <h2 className="disp" style={{ fontSize: 56, maxWidth: '16ch' }}>
              Видео должны быть <span className="it muted">видны</span>
            </h2>
          </div>
          <p style={{ fontSize: 15, color: 'var(--ink-3)', maxWidth: '40ch', lineHeight: 1.55 }}>
            Лента с превью, площадкой, метриками и статусом — менеджер сразу видит, что вышло и что стоит открыть.
          </p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
          {VIDEOS.slice(0, 4).map((v, i) => (
            <VideoMini key={i} v={v} />
          ))}
        </div>
      </div>
    </section>
  )
}

function DataLensBlock() {
  const navigate = useNavigate()
  return (
    <section className="section" style={{ paddingTop: 60, paddingBottom: 80 }}>
      <div className="glass" style={{ maxWidth: 1380, margin: '0 auto', padding: 48, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 56, alignItems: 'center' }}>
        <div>
          <div className="upper" style={{ marginBottom: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
            06 — DataLens{' '}
            <span className="chip" style={{ height: 22, fontSize: 11 }}>
              add-on · +6 900 ₽/мес
            </span>
          </div>
          <h2 className="disp" style={{ fontSize: 52, maxWidth: '15ch' }}>
            Расширенная <span className="it muted">аналитика</span> для глубоких отчётов
          </h2>
          <p style={{ fontSize: 15, color: 'var(--ink-3)', maxWidth: '44ch', marginTop: 22, lineHeight: 1.55 }}>
            Когда нужно копнуть глубже — DataLens подключается отдельным add-on к любому тарифу. Не первый экран и не вместо дашборда: продвинутый слой с понятным статусом подключения.
          </p>
          <button className="btn lg ghost" style={{ marginTop: 24 }} onClick={() => navigate('/app/datalens')}>
            Узнать про DataLens <Ic n="arrow" size={14} />
          </button>
        </div>
        <div className="solid" style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>Охват по неделям</div>
            <span className="chip good">
              <span className="dot" />
              +22%
            </span>
          </div>
          <Spark data={[12, 14, 13, 16, 18, 17, 22, 24, 21, 26, 28, 27, 32, 34, 36, 40, 38, 42, 46, 52]} h={120} fill />
          <div className="legend" style={{ marginTop: 18 }}>
            <span>
              <i style={{ background: '#FF0050' }} />
              TikTok 41%
            </span>
            <span>
              <i style={{ background: '#FF0033' }} />
              YouTube 34%
            </span>
            <span>
              <i style={{ background: '#DD2A7B' }} />
              Instagram 18%
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}

function Audience() {
  const cards = [
    { ic: 'users', t: 'Контент-команды', d: 'Бренды и SMM-команды, которые ведут пул креаторов и хотят видеть результат, а не таблицы.', pts: ['10–50 креаторов', 'Дашборд и алерты', 'Совместная работа'] },
    { ic: 'layers', t: 'Контент-фермы', d: 'Студии, выпускающие десятки роликов в неделю на множестве аккаунтов.', pts: ['До 200 креаторов', 'Безлимитный парсинг', 'Мульти-workspace'], featured: true },
    { ic: 'target', t: 'MCN и агентства', d: 'Сети, управляющие креаторами клиентов с отдельными кабинетами и отчётами.', pts: ['Кабинет креатора', 'DataLens-отчёты', 'SLA и поддержка'] },
  ]
  return (
    <section className="section" style={{ paddingTop: 80, paddingBottom: 80 }}>
      <div style={{ maxWidth: 1380, margin: '0 auto' }}>
        <div className="upper" style={{ marginBottom: 18 }}>
          Для кого
        </div>
        <h2 className="disp" style={{ fontSize: 56, maxWidth: '18ch' }}>
          От первого креатора <span className="it muted">до контент-фермы</span>
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginTop: 48 }}>
          {cards.map((c) => (
            <div key={c.t} className={c.featured ? 'glass' : 'solid'} style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 16, border: c.featured ? '1px solid var(--line-3)' : undefined }}>
              <div style={{ width: 48, height: 48, borderRadius: 13, background: c.featured ? 'var(--accent)' : 'var(--fill-1)', color: c.featured ? '#0A1100' : 'var(--ink-2)', display: 'grid', placeItems: 'center' }}>
                <Ic n={c.ic} size={22} />
              </div>
              <h3 className="disp" style={{ fontSize: 26 }}>
                {c.t}
              </h3>
              <p style={{ fontSize: 14, color: 'var(--ink-3)', lineHeight: 1.5 }}>{c.d}</p>
              <div style={{ height: 1, background: 'var(--line)', margin: '4px 0' }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {c.pts.map((p) => (
                  <span key={p} style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 13, color: 'var(--ink-2)' }}>
                    <span style={{ width: 20, height: 20, borderRadius: 999, background: 'var(--fill-2)', display: 'grid', placeItems: 'center', flex: '0 0 auto' }}>
                      <Ic n="check" size={10} sw={2} />
                    </span>
                    {p}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function FeatureGrid() {
  const navigate = useNavigate()
  const feats: Array<[string, string, string]> = [
    ['link', 'Добавление по ссылке', 'Вставьте URL — площадка определится, метрики спарсятся.'],
    ['refresh', 'Авто-обновление', 'Ежедневный синк с понятным статусом по каждой площадке.'],
    ['chart', 'Social-метрики', 'Подписчики, просмотры, лайки, комментарии, репосты, ER.'],
    ['layers', 'Мульти-платформенность', 'Один креатор — все его сети в едином профиле.'],
    ['alert', 'Алерты и внимание', 'Отток, ошибки парсинга и устаревшие данные — на виду.'],
    ['video', 'Лента роликов', 'Превью, метрики и статус по каждому видео.'],
    ['target', 'План и факт', 'Личный план на месяц для каждого креатора — и реальный прогресс.'],
    ['sparkle', 'Новое сегодня', 'Сразу видно, что вышло и что обновилось за день.'],
  ]
  return (
    <section className="section" style={{ paddingTop: 40, paddingBottom: 80 }}>
      <div style={{ maxWidth: 1380, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 48, flexWrap: 'wrap', gap: 20 }}>
          <div>
            <div className="upper" style={{ marginBottom: 18 }}>
              Возможности
            </div>
            <h2 className="disp" style={{ fontSize: 56, maxWidth: '16ch' }}>
              Всё, что нужно <span className="it muted">контент-менеджеру</span>
            </h2>
          </div>
          <button className="btn lg ghost" onClick={() => navigate('/signup')}>
            Полный список <Ic n="arrow" size={14} />
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, background: 'var(--line)', borderRadius: 20, overflow: 'hidden', border: '1px solid var(--line)' }}>
          {feats.map(([ic, t, d]) => (
            <div key={t} style={{ background: 'var(--surface-solid)', padding: 26, display: 'flex', flexDirection: 'column', gap: 14, minHeight: 180 }}>
              <div style={{ width: 40, height: 40, borderRadius: 11, background: 'var(--fill-1)', color: 'var(--accent-2)', display: 'grid', placeItems: 'center' }}>
                <Ic n={ic} size={18} />
              </div>
              <div style={{ fontSize: 15, fontWeight: 500 }}>{t}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.5 }}>{d}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Testimonials() {
  const quotes = [
    { q: 'Раньше сводили креаторов в трёх таблицах. Теперь открыл кабинет — и сразу видно, кто вырос, а у кого отвалился аккаунт.', n: 'Марина Лебедева', r: 'Head of Content, SeaSilk' },
    { q: 'Парсинг по ссылке — это то, чего не хватало. Заводим креатора за минуту, без ручного копирования метрик.', n: 'Игорь Соколов', r: 'Продюсер, Nord Media' },
    { q: 'Статусы обновления спасают: видно, где данные свежие, а где надо переподключить площадку.', n: 'Алина Веденеева', r: 'SMM-lead, Lavka' },
  ]
  return (
    <section className="section" style={{ paddingTop: 40, paddingBottom: 80 }}>
      <div style={{ maxWidth: 1380, margin: '0 auto' }}>
        <div className="upper" style={{ marginBottom: 18 }}>
          Отзывы команд
        </div>
        <h2 className="disp" style={{ fontSize: 56, maxWidth: '16ch' }}>
          Контент-команды <span className="it muted">уже считают иначе</span>
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginTop: 48 }}>
          {quotes.map((t, i) => (
            <div key={i} className="solid" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div style={{ display: 'flex', gap: 2 }}>
                {Array.from({ length: 5 }).map((_, j) => (
                  <span key={j} style={{ color: 'var(--accent)' }}>
                    <Ic n="sparkle" size={13} />
                  </span>
                ))}
              </div>
              <p style={{ fontSize: 16, lineHeight: 1.5, fontFamily: 'var(--ff-display)', fontWeight: 400, color: 'var(--ink)' }}>«{t.q}»</p>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 'auto' }}>
                <Av name={t.n} size={40} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{t.n}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {t.r}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function StatsBand() {
  const stats: Array<[string, string]> = [
    ['142+', 'команд на платформе'],
    ['38М', 'роликов спарсено'],
    ['6', 'соцсетей в одном месте'],
    ['< 1 мин', 'на добавление креатора'],
  ]
  return (
    <section style={{ padding: '40px 80px' }}>
      <div className="glass" style={{ maxWidth: 1380, margin: '0 auto', padding: '48px 40px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0 }}>
        {stats.map(([v, l], i) => (
          <div key={l} style={{ textAlign: 'center', padding: '0 24px', borderLeft: i ? '1px solid var(--line)' : 'none' }}>
            <div className="dispn chrome" style={{ fontSize: 64 }}>
              {v}
            </div>
            <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>
              {l}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function Pricing() {
  const navigate = useNavigate()
  // single source of truth (volume-based model) — same TIERS the cabinet bills on
  const tiers = TIERS.map((t) => ({
    n: t.n,
    pr: t.pr,
    m: t.m,
    sub: t.sub,
    cta: t.cta,
    featured: t.featured,
    badge: t.badge,
    feats: t.q.map(([l, v]) => `${l}: ${v}`),
  }))
  return (
    <section style={{ position: 'relative', padding: '110px 40px 70px', overflow: 'hidden' }}>
      <div style={{ textAlign: 'center', marginBottom: 8 }}>
        <span className="chip">
          <span className="dot" style={{ background: 'var(--ink-3)' }} />
          Тарифы
        </span>
      </div>
      <div style={{ position: 'relative', maxWidth: 1380, margin: '0 auto' }}>
        <div className="behind-text" style={{ top: 0, fontSize: 300, color: 'var(--ink)', opacity: 0.95 }}>
          Тарифы
        </div>
        <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, paddingTop: 150, paddingBottom: 40 }}>
          {tiers.map((t) => (
            <div
              key={t.n}
              style={{
                position: 'relative',
                padding: 26,
                borderRadius: 24,
                background: 'var(--glass-strong)',
                backdropFilter: 'blur(40px) saturate(140%)',
                WebkitBackdropFilter: 'blur(40px) saturate(140%)',
                border: '1px solid ' + (t.featured ? 'var(--accent)' : 'var(--line-2)'),
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
                minHeight: 460,
                boxShadow: t.featured ? '0 30px 80px -20px rgba(0,0,0,0.8), inset 0 1px 0 rgba(255,255,255,0.08)' : '0 20px 60px -20px rgba(0,0,0,0.6)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ fontSize: 13, color: 'var(--ink-3)', fontWeight: 500 }}>Тариф «{t.n}»</div>
                {t.featured && <span className="chip accent" style={{ height: 20, fontSize: 10 }}>Рекомендуем</span>}
                {t.badge && <span className="chip" style={{ height: 20, fontSize: 10 }}>{t.badge}</span>}
              </div>
              <div>
                <div className="dispn" style={{ fontSize: 42, letterSpacing: '-0.04em' }}>
                  {t.pr}
                  <span style={{ color: 'var(--ink-4)', fontSize: 22 }}>{t.m || ''}</span>
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                  {t.sub}
                </div>
              </div>
              <div style={{ height: 1, background: 'var(--line)' }} />
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {t.feats.map((f) => (
                  <li key={f} style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 14, color: 'var(--ink-2)' }}>
                    <span style={{ width: 24, height: 24, borderRadius: 999, background: 'var(--fill-2)', display: 'grid', placeItems: 'center', flex: '0 0 auto' }}>
                      <Ic n="check" size={11} sw={2} />
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
              <div style={{ marginTop: 'auto' }}>
                <button className={'btn lg ' + (t.featured ? 'primary' : '')} style={{ width: '100%', justifyContent: 'center' }} onClick={() => navigate('/signup')}>
                  {t.cta} <Ic n="arrow" size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: 'relative', maxWidth: 1380, margin: '0 auto 26px', padding: '0 8px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 24, alignItems: 'center', padding: '24px 30px', borderRadius: 20, border: '1px solid var(--line-2)', background: 'var(--glass-strong)', backdropFilter: 'blur(40px) saturate(140%)', WebkitBackdropFilter: 'blur(40px) saturate(140%)' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <span style={{ width: 48, height: 48, borderRadius: 13, display: 'grid', placeItems: 'center', background: 'var(--accent-soft)', color: 'var(--accent-2)', flex: '0 0 auto' }}>
              <Ic n="chart" size={22} />
            </span>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ fontSize: 16, fontWeight: 600 }}>DataLens</div>
                <span className="chip" style={{ height: 22, fontSize: 11 }}>
                  add-on
                </span>
              </div>
              <div className="muted" style={{ fontSize: 13, marginTop: 4, maxWidth: '60ch' }}>
                Продвинутая аналитика и клиентские дашборды — подключается отдельно к любому тарифу.
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="dispn" style={{ fontSize: 30, letterSpacing: '-0.03em' }}>
              +6 900 ₽<span className="muted" style={{ fontSize: 14 }}> / мес</span>
            </div>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', maxWidth: 1380, margin: '0 auto', padding: '0 8px' }}>
        <div style={{ width: 44, height: 26, borderRadius: 999, background: 'var(--ink)', position: 'relative', padding: 3 }}>
          <div style={{ width: 20, height: 20, borderRadius: 999, background: '#000', position: 'absolute', right: 3 }} />
        </div>
        <span style={{ fontSize: 13 }}>
          Годовая оплата <span className="chip accent" style={{ marginLeft: 6 }}>−18%</span>
        </span>
      </div>
    </section>
  )
}

function Faq() {
  const [openIdx, setOpenIdx] = useState<number | null>(0)
  const items: Array<[string, string, boolean?]> = [
    ['Как SMIP собирает метрики?', 'По публичным данным площадок. Вставляете ссылку — определяется платформа и запускается парсинг. Обновление — ежедневно, со статусом по каждой сети.', true],
    ['Какие соцсети поддерживаются?', 'TikTok, YouTube, Instagram, VK Видео, Threads и Pinterest. Один креатор объединяет все свои площадки в едином профиле. Telegram при этом — не парс-площадка, а канал доступа и уведомлений креатора.'],
    ['Нужны ли доступы и пароли креаторов?', 'Нет. Для базовых метрик достаточно публичных ссылок. Расширенная статистика — опционально, через подключение площадки.'],
    ['А что с Wildberries?', 'WB-слой (подменные артикулы, воронка продаж) появится позже. Сейчас фокус на контенте и social-метриках, место под WB уже зарезервировано.'],
    ['Есть ли кабинет для самих креаторов?', 'Да. Лёгкий портал, где креатор видит свои метрики, личный план/факт и управляет своими ссылками.'],
    ['Можно ли начать бесплатно?', 'Да — 7 дней бесплатно, без карты, до 3 креаторов. Дальше переходите на Pro или Pro+.'],
  ]
  return (
    <section className="section" style={{ paddingTop: 80, paddingBottom: 80 }}>
      <div style={{ maxWidth: 1380, margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 64, alignItems: 'flex-start' }}>
        <div style={{ position: 'sticky', top: 100 }}>
          <div className="upper" style={{ marginBottom: 18 }}>
            Вопросы
          </div>
          <h2 className="disp" style={{ fontSize: 52, maxWidth: '12ch' }}>
            Частые <span className="it muted">вопросы</span>
          </h2>
          <p style={{ fontSize: 14, color: 'var(--ink-3)', marginTop: 20, maxWidth: '34ch', lineHeight: 1.55 }}>
            Не нашли ответ? Напишите нам — поможем разобраться и покажем демо.
          </p>
          <a className="btn lg ghost" style={{ marginTop: 22 }} href="mailto:hello@smip.team?subject=Вопрос про SMIP">
            <Ic n="mail" size={14} />
            Связаться
          </a>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {items.map(([q, a], i) => {
            const open = openIdx === i
            return (
              <div key={i} style={{ borderTop: '1px solid var(--line)' }}>
                <button
                  type="button"
                  onClick={() => setOpenIdx(open ? null : i)}
                  aria-expanded={open}
                  style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '24px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, textAlign: 'left', color: 'inherit' }}
                >
                  <span className="disp" style={{ fontSize: 22 }}>
                    {q}
                  </span>
                  <span style={{ width: 30, height: 30, borderRadius: 999, border: '1px solid var(--line-2)', display: 'grid', placeItems: 'center', flex: '0 0 auto', color: 'var(--ink-2)' }}>
                    <Ic n={open ? 'cross' : 'plus'} size={14} />
                  </span>
                </button>
                {open && <p style={{ fontSize: 14, color: 'var(--ink-3)', lineHeight: 1.6, margin: '0 0 24px', maxWidth: '60ch' }}>{a}</p>}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function FinalCTA() {
  const navigate = useNavigate()
  const { loginDemo } = useAuth()
  const demo = () => {
    loginDemo()
    navigate('/app/dashboard')
  }
  return (
    <section className="section" style={{ paddingTop: 100, paddingBottom: 110, textAlign: 'center' }}>
      <div className="upper" style={{ marginBottom: 26 }}>
        Начать
      </div>
      <h2 className="disp" style={{ fontSize: 88, maxWidth: 1100, margin: '0 auto', lineHeight: 0.95 }}>
        Начните с первых <span className="chrome" style={{ fontSize: 88 }}>креаторов</span>
        <br />и увидьте результат
      </h2>
      <p style={{ fontSize: 17, color: 'var(--ink-3)', maxWidth: 560, margin: '30px auto 0', lineHeight: 1.5 }}>
        Добавьте одну ссылку, дождитесь парсинга и посмотрите все метрики креатора в первой же сессии.
      </p>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 38 }}>
        <button className="btn primary lg" onClick={() => navigate('/signup')}>
          Попробовать <Ic n="arrow" size={14} />
        </button>
        <button className="btn lg ghost" onClick={demo}>
          Посмотреть демо
        </button>
      </div>
    </section>
  )
}

function Foot() {
  const cols: Array<[string, string[]]> = [
    ['Продукт', ['Возможности', 'Тарифы', 'Что нового', 'Дорожная карта', 'Демо']],
    ['Решения', ['Контент-команды', 'Контент-фермы', 'MCN и агентства', 'Кабинет креатора']],
    ['Ресурсы', ['Документация', 'API', 'Блог', 'Гайды по парсингу', 'Поддержка']],
    ['Компания', ['О нас', 'Вакансии', 'Контакты', 'Конфиденциальность', 'Условия']],
  ]
  return (
    <footer style={{ borderTop: '1px solid var(--line)', background: 'var(--bg-2)' }}>
      <div style={{ maxWidth: 1380, margin: '0 auto', padding: '64px 80px 32px', display: 'grid', gridTemplateColumns: '1.6fr repeat(4, 1fr)', gap: 40 }}>
        <div>
          <ChromeSmip size={28} />
          <p style={{ fontSize: 13, color: 'var(--ink-3)', lineHeight: 1.55, maxWidth: '32ch', marginTop: 18 }}>
            Платформа для контент-команд: креаторы, ролики и social-метрики в одном кабинете.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
            {['TT', 'YT', 'IG', 'VK', 'TH'].map((p) => (
              <Plat key={p} p={p} lg />
            ))}
          </div>
        </div>
        {cols.map(([h, items]) => (
          <div key={h}>
            <div className="upper" style={{ marginBottom: 16 }}>
              {h}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {items.map((it) => (
                <span key={it} style={{ fontSize: 13, color: 'var(--ink-3)' }}>
                  {it}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div style={{ borderTop: '1px solid var(--line)', maxWidth: 1380, margin: '0 auto', padding: '20px 80px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div className="num" style={{ fontSize: 12, color: 'var(--ink-4)' }}>
          © SMIP, 2026 · Сделано для контент-команд в России
        </div>
        <div style={{ display: 'flex', gap: 18, fontSize: 12, color: 'var(--ink-4)' }}>
          <span>RU</span>
          <span>Статус систем · работает</span>
        </div>
      </div>
    </footer>
  )
}
