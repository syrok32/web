// api/client.ts — the backend seam.
//
// Reads/writes the reactive in-memory store (data/store.ts) for mutable domain
// data (creators, videos), and the static mock fixtures for the rest, after a
// small simulated latency so the UI can exercise loading states. Shapes match
// the BFF DTOs (SMIP_SITE_BLUEPRINT_V1 §8) — when the backend lands, replace the
// bodies with `http()` calls and screens keep working.

import { INVOICES, TEAM, TIERS, WB_SALES, WORKERS } from '@/data/mock'
import { store } from '@/data/store'
import type { NewCreatorInput } from '@/data/store'
import type {
  AllVideoRow,
  Creator,
  Invoice,
  TeamMember,
  Tier,
  Video,
  WbSale,
  Worker,
} from '@/data/types'
import { ALL_VIDEOS } from '@/data/mock'
import type { SessionUser } from '@/lib/auth'

/** Base URL of the SMIP BFF. Configure via Vite env (VITE_API_BASE). */
export const API_BASE = import.meta.env.VITE_API_BASE ?? '/api'

/** Default simulated latency (ms) for the mock so loading states are visible. */
const DELAY = 220

/** Thin fetch wrapper for when the backend is wired up. Unused by the mock. */
export async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  })
  if (!res.ok) throw new Error(`SMIP API ${res.status}: ${path}`)
  return (await res.json()) as T
}

/** Resolve a value after a delay (simulated network). */
const mock = <T>(value: T, ms = DELAY): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms))

// ── Creators (store-backed) ─────────────────────────────────────────────────
export const getCreators = (): Promise<Creator[]> => mock(store.getCreators())
export const getCreator = (handle: string): Promise<Creator | undefined> => mock(store.getCreator(handle))
export const createCreator = (input: NewCreatorInput): Promise<Creator> => mock(store.createCreator(input), 120)

// ── Videos (store-backed) ───────────────────────────────────────────────────
export const getVideos = (): Promise<Video[]> => mock(store.getVideos())
export const getAllVideos = (): Promise<AllVideoRow[]> => mock(ALL_VIDEOS)
export const getWorkers = (): Promise<Worker[]> => mock(WORKERS)

// ── WB sales (content → Wildberries) ────────────────────────────────────────
export const getWbSales = (): Promise<WbSale[]> => mock(WB_SALES)

// ── Account ─────────────────────────────────────────────────────────────────
export const getTeam = (): Promise<TeamMember[]> => mock(TEAM)
export const getInvoices = (): Promise<Invoice[]> => mock(INVOICES)
export const getTiers = (): Promise<Tier[]> => mock(TIERS)

// ── Auth (mock) ─────────────────────────────────────────────────────────────
const AUTH_DELAY = 480

export async function apiLogin(email: string, _password: string): Promise<SessionUser> {
  await mock(null, AUTH_DELAY)
  return { name: 'Анна Краснова', email, role: 'team', teamRole: 'owner', workspace: 'SeaSilk Content', title: 'Владелец' }
}

export async function apiSignup(workspace: string, email: string, _password: string): Promise<SessionUser> {
  await mock(null, AUTH_DELAY)
  return { name: 'Анна Краснова', email, role: 'team', teamRole: 'owner', workspace, title: 'Владелец' }
}

export async function apiCreatorLogin(login: string, _password: string): Promise<SessionUser> {
  await mock(null, AUTH_DELAY)
  return { name: 'Соня Туркина', email: login, role: 'creator', handle: '@sonya.smm' }
}

export async function apiCreatorLoginByToken(token: string): Promise<SessionUser> {
  await mock(null, AUTH_DELAY)
  const c = store.lookupPortalToken(token)
  if (!c) throw new Error('Ссылка недействительна или отозвана')
  return { name: c.name, email: c.h + '@smip', role: 'creator', handle: c.h }
}

export async function apiCreatorLoginByPin(pin: string): Promise<SessionUser> {
  await mock(null, AUTH_DELAY)
  const c = store.lookupPortalPin(pin)
  if (!c) throw new Error('Неверный PIN-код')
  return { name: c.name, email: c.h + '@smip', role: 'creator', handle: c.h }
}

export async function apiManagerJoin(token: string, name: string, email: string, _password: string): Promise<SessionUser> {
  await mock(null, AUTH_DELAY)
  return { name, email, role: 'team', teamRole: 'manager', workspace: 'SeaSilk Content', title: 'Менеджер' }
}
