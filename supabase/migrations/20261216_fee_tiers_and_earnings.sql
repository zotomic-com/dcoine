-- ============================================================================
-- 20261216 FEE TIERS + PLATFORM EARNINGS
--
-- 1. platform_revenue.amount_usd widened to numeric(30,12) so micro-earnings
--    below $0.0000001 survive (it was numeric(18,4) and rounded to zero).
-- 2. record_platform_revenue accepts the new internal-transfer sources.
-- 3. public.fee_tiers — admin-managed Express / VIP / Normal tiers with chain
--    availability and membership requirements.
-- 4. private.fee_membership_tier / private.fee_quote — trusted membership and
--    fee resolution (used by the client quote RPC and by the money RPCs).
-- 5. get_fee_tiers() + quote_fee() — guest-safe tier list and server quote.
-- 6. send_to_user / debit_withdrawal take an explicit fee tier, charge the fee
--    and record platform revenue; debit_platform_transfer records off-platform
--    transfer earnings.
-- 7. admin_save_fee_tier / admin_delete_fee_tier / admin_fee_tier_overview /
--    admin_earnings_summary — admin management + micro-precision reporting.
--
-- Re-runnable: guarded DDL, upserts and `create or replace` throughout.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. MICRO-EARNING PRECISION
-- ----------------------------------------------------------------------------
do $$
declare
    v_type text;
    v_scale integer;
begin
    select data_type, coalesce(numeric_scale, 0)
      into v_type, v_scale
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'platform_revenue'
       and column_name = 'amount_usd';

    if v_type = 'numeric' and v_scale < 12 then
        alter table public.platform_revenue
            alter column amount_usd type numeric(30, 12);
    end if;
end;
$$;

alter table public.platform_revenue
    alter column amount_usd set default 0;

-- ----------------------------------------------------------------------------
-- 2. REVENUE SOURCE TYPES
-- ----------------------------------------------------------------------------
create or replace function public.record_platform_revenue(
    p_id text,
    p_source_type text,
    p_reference_id text,
    p_amount_usd numeric,
    p_asset_symbol text,
    p_asset_amount numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if p_source_type not in (
        'p2p_fees', 'swap_fees', 'ads_revenue', 'withdrawal_fees',
        'internal_send_fees', 'platform_transfer_fees', 'pool_fees'
    ) then
        raise exception 'Invalid revenue source type: %', p_source_type;
    end if;

    insert into public.platform_revenue (
        id, source_type, reference_id, amount_usd, asset_symbol, asset_amount
    ) values (
        p_id, p_source_type, p_reference_id,
        coalesce(p_amount_usd, 0), p_asset_symbol, coalesce(p_asset_amount, 0)
    )
    on conflict (id) do nothing;
end;
$$;

revoke all on function public.record_platform_revenue(text, text, text, numeric, text, numeric) from public;
grant execute on function public.record_platform_revenue(text, text, text, numeric, text, numeric) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. FEE TIERS
-- ----------------------------------------------------------------------------
create table if not exists public.fee_tiers (
    id text primary key,
    label text not null default '',
    description text not null default '',
    percent_fee numeric(8, 4) not null default 0 check (percent_fee >= 0 and percent_fee <= 100),
    flat_fee_usd numeric(18, 8) not null default 0 check (flat_fee_usd >= 0),
    min_fee_usd numeric(18, 8) not null default 0 check (min_fee_usd >= 0),
    max_fee_usd numeric(18, 8) not null default 0 check (max_fee_usd >= 0),
    speed_label text not null default '',
    eta_label text not null default '',
    requires_membership boolean not null default false,
    membership_tier text not null default 'any'
        check (membership_tier in ('any', 'plus', 'vip')),
    chain_availability jsonb not null default '[]'::jsonb,
    applies_to jsonb not null default '["send","transfer","withdraw"]'::jsonb,
    is_active boolean not null default true,
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists fee_tiers_order_idx on public.fee_tiers (sort_order, created_at);

alter table public.fee_tiers enable row level security;

drop policy if exists "fee tiers public read" on public.fee_tiers;
create policy "fee tiers public read"
    on public.fee_tiers for select
    using (is_active or public.is_admin());

drop policy if exists "fee tiers admin manage" on public.fee_tiers;
create policy "fee tiers admin manage"
    on public.fee_tiers for all
    using (public.is_admin())
    with check (public.is_admin());

grant select on public.fee_tiers to anon, authenticated;

insert into public.fee_tiers (
    id, label, description, percent_fee, flat_fee_usd, min_fee_usd, max_fee_usd,
    speed_label, eta_label, requires_membership, membership_tier,
    chain_availability, applies_to, is_active, sort_order
)
values
(
    'normal', 'Normal', 'Standard queue on every supported chain. Included for all accounts.',
    0.5, 0, 0.10, 0,
    'Standard', '≈ 30 min', false, 'any',
    '[]'::jsonb, '["send","transfer","withdraw"]'::jsonb, true, 0
),
(
    'express', 'Express', 'Priority processing on fast chains. Requires a verified or merchant account.',
    1.0, 0, 0.50, 0,
    'Priority', '≈ 5 min', true, 'plus',
    '["ethereum","bsc","tron","polygon","arbitrum","base","solana"]'::jsonb,
    '["send","transfer","withdraw"]'::jsonb, true, 1
),
(
    'vip', 'VIP', 'Lowest percentage, highest priority. Included with an active Mining Assistant subscription.',
    0.2, 0, 0.05, 0,
    'Instant priority', '≈ 1 min', true, 'vip',
    '["ethereum","bsc","tron","polygon","arbitrum","base","solana","sidra"]'::jsonb,
    '["send","transfer","withdraw"]'::jsonb, true, 2
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 4. MEMBERSHIP + QUOTE HELPERS
-- ----------------------------------------------------------------------------
create or replace function private.fee_membership_tier(p_user_id text)
returns text
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
    v_role text;
    v_kyc text;
    v_merchant boolean;
    v_paid boolean;
begin
    if p_user_id is null then
        return 'standard';
    end if;

    select role, kyc_status, coalesce(is_merchant, false)
      into v_role, v_kyc, v_merchant
      from public.profiles
     where id = p_user_id;

    if v_role = 'admin' then
        return 'vip';
    end if;

    select exists (
        select 1
          from public.mining_assistant_subscriptions s
         where s.user_id = p_user_id
           and s.status = 'active'
           and s.expires_at > now()
           and coalesce(s.is_trial, false) = false
    ) into v_paid;

    if v_paid then
        return 'vip';
    end if;
    if v_merchant or v_kyc = 'approved' then
        return 'plus';
    end if;
    return 'standard';
end;
$$;

revoke all on function private.fee_membership_tier(text) from public;

create or replace function private.fee_quote(
    p_user_id text,
    p_kind text,
    p_token_id text,
    p_amount numeric,
    p_fee_tier text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
    v_tier public.fee_tiers%rowtype;
    v_tier_id text := coalesce(nullif(trim(p_fee_tier), ''), 'normal');
    v_membership text := private.fee_membership_tier(p_user_id);
    v_price numeric := private.token_usd_price(p_token_id);
    v_amount_usd numeric;
    v_fee_usd numeric;
    v_fee_amount numeric;
    v_chains jsonb;
    v_kind text := coalesce(nullif(trim(p_kind), ''), 'send');
    v_rank integer;
begin
    select * into v_tier from public.fee_tiers where id = v_tier_id;
    if v_tier.id is null then
        select * into v_tier from public.fee_tiers where id = 'normal';
    end if;
    if v_tier.id is null then
        return jsonb_build_object(
            'available', true, 'fee_tier', v_tier_id, 'fee_usd', 0,
            'fee_amount', 0, 'percent_fee', 0, 'membership_tier', v_membership,
            'reason', null
        );
    end if;

    v_chains := coalesce(v_tier.chain_availability, '[]'::jsonb);
    v_rank := case v_membership when 'vip' then 3 when 'plus' then 2 else 1 end;

    if not v_tier.is_active then
        return jsonb_build_object(
            'available', false, 'fee_tier', v_tier.id,
            'reason', format('%s is not available right now.', v_tier.label),
            'fee_usd', 0, 'fee_amount', 0, 'percent_fee', v_tier.percent_fee,
            'membership_tier', v_membership
        );
    end if;

    if jsonb_typeof(v_tier.applies_to) = 'array'
       and not (v_tier.applies_to ? v_kind) then
        return jsonb_build_object(
            'available', false, 'fee_tier', v_tier.id,
            'reason', format('%s is not offered for %s.', v_tier.label, v_kind),
            'fee_usd', 0, 'fee_amount', 0, 'percent_fee', v_tier.percent_fee,
            'membership_tier', v_membership
        );
    end if;

    if v_tier.requires_membership then
        if v_tier.membership_tier = 'vip' and v_rank < 3 then
            return jsonb_build_object(
                'available', false, 'fee_tier', v_tier.id,
                'reason', 'VIP fees need an active Mining Assistant subscription.',
                'fee_usd', 0, 'fee_amount', 0, 'percent_fee', v_tier.percent_fee,
                'membership_tier', v_membership
            );
        end if;
        if v_tier.membership_tier = 'plus' and v_rank < 2 then
            return jsonb_build_object(
                'available', false, 'fee_tier', v_tier.id,
                'reason', 'Express fees need a verified identity or merchant account.',
                'fee_usd', 0, 'fee_amount', 0, 'percent_fee', v_tier.percent_fee,
                'membership_tier', v_membership
            );
        end if;
    end if;

    -- price missing: report the tier as available with a zero estimate so the
    -- client can still show the percentage (the money RPC re-checks).
    if v_price is null or v_price <= 0 or p_amount is null or p_amount <= 0 then
        return jsonb_build_object(
            'available', true, 'fee_tier', v_tier.id, 'fee_usd', null,
            'fee_amount', null, 'percent_fee', v_tier.percent_fee,
            'flat_fee_usd', v_tier.flat_fee_usd, 'min_fee_usd', v_tier.min_fee_usd,
            'max_fee_usd', v_tier.max_fee_usd, 'membership_tier', v_membership,
            'chain_availability', v_chains, 'reason', null
        );
    end if;

    v_amount_usd := p_amount * v_price;
    v_fee_usd := round(v_tier.flat_fee_usd + v_amount_usd * v_tier.percent_fee / 100, 12);
    if v_fee_usd < v_tier.min_fee_usd then
        v_fee_usd := v_tier.min_fee_usd;
    end if;
    if v_tier.max_fee_usd > 0 and v_fee_usd > v_tier.max_fee_usd then
        v_fee_usd := v_tier.max_fee_usd;
    end if;
    v_fee_amount := round(v_fee_usd / v_price, 8);

    return jsonb_build_object(
        'available', true,
        'fee_tier', v_tier.id,
        'label', v_tier.label,
        'percent_fee', v_tier.percent_fee,
        'flat_fee_usd', v_tier.flat_fee_usd,
        'min_fee_usd', v_tier.min_fee_usd,
        'max_fee_usd', v_tier.max_fee_usd,
        'fee_usd', v_fee_usd,
        'fee_amount', v_fee_amount,
        'amount_usd', round(v_amount_usd, 12),
        'membership_tier', v_membership,
        'chain_availability', v_chains,
        'reason', null
    );
end;
$$;

revoke all on function private.fee_quote(text, text, text, numeric, text) from public;

-- ----------------------------------------------------------------------------
-- 5. PUBLIC TIER LIST + QUOTE RPC
-- ----------------------------------------------------------------------------
create or replace function public.get_fee_tiers()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_membership text := private.fee_membership_tier(v_uid);
begin
    return jsonb_build_object(
        'membership_tier', v_membership,
        'tiers', coalesce(
            (
                select jsonb_agg(
                           jsonb_build_object(
                               'id', f.id,
                               'label', f.label,
                               'description', f.description,
                               'percent_fee', f.percent_fee,
                               'flat_fee_usd', f.flat_fee_usd,
                               'min_fee_usd', f.min_fee_usd,
                               'max_fee_usd', f.max_fee_usd,
                               'speed_label', f.speed_label,
                               'eta_label', f.eta_label,
                               'requires_membership', f.requires_membership,
                               'membership_tier', f.membership_tier,
                               'chain_availability', f.chain_availability,
                               'applies_to', f.applies_to,
                               'sort_order', f.sort_order
                           ) order by f.sort_order, f.created_at
                       )
                  from public.fee_tiers f
                 where f.is_active
            ),
            '[]'::jsonb
        )
    );
end;
$$;

revoke all on function public.get_fee_tiers() from public;
grant execute on function public.get_fee_tiers() to anon, authenticated;

create or replace function public.quote_fee(
    p_kind text,
    p_token_id text,
    p_amount numeric,
    p_fee_tier text default 'normal'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
begin
    return private.fee_quote(auth.uid()::text, p_kind, p_token_id, p_amount, p_fee_tier);
end;
$$;

revoke all on function public.quote_fee(text, text, numeric, text) from public, anon;
grant execute on function public.quote_fee(text, text, numeric, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. SEND WITH FEE TIER
-- ----------------------------------------------------------------------------
create or replace function public.send_to_user(
    p_recipient text,
    p_token_id text,
    p_amount numeric,
    p_note text default null,
    p_idempotency_key text default null,
    p_fee_tier text default 'normal'
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_lookup text := lower(trim(coalesce(p_recipient, '')));
    v_recipient public.profiles%rowtype;
    v_symbol text;
    v_sender_balance numeric(28, 8);
    v_tx_hash text;
    v_key text := coalesce(nullif(trim(p_idempotency_key), ''), gen_random_uuid()::text);
    v_quote jsonb;
    v_fee_amount numeric := 0;
    v_fee_usd numeric := 0;
    v_price numeric;
    v_fee_tier_id text := coalesce(nullif(trim(p_fee_tier), ''), 'normal');
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if v_lookup = '' then
        raise exception 'Enter a recipient username, email, referral code or account id';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Amount must be greater than zero';
    end if;

    select * into v_recipient
      from public.profiles
     where id = v_lookup
        or lower(username) = v_lookup
        or lower(email) = v_lookup
        or lower(referral_code) = v_lookup
     limit 1;

    if v_recipient.id is null then
        raise exception 'No Dcoine account matches "%"', trim(p_recipient);
    end if;
    if v_recipient.id = v_uid then
        raise exception 'You cannot send funds to your own account';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;
    if upper(v_symbol) = 'DCOIN' then
        raise exception 'DCOIN (DC) is locked and cannot be transferred to another account';
    end if;

    perform private.assert_min_usd(p_token_id, p_amount, 0.01, 'send');

    v_quote := private.fee_quote(v_uid, 'send', p_token_id, p_amount, v_fee_tier_id);
    if not coalesce((v_quote ->> 'available')::boolean, false) then
        raise exception '%', coalesce(v_quote ->> 'reason', 'That fee type is not available for this transfer.');
    end if;
    v_fee_amount := coalesce((v_quote ->> 'fee_amount')::numeric, 0);
    v_fee_usd := coalesce((v_quote ->> 'fee_usd')::numeric, 0);
    v_fee_tier_id := coalesce(v_quote ->> 'fee_tier', v_fee_tier_id);

    v_sender_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'send_out', v_recipient.id, 'send:' || v_key || ':out', v_uid
    );

    if v_fee_amount > 0 then
        v_sender_balance := private.apply_balance_delta(
            v_uid, p_token_id, -v_fee_amount, 0,
            'send_fee', v_recipient.id, 'send:' || v_key || ':fee', v_uid
        );
        perform public.record_platform_revenue(
            'rev_send_' || substr(md5(v_key), 1, 24),
            'internal_send_fees',
            v_key,
            v_fee_usd,
            v_symbol,
            v_fee_amount
        );
    end if;

    perform private.apply_balance_delta(
        v_recipient.id, p_token_id, p_amount, 0,
        'send_in', v_uid, 'send:' || v_key || ':in', v_uid
    );

    v_tx_hash := 'send_' || substr(md5(v_key), 1, 20);

    insert into public.transactions (
        user_id, type, symbol, amount, fiat_value, network, hash, from_address, to_address,
        status, fee, fee_tier, metadata, direction, chain, note, created_at
    ) values (
        v_uid, 'send', v_symbol, p_amount,
        null,
        'dcoine', v_tx_hash,
        v_uid, v_recipient.id, 'completed', v_fee_amount, v_fee_tier_id,
        jsonb_build_object(
            'recipient_id', v_recipient.id,
            'recipient_username', v_recipient.username,
            'note', nullif(trim(coalesce(p_note, '')), ''),
            'fee_usd', v_fee_usd,
            'fee_tier', v_fee_tier_id
        ),
        'out', 'dcoine', nullif(trim(coalesce(p_note, '')), ''), now()
    );

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, from_address, to_address,
        status, fee, metadata, direction, chain, note, created_at
    ) values (
        v_recipient.id, 'receive', v_symbol, p_amount, 'dcoine', v_tx_hash,
        v_uid, v_recipient.id, 'completed', 0,
        jsonb_build_object(
            'sender_id', v_uid,
            'note', nullif(trim(coalesce(p_note, '')), '')
        ),
        'in', 'dcoine', nullif(trim(coalesce(p_note, '')), ''), now()
    );

    return jsonb_build_object(
        'success', true,
        'recipient_id', v_recipient.id,
        'recipient_username', v_recipient.username,
        'balance', v_sender_balance,
        'tx_hash', v_tx_hash,
        'fee_tier', v_fee_tier_id,
        'fee_amount', v_fee_amount,
        'fee_usd', v_fee_usd
    );
end;
$$;

revoke all on function public.send_to_user(text, text, numeric, text, text, text) from public, anon;
grant execute on function public.send_to_user(text, text, numeric, text, text, text) to authenticated, service_role;

-- Remove the fee-free legacy overload so every send charges its selected tier.
drop function if exists public.send_to_user(text, text, numeric, text, text);

-- ----------------------------------------------------------------------------
-- 7. WITHDRAWAL WITH FEE TIER
-- ----------------------------------------------------------------------------
create or replace function public.debit_withdrawal(
    p_token_id text,
    p_amount numeric,
    p_network text,
    p_address text,
    p_tx_hash text,
    p_fee_tier text default 'normal'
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
    v_quote jsonb;
    v_fee_amount numeric := 0;
    v_fee_usd numeric := 0;
    v_fee_tier_id text := coalesce(nullif(trim(p_fee_tier), ''), 'normal');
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
    if upper(v_symbol) = 'DCOIN' then
        raise exception 'DCOIN (DC) is locked and cannot be withdrawn or transferred';
    end if;

    perform private.assert_min_usd(p_token_id, p_amount, 5, 'withdrawal');

    v_quote := private.fee_quote(v_uid, 'withdraw', p_token_id, p_amount, v_fee_tier_id);
    if not coalesce((v_quote ->> 'available')::boolean, false) then
        raise exception '%', coalesce(v_quote ->> 'reason', 'That fee type is not available for this withdrawal.');
    end if;
    v_fee_amount := coalesce((v_quote ->> 'fee_amount')::numeric, 0);
    v_fee_usd := coalesce((v_quote ->> 'fee_usd')::numeric, 0);
    v_fee_tier_id := coalesce(v_quote ->> 'fee_tier', v_fee_tier_id);

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'withdrawal', p_tx_hash,
        'withdraw:' || coalesce(p_tx_hash, gen_random_uuid()::text),
        v_uid
    );

    if v_fee_amount > 0 then
        v_balance := private.apply_balance_delta(
            v_uid, p_token_id, -v_fee_amount, 0,
            'withdrawal_fee', p_tx_hash,
            'withdrawfee:' || coalesce(p_tx_hash, gen_random_uuid()::text),
            v_uid
        );
        perform public.record_platform_revenue(
            'rev_wd_' || substr(md5(coalesce(p_tx_hash, gen_random_uuid()::text) || v_fee_tier_id), 1, 24),
            'withdrawal_fees',
            p_tx_hash,
            v_fee_usd,
            v_symbol,
            v_fee_amount
        );
    end if;

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, to_address, status, fee,
        fee_tier, metadata, direction, chain, created_at
    ) values (
        v_uid, 'withdraw', v_symbol, p_amount, p_network, p_tx_hash, p_address,
        'completed', v_fee_amount, v_fee_tier_id,
        jsonb_build_object('fee_usd', v_fee_usd, 'fee_tier', v_fee_tier_id),
        'out', p_network, now()
    );

    return jsonb_build_object(
        'success', true,
        'balance', v_balance,
        'fee_tier', v_fee_tier_id,
        'fee_amount', v_fee_amount,
        'fee_usd', v_fee_usd
    );
end;
$$;

revoke all on function public.debit_withdrawal(text, numeric, text, text, text, text) from public, anon;
grant execute on function public.debit_withdrawal(text, numeric, text, text, text, text) to authenticated, service_role;

drop function if exists public.debit_withdrawal(text, numeric, text, text, text);

-- ----------------------------------------------------------------------------
-- 8. OFF-PLATFORM TRANSFER (platform → another platform / external wallet)
-- ----------------------------------------------------------------------------
create or replace function public.debit_platform_transfer(
    p_token_id text,
    p_amount numeric,
    p_network text,
    p_address text,
    p_reference text,
    p_fee_tier text default 'normal'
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
    v_quote jsonb;
    v_fee_amount numeric := 0;
    v_fee_usd numeric := 0;
    v_fee_tier_id text := coalesce(nullif(trim(p_fee_tier), ''), 'normal');
    v_ref text := coalesce(nullif(trim(p_reference), ''), gen_random_uuid()::text);
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Invalid transfer amount';
    end if;
    if coalesce(trim(p_address), '') = '' then
        raise exception 'Enter the destination address';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;

    perform private.assert_min_usd(p_token_id, p_amount, 5, 'transfer');

    v_quote := private.fee_quote(v_uid, 'transfer', p_token_id, p_amount, v_fee_tier_id);
    if not coalesce((v_quote ->> 'available')::boolean, false) then
        raise exception '%', coalesce(v_quote ->> 'reason', 'That fee type is not available for this transfer.');
    end if;
    v_fee_amount := coalesce((v_quote ->> 'fee_amount')::numeric, 0);
    v_fee_usd := coalesce((v_quote ->> 'fee_usd')::numeric, 0);
    v_fee_tier_id := coalesce(v_quote ->> 'fee_tier', v_fee_tier_id);

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'platform_transfer', v_ref,
        'transfer:' || v_ref, v_uid
    );

    if v_fee_amount > 0 then
        v_balance := private.apply_balance_delta(
            v_uid, p_token_id, -v_fee_amount, 0,
            'platform_transfer_fee', v_ref,
            'transferfee:' || v_ref, v_uid
        );
        perform public.record_platform_revenue(
            'rev_tr_' || substr(md5(v_ref || v_fee_tier_id), 1, 24),
            'platform_transfer_fees',
            v_ref,
            v_fee_usd,
            v_symbol,
            v_fee_amount
        );
    end if;

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, to_address, status, fee,
        fee_tier, metadata, direction, chain, created_at
    ) values (
        v_uid, 'transfer', v_symbol, p_amount, p_network, v_ref, p_address,
        'completed', v_fee_amount, v_fee_tier_id,
        jsonb_build_object('fee_usd', v_fee_usd, 'fee_tier', v_fee_tier_id),
        'out', p_network, now()
    );

    return jsonb_build_object(
        'success', true,
        'balance', v_balance,
        'fee_tier', v_fee_tier_id,
        'fee_amount', v_fee_amount,
        'fee_usd', v_fee_usd
    );
end;
$$;

revoke all on function public.debit_platform_transfer(text, numeric, text, text, text, text) from public, anon;
grant execute on function public.debit_platform_transfer(text, numeric, text, text, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 9. ADMIN: FEE TIER CRUD
-- ----------------------------------------------------------------------------
create or replace function public.admin_save_fee_tier(p_tier jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id text := lower(regexp_replace(trim(coalesce(p_tier ->> 'id', '')), '[^a-z0-9_]+', '_', 'g'));
    v_label text := left(trim(coalesce(p_tier ->> 'label', '')), 60);
    v_desc text := left(coalesce(p_tier ->> 'description', ''), 400);
    v_percent numeric := coalesce((p_tier ->> 'percent_fee')::numeric, 0);
    v_flat numeric := coalesce((p_tier ->> 'flat_fee_usd')::numeric, 0);
    v_min numeric := coalesce((p_tier ->> 'min_fee_usd')::numeric, 0);
    v_max numeric := coalesce((p_tier ->> 'max_fee_usd')::numeric, 0);
    v_speed text := left(trim(coalesce(p_tier ->> 'speed_label', '')), 40);
    v_eta text := left(trim(coalesce(p_tier ->> 'eta_label', '')), 40);
    v_requires boolean := coalesce((p_tier ->> 'requires_membership')::boolean, false);
    v_member_tier text := coalesce(nullif(trim(p_tier ->> 'membership_tier'), ''), 'any');
    v_chains jsonb := coalesce(p_tier -> 'chain_availability', '[]'::jsonb);
    v_applies jsonb := coalesce(p_tier -> 'applies_to', '["send","transfer","withdraw"]'::jsonb);
    v_active boolean := coalesce((p_tier ->> 'is_active')::boolean, true);
    v_sort integer := coalesce((p_tier ->> 'sort_order')::int, 0);
    v_row public.fee_tiers%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_id = '' then
        return jsonb_build_object('success', false, 'error', 'Give the fee type an id (letters, numbers, underscore).');
    end if;
    if v_label = '' then
        return jsonb_build_object('success', false, 'error', 'Give the fee type a label.');
    end if;
    if v_percent < 0 or v_percent > 100 then
        return jsonb_build_object('success', false, 'error', 'Percent fee must be between 0 and 100.');
    end if;
    if v_flat < 0 or v_min < 0 or v_max < 0 then
        return jsonb_build_object('success', false, 'error', 'Fees cannot be negative.');
    end if;
    if v_max > 0 and v_max < v_min then
        return jsonb_build_object('success', false, 'error', 'Maximum fee must be at least the minimum fee.');
    end if;
    if v_member_tier not in ('any', 'plus', 'vip') then
        return jsonb_build_object('success', false, 'error', 'Membership requirement must be any, plus or vip.');
    end if;
    if jsonb_typeof(v_chains) <> 'array' then
        return jsonb_build_object('success', false, 'error', 'Chain availability must be a list of chain ids (empty = all chains).');
    end if;
    if jsonb_typeof(v_applies) <> 'array' then
        return jsonb_build_object('success', false, 'error', 'Applies-to must be a list of actions.');
    end if;

    insert into public.fee_tiers (
        id, label, description, percent_fee, flat_fee_usd, min_fee_usd, max_fee_usd,
        speed_label, eta_label, requires_membership, membership_tier,
        chain_availability, applies_to, is_active, sort_order, updated_at
    ) values (
        v_id, v_label, v_desc, v_percent, v_flat, v_min, v_max,
        v_speed, v_eta, v_requires, v_member_tier,
        v_chains, v_applies, v_active, v_sort, now()
    )
    on conflict (id) do update
       set label = excluded.label,
           description = excluded.description,
           percent_fee = excluded.percent_fee,
           flat_fee_usd = excluded.flat_fee_usd,
           min_fee_usd = excluded.min_fee_usd,
           max_fee_usd = excluded.max_fee_usd,
           speed_label = excluded.speed_label,
           eta_label = excluded.eta_label,
           requires_membership = excluded.requires_membership,
           membership_tier = excluded.membership_tier,
           chain_availability = excluded.chain_availability,
           applies_to = excluded.applies_to,
           is_active = excluded.is_active,
           sort_order = excluded.sort_order,
           updated_at = now()
    returning * into v_row;

    return jsonb_build_object('success', true, 'tier', to_jsonb(v_row));
end;
$$;

create or replace function public.admin_delete_fee_tier(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_count integer;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    select count(*) into v_count from public.fee_tiers;
    if v_count <= 1 then
        return jsonb_build_object('success', false, 'error', 'Keep at least one fee type.');
    end if;
    if p_id = 'normal' then
        return jsonb_build_object('success', false, 'error', 'The Normal fee type is the fallback and cannot be deleted.');
    end if;
    delete from public.fee_tiers where id = p_id;
    return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_fee_tier_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    return jsonb_build_object(
        'tiers', coalesce(
            (
                select jsonb_agg(to_jsonb(f) order by f.sort_order, f.created_at)
                  from public.fee_tiers f
            ),
            '[]'::jsonb
        ),
        'membership', jsonb_build_object(
            'vip', (select count(*) from public.profiles p where private.fee_membership_tier(p.id) = 'vip'),
            'plus', (select count(*) from public.profiles p where private.fee_membership_tier(p.id) = 'plus'),
            'standard', (select count(*) from public.profiles p where private.fee_membership_tier(p.id) = 'standard')
        )
    );
end;
$$;

revoke all on function public.admin_save_fee_tier(jsonb) from public, anon;
revoke all on function public.admin_delete_fee_tier(text) from public, anon;
revoke all on function public.admin_fee_tier_overview() from public, anon;
grant execute on function public.admin_save_fee_tier(jsonb) to authenticated;
grant execute on function public.admin_delete_fee_tier(text) to authenticated;
grant execute on function public.admin_fee_tier_overview() to authenticated;

-- ----------------------------------------------------------------------------
-- 10. ADMIN: EARNINGS REPORT (full precision, per source)
-- ----------------------------------------------------------------------------
create or replace function public.admin_earnings_summary(p_days integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_days integer := greatest(1, least(coalesce(p_days, 30), 3650));
    v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 3650)));
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    return jsonb_build_object(
        'since', v_since,
        'days', v_days,
        'totals', coalesce(
            (
                select jsonb_agg(
                           jsonb_build_object(
                               'source_type', s.source_type,
                               'amount_usd', s.amount_usd,
                               'count', s.row_count
                           ) order by s.source_type
                       )
                  from (
                      select source_type,
                             sum(amount_usd)::numeric(30, 12) as amount_usd,
                             count(*) as row_count
                        from public.platform_revenue
                       where created_at >= v_since
                       group by source_type
                  ) s
            ),
            '[]'::jsonb
        ),
        'recent', coalesce(
            (
                select jsonb_agg(
                           jsonb_build_object(
                               'id', r.id,
                               'source_type', r.source_type,
                               'reference_id', r.reference_id,
                               'amount_usd', r.amount_usd,
                               'asset_symbol', r.asset_symbol,
                               'asset_amount', r.asset_amount,
                               'is_swept_to_treasury', r.is_swept_to_treasury,
                               'created_at', r.created_at
                           ) order by r.created_at desc
                       )
                  from (
                      select * from public.platform_revenue
                       order by created_at desc
                       limit 200
                  ) r
            ),
            '[]'::jsonb
        ),
        'lifetime', coalesce(
            (select sum(amount_usd)::numeric(30, 12) from public.platform_revenue),
            0
        ),
        'micro_earnings', coalesce(
            (
                select sum(amount_usd)::numeric(30, 12)
                  from public.platform_revenue
                 where amount_usd > 0 and amount_usd < 0.0000001
            ),
            0
        )
    );
end;
$$;

revoke all on function public.admin_earnings_summary(integer) from public, anon;
grant execute on function public.admin_earnings_summary(integer) to authenticated;
