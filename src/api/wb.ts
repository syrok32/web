// api/wb.ts — ключ поставщика Wildberries (ADR-014). Сам ключ с бэкенда никогда
// не возвращается — только факт «настроен» и статус последней синхронизации.

import { http } from '@/api/client'

export interface WbCredentialStatus {
  configured: boolean
  connected: boolean
  lastSyncAt: string | null
  lastSyncStatus: 'ok' | 'error' | null
  lastErrorMessage: string | null
  lastSyncRows: number
}

interface WbCredentialStatusDTO {
  configured: boolean
  connected: boolean
  last_sync_at: string | null
  last_sync_status: 'ok' | 'error' | null
  last_error_message: string | null
  last_sync_rows: number
}

const mapStatus = (d: WbCredentialStatusDTO): WbCredentialStatus => ({
  configured: d.configured,
  connected: d.connected,
  lastSyncAt: d.last_sync_at,
  lastSyncStatus: d.last_sync_status,
  lastErrorMessage: d.last_error_message,
  lastSyncRows: d.last_sync_rows,
})

export const getWbCredentialStatus = async (): Promise<WbCredentialStatus> =>
  mapStatus(await http<WbCredentialStatusDTO>('/workspace/wb-credential'))

export const setWbCredential = async (apiKey: string): Promise<WbCredentialStatus> =>
  mapStatus(
    await http<WbCredentialStatusDTO>('/workspace/wb-credential', {
      method: 'PUT',
      body: JSON.stringify({ api_key: apiKey }),
    }),
  )

export const disconnectWbCredential = async (): Promise<void> => {
  await http('/workspace/wb-credential', { method: 'DELETE' })
}

export interface WbSyncResult {
  ok: boolean
  rowsWritten: number
  nmIdsSynced: number
  errorMessage: string | null
}

export const syncWbNow = async (): Promise<WbSyncResult> => {
  const d = await http<{ ok: boolean; rows_written: number; nm_ids_synced: number; error_message: string | null }>(
    '/workspace/wb-credential/sync',
    { method: 'POST' },
  )
  return { ok: d.ok, rowsWritten: d.rows_written, nmIdsSynced: d.nm_ids_synced, errorMessage: d.error_message }
}
