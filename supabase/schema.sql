-- Dcoine Supabase schema
create extension if not exists "uuid-ossp";

create table if not exists public.users (
  id uuid primary key default uuid_generate_v4(),
  email text unique not null,
  role text not null default 'user' check (role in ('user','admin')),
  referral_code text unique,
  referred_by text,
  balance numeric not null default 0,
  wallet_address text,
  created_at timestamptz not null default now()
);

create table if not exists public.mining_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.users(id) on delete cascade,
  start_time timestamptz not null,
  end_time timestamptz,
  reward numeric not null default 0,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  id uuid primary key default uuid_generate_v4(),
  code text unique not null,
  owner_id uuid references public.users(id) on delete cascade,
  used_count int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.p2p_offers (
  id uuid primary key default uuid_generate_v4(),
  merchant_name text not null,
  type text not null check (type in ('buy','sell')),
  price_per_dc numeric not null,
  fiat_currency text not null,
  min_limit numeric not null,
  max_limit numeric not null,
  payment_methods text[] not null default '{}',
  completion_rate numeric not null default 0,
  total_orders int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.p2p_orders (
  id uuid primary key default uuid_generate_v4(),
  offer_id uuid references public.p2p_offers(id),
  user_id uuid references public.users(id),
  type text not null check (type in ('buy','sell')),
  merchant_name text not null,
  dc_amount numeric not null,
  fiat_amount numeric not null,
  fiat_currency text not null,
  price_per_dc numeric not null,
  payment_method text not null,
  status text not null default 'escrow_locked',
  timestamp timestamptz not null default now()
);

create table if not exists public.news_sources (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  url text not null,
  api_key text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.news_articles (
  id uuid primary key default uuid_generate_v4(),
  source_id uuid references public.news_sources(id),
  title text not null,
  link text not null,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

-- RLS
alter table public.users enable row level security;
alter table public.mining_sessions enable row level security;
alter table public.p2p_orders enable row level security;
alter table public.news_sources enable row level security;
alter table public.news_articles enable row level security;

-- basic policies
create policy "users read own" on public.users for select using (auth.uid() = id);
create policy "users update own" on public.users for update using (auth.uid() = id);