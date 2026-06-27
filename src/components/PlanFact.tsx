// PlanFact.tsx — plan/fact components removed per product decision 2026-06-24.
// MvpToggle kept here because Mvp.tsx imports it.

// ── toggle ───────────────────────────────────────────────────────────────────
export function MvpToggle({ on }: { on: boolean }) {
  return (
    <span
      style={{
        position: 'relative',
        width: 36,
        height: 20,
        borderRadius: 999,
        flex: '0 0 auto',
        display: 'inline-block',
        background: on ? 'var(--accent)' : 'var(--fill-3)',
        transition: 'background .2s',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 2.5,
          left: on ? 18 : 2.5,
          width: 15,
          height: 15,
          borderRadius: 999,
          background: on ? '#06231D' : 'var(--ink-3)',
          transition: 'left .2s',
        }}
      />
    </span>
  )
}
