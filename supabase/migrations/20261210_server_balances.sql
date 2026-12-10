-- ==============================================================================
-- SERVER-AUTHORITATIVE BALANCES
-- ==============================================================================
-- Balances used to be writable from the browser and mirrored in localStorage,
-- which let anyone edit their own holdings. This migration makes the database
-- the only source of truth:
--
--   * public.user_balances is read-only for clients (owner + admin SELECT only)
--   * every credit/debit is appended to public.balance_ledger
--   * all value-moving actions go through SECURITY DEFINER RPCs below
--   * admin balance edits require public.is_admin() and are attributed
--   * mining rewards, swaps and deposits are computed/settled on the server
--
-- Wallet password hashes also move here so a new device can unlock the vault.
-- ==============================================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. APPEND-ONLY BALANCE LEDGER
-- ------------------------------------------------------------------------------
create table if not exists public.balance_ledger (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references public.profiles(id) on delete cascade,
    token_id text not null references public.tokens(id) on delete cascade,
    delta numeric(28, 8) not null default 0,
    locked_delta numeric(28, 8) not null default 0,
    reason text not null,
    reference_id text,
    idempotency_key text,
    actor_id text,
    balance_after numeric(28, 8),
    created_at timestamptz not null default now()
);

create unique index if not exists idx_balance_ledger_idempotency
    on public.balance_ledger(idempotency_key)
    where idempotency_key is not null;
create index if not exists idx_balance_ledger_user
    on public.balance_ledger(user_id, created_at desc);

alter table public.balance_ledger enable row level security;

drop policy if exists "Users read own balance ledger" on public.balance_ledger;
create policy "Users read own balance ledger" on public.balance_ledger for select
    using (auth.uid()::text = user_id or public.is_admin());

-- Clients can read their audit trail but never write it directly.
revoke all on public.balance_ledger from anon, authenticated;
grant select on public.balance_ledger to authenticated;

-- ------------------------------------------------------------------------------
-- 2. USER BALANCES BECOME READ-ONLY
-- ------------------------------------------------------------------------------
-- Drop the old owner/admin write policies. Admins now edit through
-- admin_adjust_balance() which records who changed what.
drop policy if exists "Users manage own balances" on public.user_balances;
drop policy if exists "Admins manage all balances" on public.user_balances;

drop policy if exists "Users read own balances" on public.user_balances;
create policy "Users read own balances" on public.user_balances for select
    using (auth.uid()::text = user_id);

drop policy if exists "Admins read all balances" on public.user_balances;
create policy "Admins read all balances" on public.user_balances for select
    using (public.is_admin());

revoke insert, update, delete on public.user_balances from anon, authenticated;
grant select on public.user_balances to authenticated;

-- ------------------------------------------------------------------------------
-- 3. INTERNAL ATOMIC BALANCE MUTATION
-- ------------------------------------------------------------------------------
-- Not reachable from the API: only the security-definer RPCs below can call it.
create or replace function private.apply_balance_delta(
    p_user_id text,
    p_token_id text,
    p_delta numeric,
    p_locked_delta numeric default 0,
    p_reason text default 'adjustment',
    p_reference_id text default null,
    p_idempotency_key text default null,
    p_actor_id text default null
)
returns numeric
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_delta numeric(28, 8) := coalesce(p_delta, 0);
    v_locked_delta numeric(28, 8) := coalesce(p_locked_delta, 0);
    v_balance numeric(28, 8);
    v_locked numeric(28, 8);
    v_existing numeric(28, 8);
begin
    if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
        raise exception 'Unknown account';
    end if;
    if p_token_id is null or not exists (select 1 from public.tokens where id = p_token_id) then
        raise exception 'Unknown token: %', p_token_id;
    end if;
    if v_delta = 0 and v_locked_delta = 0 then
        select balance into v_existing
          from public.user_balances
         where user_id = p_user_id and token_id = p_token_id;
        return coalesce(v_existing, 0);
    end if;

    -- Serialize mutations for the same account/token.
    perform pg_advisory_xact_lock(hashtextextended(p_user_id || ':' || p_token_id, 0));

    -- Idempotent replay returns the existing state instead of applying twice.
    if p_idempotency_key is not null then
        select balance_after into v_existing
          from public.balance_ledger
         where idempotency_key = p_idempotency_key;
        if v_existing is not null then
            return v_existing;
        end if;
    end if;

    select balance, locked_balance into v_balance, v_locked
      from public.user_balances
     where user_id = p_user_id and token_id = p_token_id
     for update;

    v_balance := coalesce(v_balance, 0);
    v_locked := coalesce(v_locked, 0);

    if v_balance + v_delta < -0.00000001 then
        raise exception 'Insufficient % balance', p_token_id;
    end if;
    if v_locked + v_locked_delta < -0.00000001 then
        raise exception 'Insufficient locked % balance', p_token_id;
    end if;

    v_balance := round(v_balance + v_delta, 8);
    v_locked := round(v_locked + v_locked_delta, 8);

    insert into public.user_balances (user_id, token_id, balance, locked_balance, updated_at)
    values (p_user_id, p_token_id, greatest(v_balance, 0), greatest(v_locked, 0), now())
    on conflict (user_id, token_id) do update
        set balance = excluded.balance,
            locked_balance = excluded.locked_balance,
            updated_at = now();

    insert into public.balance_ledger (
        user_id, token_id, delta, locked_delta, reason,
        reference_id, idempotency_key, actor_id, balance_after
    ) values (
        p_user_id, p_token_id, v_delta, v_locked_delta, p_reason,
        p_reference_id, p_idempotency_key, p_actor_id, greatest(v_balance, 0)
    );

    return greatest(v_balance, 0);
exception
    when unique_violation then
        -- Concurrent replay of the same idempotency key: return current state.
        select balance into v_existing
          from public.user_balances
         where user_id = p_user_id and token_id = p_token_id;
        return coalesce(v_existing, 0);
end;
$$;

revoke all on function private.apply_balance_delta(text, text, numeric, numeric, text, text, text, text)
    from public, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 4. ADMIN BALANCE EDIT (audited)
-- ------------------------------------------------------------------------------
create or replace function public.admin_adjust_balance(
    p_user_id text,
    p_token_id text,
    p_delta numeric,
    p_locked_delta numeric default 0,
    p_reason text default 'Admin adjustment'
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_new numeric(28, 8);
    v_symbol text;
begin
    if not public.is_admin() then
        raise exception 'Administrator authority is required';
    end if;
    if coalesce(p_reason, '') = '' then
        raise exception 'A reason is required for balance changes';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;

    v_new := private.apply_balance_delta(
        p_user_id, p_token_id, p_delta, p_locked_delta,
        'admin:' || p_reason, null, null, v_uid
    );

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, status, fee, metadata, created_at
    ) values (
        p_user_id,
        case when p_delta >= 0 then 'admin_credit' else 'admin_debit' end,
        v_symbol,
        abs(p_delta),
        'dcoine',
        '0x' || md5(random()::text || clock_timestamp()::text),
        'completed',
        0,
        jsonb_build_object(
            'reason', p_reason,
            'actor', v_uid,
            'delta', p_delta,
            'locked_delta', p_locked_delta
        ),
        now()
    );

    return jsonb_build_object(
        'success', true,
        'balance', v_new,
        'token_id', p_token_id
    );
end;
$$;

revoke all on function public.admin_adjust_balance(text, text, numeric, numeric, text) from public, anon;
grant execute on function public.admin_adjust_balance(text, text, numeric, numeric, text) to authenticated;

-- ------------------------------------------------------------------------------
-- 5. MARKET PRICES (trusted server-side swap pricing)
-- ------------------------------------------------------------------------------
create table if not exists public.market_prices (
    token_id text primary key references public.tokens(id) on delete cascade,
    price_usd numeric(28, 8) not null default 0,
    source text not null default 'coingecko',
    fetched_at timestamptz not null default now()
);

alter table public.market_prices enable row level security;
drop policy if exists "Public read market prices" on public.market_prices;
create policy "Public read market prices" on public.market_prices for select using (true);
revoke insert, update, delete on public.market_prices from anon, authenticated;
grant select on public.market_prices to anon, authenticated;

create or replace function public.refresh_market_prices(p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    v_last timestamptz;
    v_body text;
    v_json jsonb;
    v_ids text;
    v_result jsonb := '{}'::jsonb;
    r record;
begin
    select max(fetched_at) into v_last from public.market_prices;
    if not p_force and v_last is not null and v_last > now() - interval '120 seconds' then
        select coalesce(jsonb_object_agg(token_id, price_usd), '{}'::jsonb)
          into v_result
          from public.market_prices;
        return v_result;
    end if;

    begin
        select string_agg(distinct cg, ',') into v_ids
          from (
            select case t.symbol
                when 'BTC' then 'bitcoin'
                when 'ETH' then 'ethereum'
                when 'BNB' then 'binancecoin'
                when 'SOL' then 'solana'
                when 'TRX' then 'tron'
                when 'USDT' then 'tether'
                when 'USDC' then 'usd-coin'
                when 'POL' then 'polygon-ecosystem-token'
                when 'ARB' then 'arbitrum'
                else null
            end as cg
            from public.tokens t
          ) s
         where cg is not null;

        if v_ids is null then
            return '{}'::jsonb;
        end if;

        select content into v_body
          from extensions.http_get(
              'https://api.coingecko.com/api/v3/simple/price?ids=' || v_ids || '&vs_currencies=usd'
          );
        v_json := v_body::jsonb;
    exception when others then
        -- Network/rate-limit failure: keep the last known prices.
        select coalesce(jsonb_object_agg(token_id, price_usd), '{}'::jsonb)
          into v_result
          from public.market_prices;
        return v_result;
    end;

    for r in
        select t.id, t.symbol,
               case t.symbol
                   when 'BTC' then 'bitcoin'
                   when 'ETH' then 'ethereum'
                   when 'BNB' then 'binancecoin'
                   when 'SOL' then 'solana'
                   when 'TRX' then 'tron'
                   when 'USDT' then 'tether'
                   when 'USDC' then 'usd-coin'
                   when 'POL' then 'polygon-ecosystem-token'
                   when 'ARB' then 'arbitrum'
                   else null
               end as cg
          from public.tokens t
    loop
        continue when r.cg is null;
        if v_json ? r.cg
           and (v_json -> r.cg ->> 'usd') is not null
           and (v_json -> r.cg ->> 'usd')::numeric > 0 then
            insert into public.market_prices (token_id, price_usd, source, fetched_at)
            values (r.id, (v_json -> r.cg ->> 'usd')::numeric, 'coingecko', now())
            on conflict (token_id) do update
                set price_usd = excluded.price_usd,
                    source = excluded.source,
                    fetched_at = now();
            v_result := jsonb_set(v_result, array[r.id], to_jsonb((v_json -> r.cg ->> 'usd')::numeric), true);
        end if;
    end loop;

    return v_result;
end;
$$;

revoke all on function public.refresh_market_prices(boolean) from public, anon;
grant execute on function public.refresh_market_prices(boolean) to authenticated;

-- ------------------------------------------------------------------------------
-- 6. MINING: START / BOOST / CLAIM (server-computed)
-- ------------------------------------------------------------------------------
create or replace function public.mining_base_rates()
returns table (base_24h numeric, ref_24h numeric)
language sql
stable
security definer
set search_path = public
as $$
    select
        coalesce(
            (select (value ->> 'baseMiningRatePerUser24h')::numeric
               from public.app_content where key = 'admin_coin_tokenomics_config'),
            1.0
        ),
        coalesce(
            (select (value ->> 'referralMiningRatePerRef24h')::numeric
               from public.app_content where key = 'admin_coin_tokenomics_config'),
            0.1
        );
$$;

create or replace function public.start_mining_session()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_session public.mining_sessions%rowtype;
    v_base numeric;
    v_ref numeric;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    -- Expire finished sessions before checking for an active one.
    update public.mining_sessions
       set is_active = false, updated_at = now()
     where user_id = v_uid and is_active = true and end_time <= now();

    select * into v_session
      from public.mining_sessions
     where user_id = v_uid and is_active = true and end_time > now()
     order by created_at desc
     limit 1;

    if found then
        return jsonb_build_object(
            'success', true,
            'already_active', true,
            'session_id', v_session.id,
            'start_time', v_session.start_time,
            'end_time', v_session.end_time
        );
    end if;

    select base_24h, ref_24h into v_base, v_ref from public.mining_base_rates();

    insert into public.mining_sessions (
        user_id, is_active, start_time, end_time,
        base_rate_per_hour, referral_rate_per_active_ref,
        boost_multiplier, boost_clicks, current_session_mined
    ) values (
        v_uid, true, now(), now() + interval '24 hours',
        round(v_base / 24.0, 6), round(v_ref / 24.0, 6),
        1.0, 0, 0
    ) returning * into v_session;

    return jsonb_build_object(
        'success', true,
        'already_active', false,
        'session_id', v_session.id,
        'start_time', v_session.start_time,
        'end_time', v_session.end_time
    );
end;
$$;

create or replace function public.boost_mining_session()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_session public.mining_sessions%rowtype;
    v_rewarded boolean;
    v_base numeric;
    v_ref numeric;
    v_refs integer;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_session
      from public.mining_sessions
     where user_id = v_uid and is_active = true and end_time > now()
     order by created_at desc
     limit 1;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Start a mining session first');
    end if;

    -- Boost is only granted by a verified rewarded-ad completion that happened
    -- during this session. The ad gate already enforces 3 ads / rolling 24h.
    select exists (
        select 1 from public.ad_events
         where user_id = v_uid
           and action = 'boost_mining'
           and status = 'completed'
           and rewarded = true
           and completed_at >= v_session.start_time
           and completed_at > now() - interval '24 hours'
    ) into v_rewarded;

    if not v_rewarded then
        return jsonb_build_object('success', false, 'error', 'Complete the 3 boost ads first');
    end if;

    if v_session.boost_clicks >= 5 then
        return jsonb_build_object(
            'success', true,
            'boost_clicks', v_session.boost_clicks,
            'already_boosted', true
        );
    end if;

    select base_24h, ref_24h into v_base, v_ref from public.mining_base_rates();
    select count(*) into v_refs
      from public.referrals
     where referrer_id = v_uid and status = 'active';

    update public.mining_sessions
       set boost_clicks = 5,
           boost_multiplier = round((v_base + 1.0 + v_refs * v_ref) / greatest(v_base, 0.000001), 2),
           last_boost_click_at = now(),
           updated_at = now()
     where id = v_session.id;

    return jsonb_build_object(
        'success', true,
        'boost_clicks', 5,
        'boost_reward_24h', 1.0,
        'already_boosted', false
    );
end;
$$;

create or replace function public.claim_mining_reward()
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_session public.mining_sessions%rowtype;
    v_base numeric;
    v_ref numeric;
    v_refs integer;
    v_boost numeric;
    v_reward numeric(28, 8);
    v_new_balance numeric(28, 8);
    v_tx text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_session
      from public.mining_sessions
     where user_id = v_uid and is_active = true
     order by created_at desc
     limit 1
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'No active mining session');
    end if;
    if v_session.end_time > now() then
        return jsonb_build_object('success', false, 'error', 'Session has not finished yet');
    end if;

    select base_24h, ref_24h into v_base, v_ref from public.mining_base_rates();
    select count(*) into v_refs
      from public.referrals
     where referrer_id = v_uid and status = 'active';

    v_boost := case when v_session.boost_clicks >= 5 then 1.0
                    else round(v_session.boost_clicks * 0.2, 8) end;
    v_reward := round(v_base + v_boost + (v_refs * v_ref), 8);

    v_new_balance := private.apply_balance_delta(
        v_uid, 'dcoin', v_reward, v_reward,
        'mining_claim', v_session.id, 'mine:' || v_session.id, v_uid
    );

    update public.mining_sessions
       set is_active = false,
           current_session_mined = 0,
           total_mined_lifetime = total_mined_lifetime + v_reward,
           locked_mined_balance = locked_mined_balance + v_reward,
           last_claim_time = now(),
           consecutive_days = consecutive_days + 1,
           updated_at = now()
     where id = v_session.id;

    update public.profiles
       set locked_mined_balance = coalesce(locked_mined_balance, 0) + v_reward,
           updated_at = now()
     where id = v_uid;

    v_tx := 'tx_mine_' || gen_random_uuid();
    insert into public.transactions (
        id, user_id, type, symbol, amount, network, hash, status, created_at
    ) values (
        v_tx, v_uid, 'mine', 'DCOIN', v_reward, 'dcoine',
        '0x' || md5(random()::text || clock_timestamp()::text), 'completed', now()
    );

    return jsonb_build_object(
        'success', true,
        'claimed_amount', v_reward,
        'balance', v_new_balance,
        'transaction_id', v_tx
    );
end;
$$;

revoke all on function public.start_mining_session() from public, anon;
revoke all on function public.boost_mining_session() from public, anon;
revoke all on function public.claim_mining_reward() from public, anon;
grant execute on function public.start_mining_session() to authenticated;
grant execute on function public.boost_mining_session() to authenticated;
grant execute on function public.claim_mining_reward() to authenticated;

-- ------------------------------------------------------------------------------
-- 7. SWAP SETTLEMENT (server-priced)
-- ------------------------------------------------------------------------------
create or replace function public.execute_swap(
    p_from_token text,
    p_to_token text,
    p_from_amount numeric,
    p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_from public.tokens%rowtype;
    v_to public.tokens%rowtype;
    v_from_price numeric;
    v_to_price numeric;
    v_market_from numeric;
    v_market_to numeric;
    v_fee_pct numeric := 0.15;
    v_discount numeric := 0;
    v_fee numeric;
    v_output numeric(28, 8);
    v_tx text;
    v_from_balance numeric;
    v_to_balance numeric;
    v_swap_id text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_from_token = p_to_token then
        raise exception 'Choose two different assets';
    end if;
    if p_from_amount is null or p_from_amount <= 0 then
        raise exception 'Amount must be greater than zero';
    end if;

    select * into v_from from public.tokens where id = p_from_token;
    select * into v_to from public.tokens where id = p_to_token;
    if v_from.id is null or v_to.id is null then
        raise exception 'Unknown swap pair';
    end if;
    if v_from.listing_status = 'coming_soon' or v_to.listing_status = 'coming_soon' then
        raise exception 'This asset is not tradable yet';
    end if;

    -- Refresh trusted prices (cached for 2 minutes).
    perform public.refresh_market_prices(false);

    select price_usd into v_market_from from public.market_prices where token_id = v_from.id;
    select price_usd into v_market_to from public.market_prices where token_id = v_to.id;

    v_from_price := case
        when v_from.platform_buy_price_usd > 0 then v_from.platform_buy_price_usd
        when v_market_from is not null and v_market_from > 0 then v_market_from
        when v_from.price_usd > 0 then v_from.price_usd
        else 0 end;
    v_to_price := case
        when v_to.platform_sell_price_usd > 0 then v_to.platform_sell_price_usd
        when v_market_to is not null and v_market_to > 0 then v_market_to
        when v_to.price_usd > 0 then v_to.price_usd
        else 0 end;

    if v_from_price <= 0 or v_to_price <= 0 then
        raise exception 'A trusted market price is not available for this pair';
    end if;

    select coalesce((value ->> 'swapBuyRatePercent')::numeric, 0.15),
           coalesce((value ->> 'discountPercent')::numeric, 0)
      into v_fee_pct, v_discount
      from public.app_content where key = 'commission_config';

    v_fee_pct := coalesce(v_fee_pct, 0.15);
    if v_from.symbol = 'DCOIN' and coalesce(v_discount, 0) > 0 then
        v_fee_pct := v_fee_pct * (1 - v_discount / 100.0);
    end if;

    v_fee := round(p_from_amount * v_fee_pct / 100.0, 8);
    v_output := round(((p_from_amount - v_fee) * v_from_price / v_to_price), 8);
    if v_output <= 0 then
        raise exception 'Swap output is too small';
    end if;

    -- Enforce the platform sell limit for delisted tokens.
    if v_to.listing_status = 'delisted' and v_to.purchase_limit_usd > 0 then
        if (select coalesce(sold_usd, 0) from public.platform_token_stats where token_id = v_to.id)
           + (p_from_amount * v_from_price) > v_to.purchase_limit_usd then
            raise exception 'Platform purchase limit reached for %', v_to.symbol;
        end if;
    end if;

    v_from_balance := private.apply_balance_delta(
        v_uid, v_from.id, -p_from_amount, 0,
        'swap_out', p_idempotency_key, 'swap:' || coalesce(p_idempotency_key, gen_random_uuid()::text) || ':out', v_uid
    );
    v_to_balance := private.apply_balance_delta(
        v_uid, v_to.id, v_output, 0,
        'swap_in', p_idempotency_key, 'swap:' || coalesce(p_idempotency_key, gen_random_uuid()::text) || ':in', v_uid
    );

    -- Fee is retained by the platform (recorded in USD notional).
    if v_fee > 0 then
        perform public.record_platform_swap(v_from.id, 0, v_fee * v_from_price);
        perform public.record_platform_revenue(
            'rev_swap_' || gen_random_uuid(),
            'swap_fees',
            p_idempotency_key,
            round(v_fee * v_from_price, 4),
            v_from.symbol,
            v_fee
        );
    end if;

    v_swap_id := 'swap_' || gen_random_uuid();
    v_tx := '0x' || md5(random()::text || clock_timestamp()::text);
    insert into public.swap_trades (
        id, user_id, from_token, to_token, from_amount, to_amount,
        execution_rate, slippage_percent, protocol_fee_usd, tx_hash, network, status
    ) values (
        v_swap_id, v_uid, v_from.id, v_to.id, p_from_amount, v_output,
        round(v_from_price / v_to_price, 8), 0.5, round(v_fee * v_from_price, 4),
        v_tx, v_from.network, 'completed'
    );

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, status, fee, metadata, created_at
    ) values (
        v_uid, 'swap', v_from.symbol, p_from_amount, v_from.network, v_tx, 'completed', v_fee,
        jsonb_build_object('to_token', v_to.id, 'to_amount', v_output, 'swap_id', v_swap_id),
        now()
    );

    return jsonb_build_object(
        'success', true,
        'swap_id', v_swap_id,
        'tx_hash', v_tx,
        'from_token', v_from.id,
        'to_token', v_to.id,
        'from_amount', p_from_amount,
        'to_amount', v_output,
        'fee_amount', v_fee,
        'fee_percent', v_fee_pct,
        'from_balance', v_from_balance,
        'to_balance', v_to_balance
    );
end;
$$;

revoke all on function public.execute_swap(text, text, numeric, text) from public, anon;
grant execute on function public.execute_swap(text, text, numeric, text) to authenticated;

-- ------------------------------------------------------------------------------
-- 8. DEPOSITS / WITHDRAWALS
-- ------------------------------------------------------------------------------
-- The client scans the chain and reports a confirmed credit. The unique claim
-- key makes a transaction hash impossible to credit twice, across devices.
create table if not exists public.deposit_claims (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references public.profiles(id) on delete cascade,
    token_id text not null references public.tokens(id) on delete cascade,
    network text not null,
    tx_hash text not null,
    amount numeric(28, 8) not null,
    source text not null default 'chain_scan',
    created_at timestamptz not null default now(),
    unique (network, token_id, tx_hash)
);

alter table public.deposit_claims enable row level security;
drop policy if exists "Users read own deposit claims" on public.deposit_claims;
create policy "Users read own deposit claims" on public.deposit_claims for select
    using (auth.uid()::text = user_id or public.is_admin());
revoke insert, update, delete on public.deposit_claims from anon, authenticated;
grant select on public.deposit_claims to authenticated;

create or replace function public.credit_deposit(
    p_token_id text,
    p_amount numeric,
    p_tx_hash text,
    p_network text default 'dcoine'
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_balance numeric(28, 8);
    v_symbol text;
    v_claim public.deposit_claims%rowtype;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
        raise exception 'Invalid deposit amount';
    end if;
    if coalesce(p_tx_hash, '') = '' then
        raise exception 'A transaction reference is required';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;

    select * into v_claim
      from public.deposit_claims
     where network = p_network and token_id = p_token_id and tx_hash = p_tx_hash;

    if found then
        select balance into v_balance
          from public.user_balances
         where user_id = v_uid and token_id = p_token_id;
        return jsonb_build_object(
            'success', true,
            'already_credited', true,
            'balance', coalesce(v_balance, 0)
        );
    end if;

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, p_amount, 0,
        'deposit', p_tx_hash,
        'deposit:' || p_network || ':' || p_token_id || ':' || p_tx_hash,
        v_uid
    );

    insert into public.deposit_claims (user_id, token_id, network, tx_hash, amount)
    values (v_uid, p_token_id, p_network, p_tx_hash, p_amount);

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, status, created_at
    ) values (
        v_uid, 'deposit', v_symbol, p_amount, p_network, p_tx_hash, 'completed', now()
    );

    return jsonb_build_object(
        'success', true,
        'already_credited', false,
        'balance', v_balance
    );
exception
    when unique_violation then
        select balance into v_balance
          from public.user_balances where user_id = v_uid and token_id = p_token_id;
        return jsonb_build_object(
            'success', true,
            'already_credited', true,
            'balance', coalesce(v_balance, 0)
        );
end;
$$;

create or replace function public.debit_withdrawal(
    p_token_id text,
    p_amount numeric,
    p_network text,
    p_address text,
    p_tx_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_balance numeric(28, 8);
    v_symbol text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Invalid withdrawal amount';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'withdrawal', p_tx_hash,
        'withdraw:' || coalesce(p_tx_hash, gen_random_uuid()::text),
        v_uid
    );

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, to_address, status, created_at
    ) values (
        v_uid, 'withdraw', v_symbol, p_amount, p_network, p_tx_hash,
        p_address, 'completed', now()
    );

    return jsonb_build_object('success', true, 'balance', v_balance);
end;
$$;

revoke all on function public.credit_deposit(text, numeric, text, text) from public, anon;
revoke all on function public.debit_withdrawal(text, numeric, text, text, text) from public, anon;
grant execute on function public.credit_deposit(text, numeric, text, text) to authenticated;
grant execute on function public.debit_withdrawal(text, numeric, text, text, text) to authenticated;

-- ------------------------------------------------------------------------------
-- 9. P2P ESCROW (database-backed)
-- ------------------------------------------------------------------------------
create table if not exists public.p2p_balances (
    user_id text not null references public.profiles(id) on delete cascade,
    token_id text not null references public.tokens(id) on delete cascade,
    amount numeric(28, 8) not null default 0,
    updated_at timestamptz not null default now(),
    primary key (user_id, token_id)
);

alter table public.p2p_balances enable row level security;
drop policy if exists "Users read own p2p balances" on public.p2p_balances;
create policy "Users read own p2p balances" on public.p2p_balances for select
    using (auth.uid()::text = user_id or public.is_admin());
revoke insert, update, delete on public.p2p_balances from anon, authenticated;
grant select on public.p2p_balances to authenticated;

create table if not exists public.p2p_trade_escrow (
    trade_id text primary key,
    seller_id text not null references public.profiles(id) on delete cascade,
    buyer_id text references public.profiles(id) on delete set null,
    token_id text not null references public.tokens(id) on delete cascade,
    gross_amount numeric(28, 8) not null,
    fee_amount numeric(28, 8) not null default 0,
    net_amount numeric(28, 8) not null,
    status text not null default 'locked' check (status in ('locked', 'released', 'refunded')),
    created_at timestamptz not null default now(),
    settled_at timestamptz
);

alter table public.p2p_trade_escrow enable row level security;
drop policy if exists "Participants read p2p escrow" on public.p2p_trade_escrow;
create policy "Participants read p2p escrow" on public.p2p_trade_escrow for select
    using (auth.uid()::text in (seller_id, buyer_id) or public.is_admin());
revoke insert, update, delete on public.p2p_trade_escrow from anon, authenticated;
grant select on public.p2p_trade_escrow to authenticated;

-- Spot -> P2P escrow (reservation moves, ledger is debited).
create or replace function public.p2p_move_to_escrow(p_token_id text, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_balance numeric(28, 8);
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Amount must be greater than zero';
    end if;

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0, 'p2p_escrow_in', null, null, v_uid
    );

    insert into public.p2p_balances (user_id, token_id, amount, updated_at)
    values (v_uid, p_token_id, p_amount, now())
    on conflict (user_id, token_id) do update
        set amount = public.p2p_balances.amount + excluded.amount,
            updated_at = now();

    return jsonb_build_object(
        'success', true,
        'spot_balance', v_balance,
        'escrow_balance', (select amount from public.p2p_balances
                            where user_id = v_uid and token_id = p_token_id)
    );
end;
$$;

-- P2P escrow -> spot (release a reservation back to the ledger).
create or replace function public.p2p_move_from_escrow(p_token_id text, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_escrow numeric(28, 8);
    v_balance numeric(28, 8);
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Amount must be greater than zero';
    end if;

    select amount into v_escrow
      from public.p2p_balances
     where user_id = v_uid and token_id = p_token_id
     for update;

    if coalesce(v_escrow, 0) + 0.00000001 < p_amount then
        raise exception 'Insufficient P2P escrow balance';
    end if;

    update public.p2p_balances
       set amount = amount - p_amount,
           updated_at = now()
     where user_id = v_uid and token_id = p_token_id;

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, p_amount, 0, 'p2p_escrow_out', null, null, v_uid
    );

    return jsonb_build_object(
        'success', true,
        'spot_balance', v_balance,
        'escrow_balance', (select amount from public.p2p_balances
                            where user_id = v_uid and token_id = p_token_id)
    );
end;
$$;

-- Lock the seller's segregated escrow for a trade. Caller supplies the trade id
-- the client is about to create; unique trade_id makes this idempotent.
-- Older deployments created a 6-argument version; drop it before replacing.
drop function if exists public.p2p_lock_escrow(text, text, text, numeric, numeric, numeric);
create or replace function public.p2p_lock_escrow(
    p_trade_id text,
    p_seller_id text,
    p_buyer_id text,
    p_token_id text,
    p_gross numeric,
    p_fee numeric,
    p_net numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_escrow numeric(28, 8);
    v_existing public.p2p_trade_escrow%rowtype;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_buyer_id is null or p_seller_id is null or p_buyer_id = p_seller_id then
        raise exception 'Invalid trade participants';
    end if;
    if v_uid not in (p_buyer_id, p_seller_id) and not public.is_admin() then
        raise exception 'Not a trade participant';
    end if;
    if p_gross is null or p_gross <= 0 or p_net < 0 or p_net > p_gross then
        raise exception 'Invalid escrow amounts';
    end if;

    select * into v_existing from public.p2p_trade_escrow where trade_id = p_trade_id;
    if found then
        return jsonb_build_object('success', true, 'already_locked', true, 'status', v_existing.status);
    end if;

    select amount into v_escrow
      from public.p2p_balances
     where user_id = p_seller_id and token_id = p_token_id
     for update;

    if coalesce(v_escrow, 0) + 0.00000001 < p_gross then
        raise exception 'Seller P2P escrow is not funded enough';
    end if;

    update public.p2p_balances
       set amount = amount - p_gross, updated_at = now()
     where user_id = p_seller_id and token_id = p_token_id;

    insert into public.p2p_trade_escrow (
        trade_id, seller_id, buyer_id, token_id, gross_amount, fee_amount, net_amount, status
    ) values (
        p_trade_id, p_seller_id, p_buyer_id, p_token_id, p_gross, coalesce(p_fee, 0), p_net, 'locked'
    );

    return jsonb_build_object('success', true, 'already_locked', false, 'status', 'locked');
end;
$$;

create or replace function public.p2p_release_trade(p_trade_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_escrow public.p2p_trade_escrow%rowtype;
    v_balance numeric(28, 8);
    v_symbol text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_escrow from public.p2p_trade_escrow where trade_id = p_trade_id for update;
    if not found then
        raise exception 'Escrow not found';
    end if;
    if v_escrow.status = 'released' then
        return jsonb_build_object('success', true, 'already_released', true);
    end if;
    if v_escrow.status <> 'locked' then
        raise exception 'Escrow is %', v_escrow.status;
    end if;
    if v_uid not in (v_escrow.seller_id, v_escrow.buyer_id) and not public.is_admin() then
        raise exception 'Not a trade participant';
    end if;
    if v_escrow.buyer_id is null then
        raise exception 'Buyer is not recorded for this escrow';
    end if;

    v_balance := private.apply_balance_delta(
        v_escrow.buyer_id, v_escrow.token_id, v_escrow.net_amount, 0,
        'p2p_release', p_trade_id, 'p2p:' || p_trade_id || ':buyer', v_uid
    );

    update public.p2p_trade_escrow
       set status = 'released', settled_at = now()
     where trade_id = p_trade_id;

    select symbol into v_symbol from public.tokens where id = v_escrow.token_id;

    if v_escrow.fee_amount > 0 then
        insert into public.platform_revenue (
            id, source_type, reference_id, amount_usd, asset_symbol, asset_amount
        ) values (
            'rev_p2p_' || gen_random_uuid(), 'p2p_fees', p_trade_id,
            0, v_symbol, v_escrow.fee_amount
        );
    end if;

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, status, metadata, created_at
    ) values (
        v_escrow.buyer_id, 'p2p_buy', v_symbol, v_escrow.net_amount, 'dcoine',
        'p2p:' || p_trade_id, 'completed',
        jsonb_build_object('trade_id', p_trade_id, 'seller', v_escrow.seller_id),
        now()
    );

    return jsonb_build_object('success', true, 'buyer_balance', v_balance);
end;
$$;

create or replace function public.p2p_refund_trade(p_trade_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_escrow public.p2p_trade_escrow%rowtype;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_escrow from public.p2p_trade_escrow where trade_id = p_trade_id for update;
    if not found then
        raise exception 'Escrow not found';
    end if;
    if v_escrow.status = 'refunded' then
        return jsonb_build_object('success', true, 'already_refunded', true);
    end if;
    if v_escrow.status <> 'locked' then
        raise exception 'Escrow is %', v_escrow.status;
    end if;
    if v_uid not in (v_escrow.seller_id, v_escrow.buyer_id) and not public.is_admin() then
        raise exception 'Not a trade participant';
    end if;

    insert into public.p2p_balances (user_id, token_id, amount, updated_at)
    values (v_escrow.seller_id, v_escrow.token_id, v_escrow.gross_amount, now())
    on conflict (user_id, token_id) do update
        set amount = public.p2p_balances.amount + excluded.amount,
            updated_at = now();

    update public.p2p_trade_escrow
       set status = 'refunded', settled_at = now()
     where trade_id = p_trade_id;

    return jsonb_build_object('success', true);
end;
$$;

revoke all on function public.p2p_move_to_escrow(text, numeric) from public, anon;
revoke all on function public.p2p_move_from_escrow(text, numeric) from public, anon;
revoke all on function public.p2p_lock_escrow(text, text, text, text, numeric, numeric, numeric) from public, anon;
revoke all on function public.p2p_release_trade(text) from public, anon;
revoke all on function public.p2p_refund_trade(text) from public, anon;
grant execute on function public.p2p_move_to_escrow(text, numeric) to authenticated;
grant execute on function public.p2p_move_from_escrow(text, numeric) to authenticated;
grant execute on function public.p2p_lock_escrow(text, text, text, text, numeric, numeric, numeric) to authenticated;
grant execute on function public.p2p_release_trade(text) to authenticated;
grant execute on function public.p2p_refund_trade(text) to authenticated;

-- ------------------------------------------------------------------------------
-- 10. WALLET PASSWORD HASHES (so unlocks survive a new device)
-- ------------------------------------------------------------------------------
alter table public.wallets add column if not exists password_hash text;
alter table public.wallets add column if not exists password_salt text;
alter table public.wallets add column if not exists password_set_at timestamptz;

-- ------------------------------------------------------------------------------
-- 11. BACKFILL: every catalog token gets a zero row for every profile
-- ------------------------------------------------------------------------------
insert into public.user_balances (user_id, token_id, balance, locked_balance, updated_at)
select p.id, t.id, 0, 0, now()
  from public.profiles p
 cross join public.tokens t
on conflict (user_id, token_id) do nothing;
