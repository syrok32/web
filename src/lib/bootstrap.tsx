// bootstrap.tsx — after sign-in, hydrate the store so screens that read it
// directly (Dashboard, Filters, QuotaGauge, Profile schedule, …) have real data.
// Screens using useApi self-load; this covers the direct-store readers.

import { useEffect } from 'react'
import { useAuth } from '@/lib/auth'
import { getCreators, getMe, getQuota } from '@/api/client'
import { store } from '@/data/store'

export function SessionBootstrap() {
  const { isAuthenticated, user } = useAuth()
  const role = user?.role
  const teamRole = user?.teamRole
  useEffect(() => {
    if (!isAuthenticated) return
    // /me/quota — только владелец (OwnerUserDep); остальным роль даёт 403.
    if (teamRole === 'owner') void getQuota().catch(() => {})
    // Креаторы в скоупе роли — для сотрудников (владелец/менеджер/куратор).
    // Расписание (/workspace/schedule) не запрашиваем, пока его нет в API (F4.3) — иначе 404 на каждом входе.
    if (role === 'team') void getCreators().catch(() => {})
    // Дата последних данных — для честного чипа в шапке (вместо «Синхронизировано N мин назад»).
    void getMe().then((me) => store.setLastParsedAt(me.lastParsedAt)).catch(() => {})
  }, [isAuthenticated, role, teamRole])
  return null
}
