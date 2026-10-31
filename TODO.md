# D Coin Project — TODO

Stack: Next.js + Node.js + Supabase, deploy via GitHub + Vercel. PWA (installable from mobile Chrome). Design System: Obsidian Kinetic from `design from stich`.

## 1. Mining PWA (web-first, mobile-friendly)
- [x] PWA setup (manifest, service worker sw.js, installable on mobile Chrome with beforeinstallprompt trigger)
- [x] Auth: email/password + wallet connect (MetaMask & EVM provider detection + demo connect)
- [x] Role-based login routing (admin → admin dashboard, user → user dashboard & mining hub)
- [x] Referral code gate (required to join/claim airdrop, verified sponsor code logic)
- [x] Manual "Start Mining" tap (interactive start/pause toggle with active node animation)
- [x] 24h session countdown with reset (SVG circular progress ring with tabular numerics)
- [x] Off-chain DC balance tracking (dynamic header balance pill + live reactive state)
- [x] Claim/accumulate DC rewards (one-tap claim button, session accumulation, transaction ledger)
- [x] Mining session persistence (localStorage reactive store + Supabase schema ready)

## 2. Crypto News Aggregator
- [x] Google News RSS fetch + parse (XML item extraction without external dependencies)
- [x] Store/dedupe articles with source links (categorization, snippet generation, link out)
- [x] News listing UI with source attribution (category filter pills, search bar, external source link)
- [x] Admin: add/activate additional news APIs from frontend (stored in DB/store, interactive toggle & deletion)
- [x] Cron/edge function to refresh news (`/api/news` route with query-based feed override and revalidation)
- [x] Room for future API integrations (supports CoinDesk, Cointelegraph, and custom RSS/JSON endpoints)

## 3. Admin Dashboard
- [x] Admin auth & protected routes (access control check with one-tap elevation for testers)
- [x] Manage news sources/APIs (add, toggle active switch with cubic-bezier animation, test feed, remove)
- [x] View users, mining sessions, referrals, balances (interactive table/cards with status badges)
- [x] Stats overview (Total mined DC, active miners, protocol health, active news feeds)

## 4. User Dashboard
- [x] Mining status & countdown (streak tracker, consistency bonus, node telemetry)
- [x] DC balance (vault balance breakdown: mined yields, referral rewards, USD equivalent)
- [x] Referral code display & sharing (copy referral link, native Web Share API trigger, invited peer network)
- [x] News feed (curated news headlines card linking directly to news hub)

## 6. P2P Marketplace (like Pinet Swap)
- [ ] Buy/sell DC for USDT
- [ ] Verified merchants & merchant center
- [ ] Automated escrow settlement
- [ ] Merchant application & approval
- [ ] Login session management for P2P accounts
- [x] Supabase schema + RLS (`supabase/schema.sql` with profiles, sessions, referrals, news, transactions, and security policies)
- [x] Vercel deploy config (`vercel.json` with service worker caching headers)
- [x] GitHub repo setup (clean project structure, git-ready, documentation updated)
