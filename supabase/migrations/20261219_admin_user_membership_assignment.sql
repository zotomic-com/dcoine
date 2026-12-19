-- ============================================================================
-- 20261219 Admin user membership & Mining Assistant assignment
--
-- Lets an administrator assign a membership badge (with a duration in days)
-- and grant / revoke Mining Assistant days for a specific user from
-- Admin -> Users -> Edit User.
--
-- 1. public.admin_get_user_membership(user_id)  -> current badge + assistant
-- 2. public.admin_assign_user_membership(...)   -> update badge / assistant days
--
-- All state is stored in public.profiles, public.membership_badges and
-- public.mining_assistant_subscriptions so it survives reloads and devices.
-- ============================================================================

create or replace function public.admin_get_user_membership(p_user_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_profile public.profiles%rowtype;
    v_badge public.membership_badges%rowtype;
    v_active boolean := false;
    v_badge_slug text := 'free';
    v_assistant_plan text;
    v_assistant_until timestamptz;
    v_badges jsonb := '[]'::jsonb;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    if p_user_id is null or trim(p_user_id) = '' then
        return jsonb_build_object('success', false, 'error', 'User id is required.');
    end if;

    select * into v_profile
      from public.profiles
     where id = p_user_id;

    if not found then
        return jsonb_build_object('success', false, 'error', 'User not found.');
    end if;

    v_active := coalesce(nullif(trim(v_profile.membership_badge), ''), 'free') <> 'free'
        and v_profile.membership_expires_at is not null
        and v_profile.membership_expires_at > now();

    v_badge_slug := case
        when v_active then coalesce(nullif(trim(v_profile.membership_badge), ''), 'free')
        else 'free'
    end;

    select * into v_badge
      from public.membership_badges
     where slug = v_badge_slug;

    if not found then
        select * into v_badge
          from public.membership_badges
         where slug = 'free';
    end if;

    select s.plan_name, s.expires_at
      into v_assistant_plan, v_assistant_until
      from public.mining_assistant_subscriptions s
     where s.user_id = p_user_id
       and s.status = 'active'
       and s.expires_at is not null
       and s.expires_at > now()
     order by s.expires_at desc
     limit 1;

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
    from public.membership_badges b;

    return jsonb_build_object(
        'success', true,
        'user_id', p_user_id,
        'badge_slug', v_badge_slug,
        'stored_badge_slug', coalesce(nullif(trim(v_profile.membership_badge), ''), 'free'),
        'badge_name', coalesce(v_badge.name, 'Free'),
        'badge_color', coalesce(v_badge.color, '#94a3b8'),
        'badge_icon', coalesce(v_badge.icon, 'user'),
        'active', v_active,
        'started_at', v_profile.membership_started_at,
        'expires_at', v_profile.membership_expires_at,
        'assistant_active', v_assistant_until is not null,
        'assistant_plan_name', v_assistant_plan,
        'assistant_expires_at', v_assistant_until,
        'badges', v_badges
    );
end;
$$;

revoke all on function public.admin_get_user_membership(text) from public;
grant execute on function public.admin_get_user_membership(text) to authenticated;

create or replace function public.admin_assign_user_membership(
    p_user_id text,
    p_badge_slug text default null,
    p_days integer default null,
    p_assistant_days integer default 0,
    p_revoke_assistant boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_profile public.profiles%rowtype;
    v_badge public.membership_badges%rowtype;
    v_now timestamptz := now();
    v_slug text;
    v_days integer;
    v_assistant_days integer;
    v_base timestamptz;
    v_started timestamptz;
    v_new_expiry timestamptz;
    v_badge_for_notice text;
    v_messages text[] := array[]::text[];
    v_assistant_until timestamptz;
    v_claims text := current_setting('request.jwt.claims', true);
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    if p_user_id is null or trim(p_user_id) = '' then
        return jsonb_build_object('success', false, 'error', 'User id is required.');
    end if;

    select * into v_profile
      from public.profiles
     where id = p_user_id
     for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'User not found.');
    end if;

    v_assistant_days := greatest(0, least(coalesce(p_assistant_days, 0), 7300));
    v_slug := nullif(lower(trim(coalesce(p_badge_slug, ''))), '');
    v_badge_for_notice := coalesce(nullif(trim(v_profile.membership_badge), ''), 'free');

    if coalesce(p_revoke_assistant, false) and v_assistant_days > 0 then
        return jsonb_build_object(
            'success', false,
            'error', 'Choose either to add Assistant days or to remove access, not both.'
        );
    end if;

    if v_slug is not null then
        if v_slug = 'free' then
            update public.profiles
               set membership_badge = 'free',
                   membership_started_at = null,
                   membership_expires_at = null,
                   updated_at = v_now
             where id = p_user_id;

            update public.membership_purchases
               set status = 'expired',
                   updated_at = v_now
             where user_id = p_user_id
               and status = 'active';

            v_badge_for_notice := 'free';
            v_messages := array_append(v_messages, 'membership badge set to Free');
        else
            select * into v_badge
              from public.membership_badges
             where slug = v_slug;

            if not found then
                return jsonb_build_object('success', false, 'error', 'Membership badge not found.');
            end if;

            v_days := greatest(1, least(coalesce(p_days, 30), 7300));
            v_base := case
                when v_profile.membership_expires_at is not null
                    and v_profile.membership_expires_at > v_now
                    then v_profile.membership_expires_at
                else v_now
            end;
            v_started := case
                when v_profile.membership_expires_at is not null
                    and v_profile.membership_expires_at > v_now
                    then coalesce(v_profile.membership_started_at, v_now)
                else v_now
            end;
            v_new_expiry := v_base + make_interval(days => v_days);

            update public.profiles
               set membership_badge = v_slug,
                   membership_started_at = v_started,
                   membership_expires_at = v_new_expiry,
                   updated_at = v_now
             where id = p_user_id;

            v_badge_for_notice := v_slug;
            v_messages := array_append(
                v_messages,
                format('%s membership assigned for %s days', v_badge.name, v_days)
            );
        end if;
    end if;

    if v_assistant_days > 0 then
        v_assistant_until := private.membership_grant_assistant(
            p_user_id,
            v_assistant_days,
            v_badge_for_notice,
            'Admin assignment'
        );
        if v_assistant_until is null then
            if v_claims is not null then
                perform set_config('request.jwt.claims', v_claims, true);
            end if;
            return jsonb_build_object(
                'success', false,
                'error', 'Could not grant Mining Assistant access for this user.'
            );
        end if;
        v_messages := array_append(
            v_messages,
            format('%s days of Mining Assistant access added', v_assistant_days)
        );
    end if;

    if coalesce(p_revoke_assistant, false) then
        update public.mining_assistant_subscriptions
           set status = 'expired',
               expires_at = least(coalesce(expires_at, v_now), v_now),
               updated_at = v_now
         where user_id = p_user_id
           and status = 'active';

        v_messages := array_append(v_messages, 'Mining Assistant access removed');
    end if;

    if array_length(v_messages, 1) is not null then
        insert into public.notifications (
            user_id, recipient_role, title, message, type, link_tab, is_read
        ) values (
            p_user_id,
            'user',
            'Membership updated by admin',
            'Administrator update: ' || array_to_string(v_messages, ', ') || '.',
            'info',
            'membership',
            false
        );
    end if;

    -- ma_activate_subscription() temporarily switches request.jwt.claims to
    -- the target member while it starts mining. Restore the admin claims before
    -- reading the refreshed state (admin_get_user_membership checks is_admin()).
    if v_claims is not null then
        perform set_config('request.jwt.claims', v_claims, true);
    end if;

    return public.admin_get_user_membership(p_user_id);
end;
$$;

revoke all on function public.admin_assign_user_membership(text, text, integer, integer, boolean) from public;
grant execute on function public.admin_assign_user_membership(text, text, integer, integer, boolean) to authenticated;
