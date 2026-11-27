# Dcoine — Mining, Wallet, P2P, Swap & Admin Platform

React 19 + Vite 8 + TypeScript + Tailwind 4 single-page app, backed by **Supabase** (PostgreSQL) with **CoinGecko** live market pricing.

- **Live app:** deployed on Vercel (production URL in the Vercel dashboard)
- **Database:** Supabase project `qjyueqvvomgyuvxknlaw` (`eu-west-2`)
- **Repo:** https://github.com/zotomic-com/dcoine

## Features

- 24h cloud mining with **Boost Mining** (5 clicks = +1 DC/24h) and referral hashrate
- Fixed **10 DC** signup bonus, mandatory referral-code registration
- Multi-chain wallet view with real CoinGecko spot prices
- DCOIN is **pre-launch**: no USD conversion is displayed until minting/listing
- P2P marketplace, DEX swap guard for unlisted assets, news/explorer
- Admin console with Ads Management (3 mining ad slots rendered in sandboxed iframes)

## Run locally

**Prerequisites:** Node.js 20.19+ (or 22.12+)

```bash
npm install
cp .env.example .env.local   # add Supabase URL + publishable key
npm run dev                  # http://localhost:3000
```

## Environment variables

| Variable | Scope | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | client (build) | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | client (build) | Publishable/anon key (safe to expose, protected by RLS) |

`SUPABASE_SERVICE_ROLE_KEY` must **never** be exposed to the client or committed. Server-only secrets belong in Vercel Environment Variables.

## Database

The full production schema lives in [`supabase/schema.sql`](supabase/schema.sql): 19+ tables, indexes, RLS, triggers, realtime publication, seed data, plus mining views and RPCs.

Apply it with either:

```bash
# Dashboard: SQL Editor -> paste supabase/schema.sql -> Run
# or CLI:
supabase link --project-ref qjyueqvvomgyuvxknlaw
supabase db push
```

The app reads the supported-asset catalog from the `tokens` table (public RLS read policy) and keeps per-user balances in the local ledger; live prices always come from CoinGecko.

## Build & deploy

```bash
npm run build     # outputs dist/
```

Vercel project settings: Framework = Vite, Build = `npm run build`, Output = `dist`. Add the two `VITE_SUPABASE_*` variables for Production, Preview and Development, then deploy.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server on port 3000 |
| `npm run build` | Production build |
| `npm run preview` | Preview the build |
| `npm run lint` | TypeScript check (`tsc --noEmit`) |
