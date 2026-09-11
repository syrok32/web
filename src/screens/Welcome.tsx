// Welcome.tsx — Getting Started guide for new workspaces.

import { useNavigate } from 'react-router-dom'
import { store } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { Shell, Topstrip } from '@/components/Shell'
import { Ic } from '@/components/ui'

interface Step {
  id: string
  title: string
  desc: string
  cta: string
  href: string
  done: boolean
  icon: string
}

export function AppWelcome() {
  const navigate = useNavigate()
  const creators = useStore(() => store.getCreators())
  const hasCreator = creators.length > 0

  const steps: Step[] = [
    {
      id: 'creator',
      title: 'Добавьте первого креатора',
      desc: 'Вставьте ссылку на профиль — площадка определится автоматически. Парсинг запустится сразу.',
      cta: 'Добавить креатора',
      href: '/app/creators/add',
      done: hasCreator,
      icon: 'users',
    },
    {
      id: 'team',
      title: 'Пригласите команду',
      desc: 'Создайте пригласительную ссылку для менеджера или отправьте инвайт креатору — он получит ссылку для входа в свой портал одним кликом.',
      cta: 'Перейти в Команду',
      href: '/app/team',
      done: false,
      icon: 'user',
    },
    {
      id: 'tg',
      title: 'Подключите Telegram',
      desc: 'Получайте уведомления о новых видео и изменениях в метриках прямо в Telegram.',
      cta: 'Настроить уведомления',
      href: '/app/settings',
      done: false,
      icon: 'zap',
    },
  ]

  const doneCount = steps.filter((s) => s.done).length

  return (
    <Shell active="welcome">
      <Topstrip />
      <div style={{ maxWidth: 680 }}>
        <div className="upper" style={{ marginBottom: 12 }}>Начало работы</div>
        <h1 className="disp" style={{ fontSize: 32, marginBottom: 8 }}>
          Добро пожаловать в SMIP
        </h1>
        <div className="muted" style={{ fontSize: 14, marginBottom: 32 }}>
          {doneCount === 0
            ? 'Три шага — и вы готовы к работе.'
            : doneCount === steps.length
            ? 'Всё готово — пространство настроено!'
            : `Выполнено ${doneCount} из ${steps.length} шагов`}
        </div>

        {/* Progress bar */}
        <div style={{ height: 6, borderRadius: 999, background: 'var(--line-2)', overflow: 'hidden', marginBottom: 32 }}>
          <div style={{ height: '100%', width: `${Math.round((doneCount / steps.length) * 100)}%`, borderRadius: 999, background: 'var(--accent-2)', transition: 'width 0.4s' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {steps.map((step, i) => (
            <div
              key={step.id}
              className="glass"
              style={{ padding: 24, display: 'flex', gap: 20, alignItems: 'flex-start', opacity: step.done ? 0.6 : 1, transition: 'opacity .2s' }}
            >
              <div style={{ width: 44, height: 44, borderRadius: 12, background: step.done ? 'var(--green-soft, rgba(32,214,123,.12))' : 'var(--accent-soft)', display: 'grid', placeItems: 'center', color: step.done ? 'var(--green, #20d67b)' : 'var(--accent-2)', flex: '0 0 auto' }}>
                {step.done ? <Ic n="check" size={20} /> : <Ic n={step.icon} size={20} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <span style={{ fontSize: 11, color: 'var(--ink-4)', fontVariantNumeric: 'tabular-nums' }}>Шаг {i + 1}</span>
                  {step.done && <span style={{ fontSize: 11, color: 'var(--green, #20d67b)', fontWeight: 600 }}>Готово</span>}
                </div>
                <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 6 }}>{step.title}</div>
                <div className="muted" style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 16 }}>{step.desc}</div>
                {!step.done && (
                  <button
                    type="button"
                    className="btn primary"
                    style={{ fontSize: 13 }}
                    onClick={() => navigate(step.href)}
                  >
                    {step.cta} <span className="acc-nudge"><Ic n="arrow" size={13} /></span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Quick tips */}
        <div className="glass" style={{ padding: 20, marginTop: 24 }}>
          <div className="upper" style={{ fontSize: 11, marginBottom: 14 }}>Советы</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              ['link', 'Вставляйте несколько ссылок сразу — по одной строке на каждую платформу'],
              ['chart', 'DataLens показывает агрегированную аналитику по всем креаторам'],
              ['sparkle', 'Кредиты списываются за каждое собранное видео — остаток виден в сайдбаре и в «Оплате»'],
            ].map(([ic, text]) => (
              <div key={ic} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span style={{ color: 'var(--accent-2)', flex: '0 0 auto', marginTop: 1 }}><Ic n={ic} size={14} /></span>
                <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Shell>
  )
}
