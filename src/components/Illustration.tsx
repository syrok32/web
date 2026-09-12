// Illustration.tsx — "everything clicks together" puzzle hero (puzzle-illustration.jsx)
// + auth brand backdrop with pixel sparkles (dark-auth.jsx).

import { useId } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { SmipLogo } from './ui'

// ── palettes ────────────────────────────────────────────────────────────────
interface Palette {
  pieces: Array<[string, string]>
  side: string
  deep: string
  glyph: string
  orbHi: string
  orbLo: string
  dot: string
}

export const PZ_PALETTES: Record<string, Palette> = {
  '#8FE0CE': {
    pieces: [['#CFF4EA', '#7FDAC3'], ['#B4EBDC', '#5FCDB1'], ['#97E2CE', '#46BA9A'], ['#DEF8F1', '#90E2CD']],
    side: '#0F4A3C', deep: '#0A372D', glyph: '#0E4438', orbHi: '#EAFBF6', orbLo: '#A9E9D8', dot: '#5CCFB5',
  },
  '#7FB4EE': {
    pieces: [['#D9E9FB', '#92BEF0'], ['#BEDCF7', '#72A9E9'], ['#A6CEF3', '#588FD9'], ['#E5F1FC', '#A2C8F2']],
    side: '#1D3E6B', deep: '#152E50', glyph: '#1E4070', orbHi: '#EFF6FE', orbLo: '#B6D6F6', dot: '#6FA7E8',
  },
  '#A99CF5': {
    pieces: [['#E4DFFC', '#ADA0F6'], ['#D2CAF9', '#9587EF'], ['#C0B4F6', '#7D6DE6'], ['#ECE8FD', '#BBB0F8']],
    side: '#2C2363', deep: '#211A4C', glyph: '#2D2466', orbHi: '#F4F1FE', orbLo: '#CFC7F9', dot: '#9183EE',
  },
}

// ── jigsaw geometry ─────────────────────────────────────────────────────────
const PZ_S = 200
const PZ_CR = 20
const PZ_KR = 25
const PZ_NH = 18

function pzEdge(sx: number, sy: number, ex: number, ey: number, type: string): string {
  if (type === 'flat') return `L ${ex} ${ey} `
  const mx = (sx + ex) / 2
  const my = (sy + ey) / 2
  const dx = Math.sign(ex - sx)
  const dy = Math.sign(ey - sy)
  const p1x = mx - dx * PZ_NH
  const p1y = my - dy * PZ_NH
  const p2x = mx + dx * PZ_NH
  const p2y = my + dy * PZ_NH
  const sweep = type === 'knob' ? 1 : 0
  return `L ${p1x} ${p1y} A ${PZ_KR} ${PZ_KR} 0 1 ${sweep} ${p2x} ${p2y} L ${ex} ${ey} `
}

function pzPiecePath(edges: [string, string, string, string]): string {
  const S = PZ_S
  const r = PZ_CR
  const [t, ri, b, l] = edges
  return (
    `M ${r} 0 ` +
    pzEdge(r, 0, S - r, 0, t) +
    `A ${r} ${r} 0 0 1 ${S} ${r} ` +
    pzEdge(S, r, S, S - r, ri) +
    `A ${r} ${r} 0 0 1 ${S - r} ${S} ` +
    pzEdge(S - r, S, r, S, b) +
    `A ${r} ${r} 0 0 1 0 ${S - r} ` +
    pzEdge(0, S - r, 0, r, l) +
    `A ${r} ${r} 0 0 1 ${r} 0 Z`
  )
}

const PZ_PATH_A = pzPiecePath(['flat', 'knob', 'notch', 'flat'])
const PZ_PATH_B = pzPiecePath(['flat', 'flat', 'knob', 'notch'])
const PZ_PATH_C = pzPiecePath(['knob', 'notch', 'flat', 'flat'])
const PZ_PATH_D = pzPiecePath(['notch', 'flat', 'flat', 'knob'])

// ── building blocks ─────────────────────────────────────────────────────────
function PieceSides({ d, pal }: { d: string; pal: Palette }) {
  const steps = 12
  const dx = -9
  const dy = 24
  const copies: ReactNode[] = []
  for (let i = steps; i >= 1; i--) {
    copies.push(
      <path
        key={i}
        d={d}
        fill={i >= steps - 1 ? pal.deep : pal.side}
        transform={`translate(${((dx * i) / steps).toFixed(2)} ${((dy * i) / steps).toFixed(2)})`}
      />,
    )
  }
  return <g>{copies}</g>
}

function PieceTop({ d, gradId, children }: { d: string; gradId: string; children?: ReactNode }) {
  return (
    <g>
      <path d={d} fill={`url(#${gradId})`} stroke="rgba(255,255,255,0.5)" strokeWidth="1.5" />
      <g transform="translate(100 100)">{children}</g>
    </g>
  )
}

function PieceStack({ d, gradId, pal, children }: { d: string; gradId: string; pal: Palette; children?: ReactNode }) {
  return (
    <g>
      <PieceSides d={d} pal={pal} />
      <PieceTop d={d} gradId={gradId}>
        {children}
      </PieceTop>
    </g>
  )
}

const GlyphPlay = ({ c }: { c: string }) => (
  <g>
    <circle r="38" fill="none" stroke={c} strokeWidth="6" opacity="0.85" />
    <path d="M -10 -19 L 24 0 L -10 19 Z" fill={c} opacity="0.85" />
  </g>
)
const GlyphChart = ({ c }: { c: string }) => (
  <g fill={c} opacity="0.85" transform="translate(0 -2)">
    <rect x="-36" y="6" width="17" height="30" rx="5" />
    <rect x="-8" y="-12" width="17" height="48" rx="5" />
    <rect x="20" y="-32" width="17" height="68" rx="5" />
  </g>
)
const GlyphPerson = ({ c }: { c: string }) => (
  <g fill={c} opacity="0.85">
    <circle cy="-20" r="17" />
    <rect x="-28" y="4" width="56" height="38" rx="19" />
  </g>
)
const GlyphHeart = ({ c }: { c: string }) => (
  <g fill={c} opacity="0.85" transform="translate(0 2) scale(1.25)">
    <rect x="-17" y="-17" width="34" height="34" transform="rotate(45)" />
    <circle cx="-12" cy="-12" r="17" />
    <circle cx="12" cy="-12" r="17" />
  </g>
)
const GlyphEye = ({ c }: { c: string }) => (
  <g>
    <ellipse rx="16" ry="10" fill="none" stroke={c} strokeWidth="4" />
    <circle r="5" fill={c} />
  </g>
)
const GlyphPlus = ({ c }: { c: string }) => (
  <g fill={c}>
    <rect x="-10" y="-2.5" width="20" height="5" rx="2.5" />
    <rect x="-2.5" y="-10" width="5" height="20" rx="2.5" />
  </g>
)

function Orb({ x, y, r, pal, float, children }: { x: number; y: number; r: number; pal: Palette; float?: string; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={float || ''}>
        <circle r={r} fill="url(#pzOrb)" stroke="rgba(255,255,255,0.65)" strokeWidth="1" filter="url(#pzDrop)" />
        <g fill={pal.glyph} opacity="0.8">
          {children}
        </g>
      </g>
    </g>
  )
}

// ── scene ───────────────────────────────────────────────────────────────────
export interface PuzzleSceneProps {
  accent: string
  tilt: number
  detach: number
  animate?: boolean
  decor?: boolean
  theme?: string
  compact?: boolean
}

export function PuzzleScene({ accent, tilt, detach, animate, decor, theme, compact }: PuzzleSceneProps) {
  const pal = PZ_PALETTES[accent] || PZ_PALETTES['#8FE0CE']
  const tx = 200 + detach * 0.78
  const ty = 200 + detach * 0.62
  const auto = theme === 'auto'
  const dark = theme !== 'Светлый'
  const line = auto ? 'var(--pz-line, rgba(255,255,255,0.3))' : dark ? 'rgba(255,255,255,0.3)' : 'rgba(20,30,50,0.35)'
  const glowOp = auto ? 'var(--pz-glow-op, 0.10)' : dark ? 0.1 : 0.16
  const shOp = auto ? 'var(--pz-shadow-op, 0.5)' : dark ? 0.5 : 0.16
  const shOp2 = auto ? 'var(--pz-shadow-op2, 0.42)' : dark ? 0.42 : 0.14
  const dropFlood = auto ? 'var(--pz-orb-shadow, 0.28)' : dark ? 0.28 : 0.16

  return (
    <div className={animate ? 'pz-anim' : ''} style={{ transform: `perspective(1300px) rotateX(${tilt}deg) rotateZ(-4deg)` }}>
      <svg viewBox={compact ? '40 40 720 620' : '0 0 820 700'} width="100%" style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          {pal.pieces.map((p, i) => (
            <linearGradient key={i} id={`pzG${i}`} x1="0" y1="0" x2="0.35" y2="1">
              <stop offset="0" stopColor={p[0]} />
              <stop offset="1" stopColor={p[1]} />
            </linearGradient>
          ))}
          <radialGradient id="pzOrb" cx="0.35" cy="0.3" r="0.9">
            <stop offset="0" stopColor={pal.orbHi} />
            <stop offset="1" stopColor={pal.orbLo} />
          </radialGradient>
          <filter id="pzBlur" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="20" />
          </filter>
          <filter id="pzDrop" x="-60%" y="-60%" width="220%" height="220%">
            <feDropShadow dx="-3" dy="9" stdDeviation="7" floodColor="#000" style={{ floodOpacity: dropFlood } as CSSProperties} />
          </filter>
        </defs>

        <ellipse cx="410" cy="330" rx="330" ry="250" fill={accent} style={{ opacity: glowOp } as CSSProperties} filter="url(#pzBlur)" />

        {decor && (
          <g fill="none" stroke={line} strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round">
            <path d="M 296 24 L 296 92 L 348 140" />
            <path d="M 466 14 L 466 78" />
            <path d="M 562 36 L 562 102 L 516 142" />
          </g>
        )}

        <ellipse cx="356" cy="574" rx="222" ry="32" fill="#000" style={{ opacity: shOp } as CSSProperties} filter="url(#pzBlur)" />
        <ellipse cx={160 + tx + 92} cy={120 + ty + 226} rx="120" ry="22" fill="#000" style={{ opacity: shOp2 } as CSSProperties} filter="url(#pzBlur)" />

        {decor && (
          <g>
            <Orb x={96} y={416} r={34} pal={pal} float="pz-float-b">
              <GlyphEye c={pal.glyph} />
            </Orb>
            <Orb x={180} y={134} r={13} pal={pal} float="pz-float-c" />
            <Orb x={706} y={294} r={26} pal={pal} float="pz-float-c">
              <text textAnchor="middle" dominantBaseline="central" fontFamily="ui-monospace, Menlo, monospace" fontSize="28" fontWeight="600" fill={pal.glyph}>
                @
              </text>
            </Orb>
            <Orb x={636} y={128} r={19} pal={pal} float="pz-float-b">
              <GlyphPlus c={pal.glyph} />
            </Orb>
            <Orb x={748} y={474} r={9} pal={pal} />
            <circle cx="58" cy="252" r="5" fill={pal.dot} opacity="0.55" />
            <circle cx="762" cy="196" r="4" fill={pal.dot} opacity="0.45" />
            <circle cx="220" cy="612" r="4" fill={pal.dot} opacity="0.4" />
          </g>
        )}

        <g transform="translate(160 120)">
          <g transform="translate(0 0)">
            <PieceSides d={PZ_PATH_A} pal={pal} />
          </g>
          <g transform="translate(200 0)">
            <PieceSides d={PZ_PATH_B} pal={pal} />
          </g>
          <g transform="translate(0 200)">
            <PieceSides d={PZ_PATH_C} pal={pal} />
          </g>
          <g transform="translate(0 0)">
            <PieceTop d={PZ_PATH_A} gradId="pzG0">
              <GlyphPlay c={pal.glyph} />
            </PieceTop>
          </g>
          <g transform="translate(200 0)">
            <PieceTop d={PZ_PATH_B} gradId="pzG1">
              <GlyphChart c={pal.glyph} />
            </PieceTop>
          </g>
          <g transform="translate(0 200)">
            <PieceTop d={PZ_PATH_C} gradId="pzG2">
              <GlyphPerson c={pal.glyph} />
            </PieceTop>
          </g>
          <g transform={`translate(${tx.toFixed(1)} ${ty.toFixed(1)})`}>
            <g className="pz-float-a">
              <g transform="rotate(12 100 100)">
                <PieceStack d={PZ_PATH_D} gradId="pzG3" pal={pal}>
                  <GlyphHeart c={pal.glyph} />
                </PieceStack>
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  )
}

// ── Pixel sparkle (merch-style four-point star) ─────────────────────────────
export function PixelStar({
  size = 120,
  color = 'var(--accent)',
  grad = false,
  style,
}: {
  size?: number
  color?: string
  grad?: boolean
  style?: CSSProperties
}) {
  const V = 9
  const H = 7
  const lean = 0.48
  const cells: Array<[number, number]> = []
  for (let dy = -V; dy <= V; dy++) {
    const t = 1 - Math.sqrt(Math.abs(dy) / V)
    const half = Math.round(H * t * t)
    const shift = Math.round(-dy * lean)
    for (let dx = -half; dx <= half; dx++) {
      cells.push([dx + H + shift + 5, dy + V])
    }
  }
  const debris: Array<[number, number, number]> = [
    [5.4, 19.6, 0.85],
    [3.4, 21, 0.6],
    [18.9, 0.5, 0.75],
    [21.1, 2.2, 0.5],
  ]
  // useId, а не Math.random(): случайное число в теле компонента даёт разные
  // идентификаторы при повторной отрисовке и ломает ссылку на градиент.
  const gid = 'psg' + useId().replace(/:/g, '')
  const fill = grad ? `url(#${gid})` : color
  return (
    <svg width={size} height={size * (22 / 25)} viewBox="0 0 25 22" style={{ display: 'block', ...style }} aria-hidden="true">
      {grad && (
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor="#D9FFF4" />
            <stop offset="0.45" stopColor="var(--accent)" />
            <stop offset="1" stopColor="var(--accent-2)" />
          </linearGradient>
        </defs>
      )}
      {cells.map(([x, y], i) => (
        <rect key={i} x={x} y={y} width="1.04" height="1.04" fill={fill} />
      ))}
      {debris.map(([x, y, s], i) => (
        <rect key={'d' + i} x={x} y={y} width={s} height={s} fill={fill} />
      ))}
    </svg>
  )
}

// ── Brand backdrop (auth right pane) ────────────────────────────────────────
export function BrandBackdrop() {
  return (
    <div className="brand-sky" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden="true">
      <div className="bstar-halo" />
      <div style={{ position: 'absolute', right: -120, top: -60, opacity: 0.045, transform: 'rotate(-8deg)' }}>
        <SmipLogo size={560} />
      </div>
      <div className="bstar hero" style={{ top: '9%', right: '11%' }}>
        <PixelStar size={210} grad style={{ transform: 'rotate(9deg)' }} />
      </div>
      <div className="bstar s2" style={{ top: '34%', right: '37%' }}>
        <PixelStar size={104} grad style={{ transform: 'rotate(-7deg)', opacity: 0.75 }} />
      </div>
      <div className="bstar s3" style={{ top: '5%', right: '42%' }}>
        <PixelStar size={56} color="rgba(255,255,255,0.5)" style={{ transform: 'rotate(16deg)' }} />
      </div>
      <div className="bstar s4" style={{ top: '50%', right: '7%' }}>
        <PixelStar size={44} color="var(--accent)" style={{ transform: 'rotate(-12deg)', opacity: 0.45 }} />
      </div>
      <div className="bstar s5" style={{ top: '24%', right: '4%' }}>
        <PixelStar size={26} color="rgba(255,255,255,0.35)" style={{ transform: 'rotate(22deg)' }} />
      </div>
      <span className="bspark" style={{ top: '15%', right: '33%' }} />
      <span className="bspark" style={{ top: '43%', right: '24%', animationDelay: '0.9s' }} />
      <span className="bspark" style={{ top: '7%', right: '7%', animationDelay: '1.7s' }} />
    </div>
  )
}
