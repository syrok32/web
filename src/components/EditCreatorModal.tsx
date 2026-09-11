import { useState } from 'react'
import { store, parseLinks } from '@/data/store'
import { parseWbArticles } from '@/lib/wb'
import { useApi } from '@/lib/useApi'
import { updateCreatorApi, addCreatorAccount, getCuratorOptions, ApiError } from '@/api/client'
import { MultiLinkInput } from '@/components/MultiLinkInput'
import { Av, Ic, Plat } from '@/components/ui'
import { useToast } from '@/lib/toast'
import type { AccountStatus, Creator, SocialAccount, WbMode } from '@/data/types'
import React from 'react'

// SocialAccount no longer carries a URL (id-based model). Synthesize a platform
// URL from platform + username so the link textarea round-trips through
// parseLinks/detectPlatform exactly as before.
const PLAT_URL: Record<string, string> = {
  YT: 'https://youtube.com/',
  TT: 'https://tiktok.com/',
  IG: 'https://instagram.com/',
  VK: 'https://vk.com/',
  TH: 'https://threads.net/',
}
const accountUrl = (a: SocialAccount): string => (PLAT_URL[a.platform] ?? 'https://') + a.username

// Account health badge meta (dot + label, not colour alone). Error/banned get a red highlight.
const ACC_STATUS: Record<AccountStatus, { label: string; color: string }> = {
  active: { label: 'Активен', color: 'var(--good)' },
  error: { label: 'Ошибка', color: 'var(--warn)' },
  banned: { label: 'Забанен', color: 'var(--bad)' },
}

export function EditCreatorModal({ c, onClose, onSaved }: { c: Creator; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [name, setName] = useState(c.name)
  const [curator, setCuratorVal] = useState(c.curator)
  const [tagInput, setTagInput] = useState(c.tags.join(', '))
  // F13/F15: PATCH /creators/{id} принимает curator_id — кандидаты берём из команды.
  const { data: curatorList } = useApi(getCuratorOptions, [])
  const curatorOpts = (curatorList ?? []).map((m) => m.name)
  const [busy, setBusy] = useState(false)
  const [linksRaw, setLinksRaw] = useState(() =>
    (c.accounts ?? []).map(accountUrl).filter(Boolean).join('\n')
  )
  const [wbRaw, setWbRaw] = useState(() => store.getArticles(c.h).map((a) => a.art).join('\n'))
  const [wbKeywords, setWbKeywords] = useState((c.wbKeywords ?? []).join(', '))
  const [wbMode, setWbMode] = useState<WbMode>(c.wbMode ?? 'relevant')

  const save = async () => {
    if (busy) return
    const tags = tagInput.split(',').map((t) => t.trim()).filter(Boolean)
    const { valid: wbCodes } = parseWbArticles(wbRaw)
    const keywords = wbKeywords.split(',').map((s) => s.trim()).filter(Boolean)
    const parsedLinks = parseLinks(linksRaw)
    const newAccounts: SocialAccount[] = parsedLinks
      .filter((p) => p.platform)
      .map((p, i): SocialAccount => {
        const username = p.handle || p.url
        // Reuse the existing account (keeps its id/stats/status) when the link is
        // unchanged; otherwise fall back to a platform+username match.
        const existing = (c.accounts ?? []).find(
          (a) => accountUrl(a) === p.url || (a.platform === p.platform && a.username === username),
        )
        return (
          existing ?? {
            id: `${c.id}_${p.platform!.toLowerCase()}_${i}`,
            creatorId: c.id,
            platform: p.platform!,
            username,
            fullName: name.trim() || c.name,
            status: 'active',
            isActive: true,
            followers: 0,
            parsingStatus: 'pending',
            stats: { views: 0, videos: 0, likes: 0, comments: 0, shares: 0, er: '—', trend: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
          }
        )
      })
    // F13: имя, теги и куратор — через PATCH /creators/{id}; новые ссылки — POST …/accounts.
    // Удаления аккаунта в API нет (см. ⛔ в списке работ), поэтому существующие аккаунты
    // никогда не выбрасываем из store — иначе UI разошёлся бы с бэкендом.
    const existing = c.accounts ?? []
    const displayName = name.trim() || c.name
    const curatorPick = (curatorList ?? []).find((m) => m.name === curator)
    const addedAccounts = newAccounts.filter((a) => !existing.includes(a))
    const addedLinks = parsedLinks.filter(
      (p) => p.platform && !existing.some((a) => accountUrl(a) === p.url || (a.platform === p.platform && a.username === (p.handle || p.url))),
    )
    const removedCount = existing.length - newAccounts.filter((a) => existing.includes(a)).length
    setBusy(true)
    try {
      await updateCreatorApi(c.id, {
        display_name: displayName,
        tags,
        ...(curatorPick && curatorPick.id !== c.curatorId ? { curator_id: curatorPick.id } : {}),
      })
      for (const p of addedLinks) await addCreatorAccount(c.id, p.url, wbMode === 'all' || wbCodes.length > 0)
    } catch (e) {
      setBusy(false)
      toast.error(e instanceof ApiError ? e.message : 'Не удалось сохранить изменения')
      return
    }
    setBusy(false)
    const mergedAccounts = [...existing, ...addedAccounts]
    const plats = [...new Set(mergedAccounts.map((a) => a.platform))] as typeof c.plats
    store.setArticles(c.h, wbCodes)
    store.updateCreator(c.h, {
      name: displayName,
      curator: curatorPick?.name ?? c.curator,
      curatorId: curatorPick?.id ?? c.curatorId,
      tags,
      accounts: mergedAccounts,
      plats,
      wbKeywords: keywords,
      wbMode,
    })
    toast.success(removedCount > 0 ? 'Сохранено. Удалить аккаунт через API пока нельзя — ссылки остались' : 'Изменения сохранены')
    onSaved()
    onClose()
  }

  const inp: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '11px 13px', borderRadius: 10,
    border: '1px solid var(--line-3)', background: 'var(--fill-1)', fontSize: 13,
    color: 'var(--ink)', outline: 'none',
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'grid', placeItems: 'center', padding: 24, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)' }}
      onClick={onClose}
    >
      <div className="glass" style={{ width: 560, maxHeight: '90vh', overflowY: 'auto', padding: 28, display: 'flex', flexDirection: 'column', gap: 18 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="upper" style={{ marginBottom: 6 }}>Редактировать</div>
            <h2 className="disp" style={{ fontSize: 26 }}>{c.name}</h2>
          </div>
          <button className="iconbtn" style={{ width: 34, height: 34 }} onClick={onClose} aria-label="Закрыть">
            <Ic n="cross" size={13} />
          </button>
        </div>

        <div>
          <div className="upper" style={{ marginBottom: 8 }}>Имя</div>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя креатора" style={inp} />
        </div>

        <div>
          <div className="upper" style={{ marginBottom: 8 }}>Куратор</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {curatorOpts.map((opt) => (
              <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '8px 12px', borderRadius: 10, border: `1px solid ${curator === opt ? 'var(--accent)' : 'var(--line)'}`, background: curator === opt ? 'var(--accent-soft)' : 'var(--fill-1)', transition: 'all .12s' }}>
                <input type="radio" name="curator-edit" value={opt} checked={curator === opt} onChange={() => setCuratorVal(opt)} style={{ display: 'none' }} />
                <Av name={opt} size={22} />
                <span style={{ fontSize: 13 }}>{opt}</span>
                {curator === opt && <Ic n="check" size={13} />}
              </label>
            ))}
          </div>
        </div>

        <div>
          <div className="upper" style={{ marginBottom: 8 }}>Теги <span style={{ textTransform: 'none', letterSpacing: 0, color: 'var(--ink-4)', fontSize: 10 }}>· через запятую</span></div>
          <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder="топ, бьюти, бренд X" style={inp} />
          {tagInput.trim() && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {tagInput.split(',').map((t) => t.trim()).filter(Boolean).map((t) => (
                <span key={t} className="chip" style={{ height: 22, fontSize: 11 }}>{t}</span>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="upper" style={{ marginBottom: 8 }}>Площадки <span style={{ textTransform: 'none', letterSpacing: 0, color: 'var(--ink-4)', fontSize: 10 }}>· ссылки</span></div>
          <MultiLinkInput value={linksRaw} onChange={setLinksRaw} />
          {(c.accounts ?? []).length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
              {(c.accounts ?? []).map((a) => {
                const st = ACC_STATUS[a.status]
                const bad = a.status === 'error' || a.status === 'banned'
                return (
                  <div
                    key={a.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '7px 10px',
                      borderRadius: 9,
                      border: `1px solid ${bad ? st.color : 'var(--line)'}`,
                      background: a.status === 'error' ? 'rgba(255,94,94,0.08)' : 'var(--fill-1)',
                    }}
                  >
                    <Plat p={a.platform} />
                    <span style={{ fontSize: 12, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.username}</span>
                    <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                      <span style={{ width: 7, height: 7, borderRadius: 999, background: st.color }} />
                      <span style={{ fontSize: 11, fontWeight: 500, color: st.color }}>{st.label}</span>
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
          <span className="upper" style={{ fontSize: 9, color: 'var(--ink-4)', letterSpacing: '0.1em' }}>WB-аналитика</span>
          <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <div className="upper" style={{ marginBottom: 6 }}>Артикулы WB</div>
            <textarea
              rows={3}
              value={wbRaw}
              onChange={(e) => setWbRaw(e.target.value)}
              placeholder={'ww12345\n1234567890'}
              style={{ ...inp, resize: 'none', fontFamily: 'monospace', fontSize: 12, padding: '9px 11px', lineHeight: 1.6 }}
            />
            {wbRaw.trim() && (() => {
              const { valid, invalid } = parseWbArticles(wbRaw)
              return (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5, alignItems: 'center' }}>
                  {valid.map((a) => <span key={a} className="chip accent" style={{ height: 19, fontSize: 10 }}>{a}</span>)}
                  {invalid.map((a) => <span key={a} className="chip" style={{ height: 19, fontSize: 10, borderColor: 'var(--bad,#f44)', color: 'var(--bad,#f44)' }}>✕ {a}</span>)}
                  {valid.length > 0 && <span className="muted" style={{ fontSize: 11 }}>{valid.length} распознано</span>}
                </div>
              )
            })()}
          </div>
          <div>
            <div className="upper" style={{ marginBottom: 6 }}>Ключевые слова</div>
            <textarea
              rows={3}
              value={wbKeywords}
              onChange={(e) => setWbKeywords(e.target.value)}
              placeholder={'крем для лица\nуход, бьюти'}
              style={{ ...inp, resize: 'none', fontSize: 12, padding: '9px 11px', lineHeight: 1.6 }}
            />
          </div>
        </div>

        <div>
          <div className="upper" style={{ marginBottom: 8 }}>Режим сборки</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {(['relevant', 'all'] as const).map((m) => {
              const active = wbMode === m
              return (
                <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px', borderRadius: 10, border: `1px solid ${active ? 'var(--accent)' : 'var(--line-3)'}`, background: active ? 'var(--accent-soft)' : 'var(--fill-1)', cursor: 'pointer' }}>
                  <input type="radio" name="wb-mode-edit" checked={active} onChange={() => setWbMode(m)} style={{ accentColor: 'var(--accent)', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 500 }}>{m === 'relevant' ? 'Только релевантные' : 'Все + разметка'}</div>
                    <div className="muted" style={{ fontSize: 10, marginTop: 1 }}>{m === 'relevant' ? 'Видео с упоминанием' : 'A/B — все + маркировка'}</div>
                  </div>
                </label>
              )
            })}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button className="btn ghost" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={save}>Сохранить</button>
        </div>
      </div>
    </div>
  )
}
