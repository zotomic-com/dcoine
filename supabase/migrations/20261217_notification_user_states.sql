-- ============================================================================
-- Per-user notification state (read / marked / cleared / deleted)
-- ============================================================================
-- Broadcast notifications (user_id is null) and admin alerts are shared rows,
-- so they cannot carry a single per-user is_read/is_marked/is_deleted flag.
-- This table stores each account's own state for any notification it can see.
-- RLS limits every row to the authenticated owner; the shared notifications
-- row itself stays untouched for other recipients.

create table if not exists public.notification_states (
    user_id text not null references public.profiles(id) on delete cascade,
    notification_id text not null references public.notifications(id) on delete cascade,
    is_read boolean not null default false,
    is_marked boolean not null default false,
    is_deleted boolean not null default false,
    updated_at timestamptz not null default now(),
    primary key (user_id, notification_id)
);

create index if not exists idx_notification_states_user
    on public.notification_states(user_id);
create index if not exists idx_notification_states_notification
    on public.notification_states(notification_id);

alter table public.notification_states enable row level security;

drop policy if exists "Users manage own notification states" on public.notification_states;
create policy "Users manage own notification states" on public.notification_states
    for all
    using (auth.uid()::text = user_id)
    with check (auth.uid()::text = user_id);

grant select, insert, update, delete on public.notification_states to authenticated;

-- Preserve any read/marked flags already stored on personal notification rows.
insert into public.notification_states (
    user_id, notification_id, is_read, is_marked, is_deleted, updated_at
)
select user_id, id, is_read, is_marked, false, now()
  from public.notifications
 where user_id is not null
   and (is_read or is_marked)
on conflict (user_id, notification_id) do nothing;

-- Legacy admin-only rows could have been toggled in the old schema. Carry that
-- state over to every admin account so an old read/marked alert stays that way.
insert into public.notification_states (
    user_id, notification_id, is_read, is_marked, is_deleted, updated_at
)
select p.id, n.id, n.is_read, n.is_marked, false, now()
  from public.notifications n
  join public.profiles p on p.role = 'admin'
 where n.user_id is null
   and n.recipient_role = 'admin'
   and (n.is_read or n.is_marked)
on conflict (user_id, notification_id) do nothing;
