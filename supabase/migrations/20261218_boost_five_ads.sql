-- ==============================================================================
-- BOOST MINING: 5 REWARDED ADS PER +1 DC/24H
-- ==============================================================================
-- Raises the server-authoritative rewarded-ad requirement for boost_mining
-- from 3 completed ads to 5 per rolling 24h window. ad_gate_status /
-- ad_gate_begin / ad_gate_complete all read this value dynamically, so only
-- ad_action_required and the boost error copy need to change.
--
-- Safe to re-run: functions are replaced in place and existing grants remain.
-- ==============================================================================

create or replace function public.ad_action_required(p_action text)
returns integer
language sql
immutable
as $$
    select case when p_action = 'boost_mining' then 5 else 1 end;
$$;

create or replace function public.boost_mining_session()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_session public.mining_sessions%rowtype;
    v_rewarded boolean;
    v_base numeric;
    v_ref numeric;
    v_refs integer;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_session
      from public.mining_sessions
     where user_id = v_uid and is_active = true and end_time > now()
     order by created_at desc
     limit 1;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Start a mining session first');
    end if;

    -- Boost is only granted by a verified rewarded-ad completion that happened
    -- during this session. The ad gate enforces 5 ads / rolling 24h.
    select exists (
        select 1 from public.ad_events
         where user_id = v_uid
           and action = 'boost_mining'
           and status = 'completed'
           and rewarded = true
           and completed_at >= v_session.start_time
           and completed_at > now() - interval '24 hours'
    ) into v_rewarded;

    if not v_rewarded then
        return jsonb_build_object('success', false, 'error', 'Complete the 5 boost ads first');
    end if;

    if v_session.boost_clicks >= 5 then
        return jsonb_build_object(
            'success', true,
            'boost_clicks', v_session.boost_clicks,
            'already_boosted', true
        );
    end if;

    select base_24h, ref_24h into v_base, v_ref from public.mining_base_rates();
    select count(*) into v_refs
      from public.referrals
     where referrer_id = v_uid and status = 'active';

    update public.mining_sessions
       set boost_clicks = 5,
           boost_multiplier = round((v_base + 1.0 + v_refs * v_ref) / greatest(v_base, 0.000001), 2),
           last_boost_click_at = now(),
           updated_at = now()
     where id = v_session.id;

    return jsonb_build_object(
        'success', true,
        'boost_clicks', 5,
        'boost_reward_24h', 1.0,
        'already_boosted', false
    );
end;
$$;

revoke all on function public.boost_mining_session() from public, anon;
grant execute on function public.boost_mining_session() to authenticated;
