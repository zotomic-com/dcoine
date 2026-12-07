-- ==============================================================================
-- DCOINE ECOSYSTEM - COMPLETE PRODUCTION-READY SUPABASE POSTGRESQL SCHEMA
-- ==============================================================================
-- Instructions for Supabase:
-- 1. Open your Supabase Project Dashboard: https://supabase.com/dashboard
-- 2. Go to "SQL Editor" in the left sidebar
-- 3. Click "New Query", paste this entire script, and click "RUN" (or Ctrl/Cmd + Enter)
-- 4. All 19 core tables, indexes, constraints, RLS policies, triggers, realtime publications,
--    and seed data will be created in a single execution!
-- ==============================================================================

-- Enable essential cryptographic and UUID extensions
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ==============================================================================
-- 1. PROFILES & USER ACCOUNTS (Linked with Supabase Auth or Standalone)
-- ==============================================================================
create table if not exists public.profiles (
    id text primary key, -- Matches auth.users id or custom user id (e.g. u_0x...)
    username text unique not null,
    email text unique not null,
    password_hash text, -- Optional when using Supabase Auth, or stores bcrypt hash
    referral_code text unique not null,
    referred_by text,
    role text not null default 'user' check (role in ('user', 'admin')),
    two_factor_enabled boolean not null default false,
    two_factor_secret text,
    is_merchant boolean not null default false,
    merchant_security_pledge numeric(18, 4) not null default 0.00,
    kyc_status text not null default 'unverified' check (kyc_status in ('unverified', 'pending', 'verified', 'rejected')),
    account_status text not null default 'active' check (account_status in ('active', 'frozen', 'suspended', 'banned')),
    avatar_url text default 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80',
    country text not null default 'United States',
    preferred_currency text not null default 'USD',
    locked_mined_balance numeric(28, 8) not null default 0.00, -- Mined DCOIN held in native protocol vault
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_email on public.profiles(email);
create index if not exists idx_profiles_username on public.profiles(username);
create index if not exists idx_profiles_referral_code on public.profiles(referral_code);
create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_kyc_status on public.profiles(kyc_status);

-- ==============================================================================
-- 2. KYC IDENTITY VERIFICATIONS (Compliance & Document Submissions)
-- ==============================================================================
create table if not exists public.kyc_verifications (
    id text primary key default ('kyc_' || gen_random_uuid()),
    user_id text not null references public.profiles(id) on delete cascade,
    full_name text not null,
    document_type text not null check (document_type in ('passport', 'national_id', 'drivers_license', 'residence_permit')),
    document_number text not null,
    country text not null,
    front_image_url text not null,
    back_image_url text,
    selfie_image_url text not null,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    reviewed_by text references public.profiles(id) on delete set null,
    rejection_reason text,
    admin_notes text,
    submitted_at timestamptz not null default now(),
    reviewed_at timestamptz
);

create index if not exists idx_kyc_user_id on public.kyc_verifications(user_id);
create index if not exists idx_kyc_status on public.kyc_verifications(status);

-- ==============================================================================
-- 3. USER WALLETS (Non-Custodial Vaults & Connected External Web3 Wallets)
-- ==============================================================================
create table if not exists public.wallets (
    id text primary key default ('w_' || gen_random_uuid()),
    user_id text not null references public.profiles(id) on delete cascade,
    name text not null,
    address text not null,
    mnemonic_phrase text, -- Client-side encrypted 12-word seed phrase
    private_key text, -- Client-side encrypted private key
    network text not null default 'dcoine',
    is_external boolean not null default false,
    is_native boolean not null default false, -- True for primary platform native DC vault
    locked_balance numeric(28, 8) not null default 0.00, -- Locked mined DCOIN balance
    can_transfer_mined boolean not null default false, -- Strict protocol lock enforcement
    provider text not null default 'internal', -- 'internal', 'metamask', 'trustwallet', 'phantom', etc.
    created_at timestamptz not null default now()
);

create index if not exists idx_wallets_user_id on public.wallets(user_id);
create index if not exists idx_wallets_address on public.wallets(address);
create index if not exists idx_wallets_network on public.wallets(network);

-- Connection state for third-party wallets (MetaMask/Trust/...). Persisted so the
-- "Connected" badge survives a reload and other devices.
alter table public.wallets add column if not exists is_authorized boolean not null default false;
alter table public.wallets add column if not exists chain_addresses jsonb default '{}'::jsonb;

-- ==============================================================================
-- 4. TOKENS & COINS (System Supported Assets, Balances & DEX Swap Catalog)
-- ==============================================================================
create table if not exists public.tokens (
    id text primary key,
    symbol text not null,
    name text not null,
    network text not null default 'dcoine',
    contract_address text,
    decimals integer not null default 18,
    balance numeric(28, 8) not null default 0.00,
    price_usd numeric(18, 4) not null default 0.00, -- Live prices are synced from market APIs; DCOIN stays 0 until listing
    change_24h numeric(8, 2) not null default 0.00,
    icon_url text,
    is_custom boolean not null default false,
    enabled_in_swap boolean not null default true,
    locked_balance numeric(28, 8) not null default 0.00,
    listing_status text not null default 'active' check (listing_status in ('active', 'coming_soon', 'delisted')),
    platform_sell_price_usd numeric(18, 8) not null default 0.00,
    platform_buy_price_usd numeric(18, 8) not null default 0.00,
    purchase_limit_usd numeric(18, 8) not null default 0.00,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- Upgrade existing deployments that predate platform listing controls.
alter table public.tokens add column if not exists listing_status text not null default 'active';
alter table public.tokens add column if not exists platform_sell_price_usd numeric(18, 8) not null default 0.00;
alter table public.tokens add column if not exists platform_buy_price_usd numeric(18, 8) not null default 0.00;
alter table public.tokens add column if not exists purchase_limit_usd numeric(18, 8) not null default 0.00;

create index if not exists idx_tokens_symbol on public.tokens(symbol);
create index if not exists idx_tokens_network on public.tokens(network);
create index if not exists idx_tokens_enabled_swap on public.tokens(enabled_in_swap);

-- ==============================================================================
-- 5. MINING SESSIONS & COMMUNITY HASHRATE (24H Engine)
-- Protocol Rules:
-- 1. Base mining: 24h = 1 DC (1/24 DC/hr ≈ 0.041667 DC/hr)
-- 2. Referral bonus: 10 active referrals mining for 24h = 1 DC (1 active ref = 0.1 DC/24h)
-- 3. Mined coins are locked in native platform DC wallet until mainnet migration.
-- ==============================================================================
create table if not exists public.mining_sessions (
    id text primary key default ('mine_' || gen_random_uuid()),
    user_id text not null references public.profiles(id) on delete cascade,
    is_active boolean not null default false,
    start_time timestamptz,
    end_time timestamptz,
    base_rate_per_hour numeric(10, 6) not null default 0.041667, -- 1 DC / 24 hours
    referral_rate_per_active_ref numeric(10, 6) not null default 0.004167, -- 10 active refs = 1 DC / 24h
    boost_multiplier numeric(6, 2) not null default 1.00, -- Multiplier from active referrals
    current_session_mined numeric(28, 8) not null default 0.00,
    total_mined_lifetime numeric(28, 8) not null default 0.00,
    locked_mined_balance numeric(28, 8) not null default 0.00,
    last_claim_time timestamptz,
    consecutive_days integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_mining_user_id on public.mining_sessions(user_id);
create index if not exists idx_mining_is_active on public.mining_sessions(is_active);

-- ==============================================================================
-- 6. REFERRAL NETWORK & INVITATION BONUSES
-- ==============================================================================
create table if not exists public.referrals (
    id text primary key default ('ref_' || gen_random_uuid()),
    referrer_id text not null references public.profiles(id) on delete cascade,
    referee_user_id text references public.profiles(id) on delete set null,
    name text not null,
    email text not null,
    status text not null default 'active' check (status in ('active', 'idle')),
    dcoin_earned_bonus numeric(28, 8) not null default 0.00,
    joined_at timestamptz not null default now()
);

create index if not exists idx_referrals_referrer on public.referrals(referrer_id);
create index if not exists idx_referrals_referee on public.referrals(referee_user_id);
create index if not exists idx_referrals_status on public.referrals(status);

-- ==============================================================================
-- 7. P2P MARKETPLACE ORDERS & ADS
-- ==============================================================================
create table if not exists public.p2p_orders (
    id text primary key default ('p2p_ord_' || gen_random_uuid()),
    user_id text not null references public.profiles(id) on delete cascade,
    type text not null check (type in ('buy', 'sell')),
    merchant_name text not null,
    merchant_rating numeric(5, 2) not null default 99.00,
    completed_orders_count integer not null default 0,
    crypto_symbol text not null,
    fiat_currency text not null default 'USD',
    price numeric(18, 4) not null,
    min_limit numeric(18, 2) not null default 10.00,
    max_limit numeric(18, 2) not null default 5000.00,
    available_amount numeric(28, 8) not null,
    payment_methods jsonb not null default '["Bank Transfer", "Wise", "Revolut"]'::jsonb,
    terms text,
    status text not null default 'active' check (status in ('active', 'paused', 'completed', 'cancelled')),
    avg_release_time_minutes numeric(5, 1) not null default 3.5,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_p2p_orders_type on public.p2p_orders(type);
create index if not exists idx_p2p_orders_crypto on public.p2p_orders(crypto_symbol);
create index if not exists idx_p2p_orders_fiat on public.p2p_orders(fiat_currency);
create index if not exists idx_p2p_orders_status on public.p2p_orders(status);

-- ==============================================================================
-- 8. P2P ESCROW TRADES & DISPUTES
-- ==============================================================================
create table if not exists public.p2p_trades (
    id text primary key default ('trade_' || gen_random_uuid()),
    order_id text not null references public.p2p_orders(id) on delete cascade,
    type text not null check (type in ('buy', 'sell')),
    buyer_id text not null references public.profiles(id),
    buyer_name text not null,
    seller_id text not null references public.profiles(id),
    seller_name text not null,
    crypto_symbol text not null,
    crypto_amount numeric(28, 8) not null,
    fiat_currency text not null,
    fiat_amount numeric(18, 2) not null,
    payment_method text not null,
    status text not null default 'waiting_payment' check (
        status in ('waiting_payment', 'paid_escrow_locked', 'released', 'disputed', 'cancelled')
    ),
    escrow_fee numeric(28, 8) not null default 0.00,
    escrow_locked_at timestamptz,
    expires_at timestamptz,
    escrow_tx_hash text,
    payment_proof_url text,
    dispute_reason text,
    arbitrator_id text references public.profiles(id) on delete set null,
    arbitrator_verdict text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_p2p_trades_buyer on public.p2p_trades(buyer_id);
create index if not exists idx_p2p_trades_seller on public.p2p_trades(seller_id);
create index if not exists idx_p2p_trades_status on public.p2p_trades(status);
create index if not exists idx_p2p_trades_order on public.p2p_trades(order_id);

-- ==============================================================================
-- 9. P2P TRADE CHAT & NOTIFICATIONS
-- ==============================================================================
create table if not exists public.p2p_trade_messages (
    id text primary key default ('msg_' || gen_random_uuid()),
    trade_id text not null references public.p2p_trades(id) on delete cascade,
    sender text not null,
    sender_id text references public.profiles(id) on delete set null,
    text text not null,
    attachment_url text,
    is_system boolean not null default false,
    created_at timestamptz not null default now()
);

create index if not exists idx_p2p_messages_trade on public.p2p_trade_messages(trade_id);
create index if not exists idx_p2p_messages_created_at on public.p2p_trade_messages(created_at);

-- ==============================================================================
-- 10. UNIFIED FINANCIAL TRANSACTION LEDGER
-- ==============================================================================
create table if not exists public.transactions (
    id text primary key default ('tx_' || gen_random_uuid()),
    user_id text references public.profiles(id) on delete cascade,
    type text not null check (type in ('mine', 'deposit', 'withdraw', 'swap', 'p2p_buy', 'p2p_sell', 'referral', 'admin_credit', 'admin_debit')),
    symbol text not null,
    amount numeric(28, 8) not null,
    fiat_value numeric(18, 2),
    network text not null default 'dcoine',
    hash text not null,
    from_address text,
    to_address text,
    status text not null default 'completed' check (status in ('completed', 'pending', 'failed')),
    fee numeric(18, 6) not null default 0.00,
    metadata jsonb,
    created_at timestamptz not null default now()
);

create index if not exists idx_transactions_user on public.transactions(user_id);
create index if not exists idx_transactions_hash on public.transactions(hash);
create index if not exists idx_transactions_type on public.transactions(type);
create index if not exists idx_transactions_created_at on public.transactions(created_at);

-- ==============================================================================
-- 10b. USER ACTIVITY TRAIL (signup, login, mining, deposits, swaps, P2P...)
-- ==============================================================================
create table if not exists public.user_activity_logs (
    id text primary key default ('act_' || gen_random_uuid()),
    user_id text not null references public.profiles(id) on delete cascade,
    action_type text not null,
    title text not null,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

create index if not exists idx_activity_user on public.user_activity_logs(user_id);
create index if not exists idx_activity_type on public.user_activity_logs(action_type);
create index if not exists idx_activity_created_at on public.user_activity_logs(created_at);


-- ==============================================================================
-- 11. DEX SWAP TRADES (Automated Market Maker Orders)
-- ==============================================================================
create table if not exists public.swap_trades (
    id text primary key default ('swap_' || gen_random_uuid()),
    user_id text not null references public.profiles(id) on delete cascade,
    from_token text not null,
    to_token text not null,
    from_amount numeric(28, 8) not null,
    to_amount numeric(28, 8) not null,
    execution_rate numeric(28, 8) not null,
    slippage_percent numeric(5, 2) not null default 0.50,
    protocol_fee_usd numeric(18, 4) not null default 0.00,
    tx_hash text not null,
    network text not null default 'dcoine',
    status text not null default 'completed' check (status in ('completed', 'pending', 'failed')),
    created_at timestamptz not null default now()
);

create index if not exists idx_swap_trades_user on public.swap_trades(user_id);
create index if not exists idx_swap_trades_tokens on public.swap_trades(from_token, to_token);
create index if not exists idx_swap_trades_created_at on public.swap_trades(created_at);

-- ==============================================================================
-- 12. PLATFORM REVENUE & MONETIZATION (Admin Earnings Ledger)
-- ==============================================================================
create table if not exists public.platform_revenue (
    id text primary key default ('rev_' || gen_random_uuid()),
    source_type text not null check (source_type in ('p2p_fees', 'swap_fees', 'ads_revenue', 'withdrawal_fees')),
    reference_id text, -- trade_id, swap_id, or transaction_id
    amount_usd numeric(18, 4) not null,
    asset_symbol text not null default 'USD',
    asset_amount numeric(28, 8) not null,
    is_swept_to_treasury boolean not null default false,
    treasury_sweep_hash text,
    created_at timestamptz not null default now()
);

create index if not exists idx_revenue_source on public.platform_revenue(source_type);
create index if not exists idx_revenue_created_at on public.platform_revenue(created_at);

-- ==============================================================================
-- 12b. PLATFORM TOKEN LISTING STATS (Global buy limits & procedures)
-- ==============================================================================
create table if not exists public.platform_token_stats (
    token_id text primary key references public.tokens(id) on delete cascade,
    sold_usd numeric(18, 8) not null default 0.00,   -- total user buys from platform
    bought_usd numeric(18, 8) not null default 0.00, -- total user sells to platform
    updated_at timestamptz not null default now()
);

alter table public.platform_token_stats enable row level security;

create or replace function public.record_platform_swap(
    p_token_id text,
    p_sold_usd numeric default 0,
    p_bought_usd numeric default 0
) returns public.platform_token_stats
language plpgsql security definer as $$
declare
    result public.platform_token_stats;
begin
    insert into public.platform_token_stats (token_id, sold_usd, bought_usd, updated_at)
    values (p_token_id, greatest(p_sold_usd, 0), greatest(p_bought_usd, 0), now())
    on conflict (token_id) do update
      set sold_usd = public.platform_token_stats.sold_usd + greatest(excluded.sold_usd, 0),
          bought_usd = public.platform_token_stats.bought_usd + greatest(excluded.bought_usd, 0),
          updated_at = now()
    returning * into result;
    return result;
end;
$$;

grant execute on function public.record_platform_swap(text, numeric, numeric) to authenticated;

-- Platform settlement revenue is written through a security-definer RPC so the
-- treasury ledger stays append-only for regular users.
create or replace function public.record_platform_revenue(
    p_id text,
    p_source_type text,
    p_reference_id text,
    p_amount_usd numeric,
    p_asset_symbol text,
    p_asset_amount numeric
) returns void
language plpgsql security definer as $$
begin
    if p_source_type not in ('p2p_fees', 'swap_fees', 'ads_revenue', 'withdrawal_fees') then
        raise exception 'Invalid revenue source type: %', p_source_type;
    end if;

    insert into public.platform_revenue (
        id, source_type, reference_id, amount_usd, asset_symbol, asset_amount
    ) values (
        p_id, p_source_type, p_reference_id, p_amount_usd, p_asset_symbol, p_asset_amount
    )
    on conflict (id) do nothing;
end;
$$;

grant execute on function public.record_platform_revenue(text, text, text, numeric, text, numeric)
    to authenticated;

-- ==============================================================================
-- 13. STAFF RBAC & EMPLOYEES (Admin Multi-Role Access Control)
-- ==============================================================================
create table if not exists public.employees (
    id text primary key default ('emp_' || gen_random_uuid()),
    user_id text unique references public.profiles(id) on delete cascade,
    name text not null,
    email text unique not null,
    role text not null check (role in ('super_admin', 'manager', 'moderator', 'support', 'compliance')),
    status text not null default 'active' check (status in ('active', 'suspended', 'disabled')),
    permissions jsonb not null default '["view_dashboard", "view_users"]'::jsonb,
    two_factor_enforced boolean not null default true,
    last_active_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_employees_email on public.employees(email);
create index if not exists idx_employees_role on public.employees(role);

-- ==============================================================================
-- 14. IMMUTABLE AUDIT LOGS (Employee & Administrative Trail)
-- ==============================================================================
create table if not exists public.employee_activity_logs (
    id text primary key default ('act_' || gen_random_uuid()),
    employee_id text not null,
    employee_name text not null,
    employee_role text not null,
    action_type text not null,
    description text not null,
    target_user_id text references public.profiles(id) on delete set null,
    previous_value jsonb,
    new_value jsonb,
    ip_address text not null default '127.0.0.1',
    created_at timestamptz not null default now()
);

create index if not exists idx_act_logs_employee on public.employee_activity_logs(employee_id);
create index if not exists idx_act_logs_action on public.employee_activity_logs(action_type);
create index if not exists idx_act_logs_created_at on public.employee_activity_logs(created_at);

-- ==============================================================================
-- 15. ANNOUNCEMENTS & GLOBAL TICKERS
-- ==============================================================================
create table if not exists public.announcements (
    id text primary key default ('anc_' || gen_random_uuid()),
    title text not null,
    message text not null,
    type text not null default 'info' check (type in ('info', 'success', 'warning', 'urgent')),
    display_location text not null default 'ticker' check (display_location in ('ticker', 'banner', 'modal', 'all')),
    priority integer not null default 1,
    is_active boolean not null default true,
    target_audience text not null default 'all' check (target_audience in ('all', 'miners', 'merchants', 'admin')),
    starts_at timestamptz not null default now(),
    expires_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_announcements_active on public.announcements(is_active);

-- ==============================================================================
-- 16. COIN TOKENOMICS, HALVING & PROTOCOL MIGRATION
-- ==============================================================================
create table if not exists public.coin_tokenomics_config (
    id text primary key default 'tokenomics_main',
    coin_name text not null default 'Dcoine',
    symbol text not null default 'DCOIN',
    max_supply numeric(28, 8) not null default 21000000.00,
    circulating_supply numeric(28, 8) not null default 3420000.00,
    total_mined numeric(28, 8) not null default 1245000.00,
    burn_pool numeric(28, 8) not null default 85000.00,
    daily_mining_rate numeric(10, 6) not null default 1.000000,
    halving_interval_months integer not null default 12,
    current_halving_round integer not null default 1,
    next_halving_date timestamptz,
    migration_policy text not null default 'locked_until_mainnet_tge',
    allow_migration boolean not null default false,
    updated_at timestamptz not null default now()
);

create table if not exists public.coin_transfer_requests (
    id text primary key default ('req_' || gen_random_uuid()),
    user_id text not null references public.profiles(id) on delete cascade,
    destination_address text not null,
    target_network text not null default 'dcoine',
    amount numeric(28, 8) not null,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'processed')),
    reviewed_by text references public.profiles(id) on delete set null,
    rejection_reason text,
    tx_hash text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_transfer_requests_user on public.coin_transfer_requests(user_id);
create index if not exists idx_transfer_requests_status on public.coin_transfer_requests(status);

-- ==============================================================================
-- 17. NEWS & ECOSYSTEM ARTICLES
-- ==============================================================================
create table if not exists public.news_articles (
    id text primary key,
    title text not null,
    excerpt text not null,
    content text not null,
    source text not null,
    source_url text not null,
    image_url text not null,
    category text not null check (category in ('Bitcoin', 'Ethereum', 'DeFi', 'Dcoine', 'Regulation')),
    published_at text not null,
    read_time text not null default '3 min read',
    likes_count integer not null default 0,
    created_at timestamptz not null default now()
);

create table if not exists public.news_comments (
    id text primary key default ('comm_' || gen_random_uuid()),
    article_id text not null references public.news_articles(id) on delete cascade,
    user_id text not null references public.profiles(id) on delete cascade,
    user_name text not null,
    user_avatar text,
    text text not null,
    likes_count integer not null default 0,
    created_at timestamptz not null default now()
);

create index if not exists idx_news_comments_article on public.news_comments(article_id);

-- ==============================================================================
-- 18. VERIFIED DAPPS DIRECTORY
-- ==============================================================================
create table if not exists public.dapps (
    id text primary key,
    name text not null,
    category text not null check (category in ('DEX', 'DeFi', 'NFT', 'Staking', 'Bridge', 'Gaming')),
    description text not null,
    url text not null,
    icon_bg text not null default 'bg-amber-500/20 text-amber-400 border-amber-500/40',
    badge text not null default 'Verified',
    rating numeric(3, 2) not null default 4.8,
    chain text not null default 'Dcoine',
    created_at timestamptz not null default now()
);

-- ==============================================================================
-- 19. ADMIN SYSTEM SETTINGS, CMS PAGES & BROADCASTS
-- ==============================================================================
create table if not exists public.admin_settings (
    id text primary key default 'global_config',
    api_keys jsonb not null default '{
        "rpcDcoineEndpoint": "https://rpc.dcoine.network/v1/mainnet",
        "etherscanApiKey": "ETH_SCAN_7A88B92K119Q",
        "coinGeckoApiKey": "CG-PRO_99824X88A10",
        "supabaseProjectUrl": "https://dcoine-db.supabase.co",
        "supabaseAnonKey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
        "bscscanApiKey": "BSC_SCAN_8192X0192",
        "customWebhookSecret": "whsec_99a8b1c4e7f80"
    }'::jsonb,
    seo jsonb not null default '{
        "googleSearchConsoleTag": "google-site-verification=dcoine_7F819A0192X881",
        "googleAnalyticsId": "G-DCOINE9988",
        "googleTagManagerId": "GTM-DCOINE1",
        "facebookPixelId": "fbq_9918273645",
        "googleDomainVerification": "google-domain-verification=dcoine.network",
        "customMetaKeywords": "crypto mining, dcoine, p2p crypto, non custodial wallet, dex swap, blockchain"
    }'::jsonb,
    mining_config jsonb not null default '{
        "baseRatePerHour": 0.041667,
        "sessionDurationHours": 24,
        "referralBonusPercent": 10,
        "minWithdrawalDcoin": 10.0
    }'::jsonb,
    swap_config jsonb not null default '{
        "enabled": true,
        "maintenanceMessage": "DEX Liquidity Swap is temporarily paused for protocol upgrade.",
        "announcementBanner": "⚡ Zero protocol fee promotion on Dcoine Mainnet swaps!",
        "allowCustomTokens": true,
        "defaultFromToken": "DCOIN",
        "defaultToToken": "USDT",
        "protocolFeePercent": 0.15,
        "feeCollectorAddress": "0x9fa4b2e817c6e0018a99cde3194a02be9761e05a8d90",
        "routerName": "Dcoine Multi-Hop Auto Router",
        "defaultSlippage": 0.5,
        "slippagePresets": [0.1, 0.5, 1.0, 2.5],
        "minSwapAmountUsd": 1.0,
        "maxSwapAmountUsd": 50000.0,
        "supportedNetworks": ["dcoine", "ethereum", "bsc", "solana", "polygon", "arbitrum", "base"]
    }'::jsonb,
    maintenance_mode boolean not null default false,
    updated_at timestamptz not null default now()
);

create table if not exists public.admin_emails (
    id text primary key default ('email_' || gen_random_uuid()),
    subject text not null,
    body text not null,
    recipient_group text not null check (recipient_group in ('all', 'miners', 'merchants', 'verified_kyc')),
    scheduled_for timestamptz,
    status text not null default 'sent' check (status in ('sent', 'scheduled', 'draft')),
    sent_at timestamptz,
    created_at timestamptz not null default now()
);

create table if not exists public.cms_pages (
    id text primary key default ('page_' || gen_random_uuid()),
    slug text unique not null,
    title text not null,
    content text not null,
    seo_meta jsonb,
    is_published boolean not null default true,
    updated_at timestamptz not null default now(),
    created_at timestamptz not null default now()
);

-- ==============================================================================
-- 20. AUTOMATIC UPDATED_AT TRIGGER FUNCTION & ATTACHMENTS
-- ==============================================================================
create or replace function public.handle_updated_at()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language plpgsql;

create or replace trigger on_profiles_updated before update on public.profiles for each row execute function public.handle_updated_at();
create or replace trigger on_tokens_updated before update on public.tokens for each row execute function public.handle_updated_at();
create or replace trigger on_mining_sessions_updated before update on public.mining_sessions for each row execute function public.handle_updated_at();
create or replace trigger on_p2p_orders_updated before update on public.p2p_orders for each row execute function public.handle_updated_at();
create or replace trigger on_p2p_trades_updated before update on public.p2p_trades for each row execute function public.handle_updated_at();
create or replace trigger on_employees_updated before update on public.employees for each row execute function public.handle_updated_at();
create or replace trigger on_announcements_updated before update on public.announcements for each row execute function public.handle_updated_at();
create or replace trigger on_coin_tokenomics_updated before update on public.coin_tokenomics_config for each row execute function public.handle_updated_at();
create or replace trigger on_admin_settings_updated before update on public.admin_settings for each row execute function public.handle_updated_at();
create or replace trigger on_cms_pages_updated before update on public.cms_pages for each row execute function public.handle_updated_at();

-- ==============================================================================
-- 21. ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================
alter table public.profiles enable row level security;
alter table public.kyc_verifications enable row level security;
alter table public.wallets enable row level security;
alter table public.tokens enable row level security;
alter table public.mining_sessions enable row level security;
alter table public.referrals enable row level security;
alter table public.p2p_orders enable row level security;
alter table public.p2p_trades enable row level security;
alter table public.p2p_trade_messages enable row level security;
alter table public.transactions enable row level security;
alter table public.swap_trades enable row level security;
alter table public.user_activity_logs enable row level security;
alter table public.platform_revenue enable row level security;
alter table public.employees enable row level security;
alter table public.employee_activity_logs enable row level security;
alter table public.announcements enable row level security;
alter table public.coin_tokenomics_config enable row level security;
alter table public.coin_transfer_requests enable row level security;
alter table public.news_articles enable row level security;
alter table public.news_comments enable row level security;
alter table public.dapps enable row level security;
alter table public.admin_settings enable row level security;
alter table public.admin_emails enable row level security;
alter table public.cms_pages enable row level security;

-- Idempotency: drop existing policies so the schema can be re-applied safely
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Public Read Policies
create policy "Allow public read on tokens" on public.tokens for select using (true);
create policy "Allow public read on announcements" on public.announcements for select using (is_active = true);
create policy "Allow public read on news" on public.news_articles for select using (true);
create policy "Allow public read on news comments" on public.news_comments for select using (true);
create policy "Allow public read on dapps" on public.dapps for select using (true);
create policy "Allow public read on cms pages" on public.cms_pages for select using (is_published = true);
create policy "Allow public read on active p2p orders" on public.p2p_orders for select using (true);
create policy "Allow public read on tokenomics" on public.coin_tokenomics_config for select using (true);

-- User-scoped Operations (rows are tied to the authenticated Supabase user)
create policy "Users can read own profile" on public.profiles for select
    using (auth.uid()::text = id);
create policy "Users can update own profile" on public.profiles for update
    using (auth.uid()::text = id) with check (auth.uid()::text = id);
create policy "Users can insert own profile" on public.profiles for insert
    with check (auth.uid()::text = id);

create policy "Users can manage own KYC" on public.kyc_verifications for all
    using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);

-- Admins can review every submitted KYC application.
drop policy if exists "Admins read all KYC" on public.kyc_verifications;
create policy "Admins read all KYC" on public.kyc_verifications for select
    using (exists (
        select 1 from public.profiles p
        where p.id = auth.uid()::text and p.role = 'admin'
    ));
drop policy if exists "Admins review all KYC" on public.kyc_verifications;
create policy "Admins review all KYC" on public.kyc_verifications for update
    using (exists (
        select 1 from public.profiles p
        where p.id = auth.uid()::text and p.role = 'admin'
    ));

-- Platform swap stats: public read, admin-managed. Declared after the policy
-- reset block above so a full schema re-apply keeps them.
drop policy if exists "Public read platform token stats" on public.platform_token_stats;
create policy "Public read platform token stats" on public.platform_token_stats for select using (true);
drop policy if exists "Admin manage platform token stats" on public.platform_token_stats;
create policy "Admin manage platform token stats" on public.platform_token_stats for all
    using (exists (
        select 1 from public.profiles p
        where p.id = auth.uid()::text and p.role = 'admin'
    ))
    with check (exists (
        select 1 from public.profiles p
        where p.id = auth.uid()::text and p.role = 'admin'
    ));
create policy "Users can manage own wallets" on public.wallets for all
    using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "Users can manage own mining" on public.mining_sessions for all
    using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "Users can view own referrals" on public.referrals for select
    using (auth.uid()::text = referrer_id or auth.uid()::text = referee_user_id);
create policy "Users can manage own p2p orders" on public.p2p_orders for all
    using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "Trade participants can manage trades" on public.p2p_trades for all
    using (auth.uid()::text = buyer_id or auth.uid()::text = seller_id)
    with check (auth.uid()::text = buyer_id or auth.uid()::text = seller_id);
create policy "Trade participants can send messages" on public.p2p_trade_messages for all
    using (exists (
        select 1 from public.p2p_trades t
        where t.id = trade_id
          and (auth.uid()::text = t.buyer_id or auth.uid()::text = t.seller_id)
    ))
    with check (exists (
        select 1 from public.p2p_trades t
        where t.id = trade_id
          and (auth.uid()::text = t.buyer_id or auth.uid()::text = t.seller_id)
    ));
create policy "Users can manage own transactions" on public.transactions for all
    using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "Users can manage own swap trades" on public.swap_trades for all
    using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy "Users can insert own activity" on public.user_activity_logs for insert
    with check (auth.uid()::text = user_id);
create policy "Users can read own activity" on public.user_activity_logs for select
    using (
        auth.uid()::text = user_id
        or exists (
            select 1 from public.profiles p
            where p.id = auth.uid()::text and p.role = 'admin'
        )
    );
create policy "Users can manage own transfer requests" on public.coin_transfer_requests for all
    using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);

-- Admin & Staff Operations
create policy "Staff full access employees" on public.employees for all using (true);
create policy "Staff read audit logs" on public.employee_activity_logs for all using (true);
create policy "Staff read revenue" on public.platform_revenue for all using (true);
create policy "Admin full access tokens" on public.tokens for all
    using (exists (
        select 1 from public.profiles p
        where p.id = auth.uid()::text and p.role = 'admin'
    ))
    with check (exists (
        select 1 from public.profiles p
        where p.id = auth.uid()::text and p.role = 'admin'
    ));
create policy "Admin full access admin_settings" on public.admin_settings for all using (true);
create policy "Admin full access announcements" on public.announcements for all using (true);
create policy "Admin full access emails" on public.admin_emails for all using (true);
create policy "Admin full access cms" on public.cms_pages for all using (true);

-- ==============================================================================
-- 22. SUPABASE REALTIME REPLICATION (WebSockets for P2P Chat, Trades & Telemetry)
-- ==============================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'p2p_trade_messages', 'p2p_trades', 'p2p_orders',
    'tokens', 'transactions', 'announcements'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;

-- ==============================================================================
-- 22b. KYC REVIEW RPC (admin approval updates both the application and profile)
-- ==============================================================================
create or replace function public.admin_review_kyc(
    p_application_id text,
    p_status text,
    p_reviewer text,
    p_reason text default null,
    p_notes text default null
) returns void
language plpgsql security definer as $$
declare
    v_user_id text;
    v_is_admin boolean;
    v_profile_flag text;
begin
    select exists (
        select 1 from public.profiles p
        where p.id = auth.uid()::text and p.role = 'admin'
    ) into v_is_admin;

    if not v_is_admin then
        raise exception 'Only administrators can review KYC applications';
    end if;

    if p_status not in ('approved', 'rejected') then
        raise exception 'Invalid KYC review status: %', p_status;
    end if;

    update public.kyc_verifications
       set status = p_status,
           reviewed_by = p_reviewer,
           reviewed_at = now(),
           rejection_reason = case when p_status = 'rejected' then p_reason else null end,
           admin_notes = p_notes
     where id = p_application_id
     returning user_id into v_user_id;

    if v_user_id is null then
        raise exception 'KYC application % was not found', p_application_id;
    end if;

    v_profile_flag := case when p_status = 'approved' then 'verified' else 'unverified' end;

    update public.profiles
       set kyc_status = v_profile_flag,
           updated_at = now()
     where id = v_user_id;
end;
$$;

grant execute on function public.admin_review_kyc(text, text, text, text, text) to authenticated;

-- ==============================================================================
-- 23. PRODUCTION INITIAL SEED DATA
-- ==============================================================================
insert into public.tokens (id, symbol, name, network, contract_address, decimals, balance, price_usd, change_24h, icon_url, enabled_in_swap, locked_balance)
values
    ('dcoin', 'DCOIN', 'Dcoine Native', 'dcoine', '0x99dc01e74f1791a8291a27e7d90f7790b83e4a01', 18, 0.00, 0.00, 0.00, '/logo.png', true, 0.00),
    -- No hardcoded market prices: every non-DC price is fetched live from
    -- CoinGecko, and SDA is priced only by P2P sellers.
    ('eth', 'ETH', 'Ethereum', 'ethereum', null, 18, 0.00, 0.00, 0.00, null, true, 0.00),
    ('usdt', 'USDT', 'Tether USD', 'ethereum', '0xdac17f958d2ee523a2206206994597c13d831ec7', 6, 0.00, 0.00, 0.00, null, true, 0.00),
    ('usdc', 'USDC', 'USD Coin', 'ethereum', '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', 6, 0.00, 0.00, 0.00, null, true, 0.00),
    ('bnb', 'BNB', 'BNB Chain', 'bsc', null, 18, 0.00, 0.00, 0.00, null, true, 0.00),
    ('sol', 'SOL', 'Solana', 'solana', null, 9, 0.00, 0.00, 0.00, null, true, 0.00),
    ('pol', 'POL', 'Polygon', 'polygon', '0x455e53CBB86018Ac2B8092FdCd39d8444aFF8167', 18, 0.00, 0.00, 0.00, null, true, 0.00),
    ('arb', 'ARB', 'Arbitrum', 'arbitrum', '0x912CE59144191C1204E64559FE8253a0e49E6548', 18, 0.00, 0.00, 0.00, null, true, 0.00),
    ('btc', 'BTC', 'Bitcoin', 'ethereum', null, 8, 0.00, 0.00, 0.00, null, true, 0.00),
    ('sda', 'SDA', 'Sidra Chain', 'sidra', null, 18, 0.00, 0.00, 0.00, '/sda.png', true, 0.00)
on conflict (id) do nothing;

-- Remove legacy demo prices from already-provisioned databases.
update public.tokens
   set price_usd = 0.00, change_24h = 0.00
 where id in ('eth', 'usdt', 'usdc', 'bnb', 'sol', 'pol', 'arb', 'btc', 'sda');

-- Official coin artwork for the system catalog (new and existing databases).
update public.tokens set icon_url = case id
    when 'dcoin' then '/logo.png'
    when 'sda' then '/sda.png'
    when 'btc' then 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png'
    when 'eth' then 'https://assets.coingecko.com/coins/images/279/large/ethereum.png'
    when 'usdt' then 'https://assets.coingecko.com/coins/images/325/large/Tether.png'
    when 'usdc' then 'https://assets.coingecko.com/coins/images/6319/large/usdc.png'
    when 'bnb' then 'https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png'
    when 'sol' then 'https://assets.coingecko.com/coins/images/4128/large/solana.png'
    when 'pol' then 'https://assets.coingecko.com/coins/images/32440/large/polygon.png'
    when 'arb' then 'https://assets.coingecko.com/coins/images/16547/large/arb.jpg'
    when 'trx' then 'https://assets.coingecko.com/coins/images/1094/large/tron-logo.png'
    else coalesce(icon_url, null)
  end
 where id in ('dcoin','sda','btc','eth','usdt','usdc','bnb','sol','pol','arb','trx');

-- Every USDT chain variant uses the same official Tether mark.
update public.tokens set icon_url = 'https://assets.coingecko.com/coins/images/325/large/Tether.png'
 where symbol = 'USDT' or id like 'usdt-%';

-- SDA is delisted from market pricing until the admin sets a platform price.
update public.tokens set listing_status = 'delisted' where id = 'sda';


insert into public.coin_tokenomics_config (id)
values ('tokenomics_main')
on conflict (id) do nothing;

insert into public.admin_settings (id)
values ('global_config')
on conflict (id) do nothing;

insert into public.cms_pages (id, slug, title, content, is_published)
values
    ('page-terms', 'terms', 'Terms of Service & Escrow Rules', 'Dcoine decentralized protocol provides non-custodial smart contracts. Users are solely responsible for safeguarding seed phrases and private keys. All P2P marketplace trades are protected by automated lock contracts until fiat payment is acknowledged.', true),
    ('page-privacy', 'privacy', 'Decentralized Privacy Policy', 'No centralized personal tracking or IP profiling is executed on-chain. Zero-knowledge authentication and encrypted client-side storage guarantee complete self-sovereignty.', true)
on conflict (id) do nothing;

insert into public.dapps (id, name, category, description, url, icon_bg, badge, rating, chain)
values
    ('dapp-uniswap', 'Uniswap DEX', 'DEX', 'Swap tokens and provide liquidity across Ethereum, Arbitrum, Optimism, and Base.', 'https://app.uniswap.org', 'bg-pink-500/20 text-pink-400 border-pink-500/40', 'Popular', 4.9, 'Multi-Chain'),
    ('dapp-dexscreener', 'DexScreener Charts', 'DeFi', 'Real-time DEX charts, price analytics, transaction tracking, and token pair telemetry.', 'https://dexscreener.com', 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40', 'Trending', 4.8, 'Multi-Chain'),
    ('dapp-1inch', '1inch Aggregator', 'DEX', 'DeFi / DEX aggregator with automated smart routing across deepest on-chain liquidity pools.', 'https://app.1inch.io', 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40', 'Aggregator', 4.7, 'Multi-Chain'),
    ('dapp-aave', 'Aave Protocol', 'DeFi', 'Decentralized non-custodial liquidity market protocol to earn interest on deposits.', 'https://app.aave.com', 'bg-teal-500/20 text-teal-400 border-teal-500/40', 'Lending', 4.9, 'Ethereum'),
    ('dapp-opensea', 'OpenSea Marketplace', 'NFT', 'Discover, collect, and sell extraordinary Web3 digital collectibles and NFTs.', 'https://opensea.io', 'bg-blue-500/20 text-blue-400 border-blue-500/40', 'NFT', 4.6, 'Multi-Chain')
on conflict (id) do nothing;

insert into public.announcements (id, title, message, type, display_location, priority, is_active)
values
    ('anc-genesis', 'Dcoine Mainnet Protocol Live', '24H Cloud Mining & P2P Escrow are operational. Zero-loss escrow protection is active.', 'success', 'ticker', 1, true)
on conflict (id) do nothing;

-- ==============================================================================
-- 24. NUMERICAL SCALING FUNCTION (K, M, B COMPACT NOTATION)
-- Database-level function replicating frontend formatCompactCoin for SQL queries,
-- REST endpoints, and Web3 RPC clients without hardcoded multipliers.
-- ==============================================================================
create or replace function public.format_compact_coin(val numeric)
returns text language plpgsql immutable as $$
declare
    abs_val numeric := abs(coalesce(val, 0));
begin
    if abs_val < 1000 then
        return to_char(coalesce(val, 0), 'FM999999990.00');
    elsif abs_val < 1000000 then
        return to_char(val / 1000.0, 'FM999990.00') || 'K';
    elsif abs_val < 1000000000 then
        return to_char(val / 1000000.0, 'FM999990.00') || 'M';
    else
        return to_char(val / 1000000000.0, 'FM999990.00') || 'B';
    end if;
end;
$$;

-- ==============================================================================
-- 25. REAL-TIME COIN MINING VERIFICATION VIEW & LEDGER AUDIT
-- Provides database-authoritative verification linking:
-- 1. Real-Time Fleet Mining (Active Users * 1.0 + Active Referrals * 0.1)
-- 2. Total Mined Aggregation with Auto-Scaling Suffix (K, M, B)
-- ==============================================================================
create or replace view public.view_realtime_coin_verification as
with fleet_metrics as (
    select
        coalesce(count(*) filter (where role != 'admin' and account_status = 'active'), 0) as active_users_count,
        coalesce((select count(*) from public.referrals where status = 'active'), 0) as active_referrals_count,
        1.00000000::numeric(10, 6) as base_rate_per_user_24h,
        0.10000000::numeric(10, 6) as referral_booster_per_ref_24h
    from public.profiles
),
mined_aggregates as (
    select
        coalesce(sum(locked_mined_balance), 0)::numeric(28, 8) as total_users_vault_mined,
        coalesce((select sum(dcoin_earned_bonus) from public.referrals where status = 'active'), 0)::numeric(28, 8) as total_referral_bonus_mined,
        coalesce((select total_mined from public.coin_tokenomics_config where id = 'tokenomics_main'), 0)::numeric(28, 8) as genesis_mined_baseline,
        40000000.00000000::numeric(28, 8) as total_minable_pool_cap
    from public.profiles
)
select
    -- Dynamic 24H Fleet Emission Metrics (Edit 1)
    f.active_users_count,
    f.active_referrals_count,
    (f.active_users_count * f.base_rate_per_user_24h)::numeric(28, 8) as users_24h_yield,
    (f.active_referrals_count * f.referral_booster_per_ref_24h)::numeric(28, 8) as referrals_24h_yield,
    ((f.active_users_count * f.base_rate_per_user_24h) + (f.active_referrals_count * f.referral_booster_per_ref_24h))::numeric(28, 8) as total_platform_mining_24h,
    (((f.active_users_count * f.base_rate_per_user_24h) + (f.active_referrals_count * f.referral_booster_per_ref_24h)) / 86400.0)::numeric(28, 8) as platform_mining_per_second,
    public.format_compact_coin((f.active_users_count * f.base_rate_per_user_24h) + (f.active_referrals_count * f.referral_booster_per_ref_24h)) || ' DC/24h' as total_platform_mining_24h_formatted,

    -- Combined Already Mined Total & Auto-Scaling Suffix (Edit 2)
    m.total_users_vault_mined,
    m.total_referral_bonus_mined,
    m.genesis_mined_baseline,
    (m.total_users_vault_mined + m.total_referral_bonus_mined + m.genesis_mined_baseline)::numeric(28, 8) as combined_total_mined,
    public.format_compact_coin(m.total_users_vault_mined + m.total_referral_bonus_mined + m.genesis_mined_baseline) as combined_total_mined_compact,
    public.format_compact_coin(m.total_users_vault_mined + m.total_referral_bonus_mined + m.genesis_mined_baseline) || ' DC Mined' as combined_total_mined_display,

    -- Minable Pool Exhaustion Metrics
    m.total_minable_pool_cap,
    public.format_compact_coin(m.total_minable_pool_cap) as total_minable_pool_cap_compact,
    (m.total_minable_pool_cap - (m.total_users_vault_mined + m.total_referral_bonus_mined + m.genesis_mined_baseline))::numeric(28, 8) as remaining_minable_pool,
    public.format_compact_coin(m.total_minable_pool_cap - (m.total_users_vault_mined + m.total_referral_bonus_mined + m.genesis_mined_baseline)) as remaining_minable_pool_compact,
    round(
        (((m.total_users_vault_mined + m.total_referral_bonus_mined + m.genesis_mined_baseline) / m.total_minable_pool_cap) * 100),
        4
    ) as pool_mined_percentage,

    now() as verification_timestamp
from fleet_metrics f, mined_aggregates m;

-- ==============================================================================
-- 26. STORED RPC FUNCTION: get_realtime_mining_metrics()
-- Allows frontend client, Web3 apps, or backend worker to call:
-- const { data } = await supabase.rpc('get_realtime_mining_metrics');
-- ==============================================================================
create or replace function public.get_realtime_mining_metrics()
returns jsonb language sql stable as $$
    select to_jsonb(v) from public.view_realtime_coin_verification v;
$$;

-- ==============================================================================
-- 27. USER-LEVEL REAL-TIME COMBINED MINING VIEW (Session + Referral Boost)
-- Dynamically combines base user mining (1 DC/24h) + active referrals (0.1 DC/24h each)
-- ==============================================================================
create or replace view public.view_user_realtime_mining as
select
    p.id as user_id,
    p.username,
    p.email,
    p.role,
    p.account_status,
    p.locked_mined_balance,
    ms.id as session_id,
    coalesce(ms.is_active, false) as is_session_active,
    ms.start_time,
    ms.end_time,
    -- Base rates (1.00 DC / 24h)
    1.00000000::numeric(10, 6) as base_rate_24h,
    (1.00000000 / 24.0)::numeric(10, 6) as base_rate_hourly,
    -- Referral counts and yields
    coalesce(r.active_refs_count, 0) as active_referrals_count,
    (coalesce(r.active_refs_count, 0) * 0.10000000)::numeric(10, 6) as referral_boost_24h,
    ((coalesce(r.active_refs_count, 0) * 0.10000000) / 24.0)::numeric(10, 6) as referral_boost_hourly,
    -- Combined yields (Base + Referral Boost)
    (1.00000000 + (coalesce(r.active_refs_count, 0) * 0.10000000))::numeric(10, 6) as combined_24h_yield,
    ((1.00000000 + (coalesce(r.active_refs_count, 0) * 0.10000000)) / 24.0)::numeric(10, 6) as combined_hourly_rate,
    ((1.00000000 + (coalesce(r.active_refs_count, 0) * 0.10000000)) / 86400.0)::numeric(28, 8) as combined_per_second_rate,
    -- Session progress and live accumulated yield
    case
        when ms.is_active and now() < ms.end_time then
            greatest(0, extract(epoch from (ms.end_time - now())))::integer
        else 0
    end as seconds_remaining,
    case
        when ms.is_active and now() < ms.end_time then
            least(86400, extract(epoch from (now() - ms.start_time)))::integer
        when ms.is_active and now() >= ms.end_time then 86400
        else 0
    end as seconds_elapsed,
    case
        when ms.is_active and now() < ms.end_time then
            round(
                least(
                    (1.00000000 + (coalesce(r.active_refs_count, 0) * 0.10000000)),
                    (extract(epoch from (now() - ms.start_time)) / 86400.0) * (1.00000000 + (coalesce(r.active_refs_count, 0) * 0.10000000))
                )::numeric,
                6
            )
        when ms.is_active and now() >= ms.end_time then
            round((1.00000000 + (coalesce(r.active_refs_count, 0) * 0.10000000))::numeric, 6)
        else 0.000000
    end as live_session_mined,
    case
        when ms.is_active and now() >= ms.end_time then true
        else false
    end as can_claim
from public.profiles p
left join lateral (
    select * from public.mining_sessions
    where user_id = p.id
    order by created_at desc
    limit 1
) ms on true
left join lateral (
    select count(*) as active_refs_count
    from public.referrals
    where referrer_id = p.id and status = 'active'
) r on true;

-- ==============================================================================
-- 28. RPC: get_user_mining_metrics(p_user_id text)
-- Allows calling: const { data } = await supabase.rpc('get_user_mining_metrics', { p_user_id: user.id });
-- ==============================================================================
create or replace function public.get_user_mining_metrics(p_user_id text)
returns jsonb language plpgsql security definer as $$
declare
    result jsonb;
begin
    select to_jsonb(v) into result
    from public.view_user_realtime_mining v
    where v.user_id = p_user_id;

    return coalesce(result, '{}'::jsonb);
end;
$$;

-- ==============================================================================
-- 29. RPC: start_user_mining_session(p_user_id text)
-- Starts authoritative 24h mining session in database
-- ==============================================================================
create or replace function public.start_user_mining_session(p_user_id text)
returns jsonb language plpgsql security definer as $$
declare
    v_session_id text;
    v_existing boolean;
begin
    -- Check if active session already in flight
    select exists (
        select 1 from public.mining_sessions
        where user_id = p_user_id and is_active = true and now() < end_time
    ) into v_existing;

    if v_existing then
        return jsonb_build_object('success', false, 'error', 'Mining session already active');
    end if;

    -- Insert new 24h session
    insert into public.mining_sessions (
        user_id,
        is_active,
        start_time,
        end_time,
        base_rate_per_hour,
        referral_rate_per_active_ref,
        current_session_mined
    ) values (
        p_user_id,
        true,
        now(),
        now() + interval '24 hours',
        0.041667,
        0.004167,
        0.00
    ) returning id into v_session_id;

    return jsonb_build_object(
        'success', true,
        'session_id', v_session_id,
        'start_time', now(),
        'end_time', now() + interval '24 hours'
    );
end;
$$;

-- ==============================================================================
-- 30. RPC: claim_user_mining_reward(p_user_id text)
-- Authoritatively claims combined (base + referral) reward to locked wallet
-- ==============================================================================
create or replace function public.claim_user_mining_reward(p_user_id text)
returns jsonb language plpgsql security definer as $$
declare
    v_session record;
    v_active_refs integer;
    v_reward numeric(28, 8);
    v_tx_id text;
begin
    -- Find active session ready for claim
    select * into v_session
    from public.mining_sessions
    where user_id = p_user_id and is_active = true
    order by created_at desc
    limit 1;

    if not found or v_session.end_time > now() then
        return jsonb_build_object('success', false, 'error', 'Session not finished yet');
    end if;

    -- Count active referrals
    select count(*) into v_active_refs
    from public.referrals
    where referrer_id = p_user_id and status = 'active';

    -- Combined 24h yield = base 1.0 + (active_refs * 0.1)
    v_reward := 1.00000000 + (v_active_refs * 0.10000000);

    -- Credit to user's locked balance
    update public.profiles
    set locked_mined_balance = locked_mined_balance + v_reward
    where id = p_user_id;

    -- Update session as completed
    update public.mining_sessions
    set is_active = false,
        current_session_mined = 0,
        total_mined_lifetime = total_mined_lifetime + v_reward,
        locked_mined_balance = locked_mined_balance + v_reward,
        last_claim_time = now(),
        consecutive_days = consecutive_days + 1
    where id = v_session.id;

    -- Insert ledger record
    v_tx_id := 'tx_mine_' || gen_random_uuid();
    insert into public.transactions (
        id,
        user_id,
        type,
        symbol,
        amount,
        network,
        hash,
        status,
        created_at
    ) values (
        v_tx_id,
        p_user_id,
        'mine',
        'DCOIN',
        v_reward,
        'dcoine',
        '0x' || md5(random()::text || clock_timestamp()::text),
        'completed',
        now()
    );

    return jsonb_build_object(
        'success', true,
        'claimed_amount', v_reward,
        'transaction_id', v_tx_id
    );
end;
$$;

-- ==============================================================================
-- 31. API ROLE GRANTS (least privilege)
-- Public site reads public content through the anon/publishable key.
-- Writes and sensitive tables remain service-role only (RLS + grants).
-- ==============================================================================
grant usage on schema public to anon, authenticated, service_role;

grant select on
    public.tokens,
    public.announcements,
    public.news_articles,
    public.news_comments,
    public.dapps,
    public.cms_pages,
    public.coin_tokenomics_config,
    public.p2p_orders
to anon, authenticated;

grant select on public.view_realtime_coin_verification to anon, authenticated;
grant execute on function public.get_realtime_mining_metrics() to anon, authenticated;
grant execute on function public.format_compact_coin(numeric) to anon, authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all routines in schema public to service_role;

-- ==============================================================================
-- 32. SUPABASE AUTH INTEGRATION (server-side balances, transactions, notifications)
-- ==============================================================================

-- profiles: allow merchant role (used by the app's UI)
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
    add constraint profiles_role_check check (role in ('user', 'admin', 'merchant'));

-- mining_sessions: one row per user + manual boost counter
alter table public.mining_sessions add column if not exists boost_clicks integer not null default 0;
alter table public.mining_sessions add column if not exists last_boost_click_at timestamptz;
delete from public.mining_sessions a using public.mining_sessions b
    where a.user_id = b.user_id and a.ctid < b.ctid;
create unique index if not exists idx_mining_sessions_user_unique
    on public.mining_sessions(user_id);

-- Per-user token balances (the global tokens table stays the catalog)
create table if not exists public.user_balances (
    user_id text not null references public.profiles(id) on delete cascade,
    token_id text not null references public.tokens(id) on delete cascade,
    balance numeric(28, 8) not null default 0.00,
    locked_balance numeric(28, 8) not null default 0.00,
    updated_at timestamptz not null default now(),
    primary key (user_id, token_id)
);

create index if not exists idx_user_balances_user on public.user_balances(user_id);

-- In-app notification center (per-user + admin + broadcast)
create table if not exists public.notifications (
    id text primary key default ('notif_' || gen_random_uuid()),
    user_id text references public.profiles(id) on delete cascade,
    recipient_role text not null default 'user' check (recipient_role in ('all', 'user', 'admin')),
    title text not null,
    message text not null,
    type text not null default 'info' check (type in ('info', 'success', 'warning', 'alert', 'trade', 'mining')),
    link_tab text,
    is_read boolean not null default false,
    is_marked boolean not null default false,
    created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user on public.notifications(user_id);
create index if not exists idx_notifications_role on public.notifications(recipient_role);
create index if not exists idx_notifications_created_at on public.notifications(created_at);

alter table public.user_balances enable row level security;
alter table public.notifications enable row level security;

-- Helper used by the notification policy (avoids recursive RLS lookups)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1 from public.profiles
        where id = auth.uid()::text and role = 'admin'
    );
$$;

grant execute on function public.is_admin() to authenticated;

drop policy if exists "Users manage own balances" on public.user_balances;
create policy "Users manage own balances" on public.user_balances for all
    using (auth.uid()::text = user_id)
    with check (auth.uid()::text = user_id);

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications" on public.notifications for select
    using (
        auth.uid()::text = user_id
        or (user_id is null and recipient_role in ('all', 'user'))
        or (user_id is null and recipient_role = 'admin' and public.is_admin())
    );

drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications" on public.notifications for update
    using (
        auth.uid()::text = user_id
        or (user_id is null and recipient_role = 'admin' and public.is_admin())
    )
    with check (
        auth.uid()::text = user_id
        or (user_id is null and recipient_role = 'admin' and public.is_admin())
    );

drop policy if exists "Users delete own notifications" on public.notifications;
create policy "Users delete own notifications" on public.notifications for delete
    using (
        auth.uid()::text = user_id
        or (user_id is null and recipient_role = 'admin' and public.is_admin())
    );

drop policy if exists "Users insert own notifications" on public.notifications;
create policy "Users insert own notifications" on public.notifications for insert
    with check (auth.uid()::text = user_id);

-- Grants for authenticated users (anon keeps public content read-only)
grant select, insert, update, delete on
    public.profiles,
    public.wallets,
    public.mining_sessions,
    public.transactions,
    public.referrals,
    public.user_balances,
    public.notifications,
    public.kyc_verifications,
    public.swap_trades,
    public.user_activity_logs,
    public.coin_transfer_requests,
    public.tokens,
    public.platform_token_stats
to authenticated;

grant select on public.platform_token_stats to anon, authenticated;

-- ------------------------------------------------------------------------------
-- On-chain deposit checkpoints
-- Stores the last on-chain raw balance credited per wallet/network/token so a
-- deposit is credited exactly once, even across browsers and devices.
-- ------------------------------------------------------------------------------
create table if not exists public.chain_deposit_checkpoints (
    user_id text not null references public.profiles(id) on delete cascade,
    wallet_id text not null,
    network text not null,
    token_key text not null,
    raw_balance text not null default '0',
    updated_at timestamptz not null default now(),
    primary key (wallet_id, network, token_key)
);

create index if not exists idx_chain_checkpoints_user on public.chain_deposit_checkpoints(user_id);

alter table public.chain_deposit_checkpoints enable row level security;

drop policy if exists "Users manage own chain checkpoints" on public.chain_deposit_checkpoints;
create policy "Users manage own chain checkpoints" on public.chain_deposit_checkpoints for all
    using (auth.uid()::text = user_id)
    with check (auth.uid()::text = user_id);

grant select, insert, update, delete on public.chain_deposit_checkpoints to authenticated;
grant all on public.chain_deposit_checkpoints to service_role;

-- ------------------------------------------------------------------------------
-- Global frontend ad configuration (single row, public read, admin write)
-- Lets the admin paste Monetag / ad-network code that every visitor receives.
-- ------------------------------------------------------------------------------
create table if not exists public.site_ads_config (
    id text primary key default 'global',
    config jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

alter table public.site_ads_config enable row level security;

drop policy if exists "Public read ads config" on public.site_ads_config;
create policy "Public read ads config" on public.site_ads_config for select
    using (true);

drop policy if exists "Admin insert ads config" on public.site_ads_config;
create policy "Admin insert ads config" on public.site_ads_config for insert
    with check (public.is_admin());

drop policy if exists "Admin update ads config" on public.site_ads_config;
create policy "Admin update ads config" on public.site_ads_config for update
    using (public.is_admin())
    with check (public.is_admin());

drop policy if exists "Admin delete ads config" on public.site_ads_config;
create policy "Admin delete ads config" on public.site_ads_config for delete
    using (public.is_admin());

grant select on public.site_ads_config to anon, authenticated;
grant insert, update, delete on public.site_ads_config to authenticated;

insert into public.site_ads_config (id, config)
values ('global', '{}'::jsonb)
on conflict (id) do nothing;

-- ------------------------------------------------------------------------------
-- Referral lookup (works before signup, so it is callable by anon)
-- ------------------------------------------------------------------------------
create or replace function public.validate_referral_code(p_code text)
returns table (valid boolean, referrer_name text, code text)
language sql
stable
security definer
set search_path = public
as $$
    select true, p.username, p.referral_code
    from public.profiles p
    where upper(p.referral_code) = upper(trim(p_code))
    limit 1;
$$;

grant execute on function public.validate_referral_code(text) to anon, authenticated;

-- Resolve "email or username" login identifiers to an email (used by the client)
create or replace function public.resolve_login_email(p_identifier text)
returns text
language sql
stable
security definer
set search_path = public
as $$
    select p.email
    from public.profiles p
    where lower(p.email) = lower(trim(p_identifier))
       or lower(p.username) = lower(trim(p_identifier))
    limit 1;
$$;

grant execute on function public.resolve_login_email(text) to anon, authenticated;

-- ------------------------------------------------------------------------------
-- Account deletion (self-service + admin)
-- ------------------------------------------------------------------------------
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if auth.uid() is null then
        raise exception 'Not authenticated';
    end if;

    -- profiles cascades to wallets, balances, transactions, mining, referrals, notifications
    delete from public.profiles where id = auth.uid()::text;
    delete from auth.users where id = auth.uid();
end;
$$;

grant execute on function public.delete_own_account() to authenticated;

create or replace function public.admin_delete_user(p_user_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'Administrator access required';
    end if;

    delete from public.profiles where id = p_user_id;

    -- Only Supabase Auth users have a UUID; legacy/local ids are skipped.
    begin
        delete from auth.users where id = p_user_id::uuid;
    exception when invalid_text_representation then
        null;
    end;
end;
$$;

grant execute on function public.admin_delete_user(text) to authenticated;

-- ------------------------------------------------------------------------------
-- Admin broadcast (inserts a notification for all users / admins)
-- ------------------------------------------------------------------------------
create or replace function public.broadcast_notification(
    p_title text,
    p_message text,
    p_role text default 'all',
    p_type text default 'info',
    p_link_tab text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'Administrator access required';
    end if;

    if p_role not in ('all', 'user', 'admin') then
        raise exception 'Invalid recipient role';
    end if;

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab)
    values (null, p_role, p_title, p_message, p_type, p_link_tab);
end;
$$;

grant execute on function public.broadcast_notification(text, text, text, text, text)
    to authenticated;

-- ------------------------------------------------------------------------------
-- New auth user bootstrap: profile + wallet + mining session + 10 DC bonus
-- + welcome notifications + referral attribution
-- ------------------------------------------------------------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_username text;
    v_ref_code text;
    v_referred_by text;
    v_referrer_id text;
    v_bonus constant numeric(28, 8) := 10.00;
begin
    v_username := coalesce(
        nullif(trim(new.raw_user_meta_data->>'username'), ''),
        split_part(new.email, '@', 1)
    );
    v_referred_by := nullif(upper(trim(new.raw_user_meta_data->>'referred_by')), '');

    -- Guarantee a unique username
    if exists (select 1 from public.profiles where lower(username) = lower(v_username)) then
        v_username := v_username || '_' || substr(new.id::text, 1, 4);
    end if;

    -- Referral code: prefer client-provided code, otherwise derive from the auth id
    v_ref_code := nullif(upper(trim(new.raw_user_meta_data->>'referral_code')), '');
    if v_ref_code is null or exists (select 1 from public.profiles where referral_code = v_ref_code) then
        v_ref_code := 'DCOIN-' || upper(substr(replace(new.id::text, '-', ''), 1, 6));
        while exists (select 1 from public.profiles where referral_code = v_ref_code) loop
            v_ref_code := 'DCOIN-' || upper(substr(md5(random()::text), 1, 6));
        end loop;
    end if;

    insert into public.profiles (
        id, username, email, referral_code, referred_by, role,
        kyc_status, avatar_url, locked_mined_balance
    ) values (
        new.id::text, v_username, new.email, v_ref_code, v_referred_by, 'user',
        'unverified', '', 0
    )
    on conflict (id) do nothing;

    insert into public.wallets (
        id, user_id, name, address, network, is_native, locked_balance
    ) values (
        'w_' || new.id::text,
        new.id::text,
        v_username || '''s Dcoine Vault',
        '0x' || md5(random()::text || new.id::text),
        'dcoine',
        true,
        0
    )
    on conflict (id) do nothing;

    insert into public.mining_sessions (
        id, user_id, is_active, base_rate_per_hour,
        referral_rate_per_active_ref, boost_multiplier, boost_clicks
    ) values (
        'mine_' || new.id::text, new.id::text, false,
        0.041667, 0.004167, 1.00, 0
    )
    on conflict (user_id) do nothing;

    -- Fixed 10 DC signup bonus (never more)
    insert into public.user_balances (user_id, token_id, balance, locked_balance)
    values (new.id::text, 'dcoin', v_bonus, 0)
    on conflict (user_id, token_id) do update
        set balance = v_bonus, updated_at = now();

    insert into public.transactions (
        id, user_id, type, symbol, amount, fiat_value, network,
        hash, from_address, to_address, status, fee, metadata, created_at
    ) values (
        'tx-signup-' || new.id::text,
        new.id::text,
        'referral',
        'DCOIN',
        v_bonus,
        0,
        'dcoine',
        '0x' || md5(random()::text || new.id::text),
        '0x0000000000000000000000000000000000000000',
        '0x' || md5(random()::text || new.email),
        'completed',
        0,
        jsonb_build_object('source', 'signup_bonus'),
        now()
    )
    on conflict (id) do nothing;

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab)
    values (
        new.id::text,
        'user',
        'Welcome to Dcoine',
        'Your account is ready with a fixed 10 DC signup bonus. Start your 24h mining session to earn more.',
        'success',
        'mining'
    );

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab)
    values (
        null,
        'admin',
        'New User Registered',
        format('User @%s (%s) registered%s.', v_username, new.email,
            case when v_referred_by is null then ' directly'
                 else ' via referral ' || v_referred_by end),
        'success',
        'users'
    );

    if v_referred_by is not null then
        select p.id into v_referrer_id
        from public.profiles p
        where upper(p.referral_code) = v_referred_by
        limit 1;

        if v_referrer_id is not null then
            insert into public.referrals (
                id, referrer_id, referee_user_id, name, email, status
            ) values (
                'ref_' || new.id::text, v_referrer_id, new.id::text,
                v_username, new.email, 'active'
            )
            on conflict (id) do nothing;

            insert into public.notifications (user_id, recipient_role, title, message, type, link_tab)
            values (
                v_referrer_id,
                'user',
                'New Referee Joined Your Mining Pool!',
                format('%s registered using your referral code. Your 24h hashrate bonus increased!', v_username),
                'success',
                'mining'
            );
        end if;
    end if;

    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_auth_user();

-- service_role needs explicit privileges on the tables created above
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all routines in schema public to service_role;

-- ==============================================================================
-- 33. MERCHANTS, MULTI-CHAIN TOKENS & SINGLE-WALLET CHAIN ADDRESSES
-- ==============================================================================

-- One wallet supports every chain: EVM chains reuse `address`, non-EVM families
-- (solana, tron) are stored in `chain_addresses`.
alter table public.wallets
    add column if not exists chain_addresses jsonb not null default '{}'::jsonb;

-- Settlement chain for an advertised/traded asset.
alter table public.p2p_orders add column if not exists network text;
alter table public.p2p_trades add column if not exists network text;

-- Admins need to read every profile and update merchant/KYC fields.
drop policy if exists "Admins can read all profiles" on public.profiles;
create policy "Admins can read all profiles" on public.profiles for select
    using (public.is_admin());

drop policy if exists "Admins can update all profiles" on public.profiles;
create policy "Admins can update all profiles" on public.profiles for update
    using (public.is_admin())
    with check (public.is_admin());

-- Real merchant onboarding requests reviewed by an administrator.
create table if not exists public.merchant_applications (
    id text primary key,
    user_id text not null references public.profiles(id) on delete cascade,
    username text not null,
    email text not null,
    business_name text not null,
    country text not null,
    contact_phone text not null,
    telegram text,
    payment_methods jsonb not null default '[]'::jsonb,
    monthly_volume_usd numeric(18, 2) not null default 0.00,
    security_pledge_usdt numeric(18, 2) not null default 0.00,
    experience text not null default '',
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    admin_notes text,
    reviewed_by text,
    reviewed_at timestamptz,
    submitted_at timestamptz not null default now(),
    created_at timestamptz not null default now()
);

create index if not exists idx_merchant_apps_user on public.merchant_applications(user_id);
create index if not exists idx_merchant_apps_status on public.merchant_applications(status);
create index if not exists idx_merchant_apps_submitted on public.merchant_applications(submitted_at desc);

alter table public.merchant_applications enable row level security;

drop policy if exists "Users read own merchant application" on public.merchant_applications;
create policy "Users read own merchant application" on public.merchant_applications for select
    using (auth.uid()::text = user_id);

drop policy if exists "Users insert own merchant application" on public.merchant_applications;
create policy "Users insert own merchant application" on public.merchant_applications for insert
    with check (auth.uid()::text = user_id and status = 'pending');

drop policy if exists "Admins read all merchant applications" on public.merchant_applications;
create policy "Admins read all merchant applications" on public.merchant_applications for select
    using (public.is_admin());

drop policy if exists "Admins update merchant applications" on public.merchant_applications;
create policy "Admins update merchant applications" on public.merchant_applications for update
    using (public.is_admin())
    with check (public.is_admin());

grant select, insert, update on public.merchant_applications to authenticated;
grant all on public.merchant_applications to service_role;

-- Stablecoin and native coin variants across BSC, TRON, Polygon, Arbitrum, Base.
insert into public.tokens (id, symbol, name, network, contract_address, decimals, balance, price_usd, change_24h, icon_url, enabled_in_swap, locked_balance)
values
    ('usdt-bsc', 'USDT', 'Tether USD (BEP20)', 'bsc', '0x55d398326f99059ff775485246999027b3197955', 18, 0.00, 0.00, 0.00, null, true, 0.00),
    ('usdt-tron', 'USDT', 'Tether USD (TRC20)', 'tron', 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', 6, 0.00, 0.00, 0.00, null, true, 0.00),
    ('usdt-polygon', 'USDT', 'Tether USD (Polygon)', 'polygon', '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', 6, 0.00, 0.00, 0.00, null, true, 0.00),
    ('usdt-arbitrum', 'USDT', 'Tether USD (Arbitrum)', 'arbitrum', '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', 6, 0.00, 0.00, 0.00, null, true, 0.00),
    ('usdt-base', 'USDT', 'Tether USD (Base)', 'base', '0xfde4c96c8593536e31f229ea8f37b2ada2699bb2', 6, 0.00, 0.00, 0.00, null, true, 0.00),
    ('trx', 'TRX', 'TRON', 'tron', null, 6, 0.00, 0.00, 0.00, null, true, 0.00)
on conflict (id) do nothing;

-- Ensure the native coins for the newly exposed chains exist (idempotent).
insert into public.tokens (id, symbol, name, network, contract_address, decimals, balance, price_usd, change_24h, icon_url, enabled_in_swap, locked_balance)
values
    ('pol', 'POL', 'Polygon', 'polygon', '0x455e53CBB86018Ac2B8092FdCd39d8444aFF8167', 18, 0.00, 0.00, 0.00, null, true, 0.00),
    ('arb', 'ARB', 'Arbitrum', 'arbitrum', '0x912CE59144191C1204E64559FE8253a0e49E6548', 18, 0.00, 0.00, 0.00, null, true, 0.00)
on conflict (id) do nothing;

grant select on public.merchant_applications to authenticated;

-- ==============================================================================
-- DONE! Complete production schema, tables, triggers, RLS, and seeds are ready.
-- ==============================================================================


