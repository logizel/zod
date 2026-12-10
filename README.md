# Zod — Autonomous Opportunity-Intelligence Swarm

Zod is a self-hosted, 24/7 autonomous system that discovers, audits, deduplicates, and routes high-signal technical opportunities across three parallel pipelines: tech events/hackathons, fresher/intern jobs, and zero-cost developer perks. It exposes a split-channel interface: a Discord bot for routed alerts across 10 channels plus a read-only web telemetry dashboard.

**Core value:** Only verified, deduplicated, high-signal opportunities reach Discord — every online event has audited cash ≥₹1,00,000 or a real perk with India shipping, every job is true 0–1yr/intern, every alert links the official source.

## The problem

Worthwhile hackathons, fresher roles, fellowships, and free perks are scattered across dozens of portals, job boards, feeds, and chats. Watching all of them by hand doesn't scale — and most of what surfaces is expired, duplicated, low-prize, a scam, or simply not meant for freshers. Zod watches everything — so you only see what passed.

## What Zod does

Zod runs the same loop on every candidate it finds, around the clock:

1. **Discovers opportunities.** It continuously polls hackathon/CTF/listing portals (CTFtime, CLIST, Unstop, Devfolio, Devpost, Luma, Meetup), fresher job boards and aggregators, local DK/Udupi sources, and early signals on X/LinkedIn. It also watches external Discord `#announcements` channels and reposts the on-topic ones.
2. **Throws away noise early.** Expired listings and spam are dropped before any page is fetched.
3. **Goes to the official source.** Each candidate is followed at most two hops — feed → aggregator → official event page or application portal — and read as cleaned text, not raw HTML.
4. **Merges duplicates.** The same opportunity arriving from several sources becomes one alert, matched by URL and by fuzzy title/date/organizer evidence.
5. **Audits before alerting.** Rule gates plus an LLM audit enforce the bar: online events need verified liquid cash ≥₹1,00,000 (credits and vouchers don't count) or a real perk that actually ships to India; jobs must be true 0–1 year/intern roles in India or India-eligible remote; perk items are verified for real value and India shipping. Rejected candidates are tombstoned permanently, so they never resurface as alerts.
6. **Routes only the survivors.** Passing opportunities are posted to the right Discord channel as an audit card with the official source link, deadline reminders, and bookmark reactions.

## The three pipelines

| Pipeline | What it hunts | Where it lands in Discord |
|----------|---------------|---------------------------|
| **Events** | Hackathons, CTFs, and technical events from CTFtime, CLIST, Unstop, Devfolio, Devpost, Luma, and Meetup | `#🔥-priority-sys-cp-sec`, `#-online-1lakh-plus` |
| **Jobs** | Fresher/intern roles from Greenhouse, Lever, Ashby, Workday, YC, Wellfound, HN Who-is-hiring, and aggregators — split by sys/cloud/devops vs general software roles | `#⚙️-jobs-sys-cloud-devops`, `#💼-jobs-general-swe` |
| **Local** | DK/Udupi local tech events and opportunities | `#📍-local-dk-udupi` |
| **Social** | Early-bird and TBA signals from X and LinkedIn | `#⏳-early-tba-radar`, `#-online-1lakh-plus` |
| **Loot** | Free perks — perk-carrying events diverted from the events pipeline, plus a vendor watchlist for swag and credits | `#🎁-free-swag-and-credits` |

## Watching it work

Behind the Discord alerts is a read-only dashboard that shows the machine's insides: stage stats and live agent activity (Overview), candidates moving through the pipeline (Flow), every tool and LLM call with a per-candidate trace (Machine Glass), admitted opportunities across all pipelines (Boards), audit verdicts and rejections (Audit), per-source health (Sources), LLM provider pool health (Pools), and overall runtime state (System). The dashboard never writes anything — the pipeline is the only writer, so what you see is exactly what Zod did.

## Built with

TypeScript · discord.js · Playwright · Postgres · Next.js · free-tier LLMs with overflow

## Run your own

Zod is self-hosted by design. See [docs/local-dev.md](docs/local-dev.md) to run your own instance.

## License

MIT
