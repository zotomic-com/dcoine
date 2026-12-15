-- ============================================================================
-- 20261215 Mining Assistant page builder, prize pools/lottery winners, usage
--          stats, and admin-managed content
--
-- 1. mining_assistant_plans.prize_tier + subscriptions.prize_tier
-- 2. mining_assistant_sections      (custom admin sections: image/text/link)
-- 3. mining_assistant_prize_tiers   (weekly/monthly/annual prize pool config)
-- 4. mining_assistant_prize_winners (published lottery / manual winners)
-- 5. Eligibility helpers (3 consecutive paid cycles, gaps reset the streak)
-- 6. Public RPC: get_mining_assistant_public_state (plans, tiers, winners,
--    usage, sections, settings)
-- 7. Updated user state + payment request + admin overview/plan RPCs
-- 8. Admin RPCs: settings, sections, prize tiers, winners, lottery draw
-- 9. Default page content/layout backfill in mining_assistant_settings
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Prize tier on plans + subscriptions
-- ----------------------------------------------------------------------------
alter table public.mining_assistant_plans
    add column if not exists prize_tier text not null default '';

alter table public.mining_assistant_subscriptions
    add column if not exists prize_tier text not null default '';

update public.mining_assistant_plans
   set prize_tier = case slug
       when 'weekly' then 'weekly'
       when 'monthly' then 'monthly'
       when 'annual' then 'annual'
       else prize_tier
   end
 where prize_tier = ''
   and slug in ('weekly', 'monthly', 'annual');

update public.mining_assistant_subscriptions s
   set prize_tier = p.prize_tier
  from public.mining_assistant_plans p
 where p.id = s.plan_id
   and s.prize_tier = ''
   and p.prize_tier <> '';

do $$
begin
    if not exists (
        select 1 from pg_constraint
         where conname = 'mining_assistant_plans_prize_tier_check'
           and conrelid = 'public.mining_assistant_plans'::regclass
    ) then
        alter table public.mining_assistant_plans
            add constraint mining_assistant_plans_prize_tier_check
            check (prize_tier in ('', 'weekly', 'monthly', 'annual'));
    end if;
    if not exists (
        select 1 from pg_constraint
         where conname = 'mining_assistant_subscriptions_prize_tier_check'
           and conrelid = 'public.mining_assistant_subscriptions'::regclass
    ) then
        alter table public.mining_assistant_subscriptions
            add constraint mining_assistant_subscriptions_prize_tier_check
            check (prize_tier in ('', 'weekly', 'monthly', 'annual'));
    end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Custom page sections
-- ----------------------------------------------------------------------------
create table if not exists public.mining_assistant_sections (
    id uuid primary key default gen_random_uuid(),
    title text not null default '',
    body text not null default '',
    image_url text not null default '',
    image_alt text not null default '',
    link_label text not null default '',
    link_url text not null default '',
    is_published boolean not null default true,
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists mining_assistant_sections_order_idx
    on public.mining_assistant_sections (sort_order, created_at);

alter table public.mining_assistant_sections enable row level security;

drop policy if exists "assistant sections public read" on public.mining_assistant_sections;
create policy "assistant sections public read"
    on public.mining_assistant_sections for select
    using (is_published or public.is_admin());

drop policy if exists "assistant sections admin manage" on public.mining_assistant_sections;
create policy "assistant sections admin manage"
    on public.mining_assistant_sections for all
    using (public.is_admin())
    with check (public.is_admin());

grant select on public.mining_assistant_sections to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Prize pool tiers
-- ----------------------------------------------------------------------------
create table if not exists public.mining_assistant_prize_tiers (
    tier text primary key
        check (tier in ('weekly', 'monthly', 'annual')),
    label text not null default '',
    required_cycles integer not null default 3
        check (required_cycles >= 1 and required_cycles <= 120),
    period_unit text not null default 'weeks'
        check (period_unit in ('weeks', 'months', 'years')),
    pool_amount numeric(18, 2) not null default 0 check (pool_amount >= 0),
    currency text not null default 'DC',
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

insert into public.mining_assistant_prize_tiers
    (tier, label, required_cycles, period_unit, pool_amount, currency, is_active)
values
    ('weekly', 'Weekly prize', 3, 'weeks', 0, 'DC', true),
    ('monthly', 'Monthly prize', 3, 'months', 0, 'DC', true),
    ('annual', 'Annual prize', 3, 'years', 0, 'DC', true)
on conflict (tier) do nothing;

alter table public.mining_assistant_prize_tiers enable row level security;

drop policy if exists "assistant prize tiers public read" on public.mining_assistant_prize_tiers;
create policy "assistant prize tiers public read"
    on public.mining_assistant_prize_tiers for select
    using (is_active or public.is_admin());

drop policy if exists "assistant prize tiers admin manage" on public.mining_assistant_prize_tiers;
create policy "assistant prize tiers admin manage"
    on public.mining_assistant_prize_tiers for all
    using (public.is_admin())
    with check (public.is_admin());

grant select on public.mining_assistant_prize_tiers to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Prize winners (lottery draws / manual entries)
-- ----------------------------------------------------------------------------
create table if not exists public.mining_assistant_prize_winners (
    id uuid primary key default gen_random_uuid(),
    tier text not null default 'weekly'
        check (tier in ('weekly', 'monthly', 'annual')),
    user_id text references public.profiles(id) on delete set null,
    winner_name text not null default '',
    prize_amount numeric(18, 2) not null default 0 check (prize_amount >= 0),
    prize_currency text not null default 'DC',
    plan_name text not null default '',
    round_label text not null default '',
    note text not null default '',
    is_published boolean not null default true,
    awarded_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists mining_assistant_prize_winners_order_idx
    on public.mining_assistant_prize_winners (is_published, awarded_at desc, created_at desc);
create index if not exists mining_assistant_prize_winners_user_idx
    on public.mining_assistant_prize_winners (user_id);

alter table public.mining_assistant_prize_winners enable row level security;

drop policy if exists "assistant prize winners public read" on public.mining_assistant_prize_winners;
create policy "assistant prize winners public read"
    on public.mining_assistant_prize_winners for select
    using (is_published or public.is_admin());

drop policy if exists "assistant prize winners admin manage" on public.mining_assistant_prize_winners;
create policy "assistant prize winners admin manage"
    on public.mining_assistant_prize_winners for all
    using (public.is_admin())
    with check (public.is_admin());

grant select on public.mining_assistant_prize_winners to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Eligibility helpers
--    Consecutive paid cycles = no coverage gap between purchases. Buying 2
--    weekly plans, missing a week, then buying again resets the streak to 1.
-- ----------------------------------------------------------------------------
create or replace function public.ma_prize_streak(p_user_id text, p_tier text)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    v_streak integer := 0;
    v_prev_end timestamptz := null;
    v_row record;
begin
    if p_user_id is null or coalesce(p_tier, '') = '' then
        return 0;
    end if;

    for v_row in
        select coalesce(s.started_at, s.created_at) as s_start, s.expires_at
          from public.mining_assistant_subscriptions s
         where s.user_id = p_user_id
           and not s.is_trial
           and s.status in ('active', 'expired')
           and s.prize_tier = p_tier
           and s.expires_at is not null
         order by coalesce(s.started_at, s.created_at) asc, s.id asc
    loop
        if v_streak = 0 or v_prev_end is null or v_row.s_start <= v_prev_end then
            v_streak := v_streak + 1;
        else
            v_streak := 1;
        end if;
        if v_prev_end is null or v_row.expires_at > v_prev_end then
            v_prev_end := v_row.expires_at;
        end if;
    end loop;

    return v_streak;
end;
$$;

create or replace function public.ma_prize_eligibility(p_user_id text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
    select coalesce(
        jsonb_object_agg(
            t.tier,
            jsonb_build_object(
                'tier', t.tier,
                'label', t.label,
                'required_cycles', t.required_cycles,
                'period_unit', t.period_unit,
                'pool_amount', t.pool_amount,
                'currency', t.currency,
                'is_active', t.is_active,
                'streak', public.ma_prize_streak(p_user_id, t.tier),
                'eligible',
                    t.is_active and public.ma_prize_streak(p_user_id, t.tier) >= t.required_cycles,
                'remaining',
                    greatest(0, t.required_cycles - public.ma_prize_streak(p_user_id, t.tier))
            )
        ),
        '{}'::jsonb
    )
    from public.mining_assistant_prize_tiers t;
$$;

revoke all on function public.ma_prize_streak(text, text) from public;
revoke all on function public.ma_prize_eligibility(text) from public;

-- ----------------------------------------------------------------------------
-- 6. Public state RPC (guest + signed-in)
-- ----------------------------------------------------------------------------
create or replace function public.get_mining_assistant_public_state()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_settings jsonb := '{}'::jsonb;
    v_plans jsonb;
    v_tiers jsonb;
    v_winners jsonb;
    v_sections jsonb;
    v_usage jsonb;
    v_eligibility jsonb := null;
begin
    select coalesce(value, '{}'::jsonb)
      into v_settings
      from public.app_content
     where key = 'mining_assistant_settings';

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
                'price_usdt', case
                    when v_uid is not null then public.ma_effective_price(v_uid, p)
                    else p.first_price_usdt
                end,
                'is_trial', p.is_trial,
                'badge', p.badge,
                'discount_percent', p.discount_percent,
                'sort_order', p.sort_order,
                'prize_tier', p.prize_tier,
                'available', case
                    when p.is_trial and v_uid is not null then not exists (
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

    select coalesce(
        jsonb_agg(
            to_jsonb(t)
            order by case t.tier when 'weekly' then 1 when 'monthly' then 2 else 3 end
        ),
        '[]'::jsonb
    )
    into v_tiers
    from public.mining_assistant_prize_tiers t;

    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'id', w.id,
                'tier', w.tier,
                'user_id', w.user_id,
                'winner_name', coalesce(nullif(w.winner_name, ''), p.username, 'Winner'),
                'avatar_url', p.avatar_url,
                'prize_amount', w.prize_amount,
                'prize_currency', w.prize_currency,
                'plan_name', w.plan_name,
                'round_label', w.round_label,
                'note', w.note,
                'is_published', w.is_published,
                'awarded_at', w.awarded_at,
                'created_at', w.created_at
            )
            order by w.awarded_at desc, w.created_at desc
        ),
        '[]'::jsonb
    )
    into v_winners
    from public.mining_assistant_prize_winners w
    left join public.profiles p on p.id = w.user_id
    where w.is_published;

    select coalesce(
        jsonb_agg(to_jsonb(s) order by s.sort_order, s.created_at),
        '[]'::jsonb
    )
    into v_sections
    from public.mining_assistant_sections s
    where s.is_published;

    select jsonb_build_object(
        'active_users', (
            select count(distinct user_id)
              from public.mining_assistant_subscriptions
             where status = 'active'
               and expires_at is not null
               and expires_at > now()
        ),
        'active_subscriptions', (
            select count(*)
              from public.mining_assistant_subscriptions
             where status = 'active'
               and expires_at is not null
               and expires_at > now()
        )
    ) into v_usage;

    if v_uid is not null then
        v_eligibility := public.ma_prize_eligibility(v_uid);
    end if;

    return jsonb_build_object(
        'enabled', coalesce((v_settings ->> 'enabled')::boolean, true),
        'settings', v_settings,
        'plans', v_plans,
        'prize_tiers', v_tiers,
        'winners', v_winners,
        'sections', v_sections,
        'usage', v_usage,
        'eligibility', v_eligibility
    );
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. Updated user state + payment request
-- ----------------------------------------------------------------------------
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
                'prize_tier', p.prize_tier,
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
        select id, plan_id, plan_name, plan_slug, prize_tier, duration_days, price_usdt,
               amount_received_usdt, is_trial, is_first_purchase, status, chain,
               token_symbol, token_contract, pay_address, payer_address, tx_hash,
               block_number, started_at, expires_at, verified_at, rejection_reason,
               created_at, updated_at
          from public.mining_assistant_subscriptions
         where user_id = v_uid
           and not hidden_by_user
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
        'mining_end_time', v_mining.end_time,
        'prize_progress', public.ma_prize_eligibility(v_uid)
    );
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
        user_id, plan_id, plan_slug, plan_name, prize_tier, duration_days, price_usdt,
        is_trial, is_first_purchase, status, chain, token_symbol, token_contract, pay_address
    ) values (
        v_uid, v_plan.id, v_plan.slug, v_plan.name, v_plan.prize_tier, v_plan.duration_days, v_price,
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

-- ----------------------------------------------------------------------------
-- 8. Admin overview + plan save
-- ----------------------------------------------------------------------------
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
    v_settings jsonb;
    v_sections jsonb;
    v_tiers jsonb;
    v_winners jsonb;
    v_eligible jsonb;
    v_members jsonb;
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
            s.prize_tier,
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
        'active_users', (select count(distinct user_id) from public.mining_assistant_subscriptions where status = 'active' and expires_at > now()),
        'pending_payments', (select count(*) from public.mining_assistant_subscriptions where status in ('awaiting_payment', 'verifying')),
        'trial_activations', (select count(*) from public.mining_assistant_subscriptions where is_trial),
        'revenue_usdt', (select coalesce(sum(price_usdt), 0) from public.mining_assistant_subscriptions where status in ('active', 'expired') and not is_trial),
        'auto_claims', (select count(*) from public.mining_assistant_claims)
    ) into v_stats;

    select coalesce(value, '{}'::jsonb)
      into v_settings
      from public.app_content
     where key = 'mining_assistant_settings';

    select coalesce(jsonb_agg(to_jsonb(s) order by s.sort_order, s.created_at), '[]'::jsonb)
      into v_sections
      from public.mining_assistant_sections s;

    select coalesce(
        jsonb_agg(to_jsonb(t) order by case t.tier when 'weekly' then 1 when 'monthly' then 2 else 3 end),
        '[]'::jsonb
    )
      into v_tiers
      from public.mining_assistant_prize_tiers t;

    select coalesce(jsonb_agg(to_jsonb(x) order by x.awarded_at desc, x.created_at desc), '[]'::jsonb)
      into v_winners
      from (
        select
            w.id, w.tier, w.user_id, w.winner_name, w.prize_amount, w.prize_currency,
            w.plan_name, w.round_label, w.note, w.is_published, w.awarded_at,
            w.created_at, w.updated_at,
            p.username as user_username,
            p.email as user_email
          from public.mining_assistant_prize_winners w
          left join public.profiles p on p.id = w.user_id
      ) x;

    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'user_id', p.id,
                'username', p.username,
                'email', p.email,
                'tiers', coalesce((
                    select jsonb_agg(
                        jsonb_build_object(
                            'tier', t.tier,
                            'label', t.label,
                            'streak', public.ma_prize_streak(p.id, t.tier),
                            'required_cycles', t.required_cycles,
                            'eligible', public.ma_prize_streak(p.id, t.tier) >= t.required_cycles
                        )
                        order by case t.tier when 'weekly' then 1 when 'monthly' then 2 else 3 end
                    )
                      from public.mining_assistant_prize_tiers t
                     where public.ma_prize_streak(p.id, t.tier) > 0
                ), '[]'::jsonb)
            )
            order by p.username
        ),
        '[]'::jsonb
    )
      into v_eligible
      from public.profiles p
     where exists (
        select 1 from public.mining_assistant_subscriptions s
         where s.user_id = p.id and not s.is_trial
     );

    select coalesce(
        jsonb_agg(
            jsonb_build_object('id', p.id, 'username', p.username, 'email', p.email)
            order by p.username
        ),
        '[]'::jsonb
    )
      into v_members
      from public.profiles p;

    return jsonb_build_object(
        'plans', v_plans,
        'subscriptions', v_subs,
        'stats', v_stats,
        'settings', v_settings,
        'sections', v_sections,
        'prize_tiers', v_tiers,
        'prize_winners', v_winners,
        'eligible_users', v_eligible,
        'members', v_members
    );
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
    v_prize_tier text := trim(coalesce(p_plan ->> 'prize_tier', ''));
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
    if v_prize_tier not in ('', 'weekly', 'monthly', 'annual') then
        return jsonb_build_object('success', false, 'error', 'Prize tier must be weekly, monthly, annual or none.');
    end if;
    if v_slug = '' then
        v_slug := regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g');
        v_slug := trim(both '-' from v_slug);
        if v_slug = '' then
            v_slug := 'plan-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
        end if;
    end if;

    begin
        if v_id is null then
            insert into public.mining_assistant_plans (
                slug, name, description, duration_days, first_price_usdt, regular_price_usdt,
                is_trial, is_active, badge, discount_percent, sort_order, prize_tier
            ) values (
                v_slug, v_name, coalesce(p_plan ->> 'description', ''), v_duration, v_first, v_regular,
                v_trial, v_active, coalesce(p_plan ->> 'badge', ''), v_discount,
                coalesce((p_plan ->> 'sort_order')::int, 0), v_prize_tier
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
                   prize_tier = v_prize_tier,
                   updated_at = now()
             where id = v_id;

            if not found then
                return jsonb_build_object('success', false, 'error', 'Plan not found.');
            end if;
        end if;
    exception when unique_violation then
        return jsonb_build_object('success', false, 'error', 'Another plan already uses that slug.');
    end;

    return jsonb_build_object('success', true, 'id', v_id);
end;
$$;

-- ----------------------------------------------------------------------------
-- 9. Admin RPCs: settings, sections, prize tiers, winners, lottery draw
-- ----------------------------------------------------------------------------
create or replace function public.admin_save_mining_assistant_settings(p_settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_current jsonb := '{}'::jsonb;
    v_next jsonb;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
        return jsonb_build_object('success', false, 'error', 'Settings must be a JSON object.');
    end if;
    if p_settings ? 'pageLayout' and jsonb_typeof(p_settings -> 'pageLayout') <> 'array' then
        return jsonb_build_object('success', false, 'error', 'Page layout must be a list of sections.');
    end if;

    select coalesce(value, '{}'::jsonb)
      into v_current
      from public.app_content
     where key = 'mining_assistant_settings';

    v_next := v_current
        || p_settings
        || jsonb_build_object(
            'updatedAt', to_jsonb((extract(epoch from clock_timestamp()) * 1000)::bigint)
        );

    insert into public.app_content (key, value, is_public, updated_at, updated_by)
    values ('mining_assistant_settings', v_next, true, now(), auth.uid()::text)
    on conflict (key) do update
       set value = excluded.value,
           is_public = true,
           updated_at = now(),
           updated_by = excluded.updated_by;

    return jsonb_build_object('success', true, 'settings', v_next);
end;
$$;

create or replace function public.admin_save_mining_assistant_section(p_section jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id uuid := nullif(trim(coalesce(p_section ->> 'id', '')), '')::uuid;
    v_title text := left(trim(coalesce(p_section ->> 'title', '')), 200);
    v_body text := coalesce(p_section ->> 'body', '');
    v_image text := coalesce(p_section ->> 'image_url', '');
    v_alt text := left(trim(coalesce(p_section ->> 'image_alt', '')), 200);
    v_link_label text := left(trim(coalesce(p_section ->> 'link_label', '')), 120);
    v_link_url text := trim(coalesce(p_section ->> 'link_url', ''));
    v_published boolean := coalesce((p_section ->> 'is_published')::boolean, true);
    v_sort integer := coalesce((p_section ->> 'sort_order')::int, 0);
    v_row public.mining_assistant_sections%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if length(v_body) > 20000 then
        return jsonb_build_object('success', false, 'error', 'Section text is too long (20,000 characters max).');
    end if;
    if length(v_image) > 3500000 then
        return jsonb_build_object('success', false, 'error', 'Section image is too large. Use an image under 2 MB.');
    end if;
    if v_link_url <> '' and v_link_url ~* '^\s*(javascript|data|vbscript):' then
        return jsonb_build_object('success', false, 'error', 'That link is not allowed.');
    end if;
    if v_title = '' and v_body = '' and v_image = '' then
        return jsonb_build_object('success', false, 'error', 'Add a title, text or image for this section.');
    end if;

    if v_id is null then
        if not (p_section ? 'sort_order') then
            select coalesce(max(sort_order), 0) + 1
              into v_sort
              from public.mining_assistant_sections;
        end if;
        insert into public.mining_assistant_sections (
            title, body, image_url, image_alt, link_label, link_url,
            is_published, sort_order, updated_at
        ) values (
            v_title, v_body, v_image, v_alt, v_link_label, v_link_url,
            v_published, v_sort, now()
        ) returning * into v_row;
    else
        update public.mining_assistant_sections
           set title = v_title,
               body = v_body,
               image_url = v_image,
               image_alt = v_alt,
               link_label = v_link_label,
               link_url = v_link_url,
               is_published = v_published,
               sort_order = v_sort,
               updated_at = now()
         where id = v_id
         returning * into v_row;
        if not found then
            return jsonb_build_object('success', false, 'error', 'Section not found.');
        end if;
    end if;

    return jsonb_build_object('success', true, 'section', to_jsonb(v_row));
end;
$$;

create or replace function public.admin_delete_mining_assistant_section(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    delete from public.mining_assistant_sections where id = p_id;
    return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_save_mining_assistant_prize_tier(p_tier jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_tier text := lower(trim(coalesce(p_tier ->> 'tier', '')));
    v_label text := left(trim(coalesce(p_tier ->> 'label', '')), 120);
    v_required integer := coalesce((p_tier ->> 'required_cycles')::int, 3);
    v_unit text := lower(trim(coalesce(p_tier ->> 'period_unit', '')));
    v_pool numeric := coalesce((p_tier ->> 'pool_amount')::numeric, 0);
    v_currency text := upper(left(trim(coalesce(nullif(p_tier ->> 'currency', ''), 'DC')), 12));
    v_active boolean := coalesce((p_tier ->> 'is_active')::boolean, true);
    v_row public.mining_assistant_prize_tiers%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_tier not in ('weekly', 'monthly', 'annual') then
        return jsonb_build_object('success', false, 'error', 'Prize tier must be weekly, monthly or annual.');
    end if;
    if v_unit = '' then
        v_unit := case v_tier when 'weekly' then 'weeks' when 'monthly' then 'months' else 'years' end;
    end if;
    if v_unit not in ('weeks', 'months', 'years') then
        return jsonb_build_object('success', false, 'error', 'Period unit must be weeks, months or years.');
    end if;
    if v_required < 1 or v_required > 120 then
        return jsonb_build_object('success', false, 'error', 'Required cycles must be between 1 and 120.');
    end if;
    if v_pool < 0 then
        return jsonb_build_object('success', false, 'error', 'Prize pool amount cannot be negative.');
    end if;
    if v_label = '' then
        v_label := initcap(v_tier) || ' prize';
    end if;

    insert into public.mining_assistant_prize_tiers (
        tier, label, required_cycles, period_unit, pool_amount, currency, is_active, updated_at
    ) values (
        v_tier, v_label, v_required, v_unit, v_pool, v_currency, v_active, now()
    )
    on conflict (tier) do update
       set label = excluded.label,
           required_cycles = excluded.required_cycles,
           period_unit = excluded.period_unit,
           pool_amount = excluded.pool_amount,
           currency = excluded.currency,
           is_active = excluded.is_active,
           updated_at = now()
    returning * into v_row;

    return jsonb_build_object('success', true, 'tier', to_jsonb(v_row));
end;
$$;

create or replace function public.admin_save_mining_assistant_prize_winner(p_winner jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id uuid := nullif(trim(coalesce(p_winner ->> 'id', '')), '')::uuid;
    v_tier text := lower(trim(coalesce(p_winner ->> 'tier', 'weekly')));
    v_user_id text := nullif(trim(coalesce(p_winner ->> 'user_id', '')), '');
    v_name text := left(trim(coalesce(p_winner ->> 'winner_name', '')), 120);
    v_amount numeric := coalesce((p_winner ->> 'prize_amount')::numeric, 0);
    v_currency text := upper(left(trim(coalesce(
        nullif(p_winner ->> 'prize_currency', ''),
        nullif(p_winner ->> 'currency', ''),
        'DC'
    )), 12));
    v_plan text := left(trim(coalesce(p_winner ->> 'plan_name', '')), 120);
    v_round text := left(trim(coalesce(p_winner ->> 'round_label', '')), 120);
    v_note text := coalesce(p_winner ->> 'note', '');
    v_pub boolean := coalesce((p_winner ->> 'is_published')::boolean, true);
    v_awarded timestamptz := coalesce(
        nullif(trim(coalesce(p_winner ->> 'awarded_at', '')), '')::timestamptz,
        now()
    );
    v_profile record;
    v_row public.mining_assistant_prize_winners%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_tier not in ('weekly', 'monthly', 'annual') then
        return jsonb_build_object('success', false, 'error', 'Prize tier must be weekly, monthly or annual.');
    end if;
    if v_amount < 0 then
        return jsonb_build_object('success', false, 'error', 'Prize amount cannot be negative.');
    end if;
    if length(v_note) > 2000 then
        v_note := left(v_note, 2000);
    end if;

    if v_user_id is not null then
        select id, username into v_profile
          from public.profiles
         where id = v_user_id;
        if not found then
            return jsonb_build_object('success', false, 'error', 'Selected member was not found.');
        end if;
        if v_name = '' then
            v_name := coalesce(v_profile.username, 'Winner');
        end if;
    end if;
    if v_name = '' then
        return jsonb_build_object('success', false, 'error', 'Winner name is required.');
    end if;

    if v_id is null then
        insert into public.mining_assistant_prize_winners (
            tier, user_id, winner_name, prize_amount, prize_currency, plan_name,
            round_label, note, is_published, awarded_at, updated_at
        ) values (
            v_tier, v_user_id, v_name, v_amount, v_currency, v_plan,
            v_round, v_note, v_pub, v_awarded, now()
        ) returning * into v_row;
    else
        update public.mining_assistant_prize_winners
           set tier = v_tier,
               user_id = v_user_id,
               winner_name = v_name,
               prize_amount = v_amount,
               prize_currency = v_currency,
               plan_name = v_plan,
               round_label = v_round,
               note = v_note,
               is_published = v_pub,
               awarded_at = v_awarded,
               updated_at = now()
         where id = v_id
         returning * into v_row;
        if not found then
            return jsonb_build_object('success', false, 'error', 'Winner not found.');
        end if;
    end if;

    return jsonb_build_object('success', true, 'winner', to_jsonb(v_row));
end;
$$;

create or replace function public.admin_delete_mining_assistant_prize_winner(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    delete from public.mining_assistant_prize_winners where id = p_id;
    return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_draw_mining_assistant_lottery(
    p_tier text,
    p_winners_count integer default 3,
    p_prize_amount numeric default null,
    p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_tier text := lower(trim(coalesce(p_tier, '')));
    v_count integer := least(greatest(coalesce(p_winners_count, 3), 1), 20);
    v_tier_row public.mining_assistant_prize_tiers%rowtype;
    v_amount numeric;
    v_round text;
    v_user record;
    v_winner public.mining_assistant_prize_winners%rowtype;
    v_drawn jsonb := '[]'::jsonb;
    v_inserted integer := 0;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_tier not in ('weekly', 'monthly', 'annual') then
        return jsonb_build_object('success', false, 'error', 'Prize tier must be weekly, monthly or annual.');
    end if;

    select * into v_tier_row
      from public.mining_assistant_prize_tiers
     where tier = v_tier;
    if not found or not v_tier_row.is_active then
        return jsonb_build_object('success', false, 'error', 'This prize tier is not active.');
    end if;

    v_amount := coalesce(p_prize_amount, v_tier_row.pool_amount, 0);
    if v_amount < 0 then
        return jsonb_build_object('success', false, 'error', 'Prize amount cannot be negative.');
    end if;

    v_round := to_char(now() at time zone 'UTC', 'YYYY-MM-DD')
        || ' ' || initcap(v_tier) || ' draw';

    for v_user in
        select p.id, coalesce(nullif(trim(coalesce(p.username, '')), ''), 'Winner') as username
          from public.profiles p
         where public.ma_prize_streak(p.id, v_tier) >= v_tier_row.required_cycles
         order by random()
         limit v_count
    loop
        insert into public.mining_assistant_prize_winners (
            tier, user_id, winner_name, prize_amount, prize_currency, plan_name,
            round_label, note, is_published, awarded_at, updated_at
        ) values (
            v_tier,
            v_user.id,
            v_user.username,
            v_amount,
            v_tier_row.currency,
            v_tier_row.label,
            v_round,
            left(coalesce(nullif(trim(coalesce(p_note, '')), ''), 'Lottery draw winner'), 2000),
            true,
            now(),
            now()
        ) returning * into v_winner;

        v_inserted := v_inserted + 1;
        v_drawn := v_drawn || jsonb_build_array(
            jsonb_build_object(
                'id', v_winner.id,
                'tier', v_winner.tier,
                'user_id', v_winner.user_id,
                'winner_name', v_winner.winner_name,
                'prize_amount', v_winner.prize_amount,
                'prize_currency', v_winner.prize_currency,
                'round_label', v_winner.round_label,
                'awarded_at', v_winner.awarded_at
            )
        );
    end loop;

    if v_inserted = 0 then
        return jsonb_build_object(
            'success', false,
            'error', format(
                'No users have completed %s consecutive %s cycles for the %s yet.',
                v_tier_row.required_cycles,
                rtrim(v_tier_row.period_unit, 's'),
                v_tier_row.label
            )
        );
    end if;

    return jsonb_build_object(
        'success', true,
        'tier', v_tier,
        'requested', v_count,
        'drawn_count', v_inserted,
        'prize_amount', v_amount,
        'currency', v_tier_row.currency,
        'winners', v_drawn,
        'message', format('Drew %s winner%s for the %s prize.', v_inserted, case when v_inserted = 1 then '' else 's' end, v_tier_row.label)
    );
end;
$$;

-- ----------------------------------------------------------------------------
-- 10. Grants
-- ----------------------------------------------------------------------------
revoke all on function public.get_mining_assistant_public_state() from public;
grant execute on function public.get_mining_assistant_public_state() to anon, authenticated;

revoke all on function public.admin_save_mining_assistant_settings(jsonb) from public;
revoke all on function public.admin_save_mining_assistant_section(jsonb) from public;
revoke all on function public.admin_delete_mining_assistant_section(uuid) from public;
revoke all on function public.admin_save_mining_assistant_prize_tier(jsonb) from public;
revoke all on function public.admin_save_mining_assistant_prize_winner(jsonb) from public;
revoke all on function public.admin_delete_mining_assistant_prize_winner(uuid) from public;
revoke all on function public.admin_draw_mining_assistant_lottery(text, integer, numeric, text) from public;

grant execute on function public.admin_save_mining_assistant_settings(jsonb) to authenticated;
grant execute on function public.admin_save_mining_assistant_section(jsonb) to authenticated;
grant execute on function public.admin_delete_mining_assistant_section(uuid) to authenticated;
grant execute on function public.admin_save_mining_assistant_prize_tier(jsonb) to authenticated;
grant execute on function public.admin_save_mining_assistant_prize_winner(jsonb) to authenticated;
grant execute on function public.admin_delete_mining_assistant_prize_winner(uuid) to authenticated;
grant execute on function public.admin_draw_mining_assistant_lottery(text, integer, numeric, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 11. Backfill default page content / layout into mining_assistant_settings
--     (existing keys are preserved; only new keys and missing layout are added)
-- ----------------------------------------------------------------------------
insert into public.app_content (key, value, is_public)
values ('mining_assistant_settings', '{}'::jsonb, true)
on conflict (key) do nothing;

update public.app_content
   set value = jsonb_build_object(
        'pageHeaderLabel', 'MINING ASSISTANT',
        'pageHeaderTitle', 'Mining Assistant',
        'pageHeaderSubtitle', 'Put your daily DCOIN claims and mining restarts on autopilot.',
        'heroBadge', 'Paid auto-claim service',
        'heroImageUrl', '',
        'heroCtaLabel', 'Choose a plan',
        'heroCtaUrl', '#assistant-plans',
        'paymentCardTitle', 'Complete your payment',
        'paymentCardSubtitle', 'Send USDT (BEP20) and confirm the transaction below.',
        'paymentCardImageUrl', '',
        'paymentCardFooterNote', 'Activation is automatic once the transfer is confirmed on BNB Smart Chain.',
        'plansTitle', 'Choose your assistant plan',
        'plansSubtitle', 'Every plan includes automatic daily claims and mining restarts.',
        'prizeSectionTitle', 'Assistant Prize Pool & Winners',
        'prizeSectionSubtitle', 'Stay active for 3 consecutive cycles to enter the lottery prize draw.',
        'prizeRulesText', 'Weekly users must keep the assistant active for 3 consecutive weeks, monthly for 3 consecutive months, and annual for 3 consecutive years. Missing a cycle resets the streak and removes the user from that prize draw.',
        'usageSectionTitle', 'Miners using the Assistant',
        'usageSectionSubtitle', 'Live count of members with an active Mining Assistant.',
        'pageLayout', jsonb_build_array(
            'hero', 'prize', 'usage', 'plans', 'payment', 'activations'
        )
    ) || value,
       updated_at = now()
 where key = 'mining_assistant_settings';
