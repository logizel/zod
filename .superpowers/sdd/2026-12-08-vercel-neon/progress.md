# SDD ledger — plan: docs/superpowers/plans/2026-12-08-vercel-neon.md

Ruling: work in the current directory (main) — the Phase A changes are uncommitted here and a worktree would lose the review trail — cost: mixed history if this branch is later merged.
Task 1: complete (scaffold apps/web; build OK, no sse.js in public/assets)
Task 2: complete (8 pages copied to apps/web/public/*.html, clean-route rewrites in next.config.mjs; sse.js/ZodSSE removed from index+glass; all 8 routes return 200)
Task 3: in progress (SQL migration 001_collections.sql written; neon-db client facade + 5 unit tests written and passing)
Task 2: Ruling: preserve the 8 pages as static HTML documents in apps/web/public/*.html with clean-route rewrites in next.config.mjs instead of JSX page ports — the pages contain substantial inline vanilla JS (shell.js, per-page scripts) whose behavior must be preserved verbatim; cost: pages are not React components.
Task 3: Ruling: the neon-db client filter parser supports =, !=, >, <, ~, !~ joined by &&, and sort '-field'; complex PB filter expressions used by some endpoints are not yet supported; cost: route handlers needing those filters must post-process rows in JS.
Task 4-6: not started (route handlers, bot/scheduler rewiring to @zod/neon-db, old artifact removal remain).
Task 5: complete (imports rewritten @zod/db-hot* -> @zod/neon-db*; packages/db-hot deleted; machine-events/scratchpad/tombstone/telemetry modules ported to packages/neon-db with tests; create/update/getOne/delete added to the client facade; createPbClient re-implemented over the Neon client; db-hot test files (schema/machine-events/scratchpad/telemetry) ported; client.test.ts dropped (PocketBase auth no longer exists).
Task 6: complete (apps/dashboard, apps/dashboard-server, pb_data, pb_migrations, scripts/dev-local.mjs, scripts/dev-dashboard-proxy.mjs, scripts/verify-local.mjs removed; README.md, docs/local-dev.md, AGENTS.md, .env.example updated; env schema gains DATABASE_URL/NEON_DATABASE_URL; full suite green).
Final verification: full suite 85 files / 877 tests green; tsc -b clean; apps/web next build succeeds (8 API routes + static pages via rewrites).
Follow-up: stripped PB_URL/PB_SERVICE_EMAIL/PB_SERVICE_PASSWORD from EnvSchema, .env.example, logger REDACT_PATHS, all vitest env stubs, and test env literals (env.test.ts rewritten for the new required keys: JINA_API_KEY, GROQ_API_KEY, DISCORD_TOKEN).
