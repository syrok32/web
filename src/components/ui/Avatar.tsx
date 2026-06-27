// Avatar.tsx — neutral initials avatar (no per-person colour). From dark-components.jsx.

export interface AvProps {
  name: string
  size?: number
}

export function Av({ name, size = 32 }: AvProps) {
  const init = (name || '?')
    .split(' ')
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <div className="av" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {init}
    </div>
  )
}
