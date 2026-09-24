import { useRef, useState } from 'react'
import type { ParsingJob } from '@/lib/parsing-workflow'
import { parsingJobProgress } from '@/lib/parsing-workflow'

const LABEL: Record<ParsingJob['status'], string> = {
  queued: 'В очереди',
  running: 'Сбор идёт',
  completed: 'Завершён',
  partial: 'Частично завершён',
  failed: 'Ошибка',
  cancelled: 'Отменён',
  insufficient_credits: 'Недостаточно кредитов',
}

const count = (value: number | null): string => value == null ? '—' : String(value)

const targetIdentity = (value: string): string | null => {
  try {
    const url = new URL(value)
    return `${url.protocol}//${url.hostname}${url.pathname || '/'}`
  } catch {
    return null
  }
}

export function ParsingJobStatus({ job, onRetry }: { job: ParsingJob; onRetry?: (targetUrls: string[]) => Promise<void> }) {
  const progress = parsingJobProgress(job)
  const retryTargets = job.issues.flatMap((issue) => {
    if (!issue.retryable || issue.scope !== 'target' || !issue.target) return []
    const exact = job.targetUrls.filter((url) => url === issue.target)
    if (exact.length === 1) return exact
    const identity = targetIdentity(issue.target)
    if (!identity) return []
    const candidates = job.targetUrls.filter((url) => targetIdentity(url) === identity)
    return candidates.length === 1 ? candidates : []
  }).filter((url, index, all) => all.indexOf(url) === index)
  const [retrying, setRetrying] = useState(false)
  const retryInFlight = useRef(false)
  const saved = job.new == null || job.updated == null ? null : job.new + job.updated
  const retry = async () => {
    if (retryInFlight.current || !onRetry || retryTargets.length === 0) return
    retryInFlight.current = true
    if (!window.confirm('Повторный сбор может списать кредиты. Запустить только ошибочные ссылки?')) {
      retryInFlight.current = false
      return
    }
    setRetrying(true)
    try {
      await onRetry([...retryTargets])
    } finally {
      retryInFlight.current = false
      setRetrying(false)
    }
  }
  return (
    <section className="phase8-job-status" aria-label={`Задача парсинга ${job.id}`} style={{ padding: 12, border: '1px solid var(--line)', borderRadius: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <strong>{LABEL[job.status]}</strong>
        <span className="muted">{progress}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Прогресс задачи парсинга"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        style={{ height: 6, marginTop: 8, overflow: 'hidden', borderRadius: 999, background: 'var(--fill-2)' }}
      >
        <span style={{ display: 'block', width: `${progress}%`, height: '100%', background: 'var(--accent)', borderRadius: 999 }} />
      </div>
      <div className="muted" style={{ marginTop: 6, fontSize: 12 }}>
        Сохранено: {count(saved)} · Пропущено: {count(job.skipped)} · Ошибок: {count(job.failed)}
      </div>
      {job.truncated && <div style={{ marginTop: 6, fontSize: 12 }}>Выдача ограничена площадкой или лимитом задачи.</div>}
      {job.issues.length > 0 && (
        <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12 }}>
          {job.issues.map((issue, index) => <li key={`${issue.code}-${issue.target ?? index}`}>{issue.message}</li>)}
        </ul>
      )}
      {retryTargets.length > 0 && onRetry && (
        <button type="button" className={'btn sm ghost' + (retrying ? ' is-loading' : '')} style={{ marginTop: 10 }} disabled={retrying} onClick={retry}>
          {retrying ? 'Повторяем…' : 'Повторить'}
        </button>
      )}
    </section>
  )
}
