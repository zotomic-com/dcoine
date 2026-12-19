-- ============================================================================
-- 20261219 Membership badges, plans, purchases & Mining Assistant grants
--
-- 1. membership_badges       admin-editable badge settings (Free/VIP/Platinum/Gold + custom)
-- 2. membership_plans        admin-editable plan cards (monthly/yearly fees, assistant_days)
-- 3. membership_purchases    payment/activation ledger (USDT BEP20, same rail as assistant)
-- 4. profiles membership_*   materialised active badge + expiry for hydration/admin lists
-- 5. RPCs                    user state / request / submit / settle / resume / clear
--                            + admin CRUD for badges, plans and payment review
-- 6. Assistant grant         activating a plan adds `assistant_days` to the user's
--                            Mining Assistant subscription (or starts a bonus one)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------
create table if not exists public.membership_badges (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique,
    name text not null,
    description text not null default '',
    color text not null default '#f59e0b',
    icon text not null default 'crown',
    sort_order integer not null default 0,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.membership_plans (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique,
    name text not null,
    description text not null default '',
    badge_slug text not null references public.membership_badges(slug)
        on update cascade on delete restrict,
    billing_period text not null default 'monthly'
        check (billing_period in ('monthly', 'yearly')),
    duration_days integer not null default 30
        check (duration_days > 0 and duration_days <= 7300),
    price_usdt numeric(18, 2) not null default 0
        check (price_usdt >= 0),
    compare_at_price_usdt numeric(18, 2)
        check (compare_at_price_usdt is null or compare_at_price_usdt >= 0),
    assistant_days integer not null default 0
        check (assistant_days >= 0 and assistant_days <= 7300),
    badge_text text not null default '',
    is_featured boolean not null default false,
    is_active boolean not null default true,
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists membership_plans_badge_idx
    on public.membership_plans (badge_slug);
create index if not exists membership_plans_active_idx
    on public.membership_plans (is_active, sort_order, created_at);

create table if not exists public.membership_purchases (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references public.profiles(id) on delete cascade,
    plan_id uuid references public.membership_plans(id) on delete set null,
    plan_slug text not null default '',
    plan_name text not null default '',
    badge_slug text not null default '',
    billing_period text not null default 'monthly'
        check (billing_period in ('monthly', 'yearly')),
    duration_days integer not null default 30 check (duration_days > 0),
    assistant_days integer not null default 0 check (assistant_days >= 0),
    price_usdt numeric(18, 6) not null default 0 check (price_usdt >= 0),
    amount_received_usdt numeric(18, 6),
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
    verified_at timestamptz,
    verified_by text,
    rejection_reason text,
    started_at timestamptz,
    expires_at timestamptz,
    assistant_until timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create unique index if not exists membership_purchases_tx_unique
    on public.membership_purchases (lower(tx_hash))
    where tx_hash is not null;
create index if not exists membership_purchases_user_idx
    on public.membership_purchases (user_id, created_at desc);
create index if not exists membership_purchases_status_idx
    on public.membership_purchases (status, expires_at);
create index if not exists membership_purchases_plan_idx
    on public.membership_purchases (plan_id);

-- Profiles carry the active badge for fast, shared hydration (header/sidebar/admin).
alter table public.profiles
    add column if not exists membership_badge text not null default 'free';
alter table public.profiles
    add column if not exists membership_started_at timestamptz;
alter table public.profiles
    add column if not exists membership_expires_at timestamptz;

-- ----------------------------------------------------------------------------
-- 2. Seed default badges + monthly/yearly plan cards (idempotent)
-- ----------------------------------------------------------------------------
insert into public.membership_badges (slug, name, description, color, icon, sort_order, is_active)
values
    ('free', 'Free', 'Standard account with access to free 24-hour cloud mining and the P2P marketplace.', '#94a3b8', 'user', 0, true),
    ('vip', 'VIP', 'VIP members enjoy priority perks and bonus rewards across the Dcoine ecosystem.', '#a855f7', 'star', 1, true),
    ('platinum', 'Platinum', 'Platinum members unlock premium platform perks and larger Mining Assistant bundles.', '#38bdf8', 'gem', 2, true),
    ('gold', 'Gold', 'Gold is the top Dcoine membership tier with elite perks and maximum rewards.', '#f59e0b', 'crown', 3, true)
on conflict (slug) do nothing;

insert into public.membership_plans (
    slug, name, description, badge_slug, billing_period, duration_days,
    price_usdt, compare_at_price_usdt, assistant_days, badge_text, is_featured, is_active, sort_order
)
values
    ('vip-monthly', 'VIP Monthly',
     'VIP badge for 30 days plus 30 days of automatic Mining Assistant claims and restarts.',
     'vip', 'monthly', 30, 9.99, 14.99, 30, 'Starter', false, true, 10),
    ('vip-yearly', 'VIP Yearly',
     'A full year of VIP membership and 365 days of Mining Assistant access at the best monthly rate.',
     'vip', 'yearly', 365, 99.00, 179.88, 365, 'Save 17%', false, true, 11),
    ('platinum-monthly', 'Platinum Monthly',
     'Platinum badge for 30 days with premium perks and 30 days of Mining Assistant included.',
     'platinum', 'monthly', 30, 19.99, 29.99, 30, 'Popular', true, true, 20),
    ('platinum-yearly', 'Platinum Yearly',
     'A full year of Platinum membership and 365 days of hands-free Mining Assistant.',
     'platinum', 'yearly', 365, 199.00, 359.88, 365, 'Save 17%', false, true, 21),
    ('gold-monthly', 'Gold Monthly',
     'Gold badge for 30 days with elite status and 30 days of Mining Assistant included.',
     'gold', 'monthly', 30, 39.99, 59.99, 30, 'Elite', false, true, 30),
    ('gold-yearly', 'Gold Yearly',
     'The top tier for a full year. Gold badge, elite perks and 365 days of Mining Assistant.',
     'gold', 'yearly', 365, 399.00, 719.88, 365, 'Best value', true, true, 31)
on conflict (slug) do nothing;

-- ----------------------------------------------------------------------------
-- 3. RLS + grants
-- ----------------------------------------------------------------------------
alter table public.membership_badges enable row level security;
alter table public.membership_plans enable row level security;
alter table public.membership_purchases enable row level security;

drop policy if exists "membership badges readable" on public.membership_badges;
create policy "membership badges readable"
    on public.membership_badges for select
    using (is_active or public.is_admin());

drop policy if exists "membership plans readable" on public.membership_plans;
create policy "membership plans readable"
    on public.membership_plans for select
    using (is_active or public.is_admin());

drop policy if exists "membership purchases owner read" on public.membership_purchases;
create policy "membership purchases owner read"
    on public.membership_purchases for select
    using (user_id = auth.uid()::text or public.is_admin());

grant select on public.membership_badges to anon, authenticated;
grant select on public.membership_plans to anon, authenticated;
grant select on public.membership_purchases to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Internal helpers
-- ----------------------------------------------------------------------------
create or replace function private.membership_refresh_user(p_user_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if p_user_id is null then
        return;
    end if;

    update public.membership_purchases
       set status = 'expired', updated_at = now()
     where user_id = p_user_id
       and status = 'active'
       and expires_at is not null
       and expires_at <= now();

    update public.profiles
       set membership_badge = 'free',
           membership_started_at = null,
           membership_expires_at = null,
           updated_at = now()
     where id = p_user_id
       and coalesce(membership_badge, 'free') <> 'free'
       and (membership_expires_at is null or membership_expires_at <= now());
end;
$$;

revoke all on function private.membership_refresh_user(text) from public;

-- Add days of Mining Assistant access to a user. Extends the current active
-- subscription when there is one; otherwise starts a zero-cost bonus activation
-- through the existing ma_activate_subscription() flow (which also starts mining).
create or replace function private.membership_grant_assistant(
    p_user_id text,
    p_days integer,
    p_badge_slug text,
    p_plan_name text
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
    v_days integer := greatest(0, coalesce(p_days, 0));
    v_sub public.mining_assistant_subscriptions%rowtype;
    v_sub_id uuid;
    v_until timestamptz;
    v_res jsonb;
    v_label text;
begin
    if p_user_id is null or v_days <= 0 then
        return null;
    end if;

    update public.mining_assistant_subscriptions
       set status = 'expired', updated_at = now()
     where user_id = p_user_id and status = 'active'
       and expires_at is not null and expires_at <= now();

    select * into v_sub
      from public.mining_assistant_subscriptions
     where user_id = p_user_id
       and status = 'active'
       and expires_at is not null
       and expires_at > now()
     order by expires_at desc
     limit 1
     for update;

    v_label := left(
        'Membership bonus - ' || coalesce(nullif(trim(p_badge_slug), ''), 'member')
        || ' (' || coalesce(nullif(trim(p_plan_name), ''), 'Membership plan') || ')',
        120
    );

    if found then
        update public.mining_assistant_subscriptions
           set expires_at = expires_at + make_interval(days => v_days),
               duration_days = duration_days + v_days,
               updated_at = now()
         where id = v_sub.id
         returning expires_at into v_until;
    else
        insert into public.mining_assistant_subscriptions (
            user_id, plan_id, plan_slug, plan_name, duration_days,
            price_usdt, amount_received_usdt, is_trial, is_first_purchase, status,
            chain, token_symbol, token_contract, pay_address
        ) values (
            p_user_id, null, 'membership-bonus', v_label, v_days,
            0, 0, false, false, 'awaiting_payment',
            'bsc', 'USDT', '', ''
        ) returning id into v_sub_id;

        v_res := public.ma_activate_subscription(v_sub_id, 'membership');
        if coalesce((v_res ->> 'success')::boolean, false) then
            v_until := nullif(v_res ->> 'expires_at', '')::timestamptz;
        else
            return null;
        end if;
    end if;

    insert into public.notifications (
        user_id, recipient_role, title, message, type, link_tab, is_read
    ) values (
        p_user_id,
        'user',
        'Mining Assistant bonus added',
        format(
            'Your membership plan added %s days of Mining Assistant access%s.',
            v_days,
            case
                when v_until is not null then
                    format(' - active until %s', to_char(v_until at time zone 'UTC', 'YYYY-MM-DD HH24:MI UTC'))
                else ''
            end
        ),
        'mining',
        'assistant',
        false
    );

    return v_until;
end;
$$;

revoke all on function private.membership_grant_assistant(text, integer, text, text) from public;

-- Activate a membership purchase: set/extend badge expiry + grant assistant days.
create or replace function private.membership_activate_purchase(
    p_purchase_id uuid,
    p_verified_by text default 'system'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_purchase public.membership_purchases%rowtype;
    v_profile public.profiles%rowtype;
    v_now timestamptz := now();
    v_base timestamptz;
    v_new_expiry timestamptz;
    v_started timestamptz;
    v_assistant_until timestamptz;
    v_badge_name text;
    v_badge_slug text;
begin
    select * into v_purchase
      from public.membership_purchases
     where id = p_purchase_id
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Membership purchase not found.');
    end if;

    if v_purchase.status = 'active' then
        return jsonb_build_object(
            'success', true,
            'already_active', true,
            'purchase_id', v_purchase.id,
            'badge_slug', v_purchase.badge_slug,
            'status', 'active',
            'expires_at', v_purchase.expires_at,
            'assistant_until', v_purchase.assistant_until,
            'assistant_days', v_purchase.assistant_days
        );
    end if;

    select * into v_profile
      from public.profiles
     where id = v_purchase.user_id
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Member profile not found.');
    end if;

    v_badge_slug := coalesce(nullif(trim(v_purchase.badge_slug), ''), 'free');
    if not exists (select 1 from public.membership_badges where slug = v_badge_slug) then
        v_badge_slug := 'free';
    end if;

    v_base := case
        when v_profile.membership_expires_at is not null and v_profile.membership_expires_at > v_now
            then v_profile.membership_expires_at
        else v_now
    end;
    v_started := case
        when v_profile.membership_expires_at is not null and v_profile.membership_expires_at > v_now
            then coalesce(v_profile.membership_started_at, v_now)
        else v_now
    end;
    v_new_expiry := v_base + make_interval(days => greatest(1, coalesce(v_purchase.duration_days, 30)));

    update public.profiles
       set membership_badge = v_badge_slug,
           membership_started_at = v_started,
           membership_expires_at = v_new_expiry,
           updated_at = v_now
     where id = v_purchase.user_id;

    update public.membership_purchases
       set status = 'active',
           started_at = v_now,
           expires_at = v_new_expiry,
           verified_at = coalesce(verified_at, v_now),
           verified_by = coalesce(nullif(trim(coalesce(p_verified_by, '')), ''), 'system'),
           rejection_reason = null,
           updated_at = v_now
     where id = v_purchase.id;

    v_assistant_until := private.membership_grant_assistant(
        v_purchase.user_id,
        v_purchase.assistant_days,
        v_badge_slug,
        v_purchase.plan_name
    );

    if v_assistant_until is not null then
        update public.membership_purchases
           set assistant_until = v_assistant_until,
               updated_at = now()
         where id = v_purchase.id;
    end if;

    select coalesce((select name from public.membership_badges where slug = v_badge_slug), upper(v_badge_slug))
      into v_badge_name;

    insert into public.notifications (
        user_id, recipient_role, title, message, type, link_tab, is_read
    ) values (
        v_purchase.user_id,
        'user',
        'Membership activated',
        format(
            'Your %s membership is active until %s.%s',
            v_badge_name,
            to_char(v_new_expiry at time zone 'UTC', 'YYYY-MM-DD HH24:MI UTC'),
            case
                when v_assistant_until is not null then
                    format(' %s days of Mining Assistant access were added.', v_purchase.assistant_days)
                else ''
            end
        ),
        'success',
        'membership',
        false
    );

    return jsonb_build_object(
        'success', true,
        'purchase_id', v_purchase.id,
        'badge_slug', v_badge_slug,
        'status', 'active',
        'started_at', v_started,
        'expires_at', v_new_expiry,
        'assistant_until', v_assistant_until,
        'assistant_days', v_purchase.assistant_days
    );
end;
$$;

revoke all on function private.membership_activate_purchase(uuid, text) from public;

-- Build the payment request payload for a pending/rejected purchase.
create or replace function private.membership_payment_payload(p_purchase public.membership_purchases)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    v_settings jsonb := '{}'::jsonb;
    v_badge_name text;
    v_badge_color text;
    v_badge_icon text;
begin
    select coalesce(value, '{}'::jsonb)
      into v_settings
      from public.app_content
     where key = 'mining_assistant_settings';

    select coalesce(b.name, upper(p_purchase.badge_slug)),
           coalesce(b.color, '#f59e0b'),
           coalesce(b.icon, 'crown')
      into v_badge_name, v_badge_color, v_badge_icon
      from public.membership_badges b
     where b.slug = p_purchase.badge_slug;

    return jsonb_build_object(
        'success', true,
        'purchase_id', p_purchase.id,
        'plan_id', p_purchase.plan_id,
        'plan_slug', p_purchase.plan_slug,
        'plan_name', p_purchase.plan_name,
        'badge_slug', p_purchase.badge_slug,
        'badge_name', coalesce(v_badge_name, upper(coalesce(p_purchase.badge_slug, 'Member'))),
        'badge_color', coalesce(v_badge_color, '#f59e0b'),
        'badge_icon', coalesce(v_badge_icon, 'crown'),
        'billing_period', p_purchase.billing_period,
        'duration_days', p_purchase.duration_days,
        'assistant_days', p_purchase.assistant_days,
        'price_usdt', p_purchase.price_usdt,
        'network', 'bsc',
        'network_label', coalesce(v_settings ->> 'networkLabel', 'BNB Smart Chain (BEP20)'),
        'token_symbol', 'USDT',
        'token_contract', coalesce(nullif(p_purchase.token_contract, ''), v_settings ->> 'tokenContract', ''),
        'token_decimals', coalesce((v_settings ->> 'tokenDecimals')::int, 18),
        'pay_address', coalesce(nullif(p_purchase.pay_address, ''), v_settings ->> 'payAddress', ''),
        'min_confirmations', coalesce((v_settings ->> 'minConfirmations')::int, 1),
        'existing_tx_hash', p_purchase.tx_hash,
        'status', p_purchase.status
    );
end;
$$;

revoke all on function private.membership_payment_payload(public.membership_purchases) from public;

-- ----------------------------------------------------------------------------
-- 5. User RPCs
-- ----------------------------------------------------------------------------
create or replace function public.get_membership_state()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_profile public.profiles%rowtype;
    v_badges jsonb := '[]'::jsonb;
    v_plans jsonb := '[]'::jsonb;
    v_history jsonb := '[]'::jsonb;
    v_membership jsonb;
    v_badge_slug text := 'free';
    v_badge_name text := 'Free';
    v_badge_desc text := '';
    v_badge_color text := '#94a3b8';
    v_badge_icon text := 'user';
begin
    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'id', b.id,
                'slug', b.slug,
                'name', b.name,
                'description', b.description,
                'color', b.color,
                'icon', b.icon,
                'sort_order', b.sort_order,
                'is_active', b.is_active
            )
            order by b.sort_order, b.created_at
        ),
        '[]'::jsonb
    )
    into v_badges
    from public.membership_badges b
    where b.is_active;

    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'id', p.id,
                'slug', p.slug,
                'name', p.name,
                'description', p.description,
                'badge_slug', p.badge_slug,
                'badge_name', coalesce(b.name, p.badge_slug),
                'badge_color', coalesce(b.color, '#f59e0b'),
                'badge_icon', coalesce(b.icon, 'crown'),
                'billing_period', p.billing_period,
                'duration_days', p.duration_days,
                'price_usdt', p.price_usdt,
                'compare_at_price_usdt', p.compare_at_price_usdt,
                'assistant_days', p.assistant_days,
                'badge_text', p.badge_text,
                'is_featured', p.is_featured,
                'is_active', p.is_active,
                'sort_order', p.sort_order
            )
            order by p.is_featured desc, p.sort_order, p.created_at
        ),
        '[]'::jsonb
    )
    into v_plans
    from public.membership_plans p
    left join public.membership_badges b on b.slug = p.badge_slug
    where p.is_active;

    if v_uid is null then
        return jsonb_build_object(
            'success', true,
            'badges', v_badges,
            'plans', v_plans,
            'membership', jsonb_build_object(
                'badge_slug', 'free',
                'name', 'Free',
                'description', '',
                'color', '#94a3b8',
                'icon', 'user',
                'active', false,
                'started_at', null,
                'expires_at', null
            ),
            'history', '[]'::jsonb
        );
    end if;

    perform private.membership_refresh_user(v_uid);
    select * into v_profile from public.profiles where id = v_uid;

    if found then
        v_badge_slug := coalesce(nullif(trim(v_profile.membership_badge), ''), 'free');
        select b.name, b.description, b.color, b.icon
          into v_badge_name, v_badge_desc, v_badge_color, v_badge_icon
          from public.membership_badges b
         where b.slug = v_badge_slug;
        if not found then
            v_badge_slug := 'free';
            v_badge_name := 'Free';
            v_badge_desc := '';
            v_badge_color := '#94a3b8';
            v_badge_icon := 'user';
        end if;
    end if;

    v_membership := jsonb_build_object(
        'badge_slug', v_badge_slug,
        'name', coalesce(v_badge_name, 'Free'),
        'description', coalesce(v_badge_desc, ''),
        'color', coalesce(v_badge_color, '#94a3b8'),
        'icon', coalesce(v_badge_icon, 'user'),
        'active', v_badge_slug <> 'free'
            and v_profile.membership_expires_at is not null
            and v_profile.membership_expires_at > now(),
        'started_at', v_profile.membership_started_at,
        'expires_at', v_profile.membership_expires_at
    );

    select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc), '[]'::jsonb)
      into v_history
      from (
        select p.id, p.plan_id, p.plan_slug, p.plan_name, p.badge_slug,
               p.billing_period, p.duration_days, p.assistant_days,
               p.price_usdt, p.amount_received_usdt, p.status,
               p.chain, p.token_symbol, p.pay_address, p.payer_address,
               p.tx_hash, p.block_number, p.verified_at, p.rejection_reason,
               p.started_at, p.expires_at, p.assistant_until, p.created_at,
               coalesce(b.name, upper(p.badge_slug)) as badge_name,
               coalesce(b.color, '#f59e0b') as badge_color,
               coalesce(b.icon, 'crown') as badge_icon
          from public.membership_purchases p
          left join public.membership_badges b on b.slug = p.badge_slug
         where p.user_id = v_uid
         order by p.created_at desc
         limit 30
      ) h;

    return jsonb_build_object(
        'success', true,
        'badges', v_badges,
        'plans', v_plans,
        'membership', v_membership,
        'history', v_history
    );
end;
$$;

grant execute on function public.get_membership_state() to anon, authenticated;

create or replace function public.request_membership_payment(p_plan_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_plan public.membership_plans%rowtype;
    v_settings jsonb := '{}'::jsonb;
    v_pay_address text;
    v_contract text;
    v_purchase_id uuid;
    v_purchase public.membership_purchases%rowtype;
    v_activation jsonb;
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'error', 'Sign in to purchase a membership plan.');
    end if;

    select * into v_plan
      from public.membership_plans
     where id = p_plan_id and is_active;

    if not found then
        return jsonb_build_object('success', false, 'error', 'That membership plan is not available.');
    end if;

    select coalesce(value, '{}'::jsonb)
      into v_settings
      from public.app_content
     where key = 'mining_assistant_settings';

    v_pay_address := trim(coalesce(v_settings ->> 'payAddress', ''));
    v_contract := lower(trim(coalesce(v_settings ->> 'tokenContract', '')));

    if v_plan.price_usdt > 0 and (v_pay_address = '' or v_contract = '') then
        return jsonb_build_object(
            'success', false,
            'error', 'The USDT payment address is not configured yet. Please contact support.'
        );
    end if;

    insert into public.membership_purchases (
        user_id, plan_id, plan_slug, plan_name, badge_slug, billing_period,
        duration_days, assistant_days, price_usdt, status,
        chain, token_symbol, token_contract, pay_address
    ) values (
        v_uid, v_plan.id, v_plan.slug, v_plan.name, v_plan.badge_slug, v_plan.billing_period,
        v_plan.duration_days, v_plan.assistant_days, v_plan.price_usdt, 'awaiting_payment',
        'bsc', 'USDT', v_contract, v_pay_address
    ) returning id into v_purchase_id;

    if v_plan.price_usdt <= 0 then
        v_activation := private.membership_activate_purchase(v_purchase_id, 'free_plan');
        return coalesce(v_activation, jsonb_build_object('success', false, 'error', 'Could not activate the membership.'))
            || jsonb_build_object('success', coalesce((v_activation ->> 'success')::boolean, false), 'activated', true, 'purchase_id', v_purchase_id);
    end if;

    select * into v_purchase from public.membership_purchases where id = v_purchase_id;
    return private.membership_payment_payload(v_purchase);
end;
$$;

grant execute on function public.request_membership_payment(uuid) to authenticated;

create or replace function public.resume_membership_payment(p_purchase_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_purchase public.membership_purchases%rowtype;
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'error', 'Not authenticated.');
    end if;

    select * into v_purchase
      from public.membership_purchases
     where id = p_purchase_id and user_id = v_uid;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Membership purchase not found.');
    end if;

    if v_purchase.status not in ('awaiting_payment', 'verifying', 'rejected') then
        return jsonb_build_object('success', false, 'error', 'This membership payment can no longer be resumed.');
    end if;

    return private.membership_payment_payload(v_purchase);
end;
$$;

grant execute on function public.resume_membership_payment(uuid) to authenticated;

create or replace function public.submit_membership_payment(
    p_purchase_id uuid,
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
    v_purchase public.membership_purchases%rowtype;
    v_hash text := lower(trim(coalesce(p_tx_hash, '')));
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'error', 'Not authenticated.');
    end if;
    if v_hash !~ '^0x[0-9a-f]{64}$' then
        return jsonb_build_object('success', false, 'error', 'Enter a valid BEP20 transaction hash (0x + 64 hex characters).');
    end if;

    select * into v_purchase
      from public.membership_purchases
     where id = p_purchase_id and user_id = v_uid
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Membership purchase not found.');
    end if;
    if v_purchase.status = 'active' then
        return jsonb_build_object('success', true, 'already_active', true);
    end if;
    if v_purchase.status not in ('awaiting_payment', 'verifying', 'rejected') then
        return jsonb_build_object('success', false, 'error', 'This membership purchase can no longer be paid.');
    end if;

    if exists (
        select 1 from public.mining_assistant_subscriptions s
         where lower(coalesce(s.tx_hash, '')) = v_hash
    ) then
        return jsonb_build_object('success', false, 'error', 'That transaction hash was already used for another activation.');
    end if;

    begin
        update public.membership_purchases
           set tx_hash = v_hash,
               payer_address = coalesce(nullif(trim(coalesce(p_payer, '')), ''), payer_address),
               status = 'verifying',
               rejection_reason = null,
               updated_at = now()
         where id = v_purchase.id;
    exception when unique_violation then
        return jsonb_build_object('success', false, 'error', 'That transaction hash was already used for another membership.');
    end;

    return jsonb_build_object('success', true, 'purchase_id', v_purchase.id, 'status', 'verifying');
end;
$$;

grant execute on function public.submit_membership_payment(uuid, text, text) to authenticated;

create or replace function public.settle_membership_payment(
    p_purchase_id uuid,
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
    v_purchase public.membership_purchases%rowtype;
begin
    select * into v_purchase
      from public.membership_purchases
     where id = p_purchase_id
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Membership purchase not found.');
    end if;

    if v_purchase.status = 'active' then
        return jsonb_build_object(
            'success', true,
            'already_active', true,
            'expires_at', v_purchase.expires_at,
            'assistant_until', v_purchase.assistant_until
        );
    end if;

    if coalesce(p_amount, 0) + 0.000001 < v_purchase.price_usdt then
        update public.membership_purchases
           set status = 'rejected',
               amount_received_usdt = coalesce(p_amount, 0),
               tx_hash = coalesce(lower(nullif(trim(coalesce(p_tx_hash, '')), '')), tx_hash),
               rejection_reason = format(
                   'Received %s USDT but the plan costs %s USDT.',
                   round(coalesce(p_amount, 0), 6),
                   v_purchase.price_usdt
               ),
               updated_at = now()
         where id = v_purchase.id;

        return jsonb_build_object(
            'success', false,
            'error', format(
                'Underpaid: %s USDT received, %s USDT required.',
                round(coalesce(p_amount, 0), 6),
                v_purchase.price_usdt
            )
        );
    end if;

    update public.membership_purchases
       set tx_hash = coalesce(lower(nullif(trim(coalesce(p_tx_hash, '')), '')), tx_hash),
           payer_address = coalesce(nullif(trim(coalesce(p_payer, '')), ''), payer_address),
           amount_received_usdt = coalesce(p_amount, amount_received_usdt),
           block_number = coalesce(p_block, block_number),
           confirmations = greatest(confirmations, 1),
           verified_at = now(),
           verified_by = 'onchain',
           updated_at = now()
     where id = v_purchase.id;

    return private.membership_activate_purchase(v_purchase.id, 'onchain');
end;
$$;

revoke all on function public.settle_membership_payment(uuid, text, numeric, text, bigint) from public;
revoke all on function public.settle_membership_payment(uuid, text, numeric, text, bigint) from anon, authenticated;
grant execute on function public.settle_membership_payment(uuid, text, numeric, text, bigint) to service_role;

create or replace function public.clear_membership_payment(p_purchase_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_purchase public.membership_purchases%rowtype;
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'error', 'Not authenticated.');
    end if;

    select * into v_purchase
      from public.membership_purchases
     where id = p_purchase_id and user_id = v_uid
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Membership purchase not found.');
    end if;
    if v_purchase.status = 'active' then
        return jsonb_build_object('success', false, 'error', 'Active memberships cannot be cancelled.');
    end if;

    update public.membership_purchases
       set status = 'cancelled',
           updated_at = now()
     where id = v_purchase.id;

    return jsonb_build_object('success', true, 'status', 'cancelled');
end;
$$;

grant execute on function public.clear_membership_payment(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. Admin RPCs
-- ----------------------------------------------------------------------------
create or replace function public.admin_membership_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_badges jsonb;
    v_plans jsonb;
    v_purchases jsonb;
    v_stats jsonb;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    select coalesce(jsonb_agg(to_jsonb(b) order by b.sort_order, b.created_at), '[]'::jsonb)
      into v_badges
      from public.membership_badges b;

    select coalesce(jsonb_agg(to_jsonb(r) order by r.sort_order, r.created_at), '[]'::jsonb)
      into v_plans
      from (
        select p.*,
               coalesce(b.name, upper(p.badge_slug)) as badge_name,
               coalesce(b.color, '#f59e0b') as badge_color,
               coalesce(b.icon, 'crown') as badge_icon,
               (select count(*) from public.membership_purchases mp where mp.plan_id = p.id and mp.status = 'active') as active_purchases,
               (select count(*) from public.membership_purchases mp where mp.plan_id = p.id) as total_purchases
          from public.membership_plans p
          left join public.membership_badges b on b.slug = p.badge_slug
      ) r;

    select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
      into v_purchases
      from (
        select mp.id, mp.user_id, mp.plan_id, mp.plan_slug, mp.plan_name,
               mp.badge_slug, mp.billing_period, mp.duration_days, mp.assistant_days,
               mp.price_usdt, mp.amount_received_usdt, mp.status,
               mp.chain, mp.token_symbol, mp.token_contract, mp.pay_address,
               mp.payer_address, mp.tx_hash, mp.block_number, mp.confirmations,
               mp.verified_at, mp.verified_by, mp.rejection_reason,
               mp.started_at, mp.expires_at, mp.assistant_until, mp.created_at,
               pr.username, pr.email, pr.referral_code,
               coalesce(b.name, upper(mp.badge_slug)) as badge_name,
               coalesce(b.color, '#f59e0b') as badge_color
          from public.membership_purchases mp
          left join public.profiles pr on pr.id = mp.user_id
          left join public.membership_badges b on b.slug = mp.badge_slug
         order by mp.created_at desc
         limit 300
      ) r;

    select jsonb_build_object(
        'total_purchases', (select count(*) from public.membership_purchases),
        'active_members', (
            select count(*) from public.profiles
             where coalesce(membership_badge, 'free') <> 'free'
               and membership_expires_at is not null
               and membership_expires_at > now()
        ),
        'pending_payments', (
            select count(*) from public.membership_purchases
             where status in ('awaiting_payment', 'verifying')
        ),
        'revenue_usdt', (
            select coalesce(sum(price_usdt), 0) from public.membership_purchases
             where status in ('active', 'expired')
        ),
        'assistant_days_active', (
            select coalesce(sum(assistant_days), 0) from public.membership_purchases
             where status = 'active'
        ),
        'members_by_badge', coalesce((
            select jsonb_object_agg(x.badge_slug, x.cnt)
              from (
                select coalesce(nullif(membership_badge, ''), 'free') as badge_slug, count(*) as cnt
                  from public.profiles
                 group by 1
              ) x
        ), '{}'::jsonb)
    ) into v_stats;

    return jsonb_build_object(
        'badges', v_badges,
        'plans', v_plans,
        'purchases', v_purchases,
        'stats', v_stats
    );
end;
$$;

revoke all on function public.admin_membership_overview() from public;
grant execute on function public.admin_membership_overview() to authenticated;

create or replace function public.admin_save_membership_badge(p_badge jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id uuid := nullif(p_badge ->> 'id', '')::uuid;
    v_name text := trim(coalesce(p_badge ->> 'name', ''));
    v_slug text := lower(trim(coalesce(p_badge ->> 'slug', '')));
    v_old_slug text;
    v_description text := coalesce(p_badge ->> 'description', '');
    v_color text := trim(coalesce(p_badge ->> 'color', ''));
    v_icon text := left(trim(coalesce(p_badge ->> 'icon', 'crown')), 40);
    v_sort integer := coalesce((p_badge ->> 'sort_order')::int, 0);
    v_active boolean := coalesce((p_badge ->> 'is_active')::boolean, true);
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_name = '' then
        return jsonb_build_object('success', false, 'error', 'Badge name is required.');
    end if;
    if v_slug = '' then
        v_slug := regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g');
        v_slug := trim(both '-' from v_slug);
        if v_slug = '' then
            v_slug := 'badge-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
        end if;
    end if;
    if v_slug !~ '^[a-z0-9][a-z0-9_-]{0,39}$' then
        return jsonb_build_object('success', false, 'error', 'Badge slug must use lowercase letters, numbers, dashes or underscores.');
    end if;
    if v_color !~ '^#[0-9a-fA-F]{6}$' then
        v_color := '#f59e0b';
    end if;
    if v_icon = '' then
        v_icon := 'crown';
    end if;

    if v_id is null then
        if exists (select 1 from public.membership_badges where slug = v_slug) then
            return jsonb_build_object('success', false, 'error', 'A badge with that slug already exists.');
        end if;
        insert into public.membership_badges (
            slug, name, description, color, icon, sort_order, is_active
        ) values (
            v_slug, v_name, v_description, v_color, v_icon, v_sort, v_active
        ) returning id into v_id;
    else
        select slug into v_old_slug
          from public.membership_badges
         where id = v_id
         for update;
        if not found then
            return jsonb_build_object('success', false, 'error', 'Badge not found.');
        end if;
        if v_old_slug = 'free' and (v_slug <> 'free' or not v_active) then
            return jsonb_build_object('success', false, 'error', 'The default Free badge slug cannot be changed or disabled.');
        end if;
        if v_slug <> v_old_slug and exists (
            select 1 from public.membership_badges where slug = v_slug and id <> v_id
        ) then
            return jsonb_build_object('success', false, 'error', 'A badge with that slug already exists.');
        end if;

        update public.membership_badges
           set slug = v_slug,
               name = v_name,
               description = v_description,
               color = v_color,
               icon = v_icon,
               sort_order = v_sort,
               is_active = v_active,
               updated_at = now()
         where id = v_id;

        if v_slug <> v_old_slug then
            update public.profiles
               set membership_badge = v_slug,
                   updated_at = now()
             where membership_badge = v_old_slug;
        end if;
    end if;

    return jsonb_build_object('success', true, 'id', v_id);
end;
$$;

revoke all on function public.admin_save_membership_badge(jsonb) from public;
grant execute on function public.admin_save_membership_badge(jsonb) to authenticated;

create or replace function public.admin_delete_membership_badge(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_badge public.membership_badges%rowtype;
    v_plan_count integer := 0;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    select * into v_badge from public.membership_badges where id = p_id for update;
    if not found then
        return jsonb_build_object('success', false, 'error', 'Badge not found.');
    end if;
    if v_badge.slug = 'free' then
        return jsonb_build_object('success', false, 'error', 'The default Free badge cannot be deleted.');
    end if;

    select count(*) into v_plan_count
      from public.membership_plans
     where badge_slug = v_badge.slug;
    if v_plan_count > 0 then
        return jsonb_build_object(
            'success', false,
            'error', format('%s plan(s) still use this badge. Edit or delete those plans first.', v_plan_count)
        );
    end if;

    update public.profiles
       set membership_badge = 'free',
           membership_started_at = null,
           membership_expires_at = null,
           updated_at = now()
     where membership_badge = v_badge.slug;

    delete from public.membership_badges where id = p_id;
    return jsonb_build_object('success', true);
end;
$$;

revoke all on function public.admin_delete_membership_badge(uuid) from public;
grant execute on function public.admin_delete_membership_badge(uuid) to authenticated;

create or replace function public.admin_save_membership_plan(p_plan jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id uuid := nullif(p_plan ->> 'id', '')::uuid;
    v_name text := trim(coalesce(p_plan ->> 'name', ''));
    v_slug text := lower(trim(coalesce(p_plan ->> 'slug', '')));
    v_description text := coalesce(p_plan ->> 'description', '');
    v_badge_slug text := trim(coalesce(p_plan ->> 'badge_slug', ''));
    v_period text := lower(trim(coalesce(p_plan ->> 'billing_period', 'monthly')));
    v_duration integer := coalesce((p_plan ->> 'duration_days')::int, 30);
    v_price numeric := coalesce((p_plan ->> 'price_usdt')::numeric, 0);
    v_compare_text text := trim(coalesce(p_plan ->> 'compare_at_price_usdt', ''));
    v_compare numeric := case when v_compare_text = '' then null else v_compare_text::numeric end;
    v_assistant_days integer := coalesce((p_plan ->> 'assistant_days')::int, 0);
    v_badge_text text := coalesce(p_plan ->> 'badge_text', '');
    v_featured boolean := coalesce((p_plan ->> 'is_featured')::boolean, false);
    v_active boolean := coalesce((p_plan ->> 'is_active')::boolean, true);
    v_sort integer := coalesce((p_plan ->> 'sort_order')::int, 0);
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_name = '' then
        return jsonb_build_object('success', false, 'error', 'Plan name is required.');
    end if;
    if v_badge_slug = '' or not exists (
        select 1 from public.membership_badges where slug = v_badge_slug
    ) then
        return jsonb_build_object('success', false, 'error', 'Choose a valid membership badge for this plan.');
    end if;
    if v_period not in ('monthly', 'yearly') then
        return jsonb_build_object('success', false, 'error', 'Billing period must be monthly or yearly.');
    end if;
    if v_duration < 1 or v_duration > 7300 then
        return jsonb_build_object('success', false, 'error', 'Membership duration must be between 1 and 7300 days.');
    end if;
    if v_price <= 0 or v_price > 10000000 then
        return jsonb_build_object('success', false, 'error', 'Plan price must be greater than 0 USDT.');
    end if;
    if v_compare is not null and v_compare < 0 then
        return jsonb_build_object('success', false, 'error', 'Compare-at price cannot be negative.');
    end if;
    if v_assistant_days < 0 or v_assistant_days > 7300 then
        return jsonb_build_object('success', false, 'error', 'Mining Assistant days must be between 0 and 7300.');
    end if;

    if v_slug = '' then
        v_slug := regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g');
        v_slug := trim(both '-' from v_slug);
        if v_slug = '' then
            v_slug := 'plan-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
        end if;
    end if;
    if v_slug !~ '^[a-z0-9][a-z0-9_-]{0,59}$' then
        return jsonb_build_object('success', false, 'error', 'Plan slug must use lowercase letters, numbers, dashes or underscores.');
    end if;

    if v_id is null then
        if exists (select 1 from public.membership_plans where slug = v_slug) then
            return jsonb_build_object('success', false, 'error', 'A plan with that slug already exists.');
        end if;
        insert into public.membership_plans (
            slug, name, description, badge_slug, billing_period, duration_days,
            price_usdt, compare_at_price_usdt, assistant_days, badge_text,
            is_featured, is_active, sort_order
        ) values (
            v_slug, v_name, v_description, v_badge_slug, v_period, v_duration,
            v_price, v_compare, v_assistant_days, v_badge_text,
            v_featured, v_active, v_sort
        ) returning id into v_id;
    else
        if not exists (select 1 from public.membership_plans where id = v_id) then
            return jsonb_build_object('success', false, 'error', 'Plan not found.');
        end if;
        if exists (select 1 from public.membership_plans where slug = v_slug and id <> v_id) then
            return jsonb_build_object('success', false, 'error', 'A plan with that slug already exists.');
        end if;
        update public.membership_plans
           set slug = v_slug,
               name = v_name,
               description = v_description,
               badge_slug = v_badge_slug,
               billing_period = v_period,
               duration_days = v_duration,
               price_usdt = v_price,
               compare_at_price_usdt = v_compare,
               assistant_days = v_assistant_days,
               badge_text = v_badge_text,
               is_featured = v_featured,
               is_active = v_active,
               sort_order = v_sort,
               updated_at = now()
         where id = v_id;
    end if;

    return jsonb_build_object('success', true, 'id', v_id);
end;
$$;

revoke all on function public.admin_save_membership_plan(jsonb) from public;
grant execute on function public.admin_save_membership_plan(jsonb) to authenticated;

create or replace function public.admin_delete_membership_plan(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    delete from public.membership_plans where id = p_id;
    return jsonb_build_object('success', true);
end;
$$;

revoke all on function public.admin_delete_membership_plan(uuid) from public;
grant execute on function public.admin_delete_membership_plan(uuid) to authenticated;

create or replace function public.admin_review_membership_purchase(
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
    v_purchase public.membership_purchases%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    select * into v_purchase
      from public.membership_purchases
     where id = p_id
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Membership purchase not found.');
    end if;

    if p_status = 'active' then
        update public.membership_purchases
           set verified_at = coalesce(verified_at, now()),
               verified_by = coalesce(auth.uid()::text, 'admin'),
               amount_received_usdt = coalesce(amount_received_usdt, price_usdt),
               updated_at = now()
         where id = p_id;
        return private.membership_activate_purchase(p_id, 'admin');
    end if;

    if p_status in ('rejected', 'cancelled', 'expired') then
        if v_purchase.status = 'active' then
            return jsonb_build_object('success', false, 'error', 'Active memberships cannot be changed from payment review.');
        end if;
        update public.membership_purchases
           set status = p_status,
               rejection_reason = nullif(trim(coalesce(p_reason, '')), ''),
               updated_at = now()
         where id = p_id;
        return jsonb_build_object('success', true, 'status', p_status);
    end if;

    return jsonb_build_object('success', false, 'error', 'Unsupported status.');
end;
$$;

revoke all on function public.admin_review_membership_purchase(uuid, text, text) from public;
grant execute on function public.admin_review_membership_purchase(uuid, text, text) to authenticated;
