// DesignKit.tsx — design tokens + components from the live product. From dark-kit.jsx.

import type { CSSProperties, ReactNode } from 'react'
import { VIDEOS } from '@/data'
import { useToast } from '@/lib/toast'
import { AreaChart, Av, Ic, Plat, SmipLogo, SmipWord, Spark, statusChip, VideoMini } from '@/components/ui'

function KitLabel({ children }: { children: ReactNode }) {
  return (
    <div className="upper" style={{ fontSize: 11, marginBottom: 14 }}>
      {children}
    </div>
  )
}

function KitCard({ title, children, style }: { title: string; children: ReactNode; style?: CSSProperties }) {
  // flexShrink: 0 — родитель flex-колонка, иначе карточку «Цвета» сжимало до 54px и сетку обрезало
  return (
    <div className="glass" style={{ padding: 26, flexShrink: 0, ...style }}>
      <KitLabel>{title}</KitLabel>
      {children}
    </div>
  )
}

function Swatch({ c, n, v, border }: { c: string; n: string; v: string; border?: boolean }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ height: 56, borderRadius: 'var(--r-s)', background: c, border: border ? '1px solid var(--line-2)' : 'none' }} />
      <div style={{ fontSize: 12, fontWeight: 500, marginTop: 8 }}>{n}</div>
      <div className="num" style={{ fontSize: 11, color: 'var(--ink-4)', marginTop: 2 }}>
        {v}
      </div>
    </div>
  )
}

const ICONS = [
  'home', 'users', 'video', 'chart', 'search', 'plus', 'arrow', 'chevron', 'download', 'filter', 'sort', 'check', 'cross', 'play',
  'link', 'eye', 'heart', 'msg', 'share', 'clock', 'grid', 'list', 'dots', 'refresh', 'sparkle', 'zap', 'trend', 'alert', 'user',
  'calendar', 'mail', 'bell', 'settings', 'lock',
]

export function DesignKit() {
  const v = VIDEOS[0]
  const toast = useToast()
  return (
    <div className="dk" style={{ minHeight: '100%', boxSizing: 'border-box', background: 'var(--bg)', padding: '48px 56px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 10 }}>
        <div>
          <div className="upper" style={{ marginBottom: 12 }}>
            SMIP · Дизайн-кит
          </div>
          <h1 className="disp" style={{ fontSize: 52, lineHeight: 1 }}>
            Единая система<span className="muted"> · v2</span>
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <SmipLogo size={34} />
          <SmipWord height={20} />
        </div>
      </div>

      <KitCard title="Цвета · ядро">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 14 }}>
          <Swatch c="var(--bg)" n="Фон" v="--bg" border />
          <Swatch c="var(--surface-solid)" n="Поверхность" v="--surface-solid" border />
          <Swatch c="var(--fill-2)" n="Заливка" v="--fill-1…3" border />
          <Swatch c="var(--ink)" n="Текст" v="--ink · 5 ступеней" />
          <Swatch c="var(--accent)" n="Акцент" v="--accent #8FE0CE" />
          <Swatch c="var(--good)" n="Рост" v="--good" />
          <Swatch c="#FFC85A" n="Внимание" v="warn #FFC85A" />
          <Swatch c="var(--bad)" n="Ошибка" v="--bad #FF5E5E" />
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 22 }}>
          <span className="upper" style={{ fontSize: 10 }}>
            Текстовая шкала
          </span>
          {['var(--ink)', 'var(--ink-2)', 'var(--ink-3)', 'var(--ink-4)', 'var(--ink-5)'].map((c, i) => (
            <span key={i} style={{ color: c, fontSize: 14, fontWeight: 500 }}>
              ink-{i + 1}
            </span>
          ))}
          <span style={{ flex: 1 }} />
          <span className="upper" style={{ fontSize: 10 }}>
            Площадки
          </span>
          {['TT', 'YT', 'IG', 'VK', 'TH', 'LK', 'DZ'].map((p) => (
            <Plat key={p} p={p} />
          ))}
        </div>
      </KitCard>

      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 18 }}>
        <KitCard title="Типографика · Geist">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
              <span className="disp" style={{ fontSize: 46, whiteSpace: 'nowrap' }}>
                Заголовок страницы
              </span>
              <span className="num" style={{ fontSize: 11, color: 'var(--ink-4)', whiteSpace: 'nowrap' }}>
                disp 46 · 500
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
              <span className="disp" style={{ fontSize: 28, whiteSpace: 'nowrap' }}>
                Значение метрики 38,4M
              </span>
              <span className="num" style={{ fontSize: 11, color: 'var(--ink-4)', whiteSpace: 'nowrap' }}>
                disp 28–52 · −0.03em
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>Заголовок карточки</span>
              <span className="num" style={{ fontSize: 11, color: 'var(--ink-4)' }}>
                14–15 · 500
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
              <span className="muted" style={{ fontSize: 12 }}>
                Вторичный текст и подписи карточек
              </span>
              <span className="num" style={{ fontSize: 11, color: 'var(--ink-4)' }}>
                12–13 · ink-3
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
              <span className="upper">Метка раздела</span>
              <span className="num" style={{ fontSize: 11, color: 'var(--ink-4)' }}>
                upper 11 · 0.12em
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
              <span className="num" style={{ fontSize: 14 }}>
                1 248 · 14,2M · 6,1% · INV-0612
              </span>
              <span className="num" style={{ fontSize: 11, color: 'var(--ink-4)' }}>
                Geist Mono · tabular
              </span>
            </div>
          </div>
        </KitCard>

        <KitCard title="Иконки · 1.5pt stroke">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
            {ICONS.map((n) => (
              <div key={n} title={n} style={{ aspectRatio: '1', borderRadius: 'var(--r-s)', display: 'grid', placeItems: 'center', background: 'var(--fill-1)', border: '1px solid var(--line)', color: 'var(--ink-2)' }}>
                <Ic n={n} size={17} />
              </div>
            ))}
          </div>
        </KitCard>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
        <KitCard title="Кнопки">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <button type="button" className="btn primary" onClick={() => toast.info('Стиль: Основная')}>Основная</button>
            <button type="button" className="btn accent" onClick={() => toast.info('Стиль: Акцентная')}>Акцентная</button>
            <button type="button" className="btn ghost" onClick={() => toast.info('Стиль: Призрачная')}>Призрачная</button>
            <button type="button" className="btn sm primary" onClick={() => toast.info('Стиль: Малая основная')}>
              <Ic n="plus" size={12} />
              Малая
            </button>
            <button type="button" className="btn sm ghost" onClick={() => toast.info('Стиль: Малая призрачная')}>
              <Ic n="download" size={12} />
              Выгрузка
            </button>
            <button type="button" className="btn sm ghost" style={{ color: 'var(--bad)', borderColor: 'rgba(255,94,94,0.3)' }} onClick={() => toast.error('Стиль: Опасное действие')}>
              Опасная
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginTop: 18 }}>
            <div className="tabs">
              <button className="on">Просмотры</button>
              <button>Подписчики</button>
              <button>ER</button>
            </div>
            <label className="vsearch" style={{ minWidth: 240 }}>
              <Ic n="search" size={14} />
              <input placeholder="Поиск по названию…" readOnly />
            </label>
          </div>
        </KitCard>

        <KitCard title="Чипы · пилюли · статусы">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <span className="chip">Нейтральный</span>
            <span className="chip solid">Плотный</span>
            <span className="chip accent">
              <Ic n="sparkle" size={11} />
              Акцент
            </span>
            <span className="chip good">
              <span className="dot" />
              Активен
            </span>
            <span className="chip bad">
              <span className="dot" />
              Ошибка
            </span>
            <span className="chip" style={{ color: '#FFC85A' }}>
              <span className="dot" />
              Частично
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 16 }}>
            <span className="dpill">↗ +18% / мес</span>
            <span className="trend-pill" style={{ background: 'var(--accent-soft)', color: 'var(--good)' }}>
              +42%
            </span>
            <span className="trend-pill" style={{ background: 'rgba(255,107,107,0.13)', color: 'var(--bad)' }}>
              −4%
            </span>
            <span className="bkseg num">Май 8,35M·8</span>
            <span className="chip accent" style={{ height: 20, fontSize: 11 }}>
              6,1%
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 16 }}>
            <Av name="Анна Краснова" size={32} />
            <Av name="Дима Лосев" size={32} />
            <Av name="Софья Митина" size={32} />
            <span className="muted" style={{ fontSize: 12 }}>
              Аватар — инициалы, нейтральный фон, акцентный текст
            </span>
          </div>
        </KitCard>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: 18 }}>
        <KitCard title="График · AreaChart">
          <AreaChart data={[4, 5, 6, 8, 7, 10, 12, 11, 15, 18, 17, 22, 26, 25, 31, 36]} h={130} labels={['1 мая', '15', '29 мая']} />
        </KitCard>
        <KitCard title="KPI-ячейка">
          <div className="kpi" style={{ gridTemplateColumns: '1fr', borderRadius: 'var(--r-s)' }}>
            <div className="kpi-cell">
              <div className="ktop">
                <span className="kico">
                  <Ic n="eye" size={15} />
                </span>
                <span className="l">Просмотры</span>
              </div>
              <div className="v">38,4M</div>
              <div className="kbot">
                <span className="dpill">↗ +18% / мес</span>
                <div className="kspark">
                  <Spark data={[5, 6, 8, 9, 11, 13, 14, 17, 19]} h={22} color="var(--ink-3)" />
                </div>
              </div>
            </div>
          </div>
        </KitCard>
        <KitCard title="Карточка ролика · VideoMini">
          <VideoMini v={v} />
        </KitCard>
      </div>

      <div className="glass" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '26px 26px 0' }}>
          <KitLabel>Таблица · dtable</KitLabel>
        </div>
        <table className="dtable">
          <thead>
            <tr>
              <th style={{ minWidth: 240 }}>Участник</th>
              <th>Площадки</th>
              <th className="r">Охват</th>
              <th className="r">ER</th>
              <th className="r">Тренд</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['Султанова Эльвина', '@elvina80080', ['TT', 'IG'], '30,7M', '1,35%', 42, 'ok'],
                ['Галкина Анна', '@anuta_zdorovie', ['IG', 'VK'], '23,4M', '1,34%', 31, 'partial'],
              ] as Array<[string, string, string[], string, string, number, string]>
            ).map(([n, u, pl, r, er, t, st]) => (
              <tr key={u}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                    <Av name={n} size={34} />
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{n}</div>
                      <div className="num" style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 2 }}>
                        {u}
                      </div>
                    </div>
                  </div>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {pl.map((p) => (
                      <Plat key={p} p={p} />
                    ))}
                  </div>
                </td>
                <td className="r num" style={{ fontWeight: 600 }}>
                  {r}
                </td>
                <td className="r num">{er}</td>
                <td className="r">
                  <span className="trend-pill" style={{ background: 'var(--accent-soft)', color: 'var(--good)' }}>
                    +{t}%
                  </span>
                </td>
                <td>{statusChip(st)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 18 }}>
        {(
          [
            ['Без фото', 'Ролики и люди — текстовые карточки и инициалы. Никаких обложек и стоков.'],
            ['Mono для цифр', 'Все числа — Geist Mono с табличными цифрами, выравнивание вправо.'],
            ['Один акцент', 'Бирюза только для роста, выделения и CTA. Красный — только ошибки.'],
            ['Карточки без рамок', 'Разделение — тонкие линии --line внутри, один радиус на всё.'],
          ] as Array<[string, string]>
        ).map(([t, d]) => (
          <div className="glass" key={t} style={{ padding: 22 }}>
            <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 8 }}>{t}</div>
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.55 }}>
              {d}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
