// api/products.ts — витрина «Контент × Продукты × Продажи».
//
// Тонкий слой поверх `http()` из client.ts (тот же Bearer, тот же refresh, те же
// ApiError). Здесь только проекции витрин ClickHouse, которые clients-layer
// отдаёт на `/api-v2`; собственного fetch/токенов модуль не заводит.
//
// ── Ключевое правило: эндпоинта может ещё не быть ────────────────────────────
// Бэкенд-роуты витрин выкатываются отдельно от фронта. Пока их нет, сервер
// отвечает 404/405/501 — это НЕ ошибка данных. Такие ответы превращаются в
// `null`, и экран честно показывает баннер «витрина не подключена». Пустой
// массив `[]` — это уже подключённая витрина без строк (обычное пустое
// состояние). Любая другая ошибка (401/403/422/500, сеть) пробрасывается
// наверх — её показывает ErrorState. Ничего не выдумываем.
//
// ── DTO → view-model маппинг ────────────────────────────────────────────────
// Product:        { id, brand, product_name, parent_article, articles[] }
//                 → { id, brand, name, parentArticle, articles[] }
// Article:        { id, art, article_type: 'parent' | 'substitution' }
//                 → { id, art, articleType }; тип, если бэкенд его не прислал,
//                   восстанавливаем по префиксу артикула (`ww…` → подменный).
// ProductRollup:  product_id → productId, product_name → name,
//                 card_opens → cardOpens, order_sum → orderSum,
//                 buyout_sum → buyoutSum; остальное 1:1.
// ProductDailyRow:record_date | date → date (yyyy-mm-dd).
// VideoRow:       content_date → date, creator_fullname | creator_username →
//                 creator, platform (код TT/YT/IG/VK/TH либо имя площадки).
// Coverage:       { total_videos, with_articles, with_substitution }
//                 → { totalVideos, withArticles, withSubstitution }.
//
// Счётные правила витрины (соблюдаем дословно, см. спеку 2026-07-22):
//  • «ролики» — уникальные ролики, COUNT(DISTINCT link): ролик с тремя
//    продуктами считается один раз;
//  • «упоминания» — пара ролик × продукт: тот же ролик даёт +1 каждому
//    из трёх продуктов;
//  • ключ агрегации — пара (бренд, продукт); одинаковые названия у разных
//    брендов не складываются;
//  • пустой бренд — не ошибка, а индикатор: экран пишет «бренд не определён».

import { ApiError, http } from '@/api/client'
import { detectPlatform } from '@/data/store'
import type { Platform } from '@/data/types'

// ── View-models ─────────────────────────────────────────────────────────────

/** Тип артикула: обычная карточка WB (`parent`) или подменная (`substitution`). */
export type ArticleType = 'parent' | 'substitution'

export interface ProductArticle {
  id: string
  art: string
  articleType: ArticleType
}

export interface Product {
  id: string
  /** Пустая строка — бренд не определён (в UI так и подписываем). */
  brand: string
  name: string
  /** Пустая строка, если у продукта только подменные артикулы. */
  parentArticle: string
  articles: ProductArticle[]
}

/** Агрегат по продукту за период: контент слева, продажи WB справа. */
export interface ProductRollup {
  productId: string
  brand: string
  name: string
  /** Уникальные ролики (COUNT DISTINCT link). */
  videos: number
  /** Упоминания — пары ролик × продукт. */
  mentions: number
  views: number
  cardOpens: number
  carts: number
  orders: number
  buyouts: number
  orderSum: number
  buyoutSum: number
}

/**
 * Свод по продуктам + признак, подключён ли источник продаж WB.
 *
 * `salesConnected: false` означает «правой половины витрины нет вовсе»: числа
 * продаж в строках нули, и показывать их как факт нельзя — экран рисует прочерк.
 * Это не то же самое, что «ноль заказов за период».
 */
export interface ProductRollupPage {
  rows: ProductRollup[]
  salesConnected: boolean
}

/** Одна точка дневного графика «ролики vs заказы». */
export interface ProductDailyRow {
  date: string
  videos: number
  mentions: number
  orders: number
  buyouts: number
}

/** Покрытие: сколько роликов вообще привязано к справочнику продуктов. */
export interface ContentCoverage {
  totalVideos: number
  withArticles: number
  withSubstitution: number
}

export interface ProductVideoRow {
  link: string
  date: string
  creator: string
  /** null — площадку определить не удалось; в UI это «—», а не выдуманный TikTok. */
  platform: Platform | null
  views: number
  likes: number
  comments: number
  shares: number
}

/** Период выборки, ISO yyyy-mm-dd (границы включительно). */
export interface RangeParams {
  from: string
  to: string
}

// ── DTO бэкенда (snake_case) ────────────────────────────────────────────────

interface ProductArticleDTO {
  id?: string
  art?: string
  article?: string
  article_type?: string
}

interface ProductDTO {
  id?: string
  brand?: string | null
  product_name?: string | null
  name?: string | null
  parent_article?: string | null
  articles?: ProductArticleDTO[] | null
}

interface ProductRollupDTO {
  product_id?: string
  id?: string
  brand?: string | null
  product_name?: string | null
  name?: string | null
  videos?: unknown
  mentions?: unknown
  views?: unknown
  card_opens?: unknown
  carts?: unknown
  orders?: unknown
  buyouts?: unknown
  order_sum?: unknown
  buyout_sum?: unknown
}

/** Конверт списочной ручки витрины: те же `items`, плюс флаг источника продаж. */
interface SalesAwareDTO<T> {
  total?: number
  items?: T[] | null
  sales_connected?: unknown
}

interface ProductDailyDTO {
  date?: string | null
  record_date?: string | null
  videos?: unknown
  mentions?: unknown
  orders?: unknown
  buyouts?: unknown
}

interface ProductVideoDTO {
  link?: string | null
  date?: string | null
  content_date?: string | null
  creator_fullname?: string | null
  creator_username?: string | null
  platform?: string | null
  views?: unknown
  likes?: unknown
  comments?: unknown
  shares?: unknown
}

interface ContentCoverageDTO {
  total_videos?: unknown
  with_articles?: unknown
  with_substitution?: unknown
}

/** Списочные ручки отдают либо `{ total, items }`, либо голый массив. */
type ListDTO<T> = T[] | { total?: number; items?: T[] | null } | null | undefined

// ── Утилиты ─────────────────────────────────────────────────────────────────

/** Статусы, означающие «роут витрины ещё не выкачен», а не ошибку данных. */
const NOT_WIRED = [404, 405, 501]

/**
 * Обёртка «эндпоинта может не быть»: 404/405/501 → `null` (экран покажет
 * баннер «витрина не подключена»), остальные ошибки летят дальше.
 */
async function optional<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load()
  } catch (e) {
    if (e instanceof ApiError && NOT_WIRED.includes(e.status)) return null
    throw e
  }
}

/** Собрать query-строку, выбросив пустые параметры (`?` добавляется сам). */
function qs(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    const s = (v ?? '').trim()
    if (s) sp.set(k, s)
  }
  const out = sp.toString()
  return out ? `?${out}` : ''
}

/** Число из ответа: ClickHouse-счётчики иногда приезжают строками. */
function num(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : 0
  return Number.isFinite(n) ? n : 0
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** Дата в yyyy-mm-dd: отрезаем время, если бэкенд прислал полный ISO. */
const day = (v: unknown): string => str(v).slice(0, 10)

/** Развернуть `{ items }` или голый массив в обычный список. */
function rows<T>(res: ListDTO<T>): T[] {
  if (Array.isArray(res)) return res
  return res?.items ?? []
}

const PLATFORM_CODES: Platform[] = ['TT', 'YT', 'IG', 'VK', 'TH', 'LK', 'DZ']

/**
 * Площадка ролика: код (`TT`) как есть, имя площадки (`tiktok`) — через тот же
 * детектор, что и разбор ссылок; в последнюю очередь смотрим на сам URL ролика.
 */
function toPlatform(raw: string | null | undefined, link: string): Platform | null {
  const v = str(raw)
  const code = v.toUpperCase() as Platform
  if (PLATFORM_CODES.includes(code)) return code
  // Не угадываем: неизвестная площадка → null, экран покажет «—».
  // Раньше здесь стоял фоллбэк на 'TT' — из-за него ролик YouTube отображался
  // с бейджем TikTok (тот же баг, что в mapContent, см. audit 2026-07-22).
  return detectPlatform(v) ?? detectPlatform(link)
}

// ── Маппинг DTO → view-model ────────────────────────────────────────────────

/**
 * Тип артикула по префиксу: `ww…` → подменный, иначе обычная карточка.
 * Тот же критерий, что в витринах (нормализация `lower(trim)`).
 */
export function articleType(art: string): ArticleType {
  return /^ww/i.test(art.trim()) ? 'substitution' : 'parent'
}

function mapArticle(a: ProductArticleDTO, i: number): ProductArticle {
  const art = str(a.art) || str(a.article)
  const t = str(a.article_type).toLowerCase()
  return {
    id: str(a.id) || art || `art-${i}`,
    art,
    // Бэкенд знает тип из справочника; если поля нет — считаем по префиксу.
    articleType: t === 'parent' || t === 'substitution' ? (t as ArticleType) : articleType(art),
  }
}

function mapProduct(d: ProductDTO): Product {
  return {
    id: str(d.id),
    // Пустой бренд оставляем пустым: «бренд не определён» рисует экран, не API.
    brand: str(d.brand),
    name: str(d.product_name) || str(d.name),
    parentArticle: str(d.parent_article),
    articles: (d.articles ?? []).map(mapArticle),
  }
}

function mapRollup(d: ProductRollupDTO): ProductRollup {
  return {
    productId: str(d.product_id) || str(d.id),
    brand: str(d.brand),
    name: str(d.product_name) || str(d.name),
    videos: num(d.videos),
    mentions: num(d.mentions),
    views: num(d.views),
    cardOpens: num(d.card_opens),
    carts: num(d.carts),
    orders: num(d.orders),
    buyouts: num(d.buyouts),
    orderSum: num(d.order_sum),
    buyoutSum: num(d.buyout_sum),
  }
}

function mapDaily(d: ProductDailyDTO): ProductDailyRow {
  return {
    date: day(d.date) || day(d.record_date),
    videos: num(d.videos),
    mentions: num(d.mentions),
    orders: num(d.orders),
    buyouts: num(d.buyouts),
  }
}

function mapVideo(d: ProductVideoDTO): ProductVideoRow {
  const link = str(d.link)
  const username = str(d.creator_username)
  return {
    link,
    date: day(d.content_date) || day(d.date),
    creator: str(d.creator_fullname) || (username ? '@' + username.replace(/^@/, '') : '—'),
    platform: toPlatform(d.platform, link),
    views: num(d.views),
    likes: num(d.likes),
    comments: num(d.comments),
    shares: num(d.shares),
  }
}

/** Артикулы перед отправкой: обрезать, выбросить пустые, снять дубли. */
function normalizeArts(arts: string[]): Array<{ art: string; article_type: ArticleType }> {
  const seen = new Set<string>()
  const out: Array<{ art: string; article_type: ArticleType }> = []
  for (const raw of arts) {
    const art = (raw ?? '').trim()
    if (!art) continue
    const key = art.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ art, article_type: articleType(art) })
  }
  return out
}

// ── Справочник продуктов (/products) ────────────────────────────────────────

/** Список продуктов. `null` — ручки ещё нет, `[]` — справочник пуст. */
export const getProducts = (): Promise<Product[] | null> =>
  optional(async () => rows(await http<ListDTO<ProductDTO>>('/products')).map(mapProduct))

/** Карточка продукта с артикулами. `null` — ручки нет либо продукт не найден. */
export const getProduct = (id: string): Promise<Product | null> =>
  optional(async () => mapProduct(await http<ProductDTO>(`/products/${encodeURIComponent(id)}`)))

/**
 * Создать продукт: название + артикулы (тип каждого определяем по префиксу).
 * Ошибки не глотаем — модалка показывает их пользователю.
 */
export const createProduct = async (name: string, arts: string[]): Promise<Product> => {
  const dto = await http<ProductDTO>('/products', {
    method: 'POST',
    body: JSON.stringify({ product_name: name.trim(), articles: normalizeArts(arts) }),
  })
  return mapProduct(dto ?? {})
}

/** Частичное обновление: имя и/или полный список артикулов (replace-all). */
export const updateProduct = async (id: string, patch: { name?: string; arts?: string[] }): Promise<void> => {
  const body: { product_name?: string; articles?: Array<{ art: string; article_type: ArticleType }> } = {}
  if (patch.name !== undefined) body.product_name = patch.name.trim()
  if (patch.arts !== undefined) body.articles = normalizeArts(patch.arts)
  await http(`/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) })
}

export const deleteProduct = async (id: string): Promise<void> => {
  await http(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

// ── Витрины аналитики (/analytics/…) ────────────────────────────────────────

/** Агрегаты по продуктам за период; `brand` — необязательный фильтр по бренду. */
export const getProductRollups = (p: RangeParams & { brand?: string }): Promise<ProductRollupPage | null> =>
  optional(async () => {
    const res = await http<SalesAwareDTO<ProductRollupDTO>>(
      `/analytics/products${qs({ from: p.from, to: p.to, brand: p.brand })}`,
    )
    return { rows: rows(res).map(mapRollup), salesConnected: res?.sales_connected === true }
  })

/** Дневная динамика одного продукта — серии «ролики» и «заказы». */
export const getProductDaily = (productId: string, p: RangeParams): Promise<ProductDailyRow[] | null> =>
  optional(async () => {
    const res = await http<SalesAwareDTO<ProductDailyDTO>>(
      `/analytics/products/daily${qs({ from: p.from, to: p.to, product_id: productId })}`,
    )
    return rows(res)
      .map(mapDaily)
      .sort((a, b) => a.date.localeCompare(b.date))
  })

/** Ролики с упоминанием продукта за период (новые сверху). */
export const getProductVideos = (productId: string, p: RangeParams): Promise<ProductVideoRow[] | null> =>
  optional(async () => {
    const res = await http<ListDTO<ProductVideoDTO>>(
      `/analytics/products/${encodeURIComponent(productId)}/videos${qs({ from: p.from, to: p.to })}`,
    )
    return rows(res)
      .map(mapVideo)
      .sort((a, b) => b.date.localeCompare(a.date))
  })

/** Покрытие контента справочником продуктов за период. */
export const getContentCoverage = (p: RangeParams): Promise<ContentCoverage | null> =>
  optional(async () => {
    const d = await http<ContentCoverageDTO>(`/analytics/content-coverage${qs({ from: p.from, to: p.to })}`)
    return {
      totalVideos: num(d?.total_videos),
      withArticles: num(d?.with_articles),
      withSubstitution: num(d?.with_substitution),
    }
  })
