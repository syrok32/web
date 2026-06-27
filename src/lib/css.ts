import type { CSSProperties } from 'react'

/**
 * CSS properties that may also carry CSS custom properties (--foo).
 * React's CSSProperties type rejects arbitrary `--*` keys, so screens that set
 * design tokens inline (e.g. the dashboard KPI groups) route their style object
 * through `sx()` to keep things type-safe without `any`.
 */
export type CSSVars = CSSProperties & Record<`--${string}`, string | number>

/** Identity helper that lets a style object include CSS custom properties. */
export const sx = (style: CSSVars): CSSProperties => style as CSSProperties
