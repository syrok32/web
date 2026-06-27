// Auth.tsx — Login · Signup · Onboarding · Creator login.
// Visuals 1:1 with the prototype; forms are controlled, validated and wired to
// the (mock) auth layer. From dark-auth.jsx + dark-mvp2.jsx.

import { Fragment, useState } from 'react'
import type { FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { fmt } from '@/lib/format'
import { useAuth } from '@/lib/auth'
import { apiCreatorLoginByPin, apiLogin, apiManagerJoin, apiSignup } from '@/api/client'
import { CREATORS, PARSE_PLATFORMS } from '@/data'
import { Av, ChromeSmip, Ic, Plat, PLAT_MAP, SmipLogo, Spark } from '@/components/ui'
import { BrandBackdrop, PixelStar, PuzzleScene } from '@/components/Illustration'
import { SheetsImport, TgIcon } from '@/components/Mvp'
import { MultiLinkInput } from '@/components/MultiLinkInput'
import { parseLinks } from '@/data/store'
import { useToast } from '@/lib/toast'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

// ── Login ───────────────────────────────────────────────────────────────────
export function AppLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const toast = useToast()
  const from = (location.state as { from?: string } | null)?.from ?? '/app/dashboard'

  const [email, setEmail] = useState('anna@seasilk.ru')
  const [password, setPassword] = useState('demo12345')
  const [showPw, setShowPw] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!EMAIL_RE.test(email)) return setError('Введите корректный email')
    if (password.length < 6) return setError('Пароль — минимум 6 символов')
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, marginBottom: 24 }}>
              <button type="button" className={'checkbox' + (remember ? ' on' : '')} onClick={() => setRemember((v) => !v)}>
                <span className="box">
                  <Ic n="check" size={11} sw={2} />
                </span>
                Запомнить меня
              </button>
              <span style={{ fontSize: 12, color: 'var(--ink-2)', cursor: 'pointer' }}>Забыли пароль?</span>
            </div>
            <button type="submit" className={'btn primary lg' + (busy ? ' is-loading' : '')} disabled={busy} style={{ width: '100%', justifyContent: 'center' }}>
              Войти <Ic n="arrow" size={14} />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '24px 0', color: 'var(--ink-4)', fontSize: 12 }}>
              <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
              или
              <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
            </div>
            <button type="button" className="btn lg" style={{ width: '100%', justifyContent: 'center' }} onClick={() => submit()}>
              Войти через Яндекс ID
            </button>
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
            <div style={{ display: 'flex', gap: 12, marginTop: 36 }}>
              {CREATORS.slice(0, 3).map((c) => (
                <div key={c.h} className="glass" style={{ padding: 14, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Av name={c.name} size={30} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap' }}>{c.name.split(' ')[0]}</div>
                      <div className="num" style={{ fontSize: 10, color: 'var(--ink-4)' }}>
                        {fmt(c.followers)}
                      </div>
                    </div>
                  </div>
                  <Spark data={c.trend} h={28} color="var(--accent)" />
                </div>
              ))}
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
  const toast = useToast()
  const [workspace, setWorkspace] = useState('SeaSilk Content')
  const [email, setEmail] = useState('anna@seasilk.ru')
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
    } catch {
      setError('Не удалось создать пространство. Попробуйте ещё раз.')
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

          <button
            type="button"
            className="btn lg"
            style={{ width: '100%', justifyContent: 'center', marginTop: 28 }}
            onClick={() => toast.info('Яндекс ID — в разработке')}
          >
            <TgIcon size={15} />
            Продолжить с Яндекс ID
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '18px 0', color: 'var(--ink-4)', fontSize: 12 }}>
            <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
            или
            <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
          </div>

          <form style={{ marginTop: 36 }} onSubmit={submit}>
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
  const [url, setUrl] = useState('https://tiktok.com/@dimaloseff')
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
              Профиль или ролик из TikTok, YouTube, Instagram, VK, Threads или Pinterest. Платформа определится автоматически.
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
              <button className="btn primary lg" disabled={!canContinue} aria-disabled={!canContinue} onClick={() => navigate('/app/dashboard')}>
                {recognized.length > 1 ? `Добавить ${recognized.length} площадки и запустить парсинг` : 'Добавить и запустить парсинг'} <Ic n="arrow" size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Creator login — PIN entry (token auto-login handled in Portal.tsx) ────────
export function AppCreatorLogin() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const toast = useToast()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    const cleaned = pin.replace(/\D/g, '')
    if (cleaned.length !== 6) return setError('PIN-код — 6 цифр')
    setError('')
    setBusy(true)
    try {
      login(await apiCreatorLoginByPin(cleaned))
      navigate('/portal', { replace: true })
    } catch {
      setError('Неверный PIN. Запросите новый у менеджера.')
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
            <div className="muted" style={{ fontSize: 14, marginTop: 10 }}>
              Введите PIN из приглашения — или откройте ссылку, которую прислал менеджер
            </div>
          </div>

          <form style={{ marginTop: 38 }} onSubmit={submit}>
            <div className="field">
              <label>PIN-код</label>
              <div className={'input' + (pin ? ' filled' : '')}>
                <Ic n="lock" size={15} />
                <input
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6 цифр из приглашения"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  style={{ fontFamily: pin ? 'var(--ff-mono)' : undefined, letterSpacing: pin ? '0.28em' : undefined, fontSize: pin ? 24 : undefined, fontVariantNumeric: pin ? 'tabular-nums' : undefined }}
                />
              </div>
            </div>
            {error && (
              <div className="form-error">
                <Ic n="alert" size={13} />
                {error}
              </div>
            )}
            <button type="submit" className={'btn primary lg' + (busy ? ' is-loading' : '')} disabled={busy || pin.length < 6} style={{ width: '100%', justifyContent: 'center' }}>
              Войти в кабинет <Ic n="arrow" size={14} />
            </button>
          </form>

          <div style={{ marginTop: 'auto', paddingTop: 36, fontSize: 13, color: 'var(--ink-3)' }}>
            Не получили приглашение?{' '}
            <span style={{ color: 'var(--ink)', fontWeight: 500, cursor: 'pointer' }} onClick={() => toast.info('Свяжитесь с менеджером, который вас добавил')}>
              Напишите менеджеру →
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
              Личный кабинет
            </div>
            <h2 className="disp" style={{ fontSize: 50, maxWidth: '15ch' }}>
              Видьте свой <span className="chrome" style={{ fontSize: 50 }}>результат</span> в реальном времени
            </h2>
            <div className="muted" style={{ fontSize: 15, marginTop: 18, maxWidth: '38ch' }}>
              Метрики по всем площадкам и личный план на месяц — в одном месте.
            </div>
            <div className="kpi" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginTop: 32 }}>
              {([['Просмотры · 30д', '8,4M', 'eye'], ['Ср. ER', '7,2%', 'zap'], ['План месяца', '74%', 'target'], ['Новые сегодня', '3', 'sparkle']] as Array<[string, string, string]>).map(([l, v, ic]) => (
                <div className="glass" key={l} style={{ padding: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span style={{ width: 28, height: 28, borderRadius: 8, display: 'grid', placeItems: 'center', background: 'var(--accent-soft)', color: 'var(--accent-2)' }}><Ic n={ic} size={14} /></span>
                    <span className="upper" style={{ fontSize: 10 }}>{l}</span>
                  </div>
                  <div className="disp" style={{ fontSize: 30, marginTop: 10, letterSpacing: '-0.03em' }}>{v}</div>
                </div>
              ))}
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
  const [cooldown, setCooldown] = useState(0)

  const resend = () => {
    setCooldown(60)
    const t = setInterval(() => setCooldown((c) => { if (c <= 1) { clearInterval(t); return 0 } return c - 1 }), 1000)
  }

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
              className="btn lg"
              style={{ justifyContent: 'center' }}
              disabled={cooldown > 0}
              onClick={resend}
            >
              {cooldown > 0 ? `Отправить повторно через ${cooldown} сек` : 'Отправить повторно'}
            </button>
            <button
              type="button"
              className="btn primary lg"
              style={{ justifyContent: 'center' }}
              onClick={() => navigate('/onboarding')}
            >
              Пропустить (демо) <Ic n="arrow" size={14} />
            </button>
          </div>
          <div style={{ marginTop: 'auto', paddingTop: 36, fontSize: 13, color: 'var(--ink-3)', textAlign: 'center' }}>
            Не пришло? Проверьте папку «Спам»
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

  const token = new URLSearchParams(location.search).get('t') ?? ''

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!name.trim()) return setError('Введите имя')
    if (!EMAIL_RE.test(email)) return setError('Введите корректный email')
    if (password.length < 6) return setError('Пароль — минимум 6 символов')
    setError('')
    setBusy(true)
    try {
      login(await apiManagerJoin(token, name.trim(), email, password))
      navigate('/app/dashboard', { replace: true })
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
            <div className="chip accent" style={{ marginBottom: 18, height: 26 }}>
              <Ic n="users" size={12} />
              Приглашение в команду
            </div>
            <h1 className="disp" style={{ fontSize: 40 }}>
              Присоединиться<span className="it muted"> к спейсу</span>
            </h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 10 }}>
              Создайте аккаунт и начните работу с командой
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
                <input type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Минимум 6 символов" autoComplete="new-password" />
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
              Рабочее пространство
            </div>
            <h2 className="disp" style={{ fontSize: 48, maxWidth: '16ch' }}>
              Управляйте командой <span className="chrome" style={{ fontSize: 48 }}>вместе</span>
            </h2>
            <div className="muted" style={{ fontSize: 15, marginTop: 18, maxWidth: '38ch' }}>
              Добавляйте креаторов, смотрите аналитику и ставьте планы — всё в одном месте.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
