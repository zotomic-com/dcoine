-- Notification fixes:
--   1. Network mining pings name the sender instead of saying "Someone".
--   2. A safe RPC for user-triggered admin alerts (broadcast_notification
--      requires an admin, so regular users could never reach the admin inbox).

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

    -- Recipients must see who pinged them, not a generic "someone".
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
        returning 1
    )
    select count(*) into v_count from inserted;

    return jsonb_build_object('success', true, 'count', v_count);
end;
$$;

grant execute on function public.notify_network_inactive_miners(text) to authenticated;

-- Any signed-in user can raise an alert in the admin inbox (swap settlement,
-- treasury movements, etc.). Admin-only fields stay protected elsewhere.
create or replace function public.notify_admins(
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
declare
    v_uid text := auth.uid()::text;
    v_title text := left(trim(coalesce(p_title, '')), 160);
    v_message text := left(trim(coalesce(p_message, '')), 2000);
    v_type text;
    v_id text;
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'reason', 'not_authenticated');
    end if;
    if v_title = '' or v_message = '' then
        return jsonb_build_object('success', false, 'reason', 'empty');
    end if;

    v_type := case
        when p_type in ('info', 'success', 'warning', 'alert', 'trade', 'mining') then p_type
        else 'info'
    end;

    -- Cheap anti-spam: ignore an identical alert raised within the last 5 min.
    if exists (
        select 1 from public.notifications n
         where n.recipient_role = 'admin'
           and n.user_id is null
           and n.title = v_title
           and n.message = v_message
           and n.created_at > now() - interval '5 minutes'
    ) then
        return jsonb_build_object('success', true, 'duplicate', true);
    end if;

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab, is_read)
    values (null, 'admin', v_title, v_message, v_type, p_link_tab, false)
    returning id into v_id;

    return jsonb_build_object('success', true, 'id', v_id);
end;
$$;

grant execute on function public.notify_admins(text, text, text, text) to authenticated;
