# Frontend → OpenAPI v1.1.1 alignment — migration spec (2026-07-09)

Goal: reshape the SMIP frontend (`smip/web`, Vite+React+TS, in-memory mock) to match the
developer's canonical OpenAPI **v1.1.1** (`docs/api/openapi.yaml` is our v1.1.0; the developer's
v1.1.1 supersedes the data-model details below). Scope = CRITICAL + HIGH + MEDIUM buckets.
WB sales = keep as a stub only.

## Hard constraints
- **The app stays a MOCK.** Do NOT wire real HTTP. `api/client.ts` keeps returning mock/store data.
  We only reshape the *view-models and store* to the correct product model, and document the DTO
  mapping in `client.ts` comments for when the backend lands.
- **Build must stay green.** `npm run typecheck` must pass with zero errors at the end. Run it.
- **Preserve app logic/behaviour.** Do not redesign screens. Change data shapes + the specific UI
  items listed. Every screen that renders today must still render.
- Keep the reactive store contract (`subscribe`/`getVersion`/`useSyncExternalStore`) intact.

## Guiding principle
Change the model where it is *product-meaningful*; keep *wire-only* naming differences inside an
adapter. Specifically:
- Product-meaningful (DO change in view-models + store): creator identity by **id (uuid)** not handle;
  creator = person with **accounts[]**; account **status** active|error|banned; **remove PIN**;
  portal access = **invite**, not pin; **reposts → shares**; WB sales = stub; TG & curator-analytics
  = local/Phase-2 (no API).
- Wire-only (keep frontend names, map in `client.ts` adapter comments): Quota fields, Schedule
  `perDay`↔`limit_per_day`, error `{detail}`, base `/api-v2`, `/auth/password/forgot|reset`.

## Exact type changes (`src/data/types.ts`)
1. Add `export type AccountStatus = 'active' | 'error' | 'banned'`.
2. Add `SocialAccount`:
   `{ id: string; creatorId: string; platform: Platform; username: string; fullName: string;
      status: AccountStatus; isActive: boolean; followers: number;
      parsingStatus: 'pending'|'parsing'|'done'|'error'; lastParsingDate?: string;
      stats: { views: number; videos: number; likes: number; comments: number; shares: number;
               er: string; trend: number[] } }`
3. `Creator`: **add `id: string`** (uuid, primary key). Keep `h` (handle, display). Add
   `accounts: SocialAccount[]`. Rename **`reposts` → `shares`**. Add `curatorId?: string` (keep
   `curator` as display name = curator_name). Keep aggregate display fields (followers/views/likes/
   comments/**shares**/videos/er/growth/growthPct/today/trend/status/updated) as denormalized
   convenience (mirrors API where creator-level metrics are derived from accounts).
   **Remove `access` field** and remove `pin` from `portalAccess` → `portalAccess?: { token: string;
   url?: string; issued: string; revoked?: boolean }`.
4. `Video`: rename `reposts` → `shares`. Keep `ti`/`dur`/`prod` but mark (comment) that API has no
   source — they stay optional/derived UI-only.
5. `Worker`: rename `reposts` → `shares`.
6. `AllVideoRow`: rename `rep` → `shares` (or `sh`); pick one and fix usages.
7. `Schedule`: keep `perDay` (adapter maps to `limit_per_day`). No change.
8. Keep `Article {id, art, product}` — `product` is display-only/Phase-2 (API create takes only `art`).
9. `Invite`: keep shape; add optional `url?`. Note token is only known at creation time.

## Store changes (`src/data/store.ts`)
- Give every seeded creator a stable `id` (e.g. `'cr_' + slug` — deterministic, no Math.random at
  module load). Key the store by **id** as primary; keep `getCreator(handleOrId)` resolving either.
- Populate `accounts` for seeded creators (derive from `plats`, seed a `status:'active'` account each;
  give the lead creator one `status:'error'` account to demo the error highlight).
- `generatePortalAccess`: **drop pin**, return `{ token, url }`. Remove `lookupPortalPin`.
- Rename all `reposts` → `shares` in seeds/build.
- Keep global workspace `schedule` as-is.

## Removals (PIN) — must be complete, no dangling refs
- `api/client.ts`: delete `apiCreatorLoginByPin`. Keep `apiCreatorLoginByToken`.
- `components/Mvp.tsx` `AccessBlock`: remove the PIN block (the `{/* PIN */}` card ~lines 155-167) and
  PIN copy text; portal = token URL only. Update the helper text.
- `screens/Auth.tsx`: remove PIN entry path; creator login via token link only.
- `data/types.ts` / `data/store.ts`: remove all `pin` refs (see above).
- Verify: `grep -rniE "\bpin\b|byPin|lookupPortalPin" src` returns nothing meaningful.

## reposts → shares — complete rename (code), keep RU UI label «Репосты»
- Rename the field in types/store/mock and every access `.reposts`/`rep:` across screens/components
  (Dashboard, Videos, Portal, Profile, DataLens, Tables, Filters, ui/Icon, ui/Status, DesignKit).
- The visible Russian column/label text «Репосты» may stay (it is the correct translation of shares).
- Verify: `grep -rniE "repost" src` returns nothing.

## Account status + error highlight (MEDIUM→HIGH)
- Surface `SocialAccount.status` where accounts/creators are listed (Creators.tsx, EditCreatorModal,
  Tables). Add a status badge (colour + icon, not colour alone). For `status==='error'` add a subtle
  red highlight/indicator. Keep it lightweight — reuse existing `ui/Status`/chip components.

## Phase-2 / local (don't wire to API)
- `screens/Sales.tsx` (WB sales): keep the mock, add a clear "Фаза 2 · demo" badge so it doesn't read
  as live data.
- Telegram (`tg{}`) and curator analytics (`CuratorAnalytics`, `Worker`): leave working as local/mock;
  optionally add a small "локально/Фаза 2" note. No API calls.

## Adapter documentation (`api/client.ts`)
- Add an `http()` error parser that understands FastAPI `{detail: string}` and 422
  `{detail:[{loc,msg,type}]}` (used only when backend lands; keep mock path default).
- Add comments documenting DTO→view-model mapping: Quota (`total_remaining`/`monthly_allowance`/
  `pct_used` → `{used,limit,pct}` where `used = monthly_allowance - monthly_remaining`), Schedule
  (`perDay`↔`limit_per_day`), Invite (`InviteCreated.url` captured once), base `/api-v2`, auth paths.

## Definition of done
- `npm run typecheck` → 0 errors.
- `npm run build` succeeds.
- No `reposts` and no PIN references remain in `src`.
- App still renders every screen (mock). Creator identity is id-based; accounts+status exist;
  portal is token/invite (no PIN); WB sales shows a Phase-2 badge.
