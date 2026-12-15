-- ============================================================================
-- 20261215 Device security settings + trusted devices + assistant payment
--          resume / clear controls
--
-- 1. public.user_security_settings (per-user auto-lock preferences)
-- 2. public.user_trusted_devices   (devices that skip the app-unlock PIN)
-- 3. RPCs to load/save settings and trust/untrust the current device
-- 4. Mining Assistant:
--      - hidden_by_user flag on subscriptions
--      - get_mining_assistant_state excludes cleared rows and returns full
--        payment details for the expandable Activations list
--      - resume_mining_assistant_payment(uuid) re-opens a pending payment
--      - clear_mining_assistant_subscription(uuid) cancels pending requests
--        and clears them from the user's list
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------
create table if not exists public.user_security_settings (
    user_id text primary key references public.profiles(id) on delete cascade,
    device_lock_enabled boolean not null default true,
    inactivity_minutes integer not null default 15
        check (inactivity_minutes >= 1 and inactivity_minutes <= 10080),
    require_pin_for_transactions boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.user_trusted_devices (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references public.profiles(id) on delete cascade,
    device_id text not null,
    label text not null default '',
    user_agent text not null default '',
    created_at timestamptz not null default now(),
    last_seen_at timestamptz not null default now(),
    unique (user_id, device_id)
);

create index if not exists user_trusted_devices_user_idx
    on public.user_trusted_devices (user_id, last_seen_at desc);

alter table public.user_security_settings enable row level security;
alter table public.user_trusted_devices enable row level security;

drop policy if exists "users manage own security settings" on public.user_security_settings;
create policy "users manage own security settings"
    on public.user_security_settings
    for all
    using (auth.uid()::text = user_id)
    with check (auth.uid()::text = user_id);

drop policy if exists "users manage own trusted devices" on public.user_trusted_devices;
create policy "users manage own trusted devices"
    on public.user_trusted_devices
    for all
    using (auth.uid()::text = user_id)
    with check (auth.uid()::text = user_id);

grant select, insert, update, delete on public.user_security_settings to authenticated;
grant select, insert, update, delete on public.user_trusted_devices to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Security settings RPCs
-- ----------------------------------------------------------------------------
create or replace function public.get_user_security_settings(p_device_id text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_device text := nullif(trim(coalesce(p_device_id, '')), '');
    v_row public.user_security_settings%rowtype;
    v_trusted boolean := false;
    v_devices jsonb;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_row
      from public.user_security_settings
     where user_id = v_uid;

    if v_device is not null then
        v_trusted := exists (
            select 1 from public.user_trusted_devices
             where user_id = v_uid and device_id = v_device
        );
    end if;

    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'device_id', d.device_id,
                'label', d.label,
                'user_agent', d.user_agent,
                'created_at', d.created_at,
                'last_seen_at', d.last_seen_at
            ) order by d.last_seen_at desc
        ),
        '[]'::jsonb
    )
    into v_devices
    from public.user_trusted_devices d
    where d.user_id = v_uid;

    return jsonb_build_object(
        'device_lock_enabled', coalesce(v_row.device_lock_enabled, true),
        'inactivity_minutes', coalesce(v_row.inactivity_minutes, 15),
        'require_pin_for_transactions', coalesce(v_row.require_pin_for_transactions, true),
        'device_trusted', v_trusted,
        'trusted_devices', v_devices
    );
end;
$$;

create or replace function public.save_user_security_settings(
    p_device_lock_enabled boolean,
    p_inactivity_minutes integer,
    p_device_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_minutes integer := coalesce(p_inactivity_minutes, 15);
    v_device text := nullif(trim(coalesce(p_device_id, '')), '');
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if v_minutes < 1 or v_minutes > 10080 then
        return jsonb_build_object(
            'success', false,
            'error', 'Inactivity time must be between 1 minute and 7 days.'
        );
    end if;

    insert into public.user_security_settings (
        user_id, device_lock_enabled, inactivity_minutes, updated_at
    ) values (
        v_uid, coalesce(p_device_lock_enabled, true), v_minutes, now()
    )
    on conflict (user_id) do update
       set device_lock_enabled = excluded.device_lock_enabled,
           inactivity_minutes = excluded.inactivity_minutes,
           updated_at = now();

    return public.get_user_security_settings(v_device) || jsonb_build_object('success', true);
end;
$$;

create or replace function public.trust_user_device(
    p_device_id text,
    p_label text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_device text := nullif(trim(coalesce(p_device_id, '')), '');
    v_label text := coalesce(nullif(trim(coalesce(p_label, '')), ''), 'This device');
    v_ua text := '';
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if v_device is null or length(v_device) < 8 then
        return jsonb_build_object('success', false, 'error', 'Invalid device identifier.');
    end if;

    begin
        v_ua := left(coalesce(current_setting('request.headers', true)::jsonb ->> 'user-agent', ''), 300);
    exception when others then
        v_ua := '';
    end;

    insert into public.user_trusted_devices (
        user_id, device_id, label, user_agent, created_at, last_seen_at
    ) values (
        v_uid, v_device, left(v_label, 80), v_ua, now(), now()
    )
    on conflict (user_id, device_id) do update
       set label = excluded.label,
           user_agent = excluded.user_agent,
           last_seen_at = now();

    return public.get_user_security_settings(v_device) || jsonb_build_object('success', true);
end;
$$;

create or replace function public.untrust_user_device(p_device_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_device text := nullif(trim(coalesce(p_device_id, '')), '');
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if v_device is null then
        return jsonb_build_object('success', false, 'error', 'Invalid device identifier.');
    end if;

    delete from public.user_trusted_devices
     where user_id = v_uid and device_id = v_device;

    return public.get_user_security_settings(v_device) || jsonb_build_object('success', true);
end;
$$;

revoke all on function public.get_user_security_settings(text) from public;
revoke all on function public.save_user_security_settings(boolean, integer, text) from public;
revoke all on function public.trust_user_device(text, text) from public;
revoke all on function public.untrust_user_device(text) from public;
grant execute on function public.get_user_security_settings(text) to authenticated;
grant execute on function public.save_user_security_settings(boolean, integer, text) to authenticated;
grant execute on function public.trust_user_device(text, text) to authenticated;
grant execute on function public.untrust_user_device(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 3. Mining Assistant: hide/clear + resume pending payments
-- ----------------------------------------------------------------------------
alter table public.mining_assistant_subscriptions
    add column if not exists hidden_by_user boolean not null default false;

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
        select id, plan_id, plan_name, plan_slug, duration_days, price_usdt,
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
        'mining_end_time', v_mining.end_time
    );
end;
$$;

-- Re-opens the payment panel for a pending / rejected request the user left
-- earlier without paying. Returns the same shape as request_mining_assistant_payment.
create or replace function public.resume_mining_assistant_payment(p_subscription_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_sub public.mining_assistant_subscriptions%rowtype;
    v_settings jsonb;
    v_pay_address text;
    v_contract text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_sub
      from public.mining_assistant_subscriptions
     where id = p_subscription_id and user_id = v_uid
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Payment request not found.');
    end if;
    if v_sub.status not in ('awaiting_payment', 'verifying', 'rejected') then
        return jsonb_build_object('success', false, 'error', 'This payment request is no longer pending.');
    end if;
    if v_sub.is_trial or v_sub.price_usdt <= 0 then
        return jsonb_build_object('success', false, 'error', 'This activation does not need a payment.');
    end if;

    select value into v_settings
      from public.app_content where key = 'mining_assistant_settings';

    v_pay_address := coalesce(nullif(trim(v_sub.pay_address), ''), v_settings ->> 'payAddress', '');
    v_contract := lower(coalesce(nullif(trim(v_sub.token_contract), ''), v_settings ->> 'tokenContract', ''));

    if v_pay_address = '' or v_contract = '' then
        return jsonb_build_object(
            'success', false,
            'error', 'The assistant payment address is not configured yet. Please contact support.'
        );
    end if;

    return jsonb_build_object(
        'success', true,
        'subscription_id', v_sub.id,
        'plan_id', coalesce(v_sub.plan_id::text, ''),
        'plan_name', v_sub.plan_name,
        'price_usdt', v_sub.price_usdt,
        'first_purchase', v_sub.is_first_purchase,
        'duration_days', v_sub.duration_days,
        'network', v_sub.chain,
        'network_label', coalesce(v_settings ->> 'networkLabel', 'BNB Smart Chain (BEP20)'),
        'token_symbol', v_sub.token_symbol,
        'token_contract', v_contract,
        'token_decimals', coalesce((v_settings ->> 'tokenDecimals')::int, 18),
        'pay_address', v_pay_address,
        'min_confirmations', coalesce((v_settings ->> 'minConfirmations')::int, 1),
        'status', v_sub.status,
        'existing_tx_hash', coalesce(v_sub.tx_hash, '')
    );
end;
$$;

-- Cancels a pending payment request and hides/clears it from the user's list.
create or replace function public.clear_mining_assistant_subscription(p_subscription_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_sub public.mining_assistant_subscriptions%rowtype;
    v_status text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_sub
      from public.mining_assistant_subscriptions
     where id = p_subscription_id and user_id = v_uid
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Activation entry not found.');
    end if;
    if v_sub.status = 'active' then
        return jsonb_build_object('success', false, 'error', 'An active assistant cannot be cleared.');
    end if;

    v_status := case
        when v_sub.status in ('awaiting_payment', 'verifying', 'rejected') then 'cancelled'
        else v_sub.status
    end;

    update public.mining_assistant_subscriptions
       set status = v_status,
           hidden_by_user = true,
           updated_at = now()
     where id = v_sub.id;

    return jsonb_build_object(
        'success', true,
        'subscription_id', v_sub.id,
        'status', v_status
    );
end;
$$;

revoke all on function public.resume_mining_assistant_payment(uuid) from public;
revoke all on function public.clear_mining_assistant_subscription(uuid) from public;
grant execute on function public.get_mining_assistant_state() to authenticated;
grant execute on function public.resume_mining_assistant_payment(uuid) to authenticated;
grant execute on function public.clear_mining_assistant_subscription(uuid) to authenticated;
