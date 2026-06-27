// ScreensIndex.tsx — sitemap of every screen (review/QA aid, like the prototype's index.html).

import { Link } from 'react-router-dom'
import { ChromeSmip, Ic } from '@/components/ui'
import { ROUTES } from '@/routes'

export function ScreensIndex() {
  const groups: Array<{ sec: string; items: typeof ROUTES }> = []
  ROUTES.forEach((r) => {
    let g = groups.find((x) => x.sec === r.section)
    if (!g) {
      g = { sec: r.section, items: [] }
      groups.push(g)
    }
    g.items.push(r)
  })

  return (
    <div className="dk dk-scroll" style={{ background: 'var(--bg)', minHeight: '100%' }}>
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '64px 40px 80px', position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 36 }}>
          <div>
            <div className="upper" style={{ marginBottom: 12 }}>
              SMIP · карта экранов
            </div>
            <h1 className="disp" style={{ fontSize: 46, lineHeight: 1 }}>
              Все экраны <span className="muted">продукта</span>
            </h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 12, maxWidth: '60ch' }}>
              {ROUTES.length} экранов из hi-fi v3 — лендинг, вход, кабинет, добавление креатора, аналитика, портал и оплата.
            </div>
          </div>
          <ChromeSmip size={30} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          {groups.map((g) => (
            <div key={g.sec}>
              <div className="upper" style={{ marginBottom: 14 }}>
                {g.sec}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                {g.items.map((r, i) => (
                  <Link key={r.path} to={r.path} className="solid lift" style={{ padding: 18, display: 'flex', alignItems: 'center', gap: 14, borderRadius: 16 }}>
                    <span className="num" style={{ fontSize: 12, color: 'var(--ink-4)', width: 22, flex: '0 0 auto' }}>
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 500 }}>{r.label}</div>
                      <div className="num" style={{ fontSize: 11, color: 'var(--ink-4)', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {r.path}
                      </div>
                    </div>
                    <Ic n="arrow" size={15} />
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
