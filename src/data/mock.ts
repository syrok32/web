// mock.ts — shared social-first dataset (RU creators). Ported verbatim from the
// SMIP prototype (dark-data.jsx, dark-tables.jsx, dark-pages.jsx, dark-mvp2.jsx),
// now typed. The api/ layer reads from here; swap it for real fetch() later.

import type {
  AccountStatus,
  AllVideoRow,
  Creator,
  Invoice,
  ParsingStatus,
  Platform,
  SocialAccount,
  TeamMember,
  Tier,
  Video,
  WbSale,
  Worker,
} from './types'

/** Telegram is a creator CHANNEL (access delivery / notifications), not a parsed platform. */
export const PARSE_PLATFORMS: Platform[] = ['TT', 'YT', 'IG', 'VK', 'TH', 'PI']

export const ROLES: Record<string, string> = {
  owner: 'Владелец',
  curator: 'Куратор',
  creator: 'Креатор',
}

// ── Raw creator rows (before derived workflow fields) ───────────────────────
// Every seed carries a deterministic, hand-authored `id` (uuid stand-in). No
// Math.random / Date at module load — ids are fixed literals so they are stable
// across reloads and safe as store keys.
type CreatorSeed = Omit<Creator, 'role' | 'tg' | 'accounts'>

const CREATOR_SEEDS: CreatorSeed[] = [
  {
    id: 'cr_dimaloseff',
    name: 'Дима Лосев', h: '@dimaloseff', tags: ['Техно', 'Обзоры'], curator: 'Марина Лебедева',
    plats: ['TT', 'YT', 'TH'], followers: 1442000, growth: '+24K', growthPct: '+1.7%',
    videos: 342, views: 8420000, likes: 642000, comments: 38400, shares: 24100,
    er: '7,2%', today: 3, status: 'ok', updated: '4 мин назад', trend: [5, 6, 7, 9, 8, 11, 13, 12, 15, 17, 16, 19],
  },
  {
    id: 'cr_anna_krasnova',
    name: 'Анна Краснова', h: '@anna.krasnova', tags: ['Бьюти', 'Лайфстайл'], curator: 'Игорь Соколов',
    plats: ['YT', 'IG', 'TT'], followers: 480000, growth: '+8.2K', growthPct: '+1.7%',
    videos: 218, views: 3210000, likes: 312000, comments: 21800, shares: 9400,
    er: '5,8%', today: 2, status: 'ok', updated: '12 мин назад', trend: [6, 7, 6, 9, 10, 9, 12, 14, 13, 16, 18, 17],
  },
  {
    id: 'cr_sonya_smm',
    name: 'Соня Туркина', h: '@sonya.smm', tags: ['Мода'], curator: 'Марина Лебедева',
    plats: ['IG', 'TT'], followers: 380000, growth: '+5.1K', growthPct: '+1.4%',
    videos: 184, views: 2110000, likes: 198000, comments: 14200, shares: 7600,
    er: '6,4%', today: 0, status: 'parsing', updated: 'парсинг…', trend: [4, 5, 7, 6, 8, 10, 9, 12, 11, 14, 13, 15],
  },
  {
    id: 'cr_kary_style',
    name: 'Карина Юрьева', h: '@kary.style', tags: ['Лайфстайл', 'Тревел'], curator: 'Алина Веденеева',
    plats: ['TT', 'TH'], followers: 540000, growth: '+12K', growthPct: '+2.3%',
    videos: 96, views: 1840000, likes: 246000, comments: 18900, shares: 14200,
    er: '8,1%', today: 1, status: 'ok', updated: '8 мин назад', trend: [7, 9, 8, 11, 13, 12, 15, 18, 17, 21, 20, 24],
  },
  {
    id: 'cr_reznikfilm',
    name: 'Кирилл Резник', h: '@reznikfilm', tags: ['Кино', 'Обзоры'], curator: 'Игорь Соколов',
    plats: ['YT'], followers: 670000, growth: '+3.4K', growthPct: '+0.5%',
    videos: 64, views: 1420000, likes: 142000, comments: 12400, shares: 4100,
    er: '4,8%', today: 0, status: 'partial', updated: '2 ч назад', trend: [8, 9, 9, 10, 11, 10, 12, 13, 12, 14, 15, 14],
  },
  {
    id: 'cr_lizalam',
    name: 'Лиза Ламонова', h: '@lizalam', tags: ['Фитнес', 'Здоровье'], curator: 'Алина Веденеева',
    plats: ['IG', 'TT', 'TH'], followers: 220000, growth: '+6.8K', growthPct: '+3.2%',
    videos: 108, views: 980000, likes: 124000, comments: 9800, shares: 6200,
    er: '6,2%', today: 4, status: 'ok', updated: '1 мин назад', trend: [3, 4, 5, 7, 6, 9, 11, 10, 13, 15, 17, 19],
  },
  {
    id: 'cr_oleg_ofd',
    name: 'Олег Чащин', h: '@oleg_ofd', tags: ['DIY', 'Дом'], curator: 'Марина Лебедева',
    plats: ['YT'], followers: 92000, growth: '−1.2K', growthPct: '−1.3%',
    videos: 42, views: 420000, likes: 38000, comments: 4200, shares: 1800,
    er: '4,1%', today: 0, status: 'error', updated: 'ошибка авторизации', trend: [10, 9, 9, 8, 8, 7, 7, 6, 6, 5, 5, 4],
  },
  {
    id: 'cr_artkosk',
    name: 'Артём Косков', h: '@artkosk', tags: ['Еда', 'Рестораны'], curator: 'Игорь Соколов',
    plats: ['YT', 'TT'], followers: 310000, growth: '+4.6K', growthPct: '+1.5%',
    videos: 56, views: 680000, likes: 72000, comments: 8400, shares: 3200,
    er: '5,0%', today: 1, status: 'ok', updated: '22 мин назад', trend: [5, 6, 6, 7, 8, 9, 8, 10, 11, 12, 11, 13],
  },
]

const TG_STATE: Array<'active' | 'none' | 'sent'> = ['active', 'none', 'sent', 'active', 'none', 'active', 'none', 'sent']

// Display curator name → deterministic curator id (OpenAPI: Creator.curator_id).
const CURATOR_IDS: Record<string, string> = {
  'Марина Лебедева': 'cur_marina_lebedeva',
  'Игорь Соколов': 'cur_igor_sokolov',
  'Алина Веденеева': 'cur_alina_vedeneeva',
}

/** Normalize a @handle into a slug usable inside deterministic ids. */
export const slugFromHandle = (h: string): string =>
  h.replace(/^@/, '').replace(/[^a-z0-9]+/gi, '_').toLowerCase()

/**
 * Build zero-stat accounts for a brand-new creator (all active, parse pending).
 * Used by the store when a creator is created at runtime.
 */
export function buildCreatorAccounts(
  creatorId: string,
  handle: string,
  fullName: string,
  plats: Platform[],
): SocialAccount[] {
  return plats.map((platform): SocialAccount => ({
    id: `${creatorId}_${platform.toLowerCase()}`,
    creatorId,
    platform,
    username: handle,
    fullName,
    status: 'active',
    isActive: true,
    followers: 0,
    parsingStatus: 'pending',
    stats: { views: 0, videos: 0, likes: 0, comments: 0, shares: 0, er: '—', trend: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  }))
}

/** Seed accounts for a demo creator, distributing aggregate metrics across platforms. */
function seedAccounts(seed: CreatorSeed, errorPlatform?: Platform): SocialAccount[] {
  const n = seed.plats.length || 1
  const per = (total: number) => Math.round(total / n)
  return seed.plats.map((platform): SocialAccount => {
    const status: AccountStatus =
      seed.status === 'error' ? 'error' : platform === errorPlatform ? 'error' : 'active'
    const parsingStatus: ParsingStatus =
      status === 'error' ? 'error' : seed.status === 'parsing' ? 'parsing' : 'done'
    return {
      id: `${seed.id}_${platform.toLowerCase()}`,
      creatorId: seed.id,
      platform,
      username: seed.h,
      fullName: seed.name,
      status,
      isActive: status === 'active',
      followers: per(seed.followers),
      parsingStatus,
      lastParsingDate: seed.updated,
      stats: {
        views: per(seed.views), videos: per(seed.videos), likes: per(seed.likes),
        comments: per(seed.comments), shares: per(seed.shares), er: seed.er, trend: seed.trend,
      },
    }
  })
}

export const CREATORS: Creator[] = CREATOR_SEEDS.map((c, i): Creator => {
  const ts = TG_STATE[i] ?? 'none'
  // Lead creator (Дима Лосев) demos ONE account-level error while overall status is OK.
  const errorPlatform: Platform | undefined = i === 0 ? 'TH' : undefined
  return {
    ...c,
    role: 'creator',
    curatorId: CURATOR_IDS[c.curator],
    accounts: seedAccounts(c, errorPlatform),
    tg: { connected: ts === 'active', access: ts, notify: ts === 'active' },
  }
})

// ── Videos ──────────────────────────────────────────────────────────────────
const VIDEO_SEEDS: Omit<Video, 'prod' | 'art'>[] = [
  { ti: 'Pro X — честный тест за неделю', a: 'Дима Лосев', pl: 'TT', views: 328000, likes: 41200, comments: 1840, shares: 3120, er: '13,2%', dur: '0:58', d: '2 дня назад', status: 'ok', checked: '4 мин', hue: 220, description: 'Неделю пользовался наушниками Pro X в разных условиях: в зале, в метро, на улице в -5°C. Артикул WB: 182739101. Расскажу честно — что понравилось и что бесит.' },
  { ti: 'Сыворотка Marine: 14 дней', a: 'Анна Краснова', pl: 'YT', views: 212000, likes: 18600, comments: 1420, shares: 980, er: '9,8%', dur: '8:42', d: '5 дней назад', status: 'ok', checked: '12 мин', hue: 12, description: 'Полный ревью сыворотки Marine после двух недель ежедневного использования. Артикул 982174552 — ищите на WB по запросу «Marine serum увлажняющая».' },
  { ti: 'Образ с худи Stone Wash', a: 'Соня Туркина', pl: 'IG', views: 184000, likes: 22400, comments: 1180, shares: 1640, er: '13,7%', dur: '0:48', d: '4 дня назад', status: 'parsing', checked: 'сейчас', hue: 30 },
  { ti: 'OOTD: что беру в дорогу', a: 'Карина Юрьева', pl: 'TT', views: 142000, likes: 19800, comments: 960, shares: 2100, er: '15,9%', dur: '0:32', d: '6 дней назад', status: 'ok', checked: '8 мин', hue: 280, description: 'Мой чемодан на три дня: показываю 7 базовых вещей, из которых собираю 12 образов. Ссылки на все вещи в профиле.' },
  { ti: 'Утренняя тренировка · 15 минут', a: 'Лиза Ламонова', pl: 'IG', views: 112000, likes: 14200, comments: 820, shares: 1240, er: '14,5%', dur: '0:42', d: '7 дней назад', status: 'ok', checked: '1 мин', hue: 150 },
  { ti: 'Топ-5 гаджетов до 5000₽', a: 'Кирилл Резник', pl: 'YT', views: 84000, likes: 6800, comments: 540, shares: 320, er: '9,1%', dur: '12:18', d: '9 дней назад', status: 'partial', checked: '2 ч', hue: 200, description: 'Собрал пятёрку гаджетов до 5000₽ которыми реально пользуюсь: портативная зарядка, кабели, TWS. Артикул 702118360 — набор.' },
  { ti: 'GRWM — вечерний макияж', a: 'Анна Краснова', pl: 'IG', views: 142000, likes: 17600, comments: 980, shares: 1100, er: '13,9%', dur: '0:58', d: '10 дней назад', status: 'ok', checked: '12 мин', hue: 340 },
  { ti: 'Собрал стол за час · DIY', a: 'Дима Лосев', pl: 'YT', views: 96000, likes: 8400, comments: 620, shares: 410, er: '9,8%', dur: '14:02', d: '11 дней назад', status: 'ok', checked: '4 мин', hue: 220 },
  { ti: 'Что взять в поход', a: 'Карина Юрьева', pl: 'TT', views: 68000, likes: 9200, comments: 480, shares: 820, er: '15,5%', dur: '0:38', d: '12 дней назад', status: 'ok', checked: '8 мин', hue: 90 },
  { ti: 'Весенняя капсула · 7 вещей', a: 'Соня Туркина', pl: 'TT', views: 124000, likes: 15800, comments: 720, shares: 1320, er: '14,4%', dur: '0:52', d: '13 дней назад', status: 'ok', checked: '1 ч', hue: 30 },
  { ti: 'Кухня в студии · перепланировка', a: 'Олег Чащин', pl: 'YT', views: 42000, likes: 3200, comments: 280, shares: 140, er: '8,6%', dur: '18:32', d: '14 дней назад', status: 'error', checked: '—', hue: 40 },
  { ti: 'Пресс за 8 минут · ежедневно', a: 'Лиза Ламонова', pl: 'TT', views: 88000, likes: 12400, comments: 640, shares: 1180, er: '16,1%', dur: '0:28', d: '15 дней назад', status: 'ok', checked: '1 мин', hue: 150 },
]

// артикул + продукт для ленты роликов (рекламные интеграции)
const V_PROD: Array<[string, string]> = [
  ['Pro X набор', '182739101,209114782'], ['Marine serum', '982174552'], ['Stone Wash hoodie', '441238880,553814223'],
  ['Weekend capsule', '553814223'], ['FitBand Pro', '610284417'], ['Gadget box', '702118360,884512097'],
  ['Marine serum', '982174552'], ['DIY table', '773201004'], ['Trek kit', '884512097'],
  ['Spring capsule', '553814223,441238880'], ['Studio kit', '905471230'], ['FitBand Pro', '610284417'],
]

export const VIDEOS: Video[] = VIDEO_SEEDS.map((v, i): Video => {
  const p = V_PROD[i] ?? ['—', '000000000']
  return { ...v, prod: p[0], art: p[1] }
})

// ── "Кто отработал" worker dataset ──────────────────────────────────────────
export const WORKERS: Worker[] = [
  { ini: 'СЭ', name: 'Султанова Эльвина', u: '@elvina80080', role: 'Креатор', videos: 22, views: 30.7e6, er: '1,35%', comments: 184000, shares: 12400, best: 'Проверка продукта за 7 дней', trend: 42, status: 'ok', months: [['Март', 1.84e6, 5], ['Апрель', 4.92e6, 6], ['Май', 8.35e6, 8], ['Июн', 15.6e6, 3]] },
  { ini: 'ГА', name: 'Галкина Анна', u: '@anuta_zdorovie', role: 'Креатор', videos: 20, views: 23.4e6, er: '1,34%', comments: 142000, shares: 9800, best: 'До/после: сыворотка Marine', trend: 31, status: 'ok', months: [['Март', 2.28e6, 4], ['Апрель', 3.81e6, 5], ['Май', 6.12e6, 7], ['Июн', 11.1e6, 4]] },
  { ini: 'АА', name: 'Александрова Александра', u: '@aleksandra_upgrade', role: 'Куратор', videos: 13, views: 17.9e6, er: '1,37%', comments: 96000, shares: 7200, best: 'Одна вещь — три образа', trend: 28, status: 'partial', months: [['Май', 7.21e6, 8], ['Июн', 10.7e6, 5]] },
  { ini: 'КА', name: 'Карпова Ариадна', u: '@_nympha_ariadna_', role: 'Креатор', videos: 6, views: 12.8e6, er: '1,35%', comments: 61000, shares: 5400, best: 'GRWM вечерний слот', trend: 18, status: 'ok', months: [['Май', 12.8e6, 6]] },
  { ini: 'ЯА', name: 'Ягодзинская Анастасия', u: '@anastaiyavita', role: 'Креатор', videos: 2, views: 4.42e6, er: '1,09%', comments: 18400, shares: 2100, best: 'DIY стол за час', trend: 16, status: 'ok', months: [['Май', 4.42e6, 2]] },
  { ini: 'ЛМ', name: 'Ларионова Мария', u: '@maria_style', role: 'Куратор', videos: 2, views: 2.39e6, er: '1,47%', comments: 11200, shares: 1600, best: 'Капсула на выходные', trend: -4, status: 'error', months: [['Май', 2.39e6, 2]] },
]

// ── "Все ролики" — full video DB ────────────────────────────────────────────
export const ALL_VIDEOS: AllVideoRow[] = [
  { d: '3 июн', ti: 'Проверка продукта за 7 дней', by: 'Султанова Эльвина', u: '@elvina80080', pl: 'TT', art: '182739101', prod: 'Pro X набор', cur: 'Мария · Блогер', views: 15.6e6, likes: 210000, com: 1840, shares: 3120, er: '1,35%', status: 'ok' },
  { d: '2 июн', ti: 'До/после: сыворотка Marine', by: 'Галкина Анна', u: '@anuta_zdorovie', pl: 'IG', art: '982174552', prod: 'Marine serum', cur: 'Егор · Блогер', views: 11.1e6, likes: 168000, com: 1420, shares: 980, er: '1,34%', status: 'ok' },
  { d: '1 июн', ti: 'Одна вещь — три образа', by: 'Александрова Александра', u: '@aleksandra_upgrade', pl: 'YT', art: '441238880', prod: 'Stone Wash hoodie', cur: 'Софья · Куратор', views: 10.7e6, likes: 142000, com: 1180, shares: 1640, er: '1,37%', status: 'partial' },
  { d: '30 мая', ti: 'GRWM вечерний слот', by: 'Карпова Ариадна', u: '@_nympha_ariadna_', pl: 'VK', art: '982174552', prod: 'Marine serum', cur: 'Егор · Блогер', views: 6.66e6, likes: 98000, com: 960, shares: 2100, er: '1,35%', status: 'ok' },
  { d: '29 мая', ti: 'Ошибки нанесения за 20 секунд', by: 'Карпова Ариадна', u: '@_nympha.ariadna_', pl: 'TT', art: '982174552', prod: 'Marine serum', cur: 'Мария · Блогер', views: 6.09e6, likes: 91000, com: 820, shares: 1240, er: '1,28%', status: 'ok' },
  { d: '28 мая', ti: 'DIY стол за час', by: 'Ягодзинская Анастасия', u: '@anastaiyavita', pl: 'TH', art: '773201004', prod: 'DIY table', cur: 'Олег · Куратор', views: 4.42e6, likes: 54000, com: 540, shares: 320, er: '1,09%', status: 'ok' },
  { d: '27 мая', ti: 'Капсула на выходные', by: 'Ларионова Мария', u: '@maria_style', pl: 'YT', art: '553814223', prod: 'Weekend capsule', cur: 'Софья · Куратор', views: 2.39e6, likes: 31000, com: 280, shares: 140, er: '1,47%', status: 'error' },
  { d: '22 мая', ti: 'Что купить к отпуску', by: 'Султанова Эльвина', u: '@elvina80080', pl: 'IG', art: '553814223', prod: 'Weekend capsule', cur: 'Софья · Блогер', views: 1.84e6, likes: 24000, com: 720, shares: 1320, er: '1,30%', status: 'ok' },
  { d: '18 мая', ti: 'Разбор ошибок в уходе', by: 'Галкина Анна', u: '@anuta_zdorovie', pl: 'VK', art: '982174552', prod: 'Marine serum', cur: 'Егор · Блогер', views: 1.41e6, likes: 18600, com: 980, shares: 1100, er: '1,21%', status: 'ok' },
  { d: '12 мая', ti: 'Цена образа за 30 секунд', by: 'Ларионова Мария', u: '@maria_style', pl: 'TT', art: '441238880', prod: 'Stone Wash hoodie', cur: 'Мария · Куратор', views: 980000, likes: 12400, com: 640, shares: 1180, er: '1,42%', status: 'ok' },
]

// ── Team ────────────────────────────────────────────────────────────────────
export const TEAM: TeamMember[] = [
  { name: 'Анна Краснова', mail: 'anna@seasilk.ru', role: 'Владелец', creators: 142, last: 'сейчас', st: 'ok' },
  { name: 'Егор Виноградов', mail: 'egor@seasilk.ru', role: 'Куратор', creators: 64, last: '12 мин назад', st: 'ok' },
  { name: 'Софья Митина', mail: 'sofia@seasilk.ru', role: 'Куратор', creators: 38, last: '2 ч назад', st: 'ok' },
  { name: 'Мария Ларионова', mail: 'maria@seasilk.ru', role: 'Куратор', creators: 27, last: 'вчера', st: 'ok' },
  { name: 'Олег Чащин', mail: 'oleg@seasilk.ru', role: 'Куратор', creators: 13, last: '3 дня назад', st: 'partial' },
]

export const INVOICES: Invoice[] = [
  { d: '1 июн 2026', n: 'INV-0612', sum: '14 900 ₽', st: 'Оплачен' },
  { d: '1 мая 2026', n: 'INV-0598', sum: '14 900 ₽', st: 'Оплачен' },
  { d: '1 апр 2026', n: 'INV-0571', sum: '9 900 ₽', st: 'Оплачен' },
  { d: '1 мар 2026', n: 'INV-0549', sum: '9 900 ₽', st: 'Оплачен' },
]

// DataLens advanced-analytics add-on — separate from the base tiers.
export const DATALENS_PRICE = 6900

// ── WB sales attribution (content → Wildberries) — the moat ─────────────────
export const WB_SALES: WbSale[] = [
  { art: '184920341', product: 'Наушники Pro X', creator: 'Дима Лосев', pl: 'TT', views: 328000, orders: 2140, buyouts: 1760, revenue: 5280000, cac: 410, cpm: 38, momPct: 18 },
  { art: '156034812', product: 'Сыворотка Marine 30мл', creator: 'Анна Краснова', pl: 'YT', views: 212000, orders: 1620, buyouts: 1390, revenue: 3200000, cac: 350, cpm: 28, momPct: 24 },
  { art: '177450029', product: 'Худи Stone Wash', creator: 'Соня Туркина', pl: 'IG', views: 184000, orders: 1240, buyouts: 980, revenue: 2450000, cac: 470, cpm: 42, momPct: 9 },
  { art: '201338774', product: 'Сумка кросс-боди', creator: 'Карина Юрьева', pl: 'TT', views: 142000, orders: 760, buyouts: 610, revenue: 1520000, cac: 520, cpm: 36, momPct: 31 },
  { art: '209114782', product: 'Чехол MagSafe', creator: 'Дима Лосев', pl: 'YT', views: 96000, orders: 880, buyouts: 720, revenue: 1080000, cac: 290, cpm: 31, momPct: 12 },
  { art: '188002651', product: 'Коврик для йоги Pro', creator: 'Лиза Ламонова', pl: 'IG', views: 112000, orders: 540, buyouts: 430, revenue: 860000, cac: 380, cpm: 30, momPct: 14 },
  { art: '212880417', product: 'Пауэрбанк 20K', creator: 'Кирилл Резник', pl: 'YT', views: 84000, orders: 410, buyouts: 300, revenue: 720000, cac: 610, cpm: 48, momPct: -4 },
]

// ── Pricing tiers — volume-based model (видео/мес + AI-запросы) ──────────────
export const TIERS: Tier[] = [
  {
    k: 'free', n: 'Free', pr: '0 ₽', sub: 'Личный старт', cta: 'Начать бесплатно', tone: 'ghost',
    videosPerMonth: 50, aiPerMonth: 10, quotaLimit: 50,
    q: [['Видео / мес', '50'], ['AI-запросы', '10'], ['Площадки', 'все 6'], ['Обновление', '1× в сутки']],
  },
  {
    k: 'start', n: 'Старт', pr: '2 900 ₽', m: '/мес', sub: 'Небольшая команда', cta: 'Перейти на Старт', tone: 'ghost',
    videosPerMonth: 1000, aiPerMonth: 200, quotaLimit: 1000,
    q: [['Видео / мес', '1 000'], ['AI-запросы', '200'], ['Площадки', 'все 6'], ['Обновление', 'каждые 12 ч']],
  },
  {
    k: 'pro', n: 'Pro', pr: '7 900 ₽', m: '/мес', sub: 'Для контент-команд', cta: 'Перейти на Pro', tone: 'primary', featured: true,
    videosPerMonth: 5000, aiPerMonth: 1000, quotaLimit: 5000,
    q: [['Видео / мес', '5 000'], ['AI-запросы', '1 000'], ['Экспорт', 'CSV / PDF'], ['Парсинг', 'приоритет · 4 ч']],
  },
  {
    k: 'business', n: 'Business', pr: '19 900 ₽', m: '/мес', sub: 'Фермы и агентства', cta: 'Перейти на Business', tone: 'ghost', badge: 'Макс',
    videosPerMonth: 20000, aiPerMonth: null, quotaLimit: 20000,
    q: [['Видео / мес', '20 000'], ['AI-запросы', 'безлимит'], ['Менеджер', 'персональный'], ['Обновление', 'каждый час']],
  },
]
