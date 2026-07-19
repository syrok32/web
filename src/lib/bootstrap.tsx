// bootstrap.tsx — after sign-in, hydrate the store so screens that read it
// directly (Dashboard, Filters, QuotaGauge, Profile schedule, …) have real data.
// Screens using useApi self-load; this covers the direct-store readers.

import { useEffect } from 'react'
import { useAuth } from '@/lib/auth'
import { getCreators, getQuota, getSchedule } from '@/api/client'

export function SessionBootstrap() {
  const { isAuthenticated, user } = useAuth()
  const role = user?.role
  useEffect(() => {
    if (!isAuthenticated) return
    void getQuota().catch(() => {})
    // Workspace-scoped data is only visible to team roles (owner/curator/manager).
    if (role === 'team') {
      void getCreators().catch(() => {})
      void getSchedule().catch(() => {})
    }
  }, [isAuthenticated, role])
  return null
}
