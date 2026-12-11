-- ============================================================================
-- Admin user invitations
-- ============================================================================
-- Admins never choose a password for a new platform user. Instead the
-- admin-invite-user edge function asks Supabase Auth to email an invite link
-- that lands on /auth/confirm?type=invite, where the user sets their own
-- password and finishes signup.
--
-- These columns record that invitation so admins (and support) can see when an
-- account was invited and who invited it. The password itself always lives in
-- Supabase Auth (auth.users), never in these tables.

alter table public.profiles
  add column if not exists invite_sent_at timestamptz,
  add column if not exists invited_by text;

comment on column public.profiles.invite_sent_at is
  'When the account invitation email was last sent from the admin console.';
comment on column public.profiles.invited_by is
  'Admin profile id that sent the invitation email.';

create index if not exists profiles_invite_sent_at_idx
  on public.profiles (invite_sent_at)
  where invite_sent_at is not null;
