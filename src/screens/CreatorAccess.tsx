// CreatorAccess.tsx — issue creator portal access after adding. From dark-mvp2.jsx.

import { useNavigate } from 'react-router-dom'
import { store } from '@/data/store'
import { useStore } from '@/lib/useStore'
import { Shell, Topstrip } from '@/components/Shell'
import { Ic } from '@/components/ui'
import { MvpTgChannel } from '@/components/Mvp'

export function AppCreatorAccess() {
  // The creator just added (set by createCreatorFromDraft); fall back to the
  // first known creator, else render a neutral empty state.
  const c = useStore(() => store.getLastCreated() ?? store.getCreators()[0] ?? null)
  const navigate = useNavigate()

  if (!c) {
    return (
      <Shell active="creators">
        <Topstrip
          actions={
            <button className="btn sm ghost" onClick={() => navigate('/app/creators')}>
              <Ic n="arrowL" size={12} />
              К креаторам
            </button>
          }
        />
        <div className="glass" style={{ padding: 32, display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ width: 52, height: 52, borderRadius: 14, display: 'grid', placeItems: 'center', background: 'var(--fill-2)', color: 'var(--ink-3)', flex: '0 0 auto' }}>
            <Ic n="user" size={24} />
          </span>
          <div style={{ flex: 1 }}>
            <h1 className="disp" style={{ fontSize: 34 }}>
              Нет добавленного креатора
            </h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 8 }}>
              Сначала добавьте креатора — затем сможете выдать доступ к порталу.
            </div>
          </div>
        </div>
      </Shell>
    )
  }

  return (
    <Shell active="creators">
      <Topstrip
        actions={
          <>
            <button className="btn sm ghost" onClick={() => navigate('/app/profile')}>
              <Ic n="arrowL" size={12} />
              К креатору
            </button>
            <button className="btn sm primary" onClick={() => navigate('/app/creators')}>
              <Ic n="check" size={12} />
              Готово
            </button>
          </>
        }
      />

      <div style={{ fontSize: 12, color: 'var(--ink-4)', display: 'flex', gap: 8, alignItems: 'center' }}>
        <span>Креаторы</span>
        <Ic n="chevron" size={11} />
        <span>{c.name}</span>
        <Ic n="chevron" size={11} />
        <span style={{ color: 'var(--ink-2)' }}>Доступ</span>
      </div>

      <div className="glass" style={{ padding: 32, display: 'flex', gap: 16, alignItems: 'center' }}>
        <span style={{ width: 52, height: 52, borderRadius: 14, display: 'grid', placeItems: 'center', background: 'rgba(31,168,110,0.14)', color: 'var(--good)', flex: '0 0 auto' }}>
          <Ic n="check" size={24} />
        </span>
        <div style={{ flex: 1 }}>
          <h1 className="disp" style={{ fontSize: 34 }}>
            {c.name} добавлен <span className="it muted">— выдайте доступ</span>
          </h1>
          <div className="muted" style={{ fontSize: 14, marginTop: 8 }}>
            Креатор войдёт в лёгкий портал, где увидит свои метрики и личный план/факт. Отправьте пригласительную ссылку — удобнее всего прямо в Telegram.
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
        {/* F17: ссылка портала раньше генерировалась Math.random() на клиенте. Реальный
            доступ креатора — это инвайт с role=creator и email (POST /team/invites),
            который выдаётся на экране «Команда». */}
        <div className="glass" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Ссылка для входа</div>
          <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
            Доступ выдаётся инвайтом на email креатора: он создаёт пароль и попадает в свой портал.
            Инвайты создаются и отзываются на экране «Команда».
          </div>
          <button className="btn sm primary" style={{ alignSelf: 'flex-start' }} onClick={() => navigate('/app/team')}>
            <Ic n="link" size={12} />
            Выдать инвайт креатору
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="glass" style={{ padding: 24 }}>
            <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 14 }}>Канал доставки</div>
            <MvpTgChannel c={{ tg: { access: 'none', notify: false } }} compact />
            <div style={{ borderTop: '1px solid var(--line)', marginTop: 14, paddingTop: 14, display: 'flex', alignItems: 'center', gap: 13 }}>
              <span style={{ width: 26, height: 26, borderRadius: 8, flex: '0 0 auto', display: 'grid', placeItems: 'center', background: 'var(--fill-2)', color: 'var(--ink-3)' }}>
                <Ic n="mail" size={14} />
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>Почта</div>
                <div className="muted" style={{ fontSize: 11 }}>
                  Запасной способ — письмо со ссылкой на вход
                </div>
              </div>
              {/* F17: отправки письма в API нет — кнопка-тост убрана; письмо уходит вместе с инвайтом */}
            </div>
          </div>

          <div className="glass" style={{ padding: 24 }}>
            <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 14 }}>Что увидит креатор</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(
                [
                  ['chart', 'Свои метрики', 'Подписчики, просмотры, ER по площадкам'],
                  ['target', 'План / факт', 'Личный план на месяц и прогресс'],
                  ['link', 'Свои ссылки', 'Добавляет и чинит ссылки на профили'],
                  ['inbox', 'Уведомления', 'Напоминания от куратора в Telegram'],
                ] as Array<[string, string, string]>
              ).map(([ic, t, s]) => (
                <div key={t} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <span style={{ width: 30, height: 30, borderRadius: 8, flex: '0 0 auto', display: 'grid', placeItems: 'center', background: 'var(--accent-soft)', color: 'var(--accent-2)' }}>
                    <Ic n={ic} size={14} />
                  </span>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{t}</div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      {s}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Shell>
  )
}
