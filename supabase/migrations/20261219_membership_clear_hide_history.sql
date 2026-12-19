-- ============================================================================
-- 20261219 Membership Clear hides history rows
--
-- Pressing "Clear" on a membership history row now removes it from the
-- member's history list (the row stays in the database for admin reporting
-- and audit purposes via hidden_by_user).
--
-- 1. membership_purchases.hidden_by_user
-- 2. clear_membership_payment marks the row hidden (non-active only)
-- 3. get_membership_state omits hidden rows from the member history
-- ============================================================================

alter table public.membership_purchases
    add column if not exists hidden_by_user boolean not null default false;

-- Rows that were already cleared/cancelled before this migration should be
-- hidden from the member history list as well.
update public.membership_purchases
   set hidden_by_user = true
 where status = 'cancelled'
   and coalesce(hidden_by_user, false) = false;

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
           hidden_by_user = true,
           updated_at = now()
     where id = v_purchase.id;

    return jsonb_build_object('success', true, 'status', 'cancelled');
end;
$$;

grant execute on function public.clear_membership_payment(uuid) to authenticated;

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
           and coalesce(p.hidden_by_user, false) = false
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
