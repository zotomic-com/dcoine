-- ==============================================================================
-- CLICK-TRIGGERED ADS: SERVER-AUTHORITATIVE GATES & REWARDED BOOST
-- ==============================================================================
-- Run once in the Supabase SQL editor (or `supabase db push`).
--
-- Model:
--   claim, start_mining : max 1 completed ad per rolling 24h
--   boost_mining        : max 3 completed ads per rolling 24h -> +1 DC/24h bonus
--
-- Every ad view is a two-step handshake:
--   ad_gate_begin(...)    -> creates a short-lived pending event
--   ad_gate_complete(...)  -> marks it completed and returns whether the
--                             rolling-24h target was reached
--
-- Guarantees enforced here (not in the browser):
--   * authenticated user only
--   * rolling 24h per-user cap per action
--   * per-device and per-IP caps across accounts
--   * account-age gate against throwaway loops
--   * idempotency key so a replayed request cannot create a second event
-- ==============================================================================

create extension if not exists pgcrypto;

create table if not exists public.ad_events (
    id uuid primary key default gen_random_uuid(),
    user_id text not null references public.profiles(id) on delete cascade,
    action text not null check (action in ('claim', 'start_mining', 'boost_mining')),
    status text not null default 'pending' check (status in ('pending', 'completed', 'expired')),
    idempotency_key text not null,
    device_id text,
    ip text,
    rewarded boolean not null default false,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default (now() + interval '20 minutes'),
    completed_at timestamptz,
    unique (user_id, idempotency_key)
);

create index if not exists idx_ad_events_user_action
    on public.ad_events (user_id, action, status, completed_at desc);
create index if not exists idx_ad_events_device
    on public.ad_events (device_id, created_at desc);
create index if not exists idx_ad_events_ip
    on public.ad_events (ip, created_at desc);

alter table public.ad_events enable row level security;

-- Users may read their own history (useful for support); all writes go through
-- the security-definer RPCs below.
drop policy if exists "Users read own ad events" on public.ad_events;
create policy "Users read own ad events" on public.ad_events for select
    using (auth.uid()::text = user_id);

-- ------------------------------------------------------------------------------
-- Helpers
-- ------------------------------------------------------------------------------

create or replace function public.ad_action_required(p_action text)
returns integer
language sql
immutable
as $$
    select case when p_action = 'boost_mining' then 3 else 1 end;
$$;

-- First hop of X-Forwarded-For, when Supabase exposes request headers.
create or replace function public.ad_request_ip()
returns text
language plpgsql
stable
as $$
declare
    h json;
begin
    begin
        h := nullif(current_setting('request.headers', true), '')::json;
    exception when others then
        h := null;
    end;
    return nullif(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1), '');
end;
$$;

-- ------------------------------------------------------------------------------
-- Status: how many ads completed in the last 24h for this action
-- ------------------------------------------------------------------------------
create or replace function public.ad_gate_status(p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user text := auth.uid()::text;
    v_required integer := public.ad_action_required(p_action);
    v_watched integer := 0;
    v_next timestamptz;
begin
    if v_user is null then
        raise exception 'Not authenticated';
    end if;
    if p_action not in ('claim', 'start_mining', 'boost_mining') then
        raise exception 'Invalid ad action: %', p_action;
    end if;

    select count(*), min(completed_at) + interval '24 hours'
      into v_watched, v_next
      from public.ad_events
     where user_id = v_user
       and action = p_action
       and status = 'completed'
       and completed_at > now() - interval '24 hours';

    return jsonb_build_object(
        'watched', v_watched,
        'required', v_required,
        'remaining', greatest(v_required - v_watched, 0),
        'reward_claimed', v_watched >= v_required,
        'next_reset_at', v_next
    );
end;
$$;

-- ------------------------------------------------------------------------------
-- Begin: create a pending, short-lived ad event (idempotent per key)
-- ------------------------------------------------------------------------------
create or replace function public.ad_gate_begin(
    p_action text,
    p_idempotency_key text,
    p_device_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user text := auth.uid()::text;
    v_required integer := public.ad_action_required(p_action);
    v_watched integer := 0;
    v_pending integer := 0;
    v_device_count integer := 0;
    v_ip_count integer := 0;
    v_ip text := public.ad_request_ip();
    v_id uuid;
    v_created timestamptz;
begin
    if v_user is null then
        raise exception 'Not authenticated';
    end if;
    if p_action not in ('claim', 'start_mining', 'boost_mining') then
        raise exception 'Invalid ad action: %', p_action;
    end if;
    if p_idempotency_key is null or length(p_idempotency_key) < 8 then
        raise exception 'Invalid idempotency key';
    end if;
    if p_device_id is not null and length(p_device_id) > 128 then
        raise exception 'Invalid device id';
    end if;

    select created_at into v_created from public.profiles where id = v_user;
    if v_created is null then
        raise exception 'Profile not found';
    end if;
    -- Throwaway-account guard: brand-new accounts cannot farm the bonus.
    if v_created > now() - interval '10 minutes' then
        return jsonb_build_object(
            'status', 'too_new',
            'watched', 0,
            'required', v_required,
            'remaining', v_required
        );
    end if;

    update public.ad_events
       set status = 'expired'
     where user_id = v_user and status = 'pending' and expires_at <= now();

    -- Idempotent replay of the same key returns the existing event.
    select id into v_id
      from public.ad_events
     where user_id = v_user and idempotency_key = p_idempotency_key
     limit 1;
    if v_id is not null then
        select count(*) into v_watched
          from public.ad_events
         where user_id = v_user and action = p_action and status = 'completed'
           and completed_at > now() - interval '24 hours';
        return jsonb_build_object(
            'status', 'ok',
            'event_id', v_id,
            'watched', v_watched,
            'required', v_required,
            'remaining', greatest(v_required - v_watched, 0)
        );
    end if;

    select count(*) into v_watched
      from public.ad_events
     where user_id = v_user and action = p_action and status = 'completed'
       and completed_at > now() - interval '24 hours';
    if v_watched >= v_required then
        return jsonb_build_object(
            'status', 'limit',
            'watched', v_watched,
            'required', v_required,
            'remaining', 0
        );
    end if;

    -- Do not let a single account hoard pending events.
    select count(*) into v_pending
      from public.ad_events
     where user_id = v_user and status = 'pending' and expires_at > now();
    if v_pending >= 3 then
        return jsonb_build_object(
            'status', 'busy',
            'watched', v_watched,
            'required', v_required,
            'remaining', greatest(v_required - v_watched, 0)
        );
    end if;

    if p_device_id is not null then
        select count(*) into v_device_count
          from public.ad_events
         where device_id = p_device_id and status = 'completed'
           and completed_at > now() - interval '24 hours';
        if v_device_count >= 15 then
            return jsonb_build_object(
                'status', 'device_limit',
                'watched', v_watched,
                'required', v_required,
                'remaining', greatest(v_required - v_watched, 0)
            );
        end if;
    end if;

    if v_ip is not null then
        select count(*) into v_ip_count
          from public.ad_events
         where ip = v_ip and status = 'completed'
           and completed_at > now() - interval '24 hours';
        if v_ip_count >= 60 then
            return jsonb_build_object(
                'status', 'ip_limit',
                'watched', v_watched,
                'required', v_required,
                'remaining', greatest(v_required - v_watched, 0)
            );
        end if;
    end if;

    insert into public.ad_events (user_id, action, idempotency_key, device_id, ip)
    values (v_user, p_action, p_idempotency_key, p_device_id, v_ip)
    returning id into v_id;

    return jsonb_build_object(
        'status', 'ok',
        'event_id', v_id,
        'watched', v_watched,
        'required', v_required,
        'remaining', greatest(v_required - v_watched, 0)
    );
end;
$$;

-- ------------------------------------------------------------------------------
-- Complete: mark the event watched and report whether the bonus was unlocked
-- ------------------------------------------------------------------------------
create or replace function public.ad_gate_complete(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user text := auth.uid()::text;
    v_row public.ad_events%rowtype;
    v_required integer;
    v_watched integer := 0;
    v_rewarded boolean := false;
begin
    if v_user is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_row
      from public.ad_events
     where id = p_event_id and user_id = v_user
     for update;
    if not found then
        return jsonb_build_object('status', 'invalid');
    end if;

    v_required := public.ad_action_required(v_row.action);

    -- Idempotent replay: never double-count the same event.
    if v_row.status = 'completed' then
        select count(*) into v_watched
          from public.ad_events
         where user_id = v_user and action = v_row.action and status = 'completed'
           and completed_at > now() - interval '24 hours';
        return jsonb_build_object(
            'status', 'ok',
            'watched', v_watched,
            'required', v_required,
            'remaining', greatest(v_required - v_watched, 0),
            'rewarded', v_row.rewarded
        );
    end if;

    if v_row.status <> 'pending' or v_row.expires_at <= now() then
        update public.ad_events set status = 'expired'
         where id = v_row.id and status = 'pending';
        return jsonb_build_object('status', 'expired');
    end if;

    update public.ad_events
       set status = 'completed', completed_at = now()
     where id = v_row.id;

    select count(*) into v_watched
      from public.ad_events
     where user_id = v_user and action = v_row.action and status = 'completed'
       and completed_at > now() - interval '24 hours';

    -- Only the completion that reaches the target grants the boost bonus.
    if v_row.action = 'boost_mining' and v_watched >= v_required then
        v_rewarded := true;
        update public.ad_events set rewarded = true where id = v_row.id;
    end if;

    return jsonb_build_object(
        'status', 'ok',
        'watched', v_watched,
        'required', v_required,
        'remaining', greatest(v_required - v_watched, 0),
        'rewarded', v_rewarded
    );
end;
$$;

-- ------------------------------------------------------------------------------
-- Cancel: release a pending event when the ad was skipped / did not fill
-- ------------------------------------------------------------------------------
create or replace function public.ad_gate_cancel(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user text := auth.uid()::text;
begin
    if v_user is null then
        raise exception 'Not authenticated';
    end if;

    update public.ad_events
       set status = 'expired'
     where id = p_event_id and user_id = v_user and status = 'pending';

    return jsonb_build_object('status', 'ok');
end;
$$;

grant execute on function public.ad_gate_status(text) to authenticated;
grant execute on function public.ad_gate_begin(text, text, text) to authenticated;
grant execute on function public.ad_gate_complete(uuid) to authenticated;
grant execute on function public.ad_gate_cancel(uuid) to authenticated;
