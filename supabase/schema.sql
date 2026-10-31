-- ==============================================================================
-- D COIN NETWORK — SUPABASE DATABASE SCHEMA
-- Stack: Supabase PostgreSQL + Row Level Security (RLS)
-- Includes: Mining PWA, Crypto News, DEX Swap, P2P Escrow & Multi-Token Balances
-- ==============================================================================

-- 1. Profiles & Users
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text unique not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  referral_code text unique not null,
  referred_by text,
  wallet_address text,
  dc_balance numeric(18, 4) not null default 0.0000,
  base_rate numeric(10, 2) not null default 0.50,
  streak_days integer not null default 1,
  last_mined_at timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Mining Sessions
create table if not exists public.mining_sessions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  start_time timestamp with time zone default timezone('utc'::text, now()) not null,
  end_time timestamp with time zone not null,
  session_yield numeric(18, 4) not null default 0.0000,
  hash_rate numeric(10, 2) not null default 1.25,
  status text not null default 'active' check (status in ('active', 'completed', 'claimed')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Referrals Network
create table if not exists public.referrals (
  id uuid default gen_random_uuid() primary key,
  referrer_id uuid references public.profiles(id) on delete cascade not null,
  referee_id uuid references public.profiles(id) on delete cascade not null,
  code text not null,
  bonus_dc numeric(10, 2) not null default 5.00,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (referrer_id, referee_id)
);

-- 4. News Sources Configuration (Admin Managed)
create table if not exists public.news_sources (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  url text not null,
  type text not null default 'rss' check (type in ('rss', 'json_api')),
  active boolean not null default true,
  refresh_interval_mins integer not null default 30,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 5. News Articles
create table if not exists public.news_articles (
  id uuid default gen_random_uuid() primary key,
  source_id uuid references public.news_sources(id) on delete set null,
  title text not null,
  link text unique not null,
  source_name text not null,
  category text not null default 'Crypto',
  snippet text,
  published_at timestamp with time zone default timezone('utc'::text, now()) not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 6. Transactions & Proofs Ledger
create table if not exists public.transactions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  type text not null check (type in ('mining_reward', 'referral_bonus', 'airdrop', 'claim', 'swap', 'p2p_escrow', 'transfer')),
  amount numeric(18, 4) not null,
  symbol text not null default 'DC',
  hash text unique not null,
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'failed')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 7. DEX Swaps (Pinet Swap Parity)
create table if not exists public.dex_swaps (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  from_token text not null,
  to_token text not null,
  from_amount numeric(18, 6) not null,
  to_amount numeric(18, 6) not null,
  slippage numeric(5, 2) not null default 0.50,
  route text not null default 'D Coin Kinetic Pool',
  tx_hash text unique not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 8. P2P Offers & Escrow Orders (Pinet Swap Parity)
create table if not exists public.p2p_offers (
  id uuid default gen_random_uuid() primary key,
  merchant_id uuid references public.profiles(id) on delete cascade not null,
  merchant_name text not null,
  type text not null check (type in ('buy', 'sell')),
  price_per_dc numeric(10, 4) not null,
  fiat_currency text not null default 'USD',
  min_limit numeric(12, 2) not null,
  max_limit numeric(12, 2) not null,
  payment_methods text[] not null,
  active boolean not null default true,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists public.p2p_orders (
  id uuid default gen_random_uuid() primary key,
  offer_id uuid references public.p2p_offers(id) on delete cascade not null,
  buyer_id uuid references public.profiles(id) on delete cascade not null,
  seller_id uuid references public.profiles(id) on delete cascade not null,
  dc_amount numeric(18, 4) not null,
  fiat_amount numeric(12, 2) not null,
  fiat_currency text not null default 'USD',
  payment_method text not null,
  status text not null default 'escrow_locked' check (status in ('escrow_locked', 'paid', 'completed', 'cancelled')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Indexes for performance
create index if not exists idx_profiles_referral_code on public.profiles(referral_code);
create index if not exists idx_mining_sessions_user_status on public.mining_sessions(user_id, status);
create index if not exists idx_news_articles_published on public.news_articles(published_at desc);
create index if not exists idx_transactions_user on public.transactions(user_id, created_at desc);
create index if not exists idx_p2p_offers_active on public.p2p_offers(type, active);
create index if not exists idx_p2p_orders_status on public.p2p_orders(status);

-- Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.mining_sessions enable row level security;
alter table public.referrals enable row level security;
alter table public.news_sources enable row level security;
alter table public.news_articles enable row level security;
alter table public.transactions enable row level security;
alter table public.dex_swaps enable row level security;
alter table public.p2p_offers enable row level security;
alter table public.p2p_orders enable row level security;

-- RLS Policies
create policy "Allow public read of profiles" on public.profiles for select using (true);
create policy "Allow users to update own profile" on public.profiles for update using (auth.uid() = id);

create policy "Allow users to read own mining sessions" on public.mining_sessions
  for select using (auth.uid() = user_id or (select role from public.profiles where id = auth.uid()) = 'admin');
create policy "Allow users to manage own mining sessions" on public.mining_sessions for all using (auth.uid() = user_id);

create policy "Allow public read news_articles" on public.news_articles for select using (true);
create policy "Allow public read active news_sources" on public.news_sources for select using (true);
create policy "Allow admins to manage news_sources" on public.news_sources
  for all using ((select role from public.profiles where id = auth.uid()) = 'admin');

create policy "Allow public read p2p_offers" on public.p2p_offers for select using (active = true);
create policy "Allow participants to view p2p_orders" on public.p2p_orders
  for select using (auth.uid() = buyer_id or auth.uid() = seller_id);
create policy "Allow participants to update p2p_orders" on public.p2p_orders
  for update using (auth.uid() = buyer_id or auth.uid() = seller_id);
