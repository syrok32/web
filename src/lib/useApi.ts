// useApi.ts — minimal data-fetching hook with loading / error / reload.
// Shaped like the common useQuery API so it can be swapped for TanStack Query
// later without touching screens. Works against api/client.ts (mock today).

import { useEffect, useRef, useState } from 'react'

export interface ApiState<T> {
  data: T | undefined
  loading: boolean
  error: Error | undefined
  reload: () => void
}

export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = []): ApiState<T> {
  const [data, setData] = useState<T>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error>()
  const [nonce, setNonce] = useState(0)

  const fnRef = useRef(fn)
  // Свежая функция запроса без перезапуска эффекта: эффект зависит от nonce и deps,
  // а не от идентичности fn, иначе каждый ререндер родителя перезапускал бы загрузку.
  // eslint-disable-next-line react-hooks/refs
  fnRef.current = fn

  useEffect(() => {
    let alive = true
    // Старт загрузки отмечается синхронно: экран должен показать скелет сразу, а не
    // кадром позже. Это и есть синхронизация с внешней системой, ради которой эффект.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    setError(undefined)
    fnRef.current()
      .then((d) => {
        if (alive) {
          setData(d)
          setLoading(false)
        }
      })
      .catch((e: unknown) => {
        if (alive) {
          setError(e instanceof Error ? e : new Error(String(e)))
          setLoading(false)
        }
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, ...deps])

  return { data, loading, error, reload: () => setNonce((n) => n + 1) }
}
