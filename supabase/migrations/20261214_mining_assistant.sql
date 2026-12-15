-- Mining Assistant
-- Paid auto-claim assistant: admin-managed plans (trial / weekly / monthly /
-- annual), USDT (BEP20) payments with automatic on-chain verification and
-- daily auto-claim of the user's mining session.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Plans
-- ---------------------------------------------------------------------------
create table if not exists public.mining_assistant_plans (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique,
    name text not null,
    description text not null default '',
    duration_days integer not null check (duration_days > 0 and duration_days <= 730),
    first_price_usdt numeric(18, 2) not null default 0 check (first_price_usdt >= 0),
    regular_price_usdt numeric(18, 2) not null default 0 check (regular_price_usdt >= 0),
    is_trial boolean not null default false,
    is_active boolean not null default true,
    badge text not null default '',
    discount_percent numeric(5, 2) not null default 0 check (discount_percent >= 0 and discount_percent <= 100),
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

insert into public.mining_assistant_plans
    (slug, name, description, duration_days, first_price_usdt, regular_price_usdt,
     is_trial, badge, discount_percent, sort_order)
values
    ('trial-3d', '3-Day Free Trial',
     'Try the Mining Assistant free for 3 days. It claims your daily DCOIN and restarts mining automatically.',
     3, 0, 0, true, 'Free trial', 0, 0),
    ('weekly', 'Weekly Assistant',
     'Automatic daily claim + restart for 7 days. First week is discounted, then the regular weekly price applies.',
     7, 1, 5, false, 'Popular', 0, 1),
    ('monthly', 'Monthly Assistant',
     'Hands-free mining for 30 days. Best value for regular miners.',
     30, 15, 20, false, 'Best value', 0, 2),
    ('annual', 'Annual Assistant',
     'A full year of automatic mining, claims and restarts at the lowest monthly cost.',
     365, 180, 240, false, 'Max savings', 0, 3)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Subscriptions / activations
-- ---------------------------------------------------------------------------
create table if not exists public.mining_assistant_subscriptions (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references public.profiles(id) on delete cascade,
    plan_id uuid references public.mining_assistant_plans(id) on delete set null,
    plan_slug text not null default '',
    plan_name text not null default '',
    duration_days integer not null default 0,
    price_usdt numeric(18, 6) not null default 0,
    amount_received_usdt numeric(18, 6),
    is_trial boolean not null default false,
    is_first_purchase boolean not null default false,
    status text not null default 'awaiting_payment'
        check (status in ('awaiting_payment', 'verifying', 'active', 'expired', 'rejected', 'cancelled')),
    chain text not null default 'bsc',
    token_symbol text not null default 'USDT',
    token_contract text not null default '',
    pay_address text not null default '',
    payer_address text,
    tx_hash text,
    block_number bigint,
    confirmations integer not null default 0,
    started_at timestamptz,
    expires_at timestamptz,
    verified_at timestamptz,
    verified_by text,
    rejection_reason text,
    last_auto_claim_at timestamptz,
    auto_claim_count integer not null default 0,
    auto_claimed_total numeric(28, 8) not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create unique index if not exists mining_assistant_subs_tx_unique
    on public.mining_assistant_subscriptions (lower(tx_hash))
    where tx_hash is not null;
create index if not exists mining_assistant_subs_user_idx
    on public.mining_assistant_subscriptions (user_id, created_at desc);
create index if not exists mining_assistant_subs_status_idx
    on public.mining_assistant_subscriptions (status, expires_at);
create index if not exists mining_assistant_subs_plan_idx
    on public.mining_assistant_subscriptions (plan_id);

-- ---------------------------------------------------------------------------
-- 3. Auto-claim log
-- ---------------------------------------------------------------------------
create table if not exists public.mining_assistant_claims (
    id bigserial primary key,
    subscription_id uuid not null references public.mining_assistant_subscriptions(id) on delete cascade,
    user_id text not null,
    claimed_amount numeric(28, 8) not null default 0,
    status text not null default 'claimed',
    detail text,
    created_at timestamptz not null default now()
);

create index if not exists mining_assistant_claims_sub_idx
    on public.mining_assistant_claims (subscription_id, created_at desc);
create index if not exists mining_assistant_claims_user_idx
    on public.mining_assistant_claims (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. RLS
-- ---------------------------------------------------------------------------
alter table public.mining_assistant_plans enable row level security;
alter table public.mining_assistant_subscriptions enable row level security;
alter table public.mining_assistant_claims enable row level security;

drop policy if exists "assistant plans are readable" on public.mining_assistant_plans;
create policy "assistant plans are readable"
    on public.mining_assistant_plans for select
    using (is_active or public.is_admin());

drop policy if exists "assistant plans admin write" on public.mining_assistant_plans;
create policy "assistant plans admin write"
    on public.mining_assistant_plans for all
    using (public.is_admin())
    with check (public.is_admin());

drop policy if exists "assistant subscriptions owner read" on public.mining_assistant_subscriptions;
create policy "assistant subscriptions owner read"
    on public.mining_assistant_subscriptions for select
    using (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "assistant claims owner read" on public.mining_assistant_claims;
create policy "assistant claims owner read"
    on public.mining_assistant_claims for select
    using (user_id = auth.uid()::text or public.is_admin());

-- ---------------------------------------------------------------------------
-- 5. Settings (admin-editable app_content key)
-- ---------------------------------------------------------------------------
insert into public.app_content (key, value, is_public)
values (
    'mining_assistant_settings',
    jsonb_build_object(
        'enabled', true,
        'network', 'bsc',
        'networkLabel', 'BNB Smart Chain (BEP20)',
        'tokenSymbol', 'USDT',
        'tokenContract', '0x55d398326f99059ff775485246999027b3197955',
        'tokenDecimals', 18,
        'payAddress', '0x0bd4bBB7D8B862E82DF4B75109CcAC2E5463B292',
        'minConfirmations', 1,
        'headline', 'Mining Assistant',
        'tagline', 'Let the assistant claim your DCOIN and restart mining every day.',
        'ctaLabel', 'Get Mining Assistant',
        'instructions', 'Send the exact USDT amount on BNB Smart Chain (BEP20) to the address shown, then paste the transaction hash. Activation is automatic once the transfer is confirmed.'
    ),
    true
)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 6. Helpers
-- ---------------------------------------------------------------------------
create or replace function public.ma_effective_price(p_user_id text, p_plan public.mining_assistant_plans)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
    select case
        when exists (
            select 1
              from public.mining_assistant_subscriptions s
             where s.user_id = p_user_id
               and s.plan_id = p_plan.id
               and s.status in ('active', 'expired')
        ) then p_plan.regular_price_usdt
        else p_plan.first_price_usdt
    end;
$$;

create or replace function public.ma_activate_subscription(p_sub_id uuid, p_verified_by text default 'system')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_sub public.mining_assistant_subscriptions%rowtype;
    v_days integer;
begin
    select * into v_sub
      from public.mining_assistant_subscriptions
     where id = p_sub_id
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Subscription not found');
    end if;

    v_days := greatest(1, coalesce(v_sub.duration_days, 1));

    update public.mining_assistant_subscriptions
       set status = 'active',
           started_at = now(),
           expires_at = now() + make_interval(days => v_days),
           verified_at = coalesce(verified_at, now()),
           verified_by = coalesce(verified_by, p_verified_by),
           rejection_reason = null,
           updated_at = now()
     where id = p_sub_id
     returning * into v_sub;

    -- The assistant starts the session immediately, no click required.
    perform set_config(
        'request.jwt.claims',
        jsonb_build_object('sub', v_sub.user_id, 'role', 'authenticated')::text,
        true
    );
    perform public.start_mining_session();

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab, is_read, is_marked)
    values (
        v_sub.user_id,
        'user',
        'Mining Assistant activated',
        format('Your %s assistant is active until %s. Mining is claimed and restarted automatically.',
               coalesce(nullif(v_sub.plan_name, ''), 'Mining'),
               to_char(v_sub.expires_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI UTC')),
        'mining',
        'assistant',
        false,
        false
    );

    return jsonb_build_object(
        'success', true,
        'subscription_id', v_sub.id,
        'status', v_sub.status,
        'started_at', v_sub.started_at,
        'expires_at', v_sub.expires_at
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. User RPCs
-- ---------------------------------------------------------------------------
create or replace function public.get_mining_assistant_state()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_plans jsonb;
    v_active jsonb;
    v_history jsonb;
    v_claims jsonb;
    v_trial_used boolean;
    v_mining record;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    update public.mining_assistant_subscriptions
       set status = 'expired', updated_at = now()
     where user_id = v_uid and status = 'active'
       and expires_at is not null and expires_at <= now();

    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'id', p.id,
                'slug', p.slug,
                'name', p.name,
                'description', p.description,
                'duration_days', p.duration_days,
                'first_price_usdt', p.first_price_usdt,
                'regular_price_usdt', p.regular_price_usdt,
                'price_usdt', public.ma_effective_price(v_uid, p),
                'is_trial', p.is_trial,
                'badge', p.badge,
                'discount_percent', p.discount_percent,
                'sort_order', p.sort_order,
                'available', case
                    when p.is_trial then not exists (
                        select 1 from public.mining_assistant_subscriptions s
                         where s.user_id = v_uid and s.is_trial
                    )
                    else true
                end
            )
            order by p.sort_order, p.duration_days
        ),
        '[]'::jsonb
    )
    into v_plans
    from public.mining_assistant_plans p
    where p.is_active;

    select to_jsonb(s) into v_active
      from public.mining_assistant_subscriptions s
     where s.user_id = v_uid and s.status = 'active' and s.expires_at > now()
     order by s.expires_at desc
     limit 1;

    select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc), '[]'::jsonb)
    into v_history
    from (
        select id, plan_name, plan_slug, duration_days, price_usdt, amount_received_usdt,
               is_trial, status, tx_hash, started_at, expires_at, created_at
          from public.mining_assistant_subscriptions
         where user_id = v_uid
         order by created_at desc
         limit 25
    ) h;

    select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc), '[]'::jsonb)
    into v_claims
    from (
        select id, claimed_amount, status, detail, created_at
          from public.mining_assistant_claims
         where user_id = v_uid
         order by created_at desc
         limit 30
    ) c;

    v_trial_used := exists (
        select 1 from public.mining_assistant_subscriptions s
         where s.user_id = v_uid and s.is_trial
    );

    select is_active, end_time into v_mining
      from public.mining_sessions where user_id = v_uid;

    return jsonb_build_object(
        'plans', v_plans,
        'active', v_active,
        'history', v_history,
        'claims', v_claims,
        'trial_used', v_trial_used,
        'mining_active', coalesce(v_mining.is_active, false) and v_mining.end_time > now(),
        'mining_end_time', v_mining.end_time
    );
end;
$$;

create or replace function public.start_mining_assistant_trial()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_plan public.mining_assistant_plans%rowtype;
    v_sub_id uuid;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    if exists (
        select 1 from public.mining_assistant_subscriptions
         where user_id = v_uid and is_trial
    ) then
        return jsonb_build_object('success', false, 'error', 'The free trial has already been used on this account.');
    end if;

    select * into v_plan
      from public.mining_assistant_plans
     where is_trial and is_active
     order by sort_order, duration_days
     limit 1;

    if not found then
        return jsonb_build_object('success', false, 'error', 'No trial plan is available right now.');
    end if;

    insert into public.mining_assistant_subscriptions (
        user_id, plan_id, plan_slug, plan_name, duration_days, price_usdt,
        amount_received_usdt, is_trial, is_first_purchase, status,
        chain, token_symbol, token_contract, pay_address, verified_at, verified_by
    ) values (
        v_uid, v_plan.id, v_plan.slug, v_plan.name, v_plan.duration_days, 0,
        0, true, true, 'awaiting_payment',
        'bsc', 'USDT', '', '', now(), 'trial'
    ) returning id into v_sub_id;

    return public.ma_activate_subscription(v_sub_id, 'trial');
end;
$$;

create or replace function public.request_mining_assistant_payment(p_plan_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_plan public.mining_assistant_plans%rowtype;
    v_price numeric(18, 6);
    v_first boolean;
    v_settings jsonb;
    v_pay_address text;
    v_contract text;
    v_sub_id uuid;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_plan
      from public.mining_assistant_plans
     where id = p_plan_id and is_active;

    if not found then
        return jsonb_build_object('success', false, 'error', 'That plan is not available.');
    end if;
    if v_plan.is_trial then
        return jsonb_build_object('success', false, 'error', 'The free trial does not need a payment.');
    end if;

    v_price := public.ma_effective_price(v_uid, v_plan);
    v_first := (v_price = v_plan.first_price_usdt);

    select value into v_settings
      from public.app_content where key = 'mining_assistant_settings';

    v_pay_address := coalesce(v_settings ->> 'payAddress', '');
    v_contract := lower(coalesce(v_settings ->> 'tokenContract', ''));

    if v_pay_address = '' or v_contract = '' then
        return jsonb_build_object(
            'success', false,
            'error', 'The assistant payment address is not configured yet. Please contact support.'
        );
    end if;

    insert into public.mining_assistant_subscriptions (
        user_id, plan_id, plan_slug, plan_name, duration_days, price_usdt,
        is_trial, is_first_purchase, status, chain, token_symbol, token_contract, pay_address
    ) values (
        v_uid, v_plan.id, v_plan.slug, v_plan.name, v_plan.duration_days, v_price,
        false, v_first, 'awaiting_payment', 'bsc', 'USDT', v_contract, v_pay_address
    ) returning id into v_sub_id;

    return jsonb_build_object(
        'success', true,
        'subscription_id', v_sub_id,
        'plan_id', v_plan.id,
        'plan_name', v_plan.name,
        'price_usdt', v_price,
        'first_purchase', v_first,
        'duration_days', v_plan.duration_days,
        'network', 'bsc',
        'network_label', coalesce(v_settings ->> 'networkLabel', 'BNB Smart Chain (BEP20)'),
        'token_symbol', 'USDT',
        'token_contract', v_contract,
        'token_decimals', coalesce((v_settings ->> 'tokenDecimals')::int, 18),
        'pay_address', v_pay_address,
        'min_confirmations', coalesce((v_settings ->> 'minConfirmations')::int, 1)
    );
end;
$$;

create or replace function public.submit_mining_assistant_payment(
    p_subscription_id uuid,
    p_tx_hash text,
    p_payer text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_sub public.mining_assistant_subscriptions%rowtype;
    v_hash text := lower(trim(coalesce(p_tx_hash, '')));
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if v_hash !~ '^0x[0-9a-f]{64}$' then
        return jsonb_build_object('success', false, 'error', 'Enter a valid BEP20 transaction hash (0x + 64 hex characters).');
    end if;

    select * into v_sub
      from public.mining_assistant_subscriptions
     where id = p_subscription_id and user_id = v_uid
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Subscription not found.');
    end if;
    if v_sub.status = 'active' then
        return jsonb_build_object('success', true, 'already_active', true);
    end if;
    if v_sub.status not in ('awaiting_payment', 'verifying', 'rejected') then
        return jsonb_build_object('success', false, 'error', 'This subscription can no longer be paid.');
    end if;

    begin
        update public.mining_assistant_subscriptions
           set tx_hash = v_hash,
               payer_address = coalesce(nullif(trim(coalesce(p_payer, '')), ''), payer_address),
               status = 'verifying',
               rejection_reason = null,
               updated_at = now()
         where id = v_sub.id;
    exception when unique_violation then
        return jsonb_build_object('success', false, 'error', 'That transaction hash was already used for another activation.');
    end;

    return jsonb_build_object('success', true, 'subscription_id', v_sub.id, 'status', 'verifying');
end;
$$;

-- Called by the verify-mining-payment edge function (service role) once the
-- on-chain transfer has been checked, or by an admin.
create or replace function public.settle_mining_assistant_payment(
    p_subscription_id uuid,
    p_tx_hash text,
    p_amount numeric,
    p_payer text default null,
    p_block bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_sub public.mining_assistant_subscriptions%rowtype;
begin
    select * into v_sub
      from public.mining_assistant_subscriptions
     where id = p_subscription_id
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Subscription not found.');
    end if;

    if v_sub.status = 'active' then
        return jsonb_build_object('success', true, 'already_active', true, 'expires_at', v_sub.expires_at);
    end if;

    if coalesce(p_amount, 0) + 0.000001 < v_sub.price_usdt then
        update public.mining_assistant_subscriptions
           set status = 'rejected',
               amount_received_usdt = coalesce(p_amount, 0),
               tx_hash = coalesce(nullif(trim(coalesce(p_tx_hash, '')), ''), tx_hash),
               rejection_reason = format('Received %s USDT but the plan costs %s USDT.',
                                         round(coalesce(p_amount, 0), 6), v_sub.price_usdt),
               updated_at = now()
         where id = v_sub.id;

        return jsonb_build_object(
            'success', false,
            'error', format('Underpaid: %s USDT received, %s USDT required.', round(coalesce(p_amount, 0), 6), v_sub.price_usdt)
        );
    end if;

    update public.mining_assistant_subscriptions
       set tx_hash = coalesce(lower(nullif(trim(coalesce(p_tx_hash, '')), '')), tx_hash),
           payer_address = coalesce(nullif(trim(coalesce(p_payer, '')), ''), payer_address),
           amount_received_usdt = coalesce(p_amount, amount_received_usdt),
           block_number = coalesce(p_block, block_number),
           confirmations = greatest(confirmations, 1),
           verified_at = now(),
           verified_by = 'onchain',
           updated_at = now()
     where id = v_sub.id;

    return public.ma_activate_subscription(v_sub.id, 'onchain');
end;
$$;

create or replace function public.mining_assistant_tick()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_sub public.mining_assistant_subscriptions%rowtype;
    v_session public.mining_sessions%rowtype;
    v_claim jsonb;
    v_claimed numeric := 0;
    v_started boolean := false;
    v_has_session boolean := false;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    update public.mining_assistant_subscriptions
       set status = 'expired', updated_at = now()
     where user_id = v_uid and status = 'active'
       and expires_at is not null and expires_at <= now();

    select * into v_sub
      from public.mining_assistant_subscriptions
     where user_id = v_uid and status = 'active' and expires_at > now()
     order by expires_at desc
     limit 1;

    if not found then
        return jsonb_build_object('active', false);
    end if;

    select * into v_session from public.mining_sessions where user_id = v_uid;
    v_has_session := found;

    -- Claim a matured session first (the session row stays is_active until
    -- claimed, so late claims are never lost).
    if v_has_session and v_session.is_active and v_session.end_time is not null and v_session.end_time <= now() then
        v_claim := public.claim_mining_reward();
        if coalesce((v_claim ->> 'success')::boolean, false) then
            v_claimed := coalesce((v_claim ->> 'claimed_amount')::numeric, 0);
            insert into public.mining_assistant_claims
                (subscription_id, user_id, claimed_amount, status, detail)
            values (v_sub.id, v_uid, v_claimed, 'claimed', 'auto-claim');

            update public.mining_assistant_subscriptions
               set last_auto_claim_at = now(),
                   auto_claim_count = auto_claim_count + 1,
                   auto_claimed_total = auto_claimed_total + v_claimed,
                   updated_at = now()
             where id = v_sub.id;
        end if;

        select * into v_session from public.mining_sessions where user_id = v_uid;
        v_has_session := found;
    end if;

    if not v_has_session or not v_session.is_active or v_session.end_time <= now() then
        perform public.start_mining_session();
        v_started := true;
        select * into v_session from public.mining_sessions where user_id = v_uid;
        v_has_session := found;
    end if;

    select * into v_sub from public.mining_assistant_subscriptions where id = v_sub.id;

    return jsonb_build_object(
        'active', true,
        'subscription_id', v_sub.id,
        'plan_name', v_sub.plan_name,
        'expires_at', v_sub.expires_at,
        'claimed_now', v_claimed,
        'mining_started', v_started,
        'mining_end_time', v_session.end_time,
        'auto_claim_count', v_sub.auto_claim_count,
        'auto_claimed_total', v_sub.auto_claimed_total,
        'last_auto_claim_at', v_sub.last_auto_claim_at
    );
end;
$$;

-- Daily sweep used by pg_cron (or an admin): claims + restarts mining for every
-- active assistant subscription, even when the user is offline.
create or replace function public.mining_assistant_sweep()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user text;
    v_processed integer := 0;
    v_errors integer := 0;
begin
    for v_user in
        select distinct user_id
          from public.mining_assistant_subscriptions
         where status = 'active' and expires_at > now()
    loop
        begin
            perform set_config(
                'request.jwt.claims',
                jsonb_build_object('sub', v_user, 'role', 'authenticated')::text,
                true
            );
            perform public.mining_assistant_tick();
            v_processed := v_processed + 1;
        exception when others then
            v_errors := v_errors + 1;
        end;
    end loop;

    update public.mining_assistant_subscriptions
       set status = 'expired', updated_at = now()
     where status = 'active' and expires_at is not null and expires_at <= now();

    return jsonb_build_object('processed', v_processed, 'errors', v_errors, 'ran_at', now());
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Admin RPCs
-- ---------------------------------------------------------------------------
create or replace function public.admin_mining_assistant_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_plans jsonb;
    v_subs jsonb;
    v_stats jsonb;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    select coalesce(jsonb_agg(to_jsonb(p) order by p.sort_order, p.duration_days), '[]'::jsonb)
      into v_plans
      from public.mining_assistant_plans p;

    select coalesce(jsonb_agg(to_jsonb(row) order by row.created_at desc), '[]'::jsonb)
      into v_subs
      from (
        select
            s.id,
            s.user_id,
            s.plan_id,
            s.plan_name,
            s.plan_slug,
            s.duration_days,
            s.price_usdt,
            s.amount_received_usdt,
            s.is_trial,
            s.is_first_purchase,
            s.status,
            s.chain,
            s.token_symbol,
            s.pay_address,
            s.payer_address,
            s.tx_hash,
            s.block_number,
            s.started_at,
            s.expires_at,
            s.verified_at,
            s.verified_by,
            s.rejection_reason,
            s.last_auto_claim_at,
            s.auto_claim_count,
            s.auto_claimed_total,
            s.created_at,
            s.updated_at,
            pr.username,
            pr.email,
            pr.referral_code,
            pr.referred_by,
            pr.kyc_status,
            pr.account_status,
            pr.country,
            pr.avatar_url,
            pr.created_at as member_since,
            w.address as wallet_address,
            w.network as wallet_network,
            b.balance as dcoin_balance,
            b.locked_balance as dcoin_locked,
            ms.is_active as mining_active,
            ms.end_time as mining_end_time,
            ms.total_mined_lifetime,
            (select count(*) from public.mining_assistant_claims c where c.subscription_id = s.id) as claim_count
          from public.mining_assistant_subscriptions s
          left join public.profiles pr on pr.id = s.user_id
          left join lateral (
              select address, network from public.wallets
               where user_id = s.user_id
               order by is_native desc nulls last, created_at
               limit 1
          ) w on true
          left join lateral (
              select balance, locked_balance from public.user_balances
               where user_id = s.user_id and token_id = 'dcoin'
               limit 1
          ) b on true
          left join public.mining_sessions ms on ms.user_id = s.user_id
      ) row;

    select jsonb_build_object(
        'total_subscriptions', (select count(*) from public.mining_assistant_subscriptions),
        'active_subscriptions', (select count(*) from public.mining_assistant_subscriptions where status = 'active' and expires_at > now()),
        'pending_payments', (select count(*) from public.mining_assistant_subscriptions where status in ('awaiting_payment', 'verifying')),
        'trial_activations', (select count(*) from public.mining_assistant_subscriptions where is_trial),
        'revenue_usdt', (select coalesce(sum(price_usdt), 0) from public.mining_assistant_subscriptions where status in ('active', 'expired') and not is_trial),
        'auto_claims', (select count(*) from public.mining_assistant_claims)
    ) into v_stats;

    return jsonb_build_object('plans', v_plans, 'subscriptions', v_subs, 'stats', v_stats);
end;
$$;

create or replace function public.admin_save_mining_assistant_plan(p_plan jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id uuid := nullif(p_plan ->> 'id', '')::uuid;
    v_slug text := trim(coalesce(p_plan ->> 'slug', ''));
    v_name text := trim(coalesce(p_plan ->> 'name', ''));
    v_duration integer := coalesce((p_plan ->> 'duration_days')::int, 0);
    v_first numeric := coalesce((p_plan ->> 'first_price_usdt')::numeric, 0);
    v_regular numeric := coalesce((p_plan ->> 'regular_price_usdt')::numeric, 0);
    v_discount numeric := coalesce((p_plan ->> 'discount_percent')::numeric, 0);
    v_trial boolean := coalesce((p_plan ->> 'is_trial')::boolean, false);
    v_active boolean := coalesce((p_plan ->> 'is_active')::boolean, true);
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_name = '' then
        return jsonb_build_object('success', false, 'error', 'Plan name is required.');
    end if;
    if v_duration <= 0 or v_duration > 730 then
        return jsonb_build_object('success', false, 'error', 'Duration must be between 1 and 730 days.');
    end if;
    if v_first < 0 or v_regular < 0 or v_discount < 0 or v_discount > 100 then
        return jsonb_build_object('success', false, 'error', 'Prices and discount must be positive.');
    end if;
    if v_slug = '' then
        v_slug := regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g');
        v_slug := trim(both '-' from v_slug);
        if v_slug = '' then
            v_slug := 'plan-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
        end if;
    end if;

    if v_id is null then
        insert into public.mining_assistant_plans (
            slug, name, description, duration_days, first_price_usdt, regular_price_usdt,
            is_trial, is_active, badge, discount_percent, sort_order
        ) values (
            v_slug, v_name, coalesce(p_plan ->> 'description', ''), v_duration, v_first, v_regular,
            v_trial, v_active, coalesce(p_plan ->> 'badge', ''), v_discount,
            coalesce((p_plan ->> 'sort_order')::int, 0)
        ) returning id into v_id;
    else
        update public.mining_assistant_plans
           set slug = v_slug,
               name = v_name,
               description = coalesce(p_plan ->> 'description', description),
               duration_days = v_duration,
               first_price_usdt = v_first,
               regular_price_usdt = v_regular,
               is_trial = v_trial,
               is_active = v_active,
               badge = coalesce(p_plan ->> 'badge', badge),
               discount_percent = v_discount,
               sort_order = coalesce((p_plan ->> 'sort_order')::int, sort_order),
               updated_at = now()
         where id = v_id;

        if not found then
            return jsonb_build_object('success', false, 'error', 'Plan not found.');
        end if;
    end if;

    return jsonb_build_object('success', true, 'id', v_id);
end;
$$;

create or replace function public.admin_delete_mining_assistant_plan(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    delete from public.mining_assistant_plans where id = p_id;
    return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_review_mining_assistant_payment(
    p_id uuid,
    p_status text,
    p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_sub public.mining_assistant_subscriptions%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    select * into v_sub from public.mining_assistant_subscriptions where id = p_id for update;
    if not found then
        return jsonb_build_object('success', false, 'error', 'Subscription not found.');
    end if;

    if p_status = 'active' then
        update public.mining_assistant_subscriptions
           set verified_at = now(), verified_by = coalesce(auth.uid()::text, 'admin'),
               amount_received_usdt = coalesce(amount_received_usdt, price_usdt),
               updated_at = now()
         where id = p_id;
        return public.ma_activate_subscription(p_id, 'admin');
    elsif p_status in ('rejected', 'cancelled', 'expired') then
        update public.mining_assistant_subscriptions
           set status = p_status,
               rejection_reason = nullif(trim(coalesce(p_reason, '')), ''),
               updated_at = now()
         where id = p_id;
        return jsonb_build_object('success', true, 'status', p_status);
    end if;

    return jsonb_build_object('success', false, 'error', 'Unsupported status.');
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Keep matured session rows claimable: only archive after 7 days so late
--    claims (and the assistant) never lose a completed session.
-- ---------------------------------------------------------------------------
create or replace function public.expire_stale_mining_sessions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
    v_count integer := 0;
begin
    update public.mining_sessions
       set is_active = false,
           updated_at = now()
     where is_active = true
       and end_time is not null
       and end_time <= now() - interval '7 days';
    get diagnostics v_count = row_count;
    return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Grants + schedule
-- ---------------------------------------------------------------------------
grant execute on function public.get_mining_assistant_state() to authenticated;
grant execute on function public.start_mining_assistant_trial() to authenticated;
grant execute on function public.request_mining_assistant_payment(uuid) to authenticated;
grant execute on function public.submit_mining_assistant_payment(uuid, text, text) to authenticated;
grant execute on function public.mining_assistant_tick() to authenticated;

revoke all on function public.settle_mining_assistant_payment(uuid, text, numeric, text, bigint) from public;
revoke all on function public.settle_mining_assistant_payment(uuid, text, numeric, text, bigint) from anon, authenticated;
grant execute on function public.settle_mining_assistant_payment(uuid, text, numeric, text, bigint) to service_role;

revoke all on function public.mining_assistant_sweep() from public;
revoke all on function public.mining_assistant_sweep() from anon, authenticated;
grant execute on function public.mining_assistant_sweep() to service_role;

revoke all on function public.admin_mining_assistant_overview() from public;
grant execute on function public.admin_mining_assistant_overview() to authenticated;
grant execute on function public.admin_save_mining_assistant_plan(jsonb) to authenticated;
grant execute on function public.admin_delete_mining_assistant_plan(uuid) to authenticated;
grant execute on function public.admin_review_mining_assistant_payment(uuid, text, text) to authenticated;

-- Schedule the daily/hourly sweep when pg_cron is available.
do $$
begin
    begin
        create extension if not exists pg_cron;
    exception when others then
        raise notice 'pg_cron is not available: %', sqlerrm;
    end;

    if exists (select 1 from pg_extension where extname = 'pg_cron') then
        begin
            perform cron.unschedule('mining_assistant_hourly');
        exception when others then
            null;
        end;
        perform cron.schedule(
            'mining_assistant_hourly',
            '7 * * * *',
            'select public.mining_assistant_sweep();'
        );
    end if;
exception when others then
    raise notice 'Could not schedule the mining assistant sweep: %', sqlerrm;
end;
$$;
