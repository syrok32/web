import { useRef, useState } from 'react'
import type { CreatorContentItem, CreatorContentPage, ContentProvenanceSource } from '@/api/client'
import { fmt } from '@/lib/format'
import { PLAT_MAP, Plat } from '@/components/ui'

export interface CreatorContentPanelProps {
  page: CreatorContentPage | null
  loading: boolean
  error: string
  partial?: boolean
  truncated?: boolean
  onRetry: () => void
  onPageChange: (offset: number) => void
  onRefresh: (item: CreatorContentItem) => Promise<void>
}

const sourceLabel = (source: ContentProvenanceSource | null, immutable = false): string => {
  if (source === 'profile') return immutable ? 'Найдено в профиле' : 'Собрано из профиля'
  if (source === 'url_fallback') return immutable ? 'Найдено по прямой ссылке' : 'Собрано по прямой ссылке'
  return 'Источник не передан API'
}

const metric = (value: number | null): string => value == null ? '—' : fmt(value)

const contentIdentity = (item: CreatorContentItem): string => JSON.stringify([
  item.userBloggerId,
  item.rawPlatform,
  item.externalContentId ?? item.link,
  item.externalContentId ? null : item.contentDate,
])

export function CreatorContentPanel({
  page,
  loading,
  error,
  partial = false,
  truncated = false,
  onRetry,
  onPageChange,
  onRefresh,
}: CreatorContentPanelProps) {
  const [selected, setSelected] = useState<CreatorContentItem | null>(null)
  const [refreshingItem, setRefreshingItem] = useState<CreatorContentItem | null>(null)
  const refreshInFlight = useRef(false)

  const refresh = async (item: CreatorContentItem) => {
    if (refreshInFlight.current || !item.userBloggerId || !item.platform || !item.link) return
    if (!window.confirm('Обновление публикации запускает платную задачу сбора. Продолжить?')) return
    refreshInFlight.current = true
    setRefreshingItem(item)
    try {
      await onRefresh(item)
    } finally {
      refreshInFlight.current = false
      setRefreshingItem(null)
    }
  }

  if (loading && !page) {
    return <div role="status" className="glass" style={{ padding: 24 }}>Загружаем публикации…</div>
  }

  if (error && !page) {
    return (
      <div role="alert" className="glass" style={{ padding: 24 }}>
        <div style={{ color: 'var(--bad)', marginBottom: 12 }}>{error}</div>
        <button type="button" className="btn sm ghost" onClick={onRetry}>Повторить загрузку</button>
      </div>
    )
  }

  if (!page || page.total === 0) {
    return (
      <div className="glass" style={{ padding: 24 }}>
        <div style={{ fontWeight: 600 }}>Публикаций пока нет</div>
        <div className="muted" style={{ fontSize: 12, marginTop: 5 }}>Они появятся после успешного сбора площадки.</div>
      </div>
    )
  }

  const first = page.offset + 1
  const last = page.offset + page.items.length
  const contextWarnings = [
    partial ? 'В истории есть частично завершённые задачи: часть публикаций могла не собраться.' : '',
    truncated ? 'Выдача одной из задач была ограничена площадкой или лимитом задачи.' : '',
  ].filter(Boolean)

  return (
    <section aria-label="Публикации креатора" style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Публикации</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{first}–{last} из {page.total}</div>
        </div>
        <button type="button" className="btn sm ghost" disabled={loading} onClick={onRetry}>
          {loading ? 'Обновляем…' : 'Обновить список'}
        </button>
      </div>

      {contextWarnings.length > 0 && (
        <div role="alert" style={{ padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 9, fontSize: 12 }}>
          {contextWarnings.join(' ')}
        </div>
      )}
      {error && <div role="alert" style={{ color: 'var(--bad)', fontSize: 12 }}>{error} Показаны ранее загруженные данные.</div>}

      <div style={{ display: 'grid', gap: 8 }}>
        {page.items.map((item, index) => {
          const key = item.externalContentId ? contentIdentity(item) : `${contentIdentity(item)}:${index}`
          const title = item.description.trim() || item.externalContentId || item.link || 'Публикация без названия'
          const isRefreshing = refreshingItem === item
          return (
            <article key={key} className="glass" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'flex-start' }}>
                <button
                  type="button"
                  onClick={() => setSelected(item)}
                  aria-label={`Открыть публикацию: ${title}`}
                  style={{ background: 'none', border: 0, padding: 0, color: 'inherit', textAlign: 'left', cursor: 'pointer', minWidth: 0 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {item.platform ? (
                      <span className="chip"><Plat p={item.platform} /> {PLAT_MAP[item.platform].name}</span>
                    ) : item.rawPlatform ? (
                      <span className="chip" title="Эта площадка не поддерживается текущим web-клиентом">{item.rawPlatform} · недоступно</span>
                    ) : null}
                    {item.isRemix && <span className="chip">ремикс</span>}
                  </div>
                  <div style={{ fontWeight: 600, marginTop: 8 }}>{title}</div>
                  <div className="muted" style={{ fontSize: 11, marginTop: 5 }}>
                    {item.contentDate} · {sourceLabel(item.discoverySource, true)} · {sourceLabel(item.collectionSource)}
                  </div>
                </button>
                <button
                  type="button"
                  className={'btn sm ghost' + (isRefreshing ? ' is-loading' : '')}
                  disabled={refreshingItem !== null || !item.userBloggerId || !item.platform || !item.link}
                  onClick={() => void refresh(item)}
                  title={!item.userBloggerId || !item.platform || !item.link ? 'API не передал аккаунт, площадку или ссылку для точечного обновления' : undefined}
                >
                  {isRefreshing ? 'Обновляем…' : 'Обновить публикацию'}
                </button>
              </div>
              <div className="muted" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 12, fontSize: 12 }}>
                <span>Просмотры: {metric(item.views)}</span>
                <span>Лайки: {metric(item.likes)}</span>
                <span>Комментарии: {metric(item.comments)}</span>
                <span>Репосты: {metric(item.shares)}</span>
              </div>
            </article>
          )
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="btn sm ghost" aria-label="Предыдущая страница" disabled={page.offset === 0 || loading} onClick={() => onPageChange(Math.max(0, page.offset - page.limit))}>Назад</button>
        <button type="button" className="btn sm ghost" aria-label="Следующая страница" disabled={!page.hasMore || loading} onClick={() => onPageChange(page.offset + page.limit)}>Дальше</button>
      </div>

      {selected && (
        <div role="dialog" aria-modal="true" aria-label="Карточка публикации" style={{ position: 'fixed', inset: 0, zIndex: 70, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,.6)' }} onClick={() => setSelected(null)}>
          <div className="glass" style={{ width: 'min(620px, 100%)', maxHeight: '85vh', overflow: 'auto', padding: 24 }} onClick={(event) => event.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div className="muted" style={{ fontSize: 11 }}>Канонический ID</div>
                <div className="num" style={{ marginTop: 3 }}>{selected.externalContentId ?? 'Не передан API'}</div>
              </div>
              <button type="button" className="btn sm ghost" onClick={() => setSelected(null)}>Закрыть</button>
            </div>
            <div style={{ display: 'grid', gap: 8, marginTop: 18, fontSize: 13 }}>
              <div>{selected.contentKind ? `Тип: ${selected.contentKind}` : 'Тип не передан API'}</div>
              <div>{sourceLabel(selected.discoverySource, true)}</div>
              <div>{sourceLabel(selected.collectionSource)}</div>
            </div>
            <h3 style={{ fontSize: 14, margin: '22px 0 8px' }}>Текущий снимок метрик</h3>
            <div className="muted" style={{ fontSize: 12 }}>
              {selected.parsedAt ? new Date(selected.parsedAt).toLocaleString('ru-RU') : 'Время сбора не передано API'} · {sourceLabel(selected.collectionSource)}
            </div>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 10, fontSize: 12 }}>
              <span>Просмотры: {metric(selected.views)}</span>
              <span>Лайки: {metric(selected.likes)}</span>
              <span>Комментарии: {metric(selected.comments)}</span>
              <span>Репосты: {metric(selected.shares)}</span>
            </div>
            <div style={{ marginTop: 22, padding: 14, border: '1px solid var(--line)', borderRadius: 10 }}>
              <strong style={{ fontSize: 13 }}>История метрик недоступна</strong>
              <div className="muted" style={{ fontSize: 12, marginTop: 5 }}>API пока отдаёт только текущий снимок публикации и не предоставляет версии по датам.</div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
