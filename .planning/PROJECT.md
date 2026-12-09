# Zod (Autonomous Opportunity-Intelligence Swarm)

## What This Is

Zod is a self-hosted, 24/7 autonomous multi-agent system that discovers, audits, deduplicates, and routes high-signal technical opportunities across three parallel pipelines: tech events/hackathons, fresher/intern jobs, and zero-cost developer perks. It exposes a split-channel interface: a Discord bot for routed alerts across 10 channels plus a read-only web telemetry dashboard (polling, no auth wall in v1).

## Core Value

Only verified, deduplicated, high-signal opportunities reach Discord — every online event has audited cash ≥₹1,00,000 or a real perk with India shipping, every job is true 0–1yr/intern, every alert links the official source.

## Requirements

### Validated

- ✓ Poll job/fellowship portals (Greenhouse, Lever, Ashby, Workday, YC, Wellfound, Cutshort, Cuvette, LFX, GSoC, MLH) every 30–60m — Phase 5
- ✓ Enforce job rules: India + India-eligible remote, 0–1yr/intern verification with 2yr+/scam rejection, Sys/Cloud/DevOps vs General SWE routing — Phase 5
- ✓ Enforce loot rules: trash-to-treasure divert gate, credit/voucher/swag verification with India-shipping check — Phase 5
- ✓ Fuzzy duplicate merger (≥0.9 title + ±3d + organizer/company evidence) — Phase 5 (EVT-07)
- ✓ Discover structured event portals (Unstop, Devfolio, Devpost, Luma, Meetup, CTFtime, CLIST.by) via APIs/scrapes, 15–30m poll — Phase 4
- ✓ Relay Discord #announcements natively via Bot Gateway into #raw-incoming-feeds (no self-bot) — Phase 6
- ✓ Poll X/LinkedIn via session-cookie + 45–90m jitter — Phase 6
- ✓ Run Scout → Link-Hopper (2 hops max) → Deep-Auditor → Chief Curator with atomic Task_Scratchpad and 429/413 baton-pass + length-stitch — Phases 3–4
- ✓ Enforce event rules: Sys/CP/Sec fast-track, 80/20 domain filter, 3-bucket geo/prize (Local / Travel-selected / Online ₹1L+), TBA two-ping 48h loop — Phase 4
- ✓ Route 10 Discord channels with audit cards, deadline reminders, bookmark reactions, #🧠-bot-training-chat taste learning — Phase 6
- ✓ Persist memory in Neon (opportunities, agent_telemetry, machine_events, task_scratchpad, tombstone_ledger, taste_rules, discord_inbox), midnight GC purge with permanent fingerprints — Phases 1/7, migrated to Neon 2026-12-08
- ✓ Serve read-only dashboard: 8 pages + 8 JSON endpoints on Vercel, polling only, no SSE — Phase 7, migrated 2026-12-08

### Active

- [ ] Confirm a permanent no-card VPS for the bot + scheduler (Altare Always Free verified 2026-12-09: 6 GB / 150% CPU / 10 GB disk / 4 servers)
- [ ] Measure the Neon free-tier CU-hour burn under the 24/7 poll cadence (100 CU-hours/month at 0.25 CU ≈ 400 h)
- [ ] Decide whether the dashboard needs auth if it is ever made non-public (v1 is read-only and unauthenticated)
- [ ] Re-verify the remaining no-card host candidates before promoting any of them into docs (DNS + provider page)

### Out of Scope

- Manual dashboard mutations (v1 read-only) — keeps audit trail single-writer
- Cloudflare Tunnel, cloudflared, and Zero Trust Access — removed in the Vercel migration; must not be reintroduced
- SSE / long-lived dashboard streams — Vercel Hobby caps route handlers at 300 s; polling replaces it
- US/EU-only swag without India shipping — violates loot mission
- 2+yr experience roles, unpaid non-fellowships, pay-for-training scams — not fresher-true
- Non-technical business/management events — out of 80/20 domain
- Walk-in low-effort out-of-town events without selection round — travel noise
- Real-time chat / mobile app — not needed for alert-routing value

## Context

- **Topology**: Discord bot + scheduler on one small no-card VPS; dashboard (Next.js 15) on Vercel Hobby; state in Neon free Postgres. No inbound ports; all services are outbound-only.
- **Single store**: Neon Postgres (7 tables). Row access goes through the `@zod/neon-db` collection facade with zod-validated row schemas; migrations are plain SQL.
- **Sanitizer**: direct HTTP → Jina Reader → injected Playwright browser; cheerio strip + turndown + length cap, max 2–3 tabs, images/fonts disabled.
- **LLM ladder**: Tier 1 Groq `openai/gpt-oss-120b`; Tier 2 Mistral `mistral-small-latest`, Z.ai `glm-5.2`, NVIDIA `nemotron-3.5-lightning`, OpenRouter `nvidia/nemotron-3.5-lightning:free` and `cohere/north-mini-code:free`. Model IDs live in `packages/llm/src/ladder.ts`, not in docs.
- **Language**: TypeScript monorepo (discord.js + Playwright + Next.js).

## Constraints

- **Cost**: Zero monthly infra + LLM — permanent free tiers only
- **Compute**: One small always-on Linux host for bot + scheduler (no-card); dashboard on Vercel Hobby; state on Neon free Postgres
- **Hop**: Link-Hopper hard max 2 hops (Feed → Aggregator → Official/ATS)
- **Browser**: 1 shared instance, max 2–3 queued tabs, media loading off
- **Polling**: Events 15–30m, DK/Udupi 2–4h, Jobs 30–60m, X/LI 45–90m jitter
- **Compliance**: Discord Gateway only, burner-cookie X/LI with human pacing
- **Prize**: Online events need verified liquid cash ≥₹1,00,000 (credits/vouchers stripped); swag must ship India/global

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Neon Postgres as the single store | One durable store, serverless HTTP driver, no SQLite volume to back up; matches the zero-cost constraint | Shipped 2026-12-08 (phase-b-c) |
| Vercel Hobby + Next.js dashboard | Free, no card; static pages + short JSON route handlers; dashboard is stateless | Shipped 2026-12-08 |
| Drop SSE for polling | Vercel route handlers cap at 300 s and cannot hold a long-lived stream | Shipped 2026-12-08 |
| PocketBase-compatible client facade over Postgres | Keeps the existing collection-style call surface and all row schemas; one seam to swap drivers | Shipped 2026-12-08 |
| No Cloudflare Tunnel / Access | Requires a card and an external control plane; removed with the Vercel migration | Shipped 2026-12-08 |
| TypeScript monorepo (discord.js + Playwright + Next.js) | Native bot + browser + dashboard, one toolchain | Shipped Phase 1 |
| 2D per-model bucket rotation + scratchpad handoff | Survives 429/413/length mid-STEP_3 without re-scraping | Shipped Phase 3 |
| MVP vertical slices for roadmap | Working alert slice fast, then add pipelines | Shipped Phase 4–6 |
| D-14 one-way schema migration | Nullable/defaulted fields only, no new collection | Shipped Phase 5 (05-08) |
| resolveChannel env-ID-first | Bucket→env channel ID mapping before exact-name fallback | Shipped Phase 5 (05-08) |
| .env.example bijective with EnvSchema | Drift guard in `packages/config/src/env-drift.test.ts` | Shipped Phase 5 (05-06, 05-08) |
| D-02 seed + auto-learn board rotation | extractBoardUrl, idempotent learnBoard capped at 200 | Shipped Phase 5 (05-02) |
| Workday cxs JSON + browser fallback | cxs JSON first, exactly-one browser fallback | Shipped Phase 5 (05-02) |
| DEFAULT_FELLOWSHIP_ALLOWLIST | LFX/GSoC/MLH defaults + `FELLOWSHIP_ALLOWLIST_EXTRA`, fail-closed | Shipped Phase 5 (05-03) |
| D-04 senior screen | Whole-word case-insensitive title regex; Leadership/Managerial don't match | Shipped Phase 5 (05-03) |
| Listing-stage scam/geo flag-only | Flag-only detectors, never auto-reject | Shipped Phase 5 (05-03) |
| drainLootRow named export | Reused verbatim by the events divert path | Shipped Phase 5 (05-04) |
| YC browser-mode + Wellfound fetch-facade | Probe-first mode selection; logged-out only | Shipped Phase 5 (05-07) |
| string-similarity-js@2.1.4 | Audited OK; deprecated string-similarity forbidden | Shipped Phase 5 (05-05) |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---

*Last updated: 2026-12-09 after the doc purge (phantom host + PocketBase/Cloudflare artifacts removed).*
