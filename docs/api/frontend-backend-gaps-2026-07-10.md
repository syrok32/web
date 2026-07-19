# Frontend ↔ Backend field gaps (found during the real-API wiring, 2026-07-10)

The SMIP SPA is now wired to the live FastAPI backend (`/api-v2`, JWT bearer).
Auth, creators (CRUD + accounts + content), analytics, quota and schedule all
call real endpoints. During the wiring we found the backend **response DTOs are
thinner than the dashboards were designed for**. Everything below is what the
frontend still can't fill from real data — grouped by endpoint, with a concrete
recommendation. Until these land, those spots render `0` / `—` / empty (honest),
not fabricated demo numbers.

---

## 0. Operational blocker (not a schema gap)

**A fresh workspace has 0 credits, so `POST /creators/{id}/accounts` returns
`402 {"detail":"Not enough credits"}`.** Creating a creator works; attaching a
social account (which starts parsing) is credit-gated. Until a workspace is
granted credits/a plan, the "add creator → parse → see data" loop can't complete
and every metric stays 0. The frontend surfaces the 402 as an error toast.
→ **Provision credits (or a trial allowance) on workspace registration** so the
product is demoable end-to-end.

---

## 1. `GET /analytics/summary` — needs engagement + follower + multi-metric series

Currently returns: `total_views, total_videos, avg_er, growth_views_pct,
platforms[{platform,views,share_pct}], series[{period,views,videos}]`.

Dashboards also need:
- `total_likes, total_comments, total_shares` — for the **"Вовлечение"** KPI card.
- `total_followers` (+ `followers_growth_pct`) — for the **"Подписчики"** KPI.
- **Per-metric time series** (likes / comments / followers over time), not just
  views — the **"Динамика" / "Рост просмотров"** charts are multi-series.
- `new_today` (content found today) — for **"Новые сегодня"** and the header.
- Optional: per-day top videos/creators for **"Разбор по дню"**.

## 2. `GET /creators` (CreatorResponse) — needs per-creator aggregate stats

Currently returns: `id, display_name, curator_id, curator_name, tags,
platforms, accounts_count, is_active, created_at` — **no metrics**.

Per-creator stats (`followers, views, videos, likes, comments, shares, er,
growth_pct, trend, today`) exist only per-account on the **detail** endpoint
(`GET /creators/{id}` → `accounts[].stats`). So the creators **list**, the
leaderboards (Dashboard "Кто отработал", CreatorAnalytics, CuratorAnalytics) and
the creator cards all show 0.
→ **Add rolled-up stats to `CreatorResponse`** (or a `CreatorWithStats` list
variant). Otherwise the list needs N detail calls to show any number.

## 3. `ParsedContent` (content rows) — needs platform + author

Currently: `user_blogger_id, content_date, article, description, views, likes,
comments, shares, link, parsed_at`.

The video tables/feeds need:
- `platform` — right now the row's platform chip defaults to `TT` because the
  content DTO doesn't carry it (only the `user_blogger_id` account link does).
- `author` / creator display name (or a resolvable id) — for the "автор" column.
- Nice-to-have: `title`, `duration`, `thumbnail_url` (frontend currently derives
  a title from the description and omits duration/preview).
→ **Add `platform` and a creator/blogger name (or id) to `ParsedContentResponse`.**

## 4. No endpoint for worker / curator analytics

Dashboard "Кто отработал" and the Curator analytics screen were built on a
`workers`/curator-performance dataset that has no backend endpoint. They now
derive from real creators where possible, but a dedicated
`GET /analytics/curators` (or `/team/performance`) would make them first-class.

## 5. Team / invoices (next-pass, listed for completeness)

- `GET /team/members` returns `id, email, role, is_active, created_at` — the UI
  also wants a **display name**, assigned-creators count, and last-activity.
- No invoices/billing-history endpoint (the Оплата screen uses local pricing
  config; `TIERS`/prices are legitimately frontend constants for now).

## 6. Workspace "last sync" timestamp

The header chip "Синхронизировано N мин назад" has no source — a workspace-level
`last_parsed_at` on `/me` or `/workspace/schedule` would let the UI show it.

---

## What IS fully real now (no gap)

Auth (register/login/logout/refresh, portal token-login) · creator create /
list / detail / delete · account create (credit-gated) · creator content ·
`/analytics/summary` totals + platform split + views series · `/me/quota` ·
`GET|PUT /workspace/schedule`. Enum `SocialPlatform` matches the frontend
`Platform` 1:1. `curator_id`/`curator_name`, `shares` (not "reposts"), and the
`{used,limit,pct}` quota mapping all line up.
