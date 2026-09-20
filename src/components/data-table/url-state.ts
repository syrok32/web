// url-state.ts — состояние таблицы в URL (?q=&sort=-views&page=2&size=50), чтобы видом таблицы
// можно было поделиться ссылкой (ADR-003: сайт заменяет таблицы). Фильтры экранов — через
// useUrlParam; сортировка и страница — через useTableUrlState.
import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

export interface SortState {
  id: string
  desc: boolean
}

export interface UrlParamOptions {
  /** false — для параметров вроде drill-down (`creator`), которые не меняют состав/порядок строк таблицы. */
  resetPage?: boolean
}

/** Один строковый параметр URL с значением по умолчанию (значение по умолчанию в URL не пишется). */
export function useUrlParam(
  key: string,
  fallback = '',
  { resetPage = true }: UrlParamOptions = {},
): [string, (v: string) => void] {
  const [params, setParams] = useSearchParams()
  const value = params.get(key) ?? fallback
  const set = useCallback(
    (v: string) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (!v || v === fallback) next.delete(key)
          else next.set(key, v)
          if (resetPage && key !== 'page') next.delete('page')
          return next
        },
        { replace: true },
      )
    },
    [key, fallback, resetPage, setParams],
  )
  return [value, set]
}

const PAGE_SIZES = [25, 50, 100] as const
export type PageSize = (typeof PAGE_SIZES)[number]
export const TABLE_PAGE_SIZES = PAGE_SIZES

/** Сортировка (`sort=-views` — по убыванию) и пагинация (`page` с 1, `size`) в URL. */
export function useTableUrlState(defaultSort?: SortState) {
  const [params, setParams] = useSearchParams()
  const sort = useMemo<SortState | null>(() => {
    const raw = params.get('sort')
    if (!raw) return defaultSort ?? null
    return raw.startsWith('-') ? { id: raw.slice(1), desc: true } : { id: raw, desc: false }
  }, [params, defaultSort])
  const page = Math.max(0, Number(params.get('page') ?? '1') - 1 || 0)
  const sizeRaw = Number(params.get('size'))
  const size: PageSize = (PAGE_SIZES as readonly number[]).includes(sizeRaw) ? (sizeRaw as PageSize) : 50

  const update = useCallback(
    (patch: Record<string, string | null>) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(patch)) {
            if (v === null) next.delete(k)
            else next.set(k, v)
          }
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  const setSort = useCallback(
    (s: SortState | null) => {
      const isDefault = !!s && !!defaultSort && s.id === defaultSort.id && s.desc === defaultSort.desc
      update({ sort: !s || isDefault ? null : (s.desc ? '-' : '') + s.id, page: null })
    },
    [defaultSort, update],
  )
  const setPage = useCallback((p: number) => update({ page: p <= 0 ? null : String(p + 1) }), [update])
  const setSize = useCallback((s: PageSize) => update({ size: s === 50 ? null : String(s), page: null }), [update])

  return { sort, page, size, setSort, setPage, setSize }
}

/** Видимость колонок — per-viewer удобство, в localStorage (ключ smip.table.<id>.v1). */
export function readColumnVisibility(tableId: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(`smip.table.${tableId}.v1`)
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {}
  } catch {
    return {}
  }
}

export function writeColumnVisibility(tableId: string, v: Record<string, boolean>): void {
  try {
    localStorage.setItem(`smip.table.${tableId}.v1`, JSON.stringify(v))
  } catch {
    /* приватный режим / квота — просто не запоминаем */
  }
}
