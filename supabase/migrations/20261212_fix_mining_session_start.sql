-- ============================================================================
-- Fix: START MINING / CLAIM did nothing
-- ============================================================================
-- `public.mining_sessions` has a UNIQUE index on (user_id) and the signup
-- trigger already seeds one row per account. `start_mining_session` used to
-- INSERT a brand-new row, so every start raised
--   duplicate key value violates unique constraint "idx_mining_sessions_user_unique"
-- The RPC returned HTTP 409, the client rejected, and the button appeared dead.
--
-- A user keeps exactly one mining row: revive/refresh it instead of inserting.

create or replace function public.start_mining_session()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
    v_uid text := auth.uid()::text;
    v_session public.mining_sessions%rowtype;
    v_base numeric;
    v_ref numeric;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    -- Expire finished sessions before checking for an active one.
    update public.mining_sessions
       set is_active = false, updated_at = now()
     where user_id = v_uid and is_active = true and end_time <= now();

    select * into v_session
      from public.mining_sessions
     where user_id = v_uid and is_active = true and end_time > now()
     order by created_at desc
     limit 1;

    if found then
        return jsonb_build_object(
            'success', true,
            'already_active', true,
            'session_id', v_session.id,
            'start_time', v_session.start_time,
            'end_time', v_session.end_time
        );
    end if;

    select base_24h, ref_24h into v_base, v_ref from public.mining_base_rates();

    -- One mining row per user: refresh the existing row when present.
    update public.mining_sessions
       set is_active = true,
           start_time = now(),
           end_time = now() + interval '24 hours',
           base_rate_per_hour = round(v_base / 24.0, 6),
           referral_rate_per_active_ref = round(v_ref / 24.0, 6),
           boost_multiplier = 1.0,
           boost_clicks = 0,
           current_session_mined = 0,
           last_boost_click_at = null,
           updated_at = now()
     where user_id = v_uid
     returning * into v_session;

    if v_session.id is null then
        insert into public.mining_sessions (
            user_id, is_active, start_time, end_time,
            base_rate_per_hour, referral_rate_per_active_ref,
            boost_multiplier, boost_clicks, current_session_mined
        ) values (
            v_uid, true, now(), now() + interval '24 hours',
            round(v_base / 24.0, 6), round(v_ref / 24.0, 6),
            1.0, 0, 0
        ) returning * into v_session;
    end if;

    return jsonb_build_object(
        'success', true,
        'already_active', false,
        'session_id', v_session.id,
        'start_time', v_session.start_time,
        'end_time', v_session.end_time
    );
end;
$$;

grant execute on function public.start_mining_session() to authenticated;
