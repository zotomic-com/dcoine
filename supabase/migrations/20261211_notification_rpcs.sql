-- ============================================================================
-- Notification helpers: downline "nudge" + admin mining reminders
-- ============================================================================
-- These run as SECURITY DEFINER because regular users may only insert their
-- own notifications under RLS. All callers are authenticated and authorised
-- inside the function before any row is written.

-- 1. A referrer nudges one of their downline users (e.g. an idle referee).
create or replace function public.notify_referral(
    p_referral_id text,
    p_title text,
    p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_caller text := auth.uid()::text;
    v_referrer text;
    v_referee text;
    v_referee_name text;
begin
    if v_caller is null then
        return jsonb_build_object('success', false, 'reason', 'not_authenticated');
    end if;

    select referrer_id, referee_user_id, name
      into v_referrer, v_referee, v_referee_name
      from public.referrals
     where id = p_referral_id;

    if not found then
        return jsonb_build_object('success', false, 'reason', 'referral_not_found');
    end if;

    if v_referrer <> v_caller then
        return jsonb_build_object('success', false, 'reason', 'not_your_referral');
    end if;

    if v_referee is null then
        return jsonb_build_object('success', false, 'reason', 'referee_has_no_account');
    end if;

    -- Anti-spam: one nudge per downline user per 20 hours.
    if exists (
        select 1 from public.notifications
         where user_id = v_referee
           and type = 'mining'
           and created_at > now() - interval '20 hours'
    ) then
        return jsonb_build_object('success', false, 'reason', 'already_notified_recently');
    end if;

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab, is_read)
    values (
        v_referee,
        'user',
        coalesce(nullif(trim(p_title), ''), 'Your mining reactor is idle'),
        coalesce(nullif(trim(p_message), ''), 'Your referrer invited you to start a 24-hour DCOIN mining session.'),
        'mining',
        'mining',
        false
    );

    return jsonb_build_object('success', true, 'referee', v_referee_name);
end;
$$;

grant execute on function public.notify_referral(text, text, text) to authenticated;

-- 2. Admin pushes a single reminder to every inactive miner. A miner is
--    inactive when their latest session is stopped or older than p_idle_days.
create or replace function public.admin_notify_inactive_miners(
    p_title text,
    p_message text,
    p_idle_days integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_count integer := 0;
    v_title text := coalesce(nullif(trim(p_title), ''), 'Start your 24h mining session');
    v_message text := coalesce(
        nullif(trim(p_message), ''),
        'Your DCOIN mining reactor is idle. Activate a session to keep earning every day.'
    );
    v_days integer := greatest(coalesce(p_idle_days, 1), 0);
begin
    if not public.is_admin() then
        return jsonb_build_object('success', false, 'reason', 'not_admin');
    end if;

    with inactive as (
        select p.id
          from public.profiles p
          left join lateral (
              select is_active, last_claim_time, updated_at
                from public.mining_sessions
               where user_id = p.id
               order by updated_at desc
               limit 1
          ) ms on true
         where p.role = 'user'
           and p.account_status = 'active'
           and (
               ms.is_active is null
               or (
                   ms.is_active = false
                   and coalesce(ms.last_claim_time, ms.updated_at) < now() - (v_days || ' days')::interval
               )
           )
           and not exists (
               select 1 from public.notifications n
                where n.user_id = p.id
                  and n.type = 'mining'
                  and n.title = v_title
                  and n.created_at > now() - interval '20 hours'
           )
    ), inserted as (
        insert into public.notifications (user_id, recipient_role, title, message, type, link_tab, is_read)
        select id, 'user', v_title, v_message, 'mining', 'mining', false
          from inactive
        returning 1
    )
    select count(*) into v_count from inserted;

    return jsonb_build_object('success', true, 'count', v_count);
end;
$$;

grant execute on function public.admin_notify_inactive_miners(text, text, integer) to authenticated;

-- 3. Admin pushes a notification to one specific account.
create or replace function public.admin_notify_user(
    p_user_id text,
    p_title text,
    p_message text,
    p_type text default 'info',
    p_link_tab text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        return jsonb_build_object('success', false, 'reason', 'not_admin');
    end if;

    if not exists (select 1 from public.profiles where id = p_user_id) then
        return jsonb_build_object('success', false, 'reason', 'user_not_found');
    end if;

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab, is_read)
    values (
        p_user_id,
        'user',
        coalesce(nullif(trim(p_title), ''), 'Dcoine notification'),
        coalesce(nullif(trim(p_message), ''), 'You have a new message from the Dcoine team.'),
        case when p_type in ('info', 'success', 'warning', 'alert', 'trade', 'mining') then p_type else 'info' end,
        p_link_tab,
        false
    );

    return jsonb_build_object('success', true);
end;
$$;

grant execute on function public.admin_notify_user(text, text, text, text, text) to authenticated;
