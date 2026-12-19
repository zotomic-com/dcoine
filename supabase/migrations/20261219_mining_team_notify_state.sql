-- ============================================================================
-- 20261219 Mining team notified-state bells
--
-- The Mining page shows a bell on each downline referee. Pressing it (or the
-- network "notify inactive miners" action) now records who pinged whom in
-- public.mining_pings so the bell stays green after a reload and shows
-- "You notified this user" on hover.
--
-- 1. public.mining_pings (one latest ping per sender -> recipient)
-- 2. notify_referral records the ping
-- 3. notify_network_inactive_miners records pings for every recipient
-- 4. get_referral_team returns notified / notifiedAt per member
-- ============================================================================

create table if not exists public.mining_pings (
    id uuid primary key default gen_random_uuid(),
    sender_id text not null references public.profiles(id) on delete cascade,
    recipient_id text not null references public.profiles(id) on delete cascade,
    referral_id text,
    channel text not null default 'referral'
        check (channel in ('referral', 'network')),
    title text not null default '',
    message text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (sender_id, recipient_id)
);

create index if not exists mining_pings_sender_idx
    on public.mining_pings (sender_id, created_at desc);
create index if not exists mining_pings_recipient_idx
    on public.mining_pings (recipient_id, created_at desc);

alter table public.mining_pings enable row level security;

drop policy if exists "mining pings sender read" on public.mining_pings;
create policy "mining pings sender read"
    on public.mining_pings
    for select
    using (sender_id = auth.uid()::text or public.is_admin());

grant select on public.mining_pings to authenticated;

-- ----------------------------------------------------------------------------
-- 1. notify_referral: same anti-spam rules, plus persist the notified state.
-- ----------------------------------------------------------------------------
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
    v_title text;
    v_message text;
    v_notified_at timestamptz;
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

    -- Anti-spam: one nudge from this sender to this downline user per 20 hours.
    if exists (
        select 1 from public.mining_pings
         where sender_id = v_caller
           and recipient_id = v_referee
           and created_at > now() - interval '20 hours'
    ) then
        return jsonb_build_object('success', false, 'reason', 'already_notified_recently');
    end if;

    v_title := coalesce(nullif(trim(p_title), ''), 'Your mining reactor is idle');
    v_message := coalesce(
        nullif(trim(p_message), ''),
        'Your referrer invited you to start a 24-hour DCOIN mining session.'
    );

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab, is_read)
    values (v_referee, 'user', v_title, v_message, 'mining', 'mining', false);

    insert into public.mining_pings (
        sender_id, recipient_id, referral_id, channel, title, message, created_at, updated_at
    ) values (
        v_caller, v_referee, p_referral_id, 'referral', v_title, v_message, now(), now()
    )
    on conflict (sender_id, recipient_id) do update
       set referral_id = excluded.referral_id,
           channel = excluded.channel,
           title = excluded.title,
           message = excluded.message,
           created_at = now(),
           updated_at = now()
    returning created_at into v_notified_at;

    return jsonb_build_object(
        'success', true,
        'recipient_id', v_referee,
        'referee', v_referee_name,
        'notified', true,
        'notified_at', v_notified_at
    );
end;
$$;

grant execute on function public.notify_referral(text, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. notify_network_inactive_miners: persist a ping row for every recipient
--    that was actually notified in this call.
-- ----------------------------------------------------------------------------
create or replace function public.notify_network_inactive_miners(
    p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_me public.profiles%rowtype;
    v_title constant text := 'Mining network reminder';
    v_sender text;
    v_message text;
    v_count integer := 0;
    v_recipients jsonb := '[]'::jsonb;
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'reason', 'not_authenticated');
    end if;

    select * into v_me from public.profiles where id = v_uid;
    if v_me.id is null then
        return jsonb_build_object('success', false, 'reason', 'profile_not_found');
    end if;

    v_sender := coalesce(
        nullif(trim(v_me.username), ''),
        nullif(trim(v_me.email), ''),
        'A member of your referral network'
    );

    v_message := coalesce(
        nullif(trim(p_message), ''),
        v_sender || ' invited you to start your free 24-hour DCOIN mining session.'
    );

    with recursive ancestors as (
        select p.id, p.referral_code, p.referred_by, 0 as depth
          from public.profiles p
         where p.id = v_uid
        union all
        select parent.id, parent.referral_code, parent.referred_by, a.depth + 1
          from public.profiles parent
          join ancestors a on upper(parent.referral_code) = upper(a.referred_by)
         where a.referred_by is not null
           and a.depth < 20
    ),
    downline as (
        select p.id, p.referral_code, 0 as depth
          from public.profiles p
         where upper(p.referred_by) = upper(v_me.referral_code)
        union all
        select child.id, child.referral_code, d.depth + 1
          from public.profiles child
          join downline d on upper(child.referred_by) = upper(d.referral_code)
         where d.depth < 20
    ),
    network as (
        select id from ancestors where id <> v_uid
        union
        select id from downline where id <> v_uid
    ),
    inactive as (
        select p.id
          from public.profiles p
         where p.id in (select id from network)
           and p.account_status = 'active'
           and not exists (
               select 1 from public.mining_sessions ms
                where ms.user_id = p.id
                  and ms.is_active = true
                  and ms.end_time is not null
                  and ms.end_time > now()
           )
           and not exists (
               select 1 from public.notifications n
                where n.user_id = p.id
                  and n.title = v_title
                  and n.created_at > now() - interval '24 hours'
           )
    ),
    inserted as (
        insert into public.notifications (
            user_id, recipient_role, title, message, type, link_tab, is_read, created_at
        )
        select id, 'user', v_title, v_message, 'mining', 'mining', false, now()
          from inactive
        returning user_id
    ),
    pings as (
        insert into public.mining_pings (
            sender_id, recipient_id, channel, title, message, created_at, updated_at
        )
        select v_uid, user_id, 'network', v_title, v_message, now(), now()
          from inserted
        on conflict (sender_id, recipient_id) do update
           set channel = excluded.channel,
               title = excluded.title,
               message = excluded.message,
               created_at = now(),
               updated_at = now()
        returning recipient_id
    )
    select count(*)::int, coalesce(jsonb_agg(recipient_id), '[]'::jsonb)
      into v_count, v_recipients
      from pings;

    return jsonb_build_object('success', true, 'count', v_count, 'recipients', v_recipients);
end;
$$;

grant execute on function public.notify_network_inactive_miners(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 3. get_referral_team: exposed notified / notifiedAt for the caller's pings.
-- ----------------------------------------------------------------------------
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
                'notified', exists (
                    select 1
                      from public.mining_pings mp
                     where mp.sender_id = v_uid
                       and mp.recipient_id = c.id
                ),
                'notifiedAt', (
                    select mp.created_at
                      from public.mining_pings mp
                     where mp.sender_id = v_uid
                       and mp.recipient_id = c.id
                     limit 1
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
