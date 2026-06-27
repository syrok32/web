# SMIP — Fully-Clickable Mock Product (Spec #1)

**Date:** 2026-06-23
**Scope:** Phases 0–2 (foundations, kill stubs, per-screen acceptance). Phase 3 (competitor parity) is deferred to follow-on specs.
**Constraint:** No backend. All state lives in `src/data/store.ts` (reactive store via `useSyncExternalStore`) and `src/lib/settings.tsx`. Reload resets to seeds — acceptable.

---

## 1. Goal

Bring the existing SMIP frontend to a **fully clickable** state on mock data: every button/control does something meaningful (mutates store / opens modal / navigates / is an explicit disabled "Скоро" with tooltip — never a `toast.soon()` as its only effect). One visual system, no data inconsistencies, `typecheck` + `build` green.

## 2. Hard rules (non-negotiable)

1. **No dead buttons.** Every `onClick` mutates store/UI, opens a modal/screen, or is an explicit `disabled` "Скоро" item with a tooltip. `toast.soon()` / `toast.info('… в разработке')` as the *only* effect is banned.
2. **Mock-store is source of truth.** CRUD for creators, platforms, team, invites, plan, WB-articles, tier, settings → store mutations + `useStore`.
3. **One visual system.** Single token set; uniform button states (hover/active/disabled/loading); uniform modals, chips, tables. No two buttons for one action.
4. **States everywhere.** loading (skeleton), empty (illustration + CTA), error (text + retry) for every list/widget that can be empty or loading.
5. **Strict TS.** `npm run typecheck` and `npm run build` green.
6. **Fix-and-report.** Maintain a "что поправил и почему" list during implementation.

## 3. Fixed decisions (approved)

| # | Decision |
|---|---|
| Pricing model | **Volume-based** (видео/мес + AI-запросы), DataLens a separate add-on. Replaces "по числу авторов". |
| Tiers | **Free** 0 ₽ · 50 видео · 10 AI — **Старт** 2 900 ₽ · 1 000 видео · 200 AI — **Pro** 7 900 ₽ · 5 000 видео · 1 000 AI · экспорт · приоритет — **Business** 19 900 ₽ · 20 000 видео · безлимит AI · перс. менеджер. **DataLens add-on: +6 900 ₽/мес.** |
| Featured card | **Pro** highlighted ("Рекомендуем"); Business tagged "Макс". |
| Brand color | **Mint green** accent only (indigo cancelled — already clean). |
| Demo identity | **One** workspace everywhere: `Анна Краснова · anna@seasilk.ru · SeaSilk Content`. Remove all `smip.team`. |
| "Дима Лосев" | Remove hardcode from AddFlow team/check steps → use `store.getLastCreated()` (with a seed creator fallback). |
| Dates | One coherent period anchored to **today = 23 июня 2026**. Default parse-start = first of current month (01.06.2026) computed dynamically. Dashboard / "План на месяц" / "Разбор по дню" all read June 2026. |
| Refresh frequency | Tied to tier: **Free 1×/сутки · Старт 12 ч · Pro 4 ч · Business 1 ч.** Settings default reflects current tier; Landing/Billing copy unified. |
| Roles | Auth coarse role stays `team` \| `creator` (routing). Add domain role for display/permissions: team members carry `owner` \| `curator` \| `creator`; Anna = `owner`. |
| Auth SSO | Яндекс ID & Telegram → **working mock-login** (one-click demo sign-in), not a badge. |
| WB articles | **Real inline editor** (add/edit/remove substitute articles) in AddFlow + Profile — it's the moat, not a stub. |
| Google Sheets import | **Mock 3-step modal** using the shared modal system. |
| Full numbers | Compact (`38,4M`) in donut center/legend + dense tables; `fmtFull` only where there's room (KPI hero — already done). No full numbers in the donut. |

## 4. Architecture / data model (store.ts additions)

Keep the existing reactive pattern (`subscribe` / `getVersion` / `emit()`; selectors return **stable references**, components derive via `useMemo`). Add:

**Creators**
- `updateCreator(handle, patch: Partial<Creator>)`
- `archiveCreator(handle)` / `unarchiveCreator(handle)` — soft archive flag (`archived?: boolean`); lists filter it out, an "Архив" view can show it.
- `addPlatform(handle, link: ParsedLink)` / `removePlatform(handle, platform)`

**Per-creator plan & WB articles** (extend `Creator` or a side-map keyed by handle)
- `getPlan(handle) → { videos: number; views: number }`, `setPlan(handle, patch)`
- `getArticles(handle) → Article[]` where `Article = { id; art: string; product: string }`; `addArticle / updateArticle / removeArticle`
- Workspace plan: `getWorkspacePlan()` / `setWorkspacePlan(patch)` (replaces `WORKSPACE_PLAN` const).

**Team** (move `TEAM` const → store state)
- `getTeam() → Member[]` (`Member.role: 'owner'|'curator'|'creator'`)
- `updateMemberRole(mail, role)` / `removeMember(mail)`

**Billing / tier**
- `getTiers() → Tier[]` (volume-based), `getBilling() → { tier: TierKey; dataLens: boolean; payment: PaymentMethod }`
- `setTier(k)`, `toggleDataLens()`, `setPayment(patch)`

**Freshness**
- `getLastSync() → number` (timestamp), `refresh()` → bumps it to now + emits. Shell sync label + Dashboard "свежесть" read it.

**Settings** stay in `src/lib/settings.tsx` (already reactive + persisted). Ensure "Сохранить" applies and is reflected: `syncFreq` (capped by tier), notification toggles, parse-platforms selection drive real UI (e.g., the freshness copy, which platforms appear in filters).

**Types:** all new shapes added to `src/data/types.ts`. `Tier` gains volume/AI fields. `SessionUser` gains `teamRole?: 'owner'|'curator'`.

## 5. Stub-resolution map (15 sites → real behaviour)

| Site | Now | Becomes |
|---|---|---|
| `Auth.tsx:107` Яндекс ID | `toast.soon` | mock-login → `login(DEMO)` → `/app/dashboard` |
| `Auth.tsx:461` Telegram | `toast.soon` | mock creator-login → `/portal` |
| `AddFlow.tsx:438` «Исправить» | `toast.info` | inline-edit that row's URL in the MultiLinkInput |
| `AddFlow.tsx:176,351` WB «скоро» | chips | real WB-article inline editor (add/remove) |
| `Account.tsx:473` «Изменить» оплату | `toast.soon` | payment-method modal (mock: card / счёт) → `store.setPayment` |
| `Account.tsx:542` «Счёт PDF» | `toast.soon('Счёт PDF')` | generate + download a PDF (same pattern as CSV export) |
| `Profile.tsx:51` Редактор плана | `toast.info` | plan-editor modal → `store.setPlan` |
| `Profile.tsx:92` Добавление площадки | `toast.info` | add-platform modal (MultiLinkInput) → `store.addPlatform` |
| `Profile.tsx:112` Меню действий | `toast.info` | actions menu: Парсинг сейчас / Редактировать / Архивировать |
| `Portal.tsx:36` | `toast.soon` | «Отправить ссылку на ролик» modal (mock submit → toast.success + adds to list) |
| `Portal.tsx:126` | `toast.soon` | «Смотреть план» → expands / navigates to the creator's plan view |
| `Shell.tsx:249` «Скоро» nav | `toast.soon` | explicit `disabled` `.sb-item.locked` + `title` tooltip "Скоро" (legit, no toast) |
| `DataLens.tsx:30` | `toast.soon` | add-on promo + connected/not-connected state + iframe placeholder |
| `Mvp.tsx:253,266,293` Sheets | `toast.soon` | mock 3-step Google-Sheets import modal |

## 6. Data-inconsistency fixes

1. **Pricing:** rewrite `TIERS` in [mock.ts](src/data/mock.ts) to the volume model; make `Landing.tsx` and `Pay.tsx` read `store.getTiers()` (single source). Remove `12 900 + DataLens 6 900` and "по числу авторов" copy everywhere.
2. **Identity:** replace `smip.team` (Account/Pay/settings) with `seasilk.ru` / "SeaSilk Content"; one `DEMO` user in `auth.tsx` is the single source.
3. **"Дима Лосев":** AddFlow check/team steps read `getLastCreated()`; seed a default last-created so the flow has data on a cold load.
4. **Dates:** central `today` (2026-06-23) helper; parse-start = month start; Dashboard/plan/day-breakdown all June 2026.
5. **Refresh:** tier-derived frequency; Landing + Billing + Settings show the same number; Settings caps options by tier.
6. **Roles:** add domain role; reflect owner/curator in Team + UserMenu.
7. **Full numbers:** audit each page for `38,4M` vs `38 400 000` within one view; donut stays compact.

## 7. Per-screen acceptance

- **Landing /** — CTAs → signup/pricing; footer/nav links work; tiers from store.
- **Auth** — validation, mock-login (incl. SSO), transitions; onboarding uses the shared `MultiLinkInput`; step checklist with progress.
- **Dashboard** — Период/Площадки/Подборка/Куратор/Статус + sort actually filter widgets+tables; «Обновить» bumps freshness; «Экспорт» → CSV; day-breakdown recompute (done); chart tooltip (done).
- **Creators** — search/filter/sort; row → profile; «Добавить» → wizard; row actions menu works.
- **Profile /app/profile/:handle** — period switch (7/30/90) changes numbers+chart; chart metric tabs; plan editor; add/remove platform; inline WB-article editor; actions menu.
- **Videos** — filters (creator/platform/period/article/search), grid/list, sort, export; card → player/original.
- **Team** — invites (done); member menu (change role / remove) works.
- **Billing** — choose/change tier via Pay flow with confirmation; payment-method modal; invoice PDF + CSV.
- **Settings** — «Сохранить» applies (freq/notifications/platforms) and is reflected; «Удалить пространство» → confirm modal (no real data wipe).
- **Portal (creator)** — submit a video link, view own stats + plan, all mock.
- **DataLens** — add-on promo + connected/not-connected state + iframe placeholder.

## 8. States (loading / empty / error)

Reuse existing `RowsSkeleton`, `ErrorState`, `.state-block` empty pattern. Every list/widget that can be empty or loading gets all three. Empty states include a CTA (e.g., creators-empty → «Добавить креатора»).

## 9. Visual system

One token set (already consolidated: mint accent, type scale `--t-*`, `.stat` mono+tabular numbers). Uniform `.btn` states (hover/active/disabled/loading — already in refine.css). One modal shell, one chip set, one table style. No inline fractional font sizes (done last round). New modals reuse a single `Modal` shell component (extract from the existing invite/add patterns if not already shared).

## 10. Definition of Done

- No `toast.soon()` / "в разработке" as a button's sole effect (except the explicit disabled "Скоро" nav with tooltip).
- All §6 inconsistencies aligned; "что поправил" list maintained.
- `npm run typecheck` + `npm run build` green; all Playwright e2e green.
- Uniform style; loading/empty/error present; basic responsiveness.

## 11. Out of scope (Phase 3 — later specs)

- **P0/P2** WB sales funnel UI on mock (CAC/CPM/conversions, MoM) — the moat.
- **P1** Collections (подборки) + filter; scheduled autocollect (time, videos/day, weekdays) per collection/creator.
- **P2** AI block (video/profile analysis, viral score, ideas, chat, script editor); Pinterest as 6th platform.

Each becomes its own spec → plan → implementation cycle after Spec #1 lands.
