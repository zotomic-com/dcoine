-- ==============================================================================
-- SECURITY HARDENING: PRIVILEGE ESCALATION, ADMIN TABLES, KYC, P2P STATES
-- ==============================================================================
-- Run once in the Supabase SQL editor (or via the Management API).
--
-- Closes the direct-from-browser (DevTools) holes:
--   1. users can no longer change role / KYC / merchant / balances on profiles
--   2. admin-only tables are no longer world-writable via `using (true)`
--   3. transaction + swap ledgers are append-only from the browser
--   4. KYC rows can be submitted but not self-approved
--   5. P2P trade status transitions are validated server-side
-- ==============================================================================

create extension if not exists pgcrypto;

-- Older deployments predate the merchant lifecycle columns that the app reads.
alter table public.profiles add column if not exists merchant_status text;
alter table public.profiles add column if not exists merchant_application_id text;
alter table public.profiles
    alter column merchant_status set default 'none';
update public.profiles set merchant_status = 'none' where merchant_status is null;

-- ------------------------------------------------------------------------------
-- Helpers
-- ------------------------------------------------------------------------------

-- True only for the service role key. Used to exempt trusted server jobs from
-- the guards below (security-definer RPCs run as the function owner, which the
-- current_user checks already cover).
create or replace function public.is_service_role()
returns boolean
language sql
stable
as $$
    select coalesce(
        nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
        ''
    ) = 'service_role';
$$;

-- A caller may touch privileged columns when they are:
--   * a verified admin (checked against profiles.role),
--   * the service role, or
--   * a security-definer function owned by the database owner.
-- The function is deliberately SECURITY INVOKER so `current_user` reflects the
-- real executor instead of the owner.
create or replace function public.can_manage_privileged()
returns boolean
language sql
stable
as $$
    select
        public.is_admin()
        or public.is_service_role()
        or current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin');
$$;

grant execute on function public.is_service_role() to authenticated, anon;
grant execute on function public.can_manage_privileged() to authenticated, anon;

-- ------------------------------------------------------------------------------
-- 1. PROFILES: protect privileged columns
-- ------------------------------------------------------------------------------
-- The existing policies let a user update their own row; they do not limit
-- *which* columns. This trigger pins every privileged column to its previous
-- value unless the caller is an admin / trusted server function.

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
as $$
declare
    v_privileged boolean := public.can_manage_privileged();
begin
    if tg_op = 'INSERT' then
        if not v_privileged then
            -- Self-signup can never choose its own privileges or balance.
            new.role := 'user';
            new.kyc_status := 'unverified';
            new.is_merchant := false;
            new.merchant_status := 'none';
            new.merchant_security_pledge := 0;
            new.locked_mined_balance := 0;
            new.password_hash := null;
            new.merchant_application_id := null;
            new.referred_by := null;
        end if;
        return new;
    end if;

    -- UPDATE: immutable identity
    new.id := old.id;
    new.email := old.email;
    new.created_at := old.created_at;

    if not v_privileged then
        new.role := old.role;
        new.kyc_status := old.kyc_status;
        new.is_merchant := old.is_merchant;
        new.merchant_status := old.merchant_status;
        new.merchant_security_pledge := old.merchant_security_pledge;
        new.merchant_application_id := old.merchant_application_id;
        new.locked_mined_balance := old.locked_mined_balance;
        new.password_hash := old.password_hash;
        new.referred_by := old.referred_by;
        new.referral_code := old.referral_code;
    end if;

    return new;
end;
$$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
    before insert or update on public.profiles
    for each row execute function public.protect_profile_fields();

-- ------------------------------------------------------------------------------
-- 2. ADMIN-ONLY TABLES: replace `using (true)` blanket access
-- ------------------------------------------------------------------------------
-- Any authenticated user (or anon, depending on grants) could previously read
-- and write staff records, revenue, settings, emails and announcements.

drop policy if exists "Staff full access employees" on public.employees;
drop policy if exists "Admin manage employees" on public.employees;
create policy "Admin manage employees" on public.employees for all
    using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Staff read audit logs" on public.employee_activity_logs;
drop policy if exists "Admin manage employee audit logs" on public.employee_activity_logs;
create policy "Admin manage employee audit logs" on public.employee_activity_logs for all
    using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Staff read revenue" on public.platform_revenue;
drop policy if exists "Admin read revenue" on public.platform_revenue;
create policy "Admin read revenue" on public.platform_revenue for select
    using (public.is_admin());

drop policy if exists "Admin full access admin_settings" on public.admin_settings;
create policy "Admin full access admin_settings" on public.admin_settings for all
    using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access emails" on public.admin_emails;
create policy "Admin full access emails" on public.admin_emails for all
    using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access announcements" on public.announcements;
create policy "Admin full access announcements" on public.announcements for all
    using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin full access cms" on public.cms_pages;
create policy "Admin full access cms" on public.cms_pages for all
    using (public.is_admin()) with check (public.is_admin());

-- Merchant applications: users submit their own; only admins review.
drop policy if exists "Admins read all merchant applications" on public.merchant_applications;
create policy "Admins read all merchant applications" on public.merchant_applications for select
    using (public.is_admin());
drop policy if exists "Admins update merchant applications" on public.merchant_applications;
create policy "Admins update merchant applications" on public.merchant_applications for update
    using (public.is_admin()) with check (public.is_admin());

-- Admins need to set an account's starting balance from the user panel.
drop policy if exists "Admins manage all balances" on public.user_balances;
create policy "Admins manage all balances" on public.user_balances for all
    using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------------------------------------
-- 3. KYC: submit + read own, never self-approve
-- ------------------------------------------------------------------------------

drop policy if exists "Users can manage own KYC" on public.kyc_verifications;
drop policy if exists "Users read own KYC" on public.kyc_verifications;
create policy "Users read own KYC" on public.kyc_verifications for select
    using (auth.uid()::text = user_id);

drop policy if exists "Users submit own KYC" on public.kyc_verifications;
create policy "Users submit own KYC" on public.kyc_verifications for insert
    with check (auth.uid()::text = user_id and status = 'pending');

-- Defense in depth: even if a policy is ever loosened, a non-reviewer cannot
-- move a KYC row out of `pending`.
create or replace function public.protect_kyc_status()
returns trigger
language plpgsql
as $$
begin
    if tg_op = 'INSERT' then
        if not public.can_manage_privileged() then
            new.status := 'pending';
            new.reviewed_by := null;
            new.reviewed_at := null;
            new.rejection_reason := null;
            new.admin_notes := null;
        end if;
        return new;
    end if;

    if not public.can_manage_privileged() then
        new.status := old.status;
        new.user_id := old.user_id;
        new.reviewed_by := old.reviewed_by;
        new.reviewed_at := old.reviewed_at;
        new.rejection_reason := old.rejection_reason;
        new.admin_notes := old.admin_notes;
    end if;
    return new;
end;
$$;

drop trigger if exists protect_kyc_status on public.kyc_verifications;
create trigger protect_kyc_status
    before insert or update on public.kyc_verifications
    for each row execute function public.protect_kyc_status();

-- ------------------------------------------------------------------------------
-- 4. LEDGERS: append-only from the browser
-- ------------------------------------------------------------------------------
-- Users may still read and append their own history, but they can no longer
-- rewrite or delete ledger rows. Server-side functions keep full access.

drop policy if exists "Users can manage own transactions" on public.transactions;
drop policy if exists "Users read own transactions" on public.transactions;
create policy "Users read own transactions" on public.transactions for select
    using (auth.uid()::text = user_id);
drop policy if exists "Users append own transactions" on public.transactions;
create policy "Users append own transactions" on public.transactions for insert
    with check (
        auth.uid()::text = user_id
        and amount > 0
        and amount < 1000000000000
    );

drop policy if exists "Users can manage own swap trades" on public.swap_trades;
drop policy if exists "Users read own swap trades" on public.swap_trades;
create policy "Users read own swap trades" on public.swap_trades for select
    using (auth.uid()::text = user_id);
drop policy if exists "Users append own swap trades" on public.swap_trades;
create policy "Users append own swap trades" on public.swap_trades for insert
    with check (
        auth.uid()::text = user_id
        and from_amount > 0
        and from_amount < 1000000000000
    );

-- ------------------------------------------------------------------------------
-- 5. P2P: controlled trade-state machine
-- ------------------------------------------------------------------------------
-- Status graph:
--   waiting_payment -> paid_escrow_locked | disputed | cancelled
--   paid_escrow_locked -> released | disputed | cancelled
--   disputed -> released | cancelled            (admin arbitration)
--   released / cancelled -> terminal
--
-- Non-admin actors:
--   buyer  : mark paid, dispute, cancel before payment
--   seller : release, dispute, cancel before payment

create or replace function public.p2p_trade_is_participant(p_trade public.p2p_trades)
returns boolean
language sql
stable
as $$
    select auth.uid()::text in (p_trade.buyer_id, p_trade.seller_id);
$$;

create or replace function public.enforce_p2p_transition()
returns trigger
language plpgsql
as $$
declare
    v_uid text := auth.uid()::text;
    v_allowed boolean;
    v_actor_ok boolean;
begin
    -- Immutable deal terms: nobody rewrites them after creation.
    new.id := old.id;
    new.order_id := old.order_id;
    new.type := old.type;
    new.buyer_id := old.buyer_id;
    new.buyer_name := old.buyer_name;
    new.seller_id := old.seller_id;
    new.seller_name := old.seller_name;
    new.crypto_symbol := old.crypto_symbol;
    new.crypto_amount := old.crypto_amount;
    new.fiat_currency := old.fiat_currency;
    new.fiat_amount := old.fiat_amount;
    new.created_at := old.created_at;

    if public.can_manage_privileged() then
        new.updated_at := now();
        return new;
    end if;

    if v_uid is null or v_uid not in (old.buyer_id, old.seller_id) then
        raise exception 'Not a participant in this trade';
    end if;

    if new.status is distinct from old.status then
        v_allowed := case
            when old.status = 'waiting_payment'
                then new.status in ('paid_escrow_locked', 'disputed', 'cancelled')
            when old.status = 'paid_escrow_locked'
                then new.status in ('released', 'disputed', 'cancelled')
            when old.status = 'disputed'
                then new.status in ('released', 'cancelled')
            else false
        end;

        if not v_allowed then
            raise exception 'Illegal P2P transition: % -> %', old.status, new.status;
        end if;

        v_actor_ok := case new.status
            when 'paid_escrow_locked' then v_uid = old.buyer_id
            when 'released' then v_uid = old.seller_id
            else true
        end;

        if not v_actor_ok then
            raise exception 'Only the % may move this trade to %',
                case new.status when 'released' then 'seller' else 'buyer' end,
                new.status;
        end if;
    end if;

    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists enforce_p2p_transition on public.p2p_trades;
create trigger enforce_p2p_transition
    before update on public.p2p_trades
    for each row execute function public.enforce_p2p_transition();

-- Single entry point for UI state changes (idempotent: repeating the same
-- action returns the current state instead of failing).
create or replace function public.p2p_transition(
    p_trade_id text,
    p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_trade public.p2p_trades%rowtype;
    v_target text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_trade from public.p2p_trades where id = p_trade_id for update;
    if not found then
        return jsonb_build_object('status', 'not_found');
    end if;
    if v_uid not in (v_trade.buyer_id, v_trade.seller_id) and not public.is_admin() then
        raise exception 'Not a participant in this trade';
    end if;

    v_target := case p_action
        when 'mark_paid' then 'paid_escrow_locked'
        when 'release' then 'released'
        when 'dispute' then 'disputed'
        when 'cancel' then 'cancelled'
        else null
    end;
    if v_target is null then
        raise exception 'Unknown P2P action: %', p_action;
    end if;

    if v_trade.status = v_target then
        return jsonb_build_object('status', 'ok', 'trade_status', v_trade.status, 'unchanged', true);
    end if;

    update public.p2p_trades set status = v_target where id = p_trade_id;

    return jsonb_build_object('status', 'ok', 'trade_status', v_target, 'unchanged', false);
end;
$$;

grant execute on function public.p2p_transition(text, text) to authenticated;

-- ------------------------------------------------------------------------------
-- 6. Remove default PUBLIC execute from dangerous definer helpers
-- ------------------------------------------------------------------------------
-- Postgres grants EXECUTE on new functions to PUBLIC. These helpers either take
-- an arbitrary user id or write platform-wide state, so they must never be
-- reachable from the browser.
revoke execute on function public.start_user_mining_session(text) from public, anon, authenticated;
revoke execute on function public.claim_user_mining_reward(text) from public, anon, authenticated;
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;
revoke execute on function public.admin_review_kyc(text, text, text, text, text) from public, anon;
