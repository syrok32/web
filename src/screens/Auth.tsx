// Auth.tsx — Login · Signup · Onboarding · Creator login.
// Visuals 1:1 with the prototype; forms are controlled, validated and wired to
// the (mock) auth layer. From dark-auth.jsx + dark-mvp2.jsx.

import { Fragment, useState } from 'react'
import type { FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { ApiError, apiLogin, apiLogout, apiManagerJoin, apiSignup, confirmPasswordReset, requestPasswordReset } from '@/api/client'
import { PARSE_PLATFORMS } from '@/data'
import { ChromeSmip, Ic, Plat, PLAT_MAP, SmipLogo } from '@/components/ui'
import { BrandBackdrop, PixelStar, PuzzleScene } from '@/components/Illustration'
import { SheetsImport } from '@/components/Mvp'
import { MultiLinkInput } from '@/components/MultiLinkInput'
import { parseLinks, store } from '@/data/store'
import { useToast } from '@/lib/toast'
import { safeApiErrorMessage } from '@/lib/safe-errors'
import { safeInternalReturnPath } from '@/lib/safe-url'
import { isSessionRestoreBlocked } from '@/lib/session'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

// ── Login ───────────────────────────────────────────────────────────────────
export function AppLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const from = safeInternalReturnPath((location.state as { from?: string } | null)?.from)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [logoutBlocked, setLogoutBlocked] = useState(() => isSessionRestoreBlocked())

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!EMAIL_RE.test(email)) return setError('Введите корректный email')
    if (password.length < 8) return setError('Пароль — минимум 8 символов')
    setError('')
    setBusy(true)
    try {
      login(await apiLogin(email, password))
      navigate(from, { replace: true })
    } catch {
      setError('Не удалось войти. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dk">
      <div className="auth">
        <div className="pane form-side">
          <ChromeSmip size={30} />
          <div style={{ marginTop: 64 }}>
            <h1 className="disp" style={{ fontSize: 44 }}>
              С возвращением
            </h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 10 }}>
              Войдите в рабочее пространство команды
            </div>
          </div>

          <form style={{ marginTop: 40 }} onSubmit={submit}>
            {logoutBlocked && (
              <div role="alert" style={{ marginBottom: 18 }}>
                <div>Сервер не подтвердил выход. Автовход на этом устройстве заблокирован, чтобы сессия не восстановилась незаметно.</div>
                <button
                  type="button"
                  className="btn sm ghost"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true)
                    void apiLogout().then(() => setLogoutBlocked(isSessionRestoreBlocked())).finally(() => setBusy(false))
                  }}
                >Повторить завершение сеанса</button>
              </div>
            )}
            <div className="field">
              <label>Email</label>
              <div className={'input' + (email ? ' filled' : '')}>
                <Ic n="mail" size={15} />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.ru" autoComplete="email" />
              </div>
            </div>
            <div className="field">
              <label>Пароль</label>
              <div className="input">
                <Ic n="lock" size={15} />
                <input type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
                <button type="button" className="reveal" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Скрыть пароль' : 'Показать пароль'}>
                  <Ic n={showPw ? 'eyeoff' : 'eye'} size={15} />
                </button>
              </div>
            </div>
            {error && (
              <div className="form-error">
                <Ic n="alert" size={13} />
                {error}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginTop: 4, marginBottom: 24 }}>
              <button
                type="button"
                onClick={() => navigate('/forgot-password', { state: { email } })}
                style={{ fontSize: 12, color: 'var(--ink-2)', cursor: 'pointer', background: 'none', border: 'none', padding: 0, fontFamily: 'inherit' }}
              >
                Забыли пароль?
              </button>
            </div>
            <button type="submit" className={'btn primary lg' + (busy ? ' is-loading' : '')} disabled={busy} style={{ width: '100%', justifyContent: 'center' }}>
              Войти <Ic n="arrow" size={14} />
            </button>
            {/* Вход через Яндекс ID вернём, когда появится OAuth на бэкенде (F40) */}
          </form>

          <div style={{ marginTop: 'auto', paddingTop: 40, fontSize: 13, color: 'var(--ink-3)' }}>
            Ещё нет аккаунта?{' '}
            <span style={{ color: 'var(--ink)', fontWeight: 500, cursor: 'pointer' }} onClick={() => navigate('/signup')}>
              Создать пространство →
            </span>
          </div>
        </div>

        <div className="pane brand-side">
          <div className="brand-sky" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
            <div className="bstar-halo" />
            <div className="bstar s3" style={{ top: '5%', right: '7%' }}>
              <PixelStar size={54} color="rgba(255,255,255,0.5)" style={{ transform: 'rotate(16deg)' }} />
            </div>
            <div className="bstar s4" style={{ top: '46%', right: '4%' }}>
              <PixelStar size={36} color="var(--accent)" style={{ transform: 'rotate(-12deg)', opacity: 0.4 }} />
            </div>
            <span className="bspark" style={{ top: '12%', right: '32%' }} />
            <span className="bspark" style={{ top: '42%', right: '11%', animationDelay: '0.9s' }} />
          </div>
          <div style={{ position: 'relative', zIndex: 1, flex: 1, minHeight: 0, display: 'grid', placeItems: 'center' }}>
            <div style={{ width: 'min(420px, 100%)' }}>
              <PuzzleScene accent="#8FE0CE" tilt={8} detach={86} animate decor theme="auto" compact />
            </div>
          </div>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div className="chip" style={{ marginBottom: 24 }}>
              <span className="dot" style={{ background: 'var(--accent)' }} />
              Контент-команды на SMIP
            </div>
            <h2 className="disp" style={{ fontSize: 56, maxWidth: '14ch' }}>
              Поймите, какие <span className="chrome" style={{ fontSize: 56 }}>креаторы</span> реально работают
            </h2>
            <div className="muted" style={{ fontSize: 15, marginTop: 20, maxWidth: '40ch' }}>
              Креаторы, ролики, метрики и статусы обновления — в одном кабинете.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Signup ──────────────────────────────────────────────────────────────────
function pwStrength(pw: string): number {
  if (!pw) return 0
  let s = 0
  if (pw.length >= 8) s++
  if (/[A-ZА-Я]/.test(pw) && /[a-zа-я]/.test(pw)) s++
  if (/\d/.test(pw)) s++
  if (/[^\w\s]/.test(pw)) s++
  return Math.max(pw.length >= 4 ? 1 : 0, s)
}

function deriveWorkspace(email: string): string {
  const domain = email.split('@')[1] ?? ''
  const name = domain.split('.')[0] ?? ''
  return name.charAt(0).toUpperCase() + name.slice(1)
}

export function AppSignup() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [workspace, setWorkspace] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const strength = pwStrength(password)

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!workspace.trim()) return setError('Введите название команды')
    if (!EMAIL_RE.test(email)) return setError('Введите корректный рабочий email')
    if (password.length < 8) return setError('Пароль — минимум 8 символов')
    setError('')
    setBusy(true)
    try {
      login(await apiSignup(workspace.trim(), email, password))
      navigate('/verify-email', { state: { email, workspace } })
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.status === 409
            ? 'Такой email уже зарегистрирован — войдите'
            : safeApiErrorMessage(e, 'Не удалось создать пространство. Попробуйте ещё раз.')
          : 'Не удалось создать пространство. Попробуйте ещё раз.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dk">
      <div className="auth">
        <div className="pane form-side">
          <ChromeSmip size={30} />
          <div style={{ marginTop: 56 }}>
            <div className="upper" style={{ marginBottom: 14 }}>
              Шаг 1 из 2 · Аккаунт
            </div>
            <h1 className="disp" style={{ fontSize: 40 }}>
              Создайте пространство
            </h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 10 }}>
              7 дней бесплатно · без карты · до 3 креаторов
            </div>
          </div>

          {/* «Продолжить с Яндекс ID» вернём, когда появится OAuth на бэкенде (F40) */}
          <form style={{ marginTop: 28 }} onSubmit={submit}>
            <div className="field">
              <label>Рабочий email</label>
              <div className={'input' + (email ? ' filled' : '')}>
                <Ic n="mail" size={15} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => { if (!workspace && email) setWorkspace(deriveWorkspace(email)) }}
                  placeholder="you@company.ru"
                  autoComplete="email"
                />
              </div>
            </div>
            <div className="field">
              <label>Название компании / команды</label>
              {!workspace && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>(заполнится автоматически)</div>}
              <div className={'input' + (workspace ? ' filled' : '')}>
                <Ic n="folder" size={15} />
                <input value={workspace} onChange={(e) => setWorkspace(e.target.value)} placeholder="Название команды" />
              </div>
            </div>
            <div className="field">
              <label>Пароль</label>
              <div className="input">
                <Ic n="lock" size={15} />
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Минимум 8 символов" autoComplete="new-password" />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, margin: '6px 0 22px' }}>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} style={{ flex: 1, height: 4, borderRadius: 999, background: i < strength ? 'var(--accent)' : 'var(--line-2)' }} />
              ))}
            </div>
            {error && (
              <div className="form-error">
                <Ic n="alert" size={13} />
                {error}
              </div>
            )}
            <button type="submit" className={'btn primary lg' + (busy ? ' is-loading' : '')} disabled={busy} style={{ width: '100%', justifyContent: 'center' }}>
              Создать пространство <Ic n="arrow" size={14} />
            </button>
            <div className="muted" style={{ fontSize: 11, marginTop: 16, textAlign: 'center' }}>
              Создавая аккаунт, вы принимаете условия и политику конфиденциальности
            </div>
          </form>
          <div style={{ marginTop: 'auto', paddingTop: 36, fontSize: 13, color: 'var(--ink-3)' }}>
            Уже есть аккаунт?{' '}
            <span style={{ color: 'var(--ink)', fontWeight: 500, cursor: 'pointer' }} onClick={() => navigate('/login')}>
              Войти →
            </span>
          </div>
        </div>
        <div className="pane brand-side">
          <BrandBackdrop />
          <div style={{ position: 'relative', zIndex: 1, margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {(
              [
                ['Добавляйте по ссылке', 'Вставьте URL — площадка определится сама', 'link'],
                ['Все метрики сразу', 'Подписчики, просмотры, ER по всем сетям', 'chart'],
                ['Видите, что обновилось', 'Статусы парсинга и «новое сегодня»', 'refresh'],
              ] as Array<[string, string, string]>
            ).map(([t, s, ic]) => (
              <div key={t} className="solid" style={{ padding: 20, display: 'flex', gap: 14, alignItems: 'center', borderRadius: 16 }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--accent-soft)', display: 'grid', placeItems: 'center', color: 'var(--accent-2)', flex: '0 0 auto' }}>
                  <Ic n={ic} size={20} />
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 500 }}>{t}</div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                    {s}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Onboarding (add first creator step) ─────────────────────────────────────
export function AppOnboarding() {
  const navigate = useNavigate()
  const [url, setUrl] = useState('')
  const recognized = parseLinks(url).filter((p) => p.platform)
  const canContinue = recognized.length > 0
  const steps: Array<[string, string]> = [
    ['Пространство', 'done'],
    ['Первый креатор', 'now'],
    ['Проверка видео', ''],
    ['Готово', ''],
  ]
  return (
    <div className="dk">
      <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '24px 40px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--line)' }}>
          <ChromeSmip size={26} />
          <div className="stepper">
            {steps.map(([l, st], i, arr) => (
              <Fragment key={l}>
                <div className="step">
                  <div className={'num ' + st}>{st === 'done' ? <Ic n="check" size={12} sw={2} /> : i + 1}</div>
                  <span className={'label ' + (st === 'now' ? 'now' : '')}>{l}</span>
                </div>
                {i < arr.length - 1 && <div className="line" />}
              </Fragment>
            ))}
          </div>
          <button className="btn sm ghost" onClick={() => navigate('/app/dashboard')}>
            Пропустить
          </button>
        </div>

        <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 40 }}>
          <div style={{ width: 720, textAlign: 'center' }}>
            <div className="chip" style={{ margin: '0 auto 24px' }}>
              <Ic n="rocket" size={12} />
              Добавьте первого креатора
            </div>
            <h1 className="disp" style={{ fontSize: 56 }}>
              Вставьте ссылку <span className="it muted">на креатора</span>
            </h1>
            <div className="muted" style={{ fontSize: 15, marginTop: 14, maxWidth: '46ch', margin: '14px auto 0' }}>
              Профиль или ролик из TikTok, YouTube, Instagram, VK или Threads. Платформа определится автоматически.
            </div>

            <div style={{ marginTop: 36 }}>
              <MultiLinkInput value={url} onChange={setUrl} />
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 18, flexWrap: 'wrap' }}>
              {PARSE_PLATFORMS.map((p) => (
                <span key={p} className="chip" style={{ height: 32 }}>
                  <Plat p={p} />
                  {PLAT_MAP[p].name}
                </span>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>
              <SheetsImport variant="inline" />
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 36 }}>
              <button className="btn lg ghost" onClick={() => navigate('/signup')}>
                <Ic n="arrowL" size={14} />
                Назад
              </button>
              {/* Экран сам ничего не создаёт — переносим ссылки в реальный флоу добавления */}
              <button
                className="btn primary lg"
                disabled={!canContinue}
                aria-disabled={!canContinue}
                onClick={() => { store.setDraft({ url }); navigate('/app/creators/add') }}
              >
                {recognized.length > 1 ? `Продолжить с ${recognized.length} площадками` : 'Продолжить'} <Ic n="arrow" size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Creator login — access code / link entry (token auto-login handled in Portal.tsx) ──
export function AppCreatorLogin() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Креатор входит по email и паролю, которые задал, приняв приглашение (POST /team/invites/accept).
  // Входа по коду в API нет — /portal/token-login удалён на бэкенде.
  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!EMAIL_RE.test(email)) return setError('Введите email из приглашения')
    if (password.length < 8) return setError('Пароль — минимум 8 символов')
    setError('')
    setBusy(true)
    try {
      const u = await apiLogin(email, password)
      login(u)
      navigate(u.role === 'creator' ? '/portal' : '/app/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? 'Неверный email или пароль' : 'Не удалось войти. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dk">
      <div className="auth">
        <div className="pane form-side">
          <ChromeSmip size={30} />
          <div style={{ marginTop: 64 }}>
            <div className="chip" style={{ marginBottom: 18 }}>
              <Ic n="user" size={12} />
              Вход для креатора
            </div>
            <h1 className="disp" style={{ fontSize: 42 }}>
              Ваш кабинет<span className="it muted"> креатора</span>
            </h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 10, maxWidth: '40ch' }}>
              Войдите по email и паролю, которые вы задали по ссылке-приглашению от менеджера.
            </div>
          </div>

          <form style={{ marginTop: 38 }} onSubmit={submit}>
            <div className="field">
              <label htmlFor="creator-email">Email</label>
              <div className={'input' + (email ? ' filled' : '')}>
                <Ic n="mail" size={15} />
                <input id="creator-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@mail.ru" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="creator-password">Пароль</label>
              <div className={'input' + (password ? ' filled' : '')}>
                <Ic n="lock" size={15} />
                <input id="creator-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Минимум 8 символов" />
              </div>
            </div>
            {error && (
              <div className="form-error">
                <Ic n="alert" size={13} />
                {error}
              </div>
            )}
            <button type="submit" className="btn primary lg" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} disabled={busy}>
              {busy ? 'Входим…' : 'Войти в кабинет'} <Ic n="arrow" size={14} />
            </button>
          </form>
          <div style={{ marginTop: 'auto', paddingTop: 36, fontSize: 13, color: 'var(--ink-3)' }}>
            Ещё не задали пароль? Откройте ссылку-приглашение из письма менеджера.
          </div>
        </div>
        <div className="pane brand-side">
          <BrandBackdrop />
          <div style={{ position: 'relative', zIndex: 1, margin: 'auto 0' }}>
            <h2 className="disp" style={{ fontSize: 48, maxWidth: '16ch' }}>
              Свои ролики и метрики — <span className="chrome" style={{ fontSize: 48 }}>в одном месте</span>
            </h2>
            <div className="muted" style={{ fontSize: 15, marginTop: 18, maxWidth: '38ch' }}>
              Просмотры, лайки и ER по всем вашим площадкам — без таблиц и пересылок.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Verify email — holding screen after signup ───────────────────────────────
export function AppVerifyEmail() {
  const navigate = useNavigate()
  const location = useLocation()
  const { email = 'ваш email' } = (location.state as { email?: string } | null) ?? {}
  // F21: эндпоинта повторной отправки письма в API нет, а бэкенд не требует
  // подтверждения для входа — не изображаем таймер, честно ведём дальше.

  return (
    <div className="dk">
      <div className="auth">
        <div className="pane form-side" style={{ justifyContent: 'center' }}>
          <ChromeSmip size={30} />
          <div style={{ marginTop: 64, textAlign: 'center' }}>
            <div style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--accent-soft)', display: 'grid', placeItems: 'center', margin: '0 auto 24px', color: 'var(--accent-2)' }}>
              <Ic n="mail" size={28} />
            </div>
            <h1 className="disp" style={{ fontSize: 36 }}>Проверьте почту</h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 12, maxWidth: '34ch', margin: '12px auto 0' }}>
              Письмо со ссылкой для подтверждения отправлено на <strong style={{ color: 'var(--ink)' }}>{email}</strong>
            </div>
          </div>
          <div style={{ marginTop: 40, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button
              type="button"
              className="btn primary lg"
              style={{ justifyContent: 'center' }}
              onClick={() => navigate('/onboarding')}
            >
              Продолжить <Ic n="arrow" size={14} />
            </button>
          </div>
          <div style={{ marginTop: 'auto', paddingTop: 36, fontSize: 13, color: 'var(--ink-3)', textAlign: 'center' }}>
            Не пришло? Проверьте папку «Спам». Подтверждение можно завершить позже — кабинет уже доступен.
          </div>
        </div>
        <div className="pane brand-side">
          <BrandBackdrop />
          <div style={{ position: 'relative', zIndex: 1, margin: 'auto 0' }}>
            <h2 className="disp" style={{ fontSize: 48, maxWidth: '16ch' }}>
              Почти готово — <span className="chrome" style={{ fontSize: 48 }}>один клик</span> в письме
            </h2>
            <div className="muted" style={{ fontSize: 15, marginTop: 18, maxWidth: '38ch' }}>
              После подтверждения вы сразу начнёте добавлять своих первых креаторов.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}


// ── Восстановление пароля: запрос письма (/forgot-password) ──────────────────
// F6.10: реальные роуты бэкенда POST /auth/password/forgot и /auth/password/reset.
export function AppForgotPassword() {
  const navigate = useNavigate()
  const location = useLocation()
  const prefill = (location.state as { email?: string } | null)?.email ?? ''
  const [email, setEmail] = useState(prefill)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!EMAIL_RE.test(email)) return setError('Введите корректный email')
    setError('')
    setBusy(true)
    try {
      await requestPasswordReset(email)
      // Ответ одинаковый и для существующего, и для несуществующего адреса —
      // иначе форму можно использовать для перебора зарегистрированных email.
      setSent(true)
    } catch {
      setError('Не удалось отправить письмо. Попробуйте позже.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dk">
      <div className="auth">
        <div className="pane form-side" style={{ justifyContent: sent ? 'center' : undefined }}>
          <ChromeSmip size={30} />
          {sent ? (
            <>
              <div style={{ marginTop: 64, textAlign: 'center' }}>
                <div style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--accent-soft)', display: 'grid', placeItems: 'center', margin: '0 auto 24px', color: 'var(--accent-2)' }}>
                  <Ic n="mail" size={28} />
                </div>
                <h1 className="disp" style={{ fontSize: 36 }}>Проверьте почту</h1>
                <div className="muted" style={{ fontSize: 14, marginTop: 12, maxWidth: '36ch', margin: '12px auto 0' }}>
                  Если аккаунт с адресом <strong style={{ color: 'var(--ink)' }}>{email}</strong> существует, мы отправили на него
                  ссылку для смены пароля. Она действует ограниченное время.
                </div>
              </div>
              <div style={{ marginTop: 40, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <button type="button" className="btn primary lg" style={{ justifyContent: 'center' }} onClick={() => navigate('/login')}>
                  Вернуться ко входу <Ic n="arrow" size={14} />
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ marginTop: 64 }}>
                <h1 className="disp" style={{ fontSize: 44 }}>Сброс пароля</h1>
                <div className="muted" style={{ fontSize: 14, marginTop: 10 }}>
                  Укажите email — пришлём ссылку для смены пароля
                </div>
              </div>
              <form style={{ marginTop: 40 }} onSubmit={submit}>
                <div className="field">
                  <label>Email</label>
                  <div className={'input' + (email ? ' filled' : '')}>
                    <Ic n="mail" size={15} />
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.ru" autoComplete="email" autoFocus />
                  </div>
                </div>
                {error && (
                  <div className="form-error">
                    <Ic n="alert" size={13} />
                    {error}
                  </div>
                )}
                <button type="submit" className={'btn primary lg' + (busy ? ' is-loading' : '')} disabled={busy} style={{ width: '100%', justifyContent: 'center', marginTop: 24 }}>
                  Отправить ссылку <Ic n="arrow" size={14} />
                </button>
              </form>
              <div style={{ marginTop: 'auto', paddingTop: 40, fontSize: 13, color: 'var(--ink-3)' }}>
                Вспомнили пароль?{' '}
                <span style={{ color: 'var(--ink)', fontWeight: 500, cursor: 'pointer' }} onClick={() => navigate('/login')}>
                  Войти →
                </span>
              </div>
            </>
          )}
        </div>
        <div className="pane brand-side">
          <BrandBackdrop />
          <div style={{ position: 'relative', zIndex: 1, margin: 'auto 0' }}>
            <h2 className="disp" style={{ fontSize: 48, maxWidth: '16ch' }}>
              Доступ к команде — <span className="chrome" style={{ fontSize: 48 }}>под контролем</span>
            </h2>
            <div className="muted" style={{ fontSize: 15, marginTop: 18, maxWidth: '38ch' }}>
              Ссылка приходит на почту и работает один раз. Старый пароль перестаёт действовать сразу после смены.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Восстановление пароля: новый пароль по ссылке (/reset-password?t=) ───────
export function AppResetPassword() {
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const token = new URLSearchParams(location.search).get('t') ?? ''
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (password.length < 8) return setError('Пароль — минимум 8 символов')
    if (password !== repeat) return setError('Пароли не совпадают')
    setError('')
    setBusy(true)
    try {
      await confirmPasswordReset(token, password)
      toast.success('Пароль изменён — войдите с новым паролем')
      navigate('/login', { replace: true })
    } catch {
      setError('Ссылка устарела или уже использована. Запросите новую.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dk">
      <div className="auth">
        <div className="pane form-side">
          <ChromeSmip size={30} />
          <div style={{ marginTop: 64 }}>
            <h1 className="disp" style={{ fontSize: 44 }}>Новый пароль</h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 10 }}>
              Придумайте пароль — он заменит старый сразу
            </div>
          </div>

          {!token ? (
            // Без токена форма бессмысленна: бэкенд примет только ссылку из письма.
            <div style={{ marginTop: 40 }}>
              <div className="form-error">
                <Ic n="alert" size={13} />
                Ссылка неполная — откройте её из письма целиком
              </div>
              <button type="button" className="btn primary lg" style={{ width: '100%', justifyContent: 'center', marginTop: 24 }} onClick={() => navigate('/forgot-password')}>
                Запросить новую ссылку <Ic n="arrow" size={14} />
              </button>
            </div>
          ) : (
            <form style={{ marginTop: 40 }} onSubmit={submit}>
              <div className="field">
                <label>Новый пароль</label>
                <div className="input">
                  <Ic n="lock" size={15} />
                  <input type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="минимум 8 символов" autoComplete="new-password" autoFocus />
                  <button type="button" className="reveal" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Скрыть пароль' : 'Показать пароль'}>
                    <Ic n={showPw ? 'eyeoff' : 'eye'} size={15} />
                  </button>
                </div>
              </div>
              <div className="field">
                <label>Повторите пароль</label>
                <div className="input">
                  <Ic n="lock" size={15} />
                  <input type={showPw ? 'text' : 'password'} value={repeat} onChange={(e) => setRepeat(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
                </div>
              </div>
              {error && (
                <div className="form-error">
                  <Ic n="alert" size={13} />
                  {error}
                </div>
              )}
              <button type="submit" className={'btn primary lg' + (busy ? ' is-loading' : '')} disabled={busy} style={{ width: '100%', justifyContent: 'center', marginTop: 24 }}>
                Сохранить пароль <Ic n="arrow" size={14} />
              </button>
            </form>
          )}

          <div style={{ marginTop: 'auto', paddingTop: 40, fontSize: 13, color: 'var(--ink-3)' }}>
            <span style={{ color: 'var(--ink)', fontWeight: 500, cursor: 'pointer' }} onClick={() => navigate('/login')}>
              ← Ко входу
            </span>
          </div>
        </div>
        <div className="pane brand-side">
          <BrandBackdrop />
          <div style={{ position: 'relative', zIndex: 1, margin: 'auto 0' }}>
            <h2 className="disp" style={{ fontSize: 48, maxWidth: '16ch' }}>
              Один шаг — и вы <span className="chrome" style={{ fontSize: 48 }}>снова в команде</span>
            </h2>
            <div className="muted" style={{ fontSize: 15, marginTop: 18, maxWidth: '38ch' }}>
              После смены пароля прежние сессии перестают действовать.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Manager join — registration via invite link (/join?t=TOKEN) ───────────────
export function AppManagerJoin() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const params = new URLSearchParams(location.search)
  const token = params.get('t') ?? ''
  // Роль и название пространства — только для копирайта (ADR-013): бэкенд кладёт их
  // в ссылку при создании приглашения исключительно для отображения. На результат
  // submit никак не влияют — accept_invite определяет всё заново по токену, так что
  // подмена этих двух параметров в скопированной ссылке ничего не даёт.
  const inviteRole = params.get('r') ?? ''
  const workspaceName = params.get('w') ?? ''
  const isCreatorInvite = inviteRole === 'creator'
  // Старые ссылки (разосланы до этого деплоя) параметров не несут — тогда текст
  // остаётся нейтральным, как и был.
  const roleKnown = inviteRole === 'creator' || inviteRole === 'manager' || inviteRole === 'curator'

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!name.trim()) return setError('Введите имя')
    if (!EMAIL_RE.test(email)) return setError('Введите корректный email')
    if (password.length < 8) return setError('Пароль — минимум 8 символов')
    setError('')
    setBusy(true)
    try {
      // Креатора ведём сразу в портал: /app/dashboard ему всё равно закрыт, и
      // редирект охраны давал лишний кадр чужого экрана.
      const joined = await apiManagerJoin(token, name.trim(), email, password)
      login(joined)
      navigate(joined.role === 'creator' ? '/portal' : '/app/dashboard', { replace: true })
    } catch {
      setError('Не удалось зарегистрироваться. Ссылка могла истечь.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dk">
      <div className="auth">
        <div className="pane form-side">
          <ChromeSmip size={30} />
          <div style={{ marginTop: 64 }}>
            {/* По этой же ссылке приходят и креаторы (у них нет ни команды, ни
                планов — только своя статистика), и сотрудники. Роль теперь известна
                из query (ADR-013); без неё (старая ссылка) текст остаётся нейтральным
                и верным для обеих аудиторий. */}
            <div className="chip accent" style={{ marginBottom: 18, height: 26 }}>
              <Ic n="users" size={12} />
              {!roleKnown ? 'Приглашение' : isCreatorInvite ? 'Приглашение в портал' : 'Приглашение в команду'}
            </div>
            <h1 className="disp" style={{ fontSize: 40 }}>
              Присоединиться
              <span className="it muted">
                {' '}
                {workspaceName ? `к «${workspaceName}»` : 'к пространству'}
              </span>
            </h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 10 }}>
              {roleKnown && isCreatorInvite
                ? 'Задайте пароль — по нему вы будете заходить смотреть свою статистику'
                : 'Задайте пароль — по нему вы будете входить дальше'}
            </div>
          </div>

          <form style={{ marginTop: 38 }} onSubmit={submit}>
            <div className="field">
              <label>Ваше имя</label>
              <div className={'input' + (name ? ' filled' : '')}>
                <Ic n="user" size={15} />
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя Фамилия" autoComplete="name" autoFocus />
              </div>
            </div>
            <div className="field">
              <label>Email</label>
              <div className={'input' + (email ? ' filled' : '')}>
                <Ic n="mail" size={15} />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.ru" autoComplete="email" />
              </div>
            </div>
            <div className="field">
              <label>Пароль</label>
              <div className="input">
                <Ic n="lock" size={15} />
                <input type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Минимум 8 символов" autoComplete="new-password" />
                <button type="button" className="reveal" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Скрыть' : 'Показать'}>
                  <Ic n={showPw ? 'eyeoff' : 'eye'} size={15} />
                </button>
              </div>
            </div>
            {error && (
              <div className="form-error">
                <Ic n="alert" size={13} />
                {error}
              </div>
            )}
            <button type="submit" className={'btn primary lg' + (busy ? ' is-loading' : '')} disabled={busy} style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>
              Создать аккаунт и войти <Ic n="arrow" size={14} />
            </button>
          </form>

          <div style={{ marginTop: 'auto', paddingTop: 36, fontSize: 13, color: 'var(--ink-3)' }}>
            Уже есть аккаунт?{' '}
            <span style={{ color: 'var(--ink)', fontWeight: 500, cursor: 'pointer' }} onClick={() => navigate('/login')}>
              Войти →
            </span>
          </div>
        </div>

        <div className="pane brand-side">
          <div className="brand-sky" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
            <div className="bstar-halo" />
            <div style={{ position: 'absolute', right: -120, top: -60, opacity: 0.045, transform: 'rotate(-8deg)' }}>
              <SmipLogo size={520} />
            </div>
          </div>
          <div style={{ position: 'relative', zIndex: 1, margin: 'auto 0', width: '100%' }}>
            <div className="chip" style={{ marginBottom: 22 }}>
              <span className="dot" style={{ background: 'var(--accent)' }} />
              {roleKnown && !isCreatorInvite ? 'Команда' : 'Рабочее пространство'}
            </div>
            {roleKnown && !isCreatorInvite ? (
              <>
                <h2 className="disp" style={{ fontSize: 48, maxWidth: '16ch' }}>
                  Управляйте командой <span className="chrome" style={{ fontSize: 48 }}>вместе</span>
                </h2>
                <div className="muted" style={{ fontSize: 15, marginTop: 18, maxWidth: '38ch' }}>
                  Добавляйте креаторов и смотрите аналитику по всем площадкам — всё в одном месте.
                </div>
              </>
            ) : (
              <>
                <h2 className="disp" style={{ fontSize: 48, maxWidth: '16ch' }}>
                  Ролики и метрики <span className="chrome" style={{ fontSize: 48 }}>в одном месте</span>
                </h2>
                <div className="muted" style={{ fontSize: 15, marginTop: 18, maxWidth: '38ch' }}>
                  Просмотры, лайки, комментарии и репосты по всем площадкам — собираются сами.
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
