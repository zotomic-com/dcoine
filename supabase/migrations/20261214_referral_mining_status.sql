-- Mining status was reported from the registration row (referrals.status) and
-- from a stale mining_sessions.is_active flag, so expired sessions still looked
-- like "Mining Now". A session is only live while is_active AND end_time is in
-- the future. This migration:
--   1. normalises expired sessions,
--   2. exposes a maintenance RPC the client can call on load,
--   3. adds get_referral_team() with a live mining flag per downline member,
--   4. fixes admin_notify_inactive_miners() to use the same live predicate.

-- 1. Expired sessions are not active any more.
update public.mining_sessions
   set is_active = false,
       updated_at = now()
 where is_active = true
   and end_time is not null
   and end_time <= now();

-- 2. Idempotent maintenance RPC (safe to call on every app load/login).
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
       and end_time <= now();
    get diagnostics v_count = row_count;
    return v_count;
end;
$$;

grant execute on function public.expire_stale_mining_sessions() to authenticated;

-- 3. My downline (people who used my referral code), with their live mining
--    status so the app never reports an idle referee as "Mining Now".
create or replace function public.get_referral_team(p_max_depth integer default 3)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_code text;
    v_result jsonb;
begin
    if v_uid is null then
        return '[]'::jsonb;
    end if;

    select p.referral_code into v_code
      from public.profiles p
     where p.id = v_uid;

    if coalesce(v_code, '') = '' then
        return '[]'::jsonb;
    end if;

    with recursive chain as (
        select child.id, child.username, child.email, child.referral_code,
               child.referred_by, child.created_at, 1 as depth
          from public.profiles child
         where upper(coalesce(child.referred_by, '')) = upper(v_code)
        union all
        select child.id, child.username, child.email, child.referral_code,
               child.referred_by, child.created_at, c.depth + 1
          from public.profiles child
          join chain c on upper(coalesce(child.referred_by, '')) = upper(coalesce(c.referral_code, ''))
         where c.depth < greatest(coalesce(p_max_depth, 3), 1)
    )
    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'id', c.id,
                'name', coalesce(nullif(c.username, ''), c.email),
                'email', c.email,
                'joinedAt', c.created_at,
                'depth', c.depth,
                'mining', exists (
                    select 1
                      from public.mining_sessions ms
                     where ms.user_id = c.id
                       and ms.is_active = true
                       and ms.end_time is not null
                       and ms.end_time > now()
                ),
                'dcoinEarnedBonus', coalesce((
                    select r.dcoin_earned_bonus
                      from public.referrals r
                     where r.referee_user_id = c.id
                       and r.referrer_id = v_uid
                     limit 1
                ), 0)
            )
            order by c.depth, c.created_at
        ),
        '[]'::jsonb
    )
    into v_result
    from chain c;

    return v_result;
end;
$$;

grant execute on function public.get_referral_team(integer) to authenticated;

-- 4. Admin idle-miner reminders must treat expired sessions as idle.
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
              select is_active, end_time, last_claim_time, updated_at
                from public.mining_sessions
               where user_id = p.id
               order by updated_at desc
               limit 1
          ) ms on true
         where p.role = 'user'
           and p.account_status = 'active'
           and (
               ms.is_active is null
               or ms.is_active = false
               or ms.end_time is null
               or ms.end_time <= now()
           )
           and coalesce(ms.last_claim_time, ms.updated_at) < now() - (v_days || ' days')::interval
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
