-- Paid Mining Assistant: automatic boost without watching ads.
--
-- The normal boost button grants up to +1 DC / 24h after rewarded ads. For a
-- user with an active (paid or trial) assistant subscription, every mining
-- session keeps the maximum boost applied, so the daily claim includes the
-- boost automatically and no ad is required.

create or replace function public.ma_force_assistant_boost()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if new.is_active and exists (
        select 1
          from public.mining_assistant_subscriptions s
         where s.user_id = new.user_id
           and s.status = 'active'
           and s.expires_at > now()
    ) then
        new.boost_clicks := greatest(coalesce(new.boost_clicks, 0), 5);
    end if;
    return new;
end;
$$;

drop trigger if exists mining_sessions_assistant_boost on public.mining_sessions;
create trigger mining_sessions_assistant_boost
    before insert or update on public.mining_sessions
    for each row
    execute function public.ma_force_assistant_boost();

-- Backfill sessions that already belong to an active assistant.
update public.mining_sessions ms
   set boost_clicks = 5,
       updated_at = now()
 where ms.is_active = true
   and coalesce(ms.boost_clicks, 0) < 5
   and exists (
        select 1
          from public.mining_assistant_subscriptions s
         where s.user_id = ms.user_id
           and s.status = 'active'
           and s.expires_at > now()
   );
