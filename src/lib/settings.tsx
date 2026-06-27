// settings.tsx — workspace settings + toggles, persisted to localStorage
// (persistence variant C: preferences survive reload, demo data does not).

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

export interface SettingsValues {
  syncFreq: '1h' | '4h' | '12h'
  nightParse: boolean
  autoAdd: boolean
  alertSpikes: boolean
  alertErrors: boolean
  weeklyDigest: boolean
  workspaceName: string
  reportDomain: string
}

const DEFAULTS: SettingsValues = {
  syncFreq: '4h',
  nightParse: true,
  autoAdd: true,
  alertSpikes: true,
  alertErrors: true,
  weeklyDigest: false,
  workspaceName: 'SeaSilk Content',
  reportDomain: 'seasilk.ru',
}

const STORAGE_KEY = 'smip-settings-v1'

interface SettingsApi {
  values: SettingsValues
  set: <K extends keyof SettingsValues>(key: K, value: SettingsValues[K]) => void
}

const SettingsContext = createContext<SettingsApi | null>(null)

function read(): SettingsValues {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v ? { ...DEFAULTS, ...(JSON.parse(v) as Partial<SettingsValues>) } : DEFAULTS
  } catch {
    return DEFAULTS
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [values, setValues] = useState<SettingsValues>(read)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(values))
    } catch {
      /* ignore */
    }
  }, [values])

  const set = useCallback<SettingsApi['set']>((key, value) => {
    setValues((v) => ({ ...v, [key]: value }))
  }, [])

  const api = useMemo<SettingsApi>(() => ({ values, set }), [values, set])
  return <SettingsContext.Provider value={api}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsApi {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within <SettingsProvider>')
  return ctx
}
