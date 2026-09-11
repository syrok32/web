// admin.ts — API админа платформы (/admin/*, только users.is_superuser, ADR-004).
import { http } from './client'

export interface AdminWorkspace {
  id: string
  name: string
  ownerEmail: string
  createdAt: string
  isActive: boolean
  creators: number
  accounts: number
  tokens: number
}

export interface AdminUser {
  id: string
  email: string
  role: string
  workspace: string
  name: string
  isActive: boolean
  isSuperuser: boolean
  createdAt: string
}

export interface AdminJob {
  id: string
  workspace: string
  platform: string
  username: string
  status: string
  saved: number
  tokens: number
  errorCode: string | null
  errorMessage: string | null
  createdAt: string
}

const day = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const qs = (p: Record<string, string | undefined>) => {
  const u = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v) u.set(k, v)
  return u.toString()
}

interface WorkspaceDTO {
  id: string
  name: string
  owner_email: string | null
  created_at: string
  is_active: boolean
  creators_count: number
  accounts_count: number
  tokens_total_remaining: number
}
export async function listAdminWorkspaces(q = ''): Promise<{ total: number; items: AdminWorkspace[] }> {
  const d = await http<{ total: number; items: WorkspaceDTO[] }>(`/admin/workspaces?${qs({ q: q.trim() || undefined, limit: '100' })}`)
  return {
    total: d.total,
    items: d.items.map((w) => ({
      id: w.id,
      name: w.name,
      ownerEmail: w.owner_email ?? '—',
      createdAt: day(w.created_at),
      isActive: w.is_active,
      creators: w.creators_count,
      accounts: w.accounts_count,
      tokens: w.tokens_total_remaining,
    })),
  }
}
export const setWorkspaceActive = (id: string, isActive: boolean): Promise<unknown> =>
  http(`/admin/workspaces/${id}`, { method: 'PATCH', body: JSON.stringify({ is_active: isActive }) })
export const refillWorkspace = (id: string, amount: number): Promise<unknown> =>
  http(`/admin/workspaces/${id}/quota/refill`, { method: 'POST', body: JSON.stringify({ amount }) })

interface UserDTO {
  id: string
  email: string | null
  role: string
  workspace_name: string | null
  display_name: string | null
  is_active: boolean
  is_superuser: boolean
  created_at: string
}
export async function listAdminUsers(q = ''): Promise<{ total: number; items: AdminUser[] }> {
  const d = await http<{ total: number; items: UserDTO[] }>(`/admin/users?${qs({ q: q.trim() || undefined, limit: '100' })}`)
  return {
    total: d.total,
    items: d.items.map((u) => ({
      id: u.id,
      email: u.email ?? '—',
      role: u.role,
      workspace: u.workspace_name ?? '—',
      name: u.display_name ?? '',
      isActive: u.is_active,
      isSuperuser: u.is_superuser,
      createdAt: day(u.created_at),
    })),
  }
}
export const patchAdminUser = (id: string, patch: { is_active?: boolean; is_superuser?: boolean }): Promise<unknown> =>
  http(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })

interface JobDTO {
  job_id: string
  status: string
  saved_items_count: number
  tokens_spent: number
  error_code: string | null
  error_message: string | null
  created_at: string
  workspace_name: string | null
  platform: string | null
  username: string | null
}
export async function listAdminJobs(status = ''): Promise<{ total: number; items: AdminJob[] }> {
  const d = await http<{ total: number; items: JobDTO[] }>(`/admin/parsing-jobs?${qs({ status: status || undefined, limit: '100' })}`)
  return {
    total: d.total,
    items: d.items.map((j) => ({
      id: j.job_id,
      workspace: j.workspace_name ?? '—',
      platform: j.platform ?? '—',
      username: j.username ?? '—',
      status: j.status,
      saved: j.saved_items_count,
      tokens: j.tokens_spent,
      errorCode: j.error_code,
      errorMessage: j.error_message,
      createdAt: day(j.created_at),
    })),
  }
}
