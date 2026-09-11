// AppSidebar.tsx — сайдбар кабинета на shadcn/ui (ADR-005): группы по ролям (ADR-004),
// сворачивание до иконок (Ctrl/⌘+B), меню пользователя с выходом.
import { Link, useNavigate } from 'react-router-dom'
import { ChevronsUpDown, LogOut, Settings, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useSettings } from '@/lib/settings'
import { useStore } from '@/lib/useStore'
import { store } from '@/data/store'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui-kit/sidebar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui-kit/dropdown-menu'
import { Av, SmipLogo, SmipWord } from '@/components/ui'
import { QuotaGauge } from '@/components/Mvp'
import { SOON_ITEMS, navForUser } from './nav'

export function AppSidebar({ active }: { active: string }) {
  const { user, logout } = useAuth()
  const { values } = useSettings()
  const navigate = useNavigate()
  const counts = {
    creators: useStore(() => store.getCreators().length),
    videos: useStore(() => store.getVideos().length),
  }
  const groups = navForUser(user)
  const workspace = user?.workspace || values.workspaceName || ''

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link to="/app/dashboard" aria-label="SMIP — на дашборд" />}>
              <span className="grid size-8 shrink-0 place-items-center text-sidebar-foreground">
                <SmipLogo size={24} />
              </span>
              <span className="flex min-w-0 flex-col leading-tight">
                <SmipWord height={14} />
                <span className="truncate text-[11px] uppercase tracking-wider text-muted-foreground">{workspace}</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {groups.map((g) => (
          <SidebarGroup key={g.label}>
            <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {g.items.map((it) => {
                  const n = it.count ? counts[it.count] : 0
                  return (
                    <SidebarMenuItem key={it.id}>
                      <SidebarMenuButton isActive={active === it.id} tooltip={it.label} render={<Link to={it.to} />}>
                        <it.icon />
                        <span>{it.label}</span>
                      </SidebarMenuButton>
                      {n > 0 && <SidebarMenuBadge>{n}</SidebarMenuBadge>}
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
        {user?.isSuperuser && (
          <SidebarGroup>
            <SidebarGroupLabel>Платформа</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton isActive={active === 'admin'} tooltip="Админ-консоль" render={<Link to="/app/admin" />}>
                    <ShieldCheck />
                    <span>Админ-консоль</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {SOON_ITEMS.length > 0 && (
          <SidebarGroup className="opacity-60">
            <SidebarGroupLabel>Скоро</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {SOON_ITEMS.map((it) => (
                  <SidebarMenuItem key={it.label}>
                    <SidebarMenuButton aria-disabled tooltip={`${it.label} — ${it.hint}`}>
                      <it.icon />
                      <span>{it.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        {user?.teamRole === 'owner' && (
          <div className="group-data-[collapsible=icon]:hidden">
            <QuotaGauge />
          </div>
        )}
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger render={<SidebarMenuButton size="lg" aria-label="Меню пользователя" />}>
                <Av name={user?.name ?? 'Пользователь'} size={28} />
                <span className="flex min-w-0 flex-col text-left leading-tight">
                  <span className="truncate text-sm font-medium">{user?.name ?? 'Пользователь'}</span>
                  <span className="truncate text-xs text-muted-foreground">{user?.title ?? user?.email}</span>
                </span>
                <ChevronsUpDown className="ml-auto" />
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="min-w-56">
                <div className="px-2 py-1.5 text-xs text-muted-foreground">
                  <div className="font-medium text-foreground">{workspace || 'SMIP'}</div>
                  <div className="truncate font-mono">{user?.email}</div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/app/settings')}>
                  <Settings />
                  Настройки
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => {
                    logout()
                    navigate('/')
                  }}
                >
                  <LogOut />
                  Выйти
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
