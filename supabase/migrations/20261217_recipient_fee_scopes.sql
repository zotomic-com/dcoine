-- ============================================================================
-- 20261217 RECIPIENT-AWARE FEE SCOPES
--
-- Two database-backed fee structures:
--   * 'internal' — Dcoine account -> Dcoine account (username, email, referral
--     code, account id). Uses the current micro-percentage structure:
--     Normal 0.000001%, Express 5x, VIP 0.5x.
--   * 'external' — third-party wallet, DEX / CEX withdrawal, or any other
--     on-chain address. Uses the previous commission structure:
--     Normal 0.5% (min $0.10), Express 1% (min $0.50), VIP 0.2% (min $0.05).
--
-- Both scopes live in public.fee_tiers with PK (scope, id), are queried by
-- private.fee_quote(..., p_scope) and are fully admin-editable through
-- admin_save_fee_tier / admin_delete_fee_tier / admin_fee_tier_overview.
--
-- Re-runnable: guarded schema changes + upserts.
-- ============================================================================

-- 1. Add scope to fee_tiers and move the primary key to (scope, id).
alter table public.fee_tiers add column if not exists scope text;

update public.fee_tiers
   set scope = 'internal'
 where scope is null or scope not in ('internal', 'external');

alter table public.fee_tiers alter column scope set default 'internal';
alter table public.fee_tiers alter column scope set not null;

do $$
declare
    c record;
begin
    if not exists (
        select 1 from pg_constraint
         where conrelid = 'public.fee_tiers'::regclass
           and conname = 'fee_tiers_scope_check'
    ) then
        alter table public.fee_tiers
            add constraint fee_tiers_scope_check
            check (scope in ('internal', 'external'));
    end if;

    for c in
        select conname
          from pg_constraint
         where conrelid = 'public.fee_tiers'::regclass
           and contype = 'p'
    loop
        execute format('alter table public.fee_tiers drop constraint %I', c.conname);
    end loop;

    if not exists (
        select 1 from pg_constraint
         where conrelid = 'public.fee_tiers'::regclass
           and conname = 'fee_tiers_scope_id_pkey'
    ) then
        alter table public.fee_tiers
            add constraint fee_tiers_scope_id_pkey primary key (scope, id);
    end if;
end $$;

create index if not exists fee_tiers_scope_order_idx
    on public.fee_tiers (scope, sort_order, created_at);

-- 2. Seed the external withdrawal commission structure.
insert into public.fee_tiers (
    scope, id, label, description, percent_fee, flat_fee_usd, min_fee_usd, max_fee_usd,
    speed_label, eta_label, requires_membership, membership_tier,
    chain_availability, applies_to, is_active, sort_order, updated_at
)
values
(
    'external', 'normal', 'Normal',
    'External wallet, DEX or CEX withdrawal: 0.5% of the amount, minimum $0.10. Network gas is paid by your own wallet.',
    0.5, 0, 0.10, 0,
    'Standard', 'Standard network confirmation', false, 'any',
    '[]'::jsonb, '["send","transfer","withdraw"]'::jsonb, true, 0, now()
),
(
    'external', 'express', 'Express',
    'Priority external withdrawal for Plus (verified or merchant) accounts: 1% of the amount, minimum $0.50.',
    1.0, 0, 0.50, 0,
    'Priority', 'Priority network confirmation', true, 'plus',
    '[]'::jsonb, '["send","transfer","withdraw"]'::jsonb, true, 1, now()
),
(
    'external', 'vip', 'VIP',
    'Preferred external withdrawal rate for active Mining Assistant members: 0.2% of the amount, minimum $0.05.',
    0.2, 0, 0.05, 0,
    'VIP priority', 'Priority support', true, 'vip',
    '[]'::jsonb, '["send","transfer","withdraw"]'::jsonb, true, 2, now()
)
on conflict (scope, id) do update
   set label = excluded.label,
       description = excluded.description,
       percent_fee = excluded.percent_fee,
       flat_fee_usd = excluded.flat_fee_usd,
       min_fee_usd = excluded.min_fee_usd,
       max_fee_usd = excluded.max_fee_usd,
       speed_label = excluded.speed_label,
       eta_label = excluded.eta_label,
       requires_membership = excluded.requires_membership,
       membership_tier = excluded.membership_tier,
       chain_availability = excluded.chain_availability,
       applies_to = excluded.applies_to,
       is_active = excluded.is_active,
       sort_order = excluded.sort_order,
       updated_at = now();

-- 3. Scope-aware quote engine.
drop function if exists private.fee_quote(text, text, text, numeric, text);

create or replace function private.fee_quote(
    p_user_id text,
    p_kind text,
    p_token_id text,
    p_amount numeric,
    p_fee_tier text,
    p_scope text default 'internal'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
    v_tier public.fee_tiers%rowtype;
    v_tier_id text := coalesce(nullif(trim(p_fee_tier), ''), 'normal');
    v_scope text := case when lower(coalesce(p_scope, 'internal')) = 'external'
                         then 'external' else 'internal' end;
    v_membership text := private.fee_membership_tier(p_user_id);
    v_price numeric := private.token_usd_price(p_token_id);
    v_amount_usd numeric;
    v_fee_usd numeric;
    v_fee_amount numeric;
    v_chains jsonb;
    v_kind text := coalesce(nullif(trim(p_kind), ''), 'send');
    v_rank integer;
begin
    select * into v_tier
      from public.fee_tiers
     where scope = v_scope and id = v_tier_id;
    if v_tier.id is null then
        select * into v_tier
          from public.fee_tiers
         where scope = v_scope and id = 'normal';
    end if;
    if v_tier.id is null then
        return jsonb_build_object(
            'available', true, 'fee_tier', v_tier_id, 'scope', v_scope,
            'fee_usd', 0, 'fee_amount', 0, 'percent_fee', 0,
            'membership_tier', v_membership, 'reason', null
        );
    end if;

    v_chains := coalesce(v_tier.chain_availability, '[]'::jsonb);
    v_rank := case v_membership when 'vip' then 3 when 'plus' then 2 else 1 end;

    if not v_tier.is_active then
        return jsonb_build_object(
            'available', false, 'fee_tier', v_tier.id, 'scope', v_scope,
            'label', v_tier.label,
            'reason', format('%s is not available right now.', v_tier.label),
            'fee_usd', 0, 'fee_amount', 0, 'percent_fee', v_tier.percent_fee,
            'membership_tier', v_membership
        );
    end if;

    if jsonb_typeof(v_tier.applies_to) = 'array'
       and not (v_tier.applies_to ? v_kind) then
        return jsonb_build_object(
            'available', false, 'fee_tier', v_tier.id, 'scope', v_scope,
            'label', v_tier.label,
            'reason', format('%s is not offered for %s.', v_tier.label, v_kind),
            'fee_usd', 0, 'fee_amount', 0, 'percent_fee', v_tier.percent_fee,
            'membership_tier', v_membership
        );
    end if;

    if v_tier.requires_membership then
        if v_tier.membership_tier = 'vip' and v_rank < 3 then
            return jsonb_build_object(
                'available', false, 'fee_tier', v_tier.id, 'scope', v_scope,
                'label', v_tier.label,
                'reason', 'VIP fees need an active Mining Assistant subscription.',
                'fee_usd', 0, 'fee_amount', 0, 'percent_fee', v_tier.percent_fee,
                'membership_tier', v_membership
            );
        end if;
        if v_tier.membership_tier = 'plus' and v_rank < 2 then
            return jsonb_build_object(
                'available', false, 'fee_tier', v_tier.id, 'scope', v_scope,
                'label', v_tier.label,
                'reason', 'Express fees need a verified identity or merchant account.',
                'fee_usd', 0, 'fee_amount', 0, 'percent_fee', v_tier.percent_fee,
                'membership_tier', v_membership
            );
        end if;
    end if;

    if v_price is null or v_price <= 0 or p_amount is null or p_amount <= 0 then
        return jsonb_build_object(
            'available', true, 'fee_tier', v_tier.id, 'scope', v_scope,
            'label', v_tier.label, 'fee_usd', null,
            'fee_amount', null, 'percent_fee', v_tier.percent_fee,
            'flat_fee_usd', v_tier.flat_fee_usd, 'min_fee_usd', v_tier.min_fee_usd,
            'max_fee_usd', v_tier.max_fee_usd, 'membership_tier', v_membership,
            'chain_availability', v_chains, 'reason', null
        );
    end if;

    v_amount_usd := p_amount * v_price;
    v_fee_usd := round(v_tier.flat_fee_usd + v_amount_usd * v_tier.percent_fee / 100, 12);
    if v_fee_usd < v_tier.min_fee_usd then
        v_fee_usd := v_tier.min_fee_usd;
    end if;
    if v_tier.max_fee_usd > 0 and v_fee_usd > v_tier.max_fee_usd then
        v_fee_usd := v_tier.max_fee_usd;
    end if;
    v_fee_amount := round(v_fee_usd / v_price, 8);

    return jsonb_build_object(
        'available', true,
        'fee_tier', v_tier.id,
        'scope', v_scope,
        'label', v_tier.label,
        'percent_fee', v_tier.percent_fee,
        'flat_fee_usd', v_tier.flat_fee_usd,
        'min_fee_usd', v_tier.min_fee_usd,
        'max_fee_usd', v_tier.max_fee_usd,
        'fee_usd', v_fee_usd,
        'fee_amount', v_fee_amount,
        'amount_usd', round(v_amount_usd, 12),
        'membership_tier', v_membership,
        'chain_availability', v_chains,
        'reason', null
    );
end;
$$;

revoke all on function private.fee_quote(text, text, text, numeric, text, text) from public;

-- 4. Public tier list + quote RPCs (scope parameter; defaults preserve compatibility).
drop function if exists public.get_fee_tiers();
drop function if exists public.get_fee_tiers(text);

create or replace function public.get_fee_tiers(p_scope text default 'internal')
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_membership text := private.fee_membership_tier(v_uid);
    v_scope text := case when lower(coalesce(p_scope, 'internal')) = 'external'
                         then 'external' else 'internal' end;
begin
    return jsonb_build_object(
        'scope', v_scope,
        'membership_tier', v_membership,
        'tiers', coalesce(
            (
                select jsonb_agg(
                           jsonb_build_object(
                               'scope', f.scope,
                               'id', f.id,
                               'label', f.label,
                               'description', f.description,
                               'percent_fee', f.percent_fee,
                               'flat_fee_usd', f.flat_fee_usd,
                               'min_fee_usd', f.min_fee_usd,
                               'max_fee_usd', f.max_fee_usd,
                               'speed_label', f.speed_label,
                               'eta_label', f.eta_label,
                               'requires_membership', f.requires_membership,
                               'membership_tier', f.membership_tier,
                               'chain_availability', f.chain_availability,
                               'applies_to', f.applies_to,
                               'sort_order', f.sort_order
                           ) order by f.sort_order, f.created_at
                       )
                  from public.fee_tiers f
                 where f.is_active and f.scope = v_scope
            ),
            '[]'::jsonb
        )
    );
end;
$$;

revoke all on function public.get_fee_tiers(text) from public;
grant execute on function public.get_fee_tiers(text) to anon, authenticated;

drop function if exists public.quote_fee(text, text, numeric, text);
drop function if exists public.quote_fee(text, text, numeric, text, text);

create or replace function public.quote_fee(
    p_kind text,
    p_token_id text,
    p_amount numeric,
    p_fee_tier text default 'normal',
    p_scope text default 'internal'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
begin
    return private.fee_quote(auth.uid()::text, p_kind, p_token_id, p_amount, p_fee_tier, p_scope);
end;
$$;

revoke all on function public.quote_fee(text, text, numeric, text, text) from public, anon;
grant execute on function public.quote_fee(text, text, numeric, text, text) to authenticated;

-- 5. Resolve a recipient to internal (Dcoine user) or external (wallet).
create or replace function public.resolve_fee_recipient(p_recipient text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
    v_trim text := trim(coalesce(p_recipient, ''));
    v_lookup text := lower(v_trim);
    v_profile public.profiles%rowtype;
begin
    if v_lookup = '' then
        return jsonb_build_object('matched', false, 'scope', 'unknown', 'kind', 'unknown');
    end if;

    select * into v_profile
      from public.profiles
     where id = v_lookup
        or lower(username) = v_lookup
        or lower(email) = v_lookup
        or lower(referral_code) = v_lookup
     limit 1;

    if v_profile.id is not null then
        return jsonb_build_object(
            'matched', true,
            'scope', 'internal',
            'kind', 'user',
            'recipient_id', v_profile.id,
            'username', v_profile.username
        );
    end if;

    if v_trim ~* '^0x[a-f0-9]{40}$'
       or v_trim ~ '^T[1-9A-HJ-NP-Za-km-z]{33}$'
       or v_trim ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$' then
        return jsonb_build_object(
            'matched', true,
            'scope', 'external',
            'kind', 'wallet',
            'address', v_trim
        );
    end if;

    return jsonb_build_object('matched', false, 'scope', 'unknown', 'kind', 'unknown');
end;
$$;

revoke all on function public.resolve_fee_recipient(text) from public, anon;
grant execute on function public.resolve_fee_recipient(text) to anon, authenticated;

-- 6. Send (internal) + withdrawal/transfer (external) use their own scope.
create or replace function public.send_to_user(
    p_recipient text,
    p_token_id text,
    p_amount numeric,
    p_note text default null,
    p_idempotency_key text default null,
    p_fee_tier text default 'normal'
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_lookup text := lower(trim(coalesce(p_recipient, '')));
    v_recipient public.profiles%rowtype;
    v_symbol text;
    v_sender_balance numeric(28, 8);
    v_tx_hash text;
    v_key text := coalesce(nullif(trim(p_idempotency_key), ''), gen_random_uuid()::text);
    v_quote jsonb;
    v_fee_amount numeric := 0;
    v_fee_usd numeric := 0;
    v_fee_tier_id text := coalesce(nullif(trim(p_fee_tier), ''), 'normal');
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if v_lookup = '' then
        raise exception 'Enter a recipient username, email, referral code or account id';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Amount must be greater than zero';
    end if;

    select * into v_recipient
      from public.profiles
     where id = v_lookup
        or lower(username) = v_lookup
        or lower(email) = v_lookup
        or lower(referral_code) = v_lookup
     limit 1;

    if v_recipient.id is null then
        raise exception 'No Dcoine account matches "%"', trim(p_recipient);
    end if;
    if v_recipient.id = v_uid then
        raise exception 'You cannot send funds to your own account';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;
    if upper(v_symbol) = 'DCOIN' then
        raise exception 'DCOIN (DC) is locked and cannot be transferred to another account';
    end if;

    perform private.assert_min_usd(p_token_id, p_amount, 0.01, 'send');

    v_quote := private.fee_quote(v_uid, 'send', p_token_id, p_amount, v_fee_tier_id, 'internal');
    if not coalesce((v_quote ->> 'available')::boolean, false) then
        raise exception '%', coalesce(v_quote ->> 'reason', 'That fee type is not available for this transfer.');
    end if;
    v_fee_amount := coalesce((v_quote ->> 'fee_amount')::numeric, 0);
    v_fee_usd := coalesce((v_quote ->> 'fee_usd')::numeric, 0);
    v_fee_tier_id := coalesce(v_quote ->> 'fee_tier', v_fee_tier_id);

    v_sender_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'send_out', v_recipient.id, 'send:' || v_key || ':out', v_uid
    );

    if v_fee_amount > 0 then
        v_sender_balance := private.apply_balance_delta(
            v_uid, p_token_id, -v_fee_amount, 0,
            'send_fee', v_recipient.id, 'send:' || v_key || ':fee', v_uid
        );
        perform public.record_platform_revenue(
            'rev_send_' || substr(md5(v_key), 1, 24),
            'internal_send_fees',
            v_key,
            v_fee_usd,
            v_symbol,
            v_fee_amount
        );
    end if;

    perform private.apply_balance_delta(
        v_recipient.id, p_token_id, p_amount, 0,
        'send_in', v_uid, 'send:' || v_key || ':in', v_uid
    );

    v_tx_hash := 'send_' || substr(md5(v_key), 1, 20);

    insert into public.transactions (
        user_id, type, symbol, amount, fiat_value, network, hash, from_address, to_address,
        status, fee, fee_tier, metadata, direction, chain, note, created_at
    ) values (
        v_uid, 'send', v_symbol, p_amount,
        null,
        'dcoine', v_tx_hash,
        v_uid, v_recipient.id, 'completed', v_fee_amount, v_fee_tier_id,
        jsonb_build_object(
            'recipient_id', v_recipient.id,
            'recipient_username', v_recipient.username,
            'note', nullif(trim(coalesce(p_note, '')), ''),
            'fee_usd', v_fee_usd,
            'fee_tier', v_fee_tier_id,
            'fee_scope', 'internal'
        ),
        'out', 'dcoine', nullif(trim(coalesce(p_note, '')), ''), now()
    );

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, from_address, to_address,
        status, fee, metadata, direction, chain, note, created_at
    ) values (
        v_recipient.id, 'receive', v_symbol, p_amount, 'dcoine', v_tx_hash,
        v_uid, v_recipient.id, 'completed', 0,
        jsonb_build_object(
            'sender_id', v_uid,
            'note', nullif(trim(coalesce(p_note, '')), '')
        ),
        'in', 'dcoine', nullif(trim(coalesce(p_note, '')), ''), now()
    );

    return jsonb_build_object(
        'success', true,
        'recipient_id', v_recipient.id,
        'recipient_username', v_recipient.username,
        'balance', v_sender_balance,
        'tx_hash', v_tx_hash,
        'fee_tier', v_fee_tier_id,
        'fee_scope', 'internal',
        'fee_amount', v_fee_amount,
        'fee_usd', v_fee_usd
    );
end;
$$;

revoke all on function public.send_to_user(text, text, numeric, text, text, text) from public, anon;
grant execute on function public.send_to_user(text, text, numeric, text, text, text) to authenticated, service_role;

create or replace function public.debit_withdrawal(
    p_token_id text,
    p_amount numeric,
    p_network text,
    p_address text,
    p_tx_hash text,
    p_fee_tier text default 'normal'
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_balance numeric(28, 8);
    v_symbol text;
    v_quote jsonb;
    v_fee_amount numeric := 0;
    v_fee_usd numeric := 0;
    v_fee_tier_id text := coalesce(nullif(trim(p_fee_tier), ''), 'normal');
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Invalid withdrawal amount';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;
    if upper(v_symbol) = 'DCOIN' then
        raise exception 'DCOIN (DC) is locked and cannot be withdrawn or transferred';
    end if;

    perform private.assert_min_usd(p_token_id, p_amount, 5, 'withdrawal');

    v_quote := private.fee_quote(v_uid, 'withdraw', p_token_id, p_amount, v_fee_tier_id, 'external');
    if not coalesce((v_quote ->> 'available')::boolean, false) then
        raise exception '%', coalesce(v_quote ->> 'reason', 'That fee type is not available for this withdrawal.');
    end if;
    v_fee_amount := coalesce((v_quote ->> 'fee_amount')::numeric, 0);
    v_fee_usd := coalesce((v_quote ->> 'fee_usd')::numeric, 0);
    v_fee_tier_id := coalesce(v_quote ->> 'fee_tier', v_fee_tier_id);

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'withdrawal', p_tx_hash,
        'withdraw:' || coalesce(p_tx_hash, gen_random_uuid()::text),
        v_uid
    );

    if v_fee_amount > 0 then
        v_balance := private.apply_balance_delta(
            v_uid, p_token_id, -v_fee_amount, 0,
            'withdrawal_fee', p_tx_hash,
            'withdrawfee:' || coalesce(p_tx_hash, gen_random_uuid()::text),
            v_uid
        );
        perform public.record_platform_revenue(
            'rev_wd_' || substr(md5(coalesce(p_tx_hash, gen_random_uuid()::text) || v_fee_tier_id), 1, 24),
            'withdrawal_fees',
            p_tx_hash,
            v_fee_usd,
            v_symbol,
            v_fee_amount
        );
    end if;

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, to_address, status, fee,
        fee_tier, metadata, direction, chain, created_at
    ) values (
        v_uid, 'withdraw', v_symbol, p_amount, p_network, p_tx_hash, p_address,
        'completed', v_fee_amount, v_fee_tier_id,
        jsonb_build_object('fee_usd', v_fee_usd, 'fee_tier', v_fee_tier_id, 'fee_scope', 'external'),
        'out', p_network, now()
    );

    return jsonb_build_object(
        'success', true,
        'balance', v_balance,
        'fee_tier', v_fee_tier_id,
        'fee_scope', 'external',
        'fee_amount', v_fee_amount,
        'fee_usd', v_fee_usd
    );
end;
$$;

revoke all on function public.debit_withdrawal(text, numeric, text, text, text, text) from public, anon;
grant execute on function public.debit_withdrawal(text, numeric, text, text, text, text) to authenticated, service_role;

create or replace function public.debit_platform_transfer(
    p_token_id text,
    p_amount numeric,
    p_network text,
    p_address text,
    p_reference text,
    p_fee_tier text default 'normal'
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_balance numeric(28, 8);
    v_symbol text;
    v_quote jsonb;
    v_fee_amount numeric := 0;
    v_fee_usd numeric := 0;
    v_fee_tier_id text := coalesce(nullif(trim(p_fee_tier), ''), 'normal');
    v_ref text := coalesce(nullif(trim(p_reference), ''), gen_random_uuid()::text);
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Invalid transfer amount';
    end if;
    if coalesce(trim(p_address), '') = '' then
        raise exception 'Enter the destination address';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;

    perform private.assert_min_usd(p_token_id, p_amount, 5, 'transfer');

    v_quote := private.fee_quote(v_uid, 'transfer', p_token_id, p_amount, v_fee_tier_id, 'external');
    if not coalesce((v_quote ->> 'available')::boolean, false) then
        raise exception '%', coalesce(v_quote ->> 'reason', 'That fee type is not available for this transfer.');
    end if;
    v_fee_amount := coalesce((v_quote ->> 'fee_amount')::numeric, 0);
    v_fee_usd := coalesce((v_quote ->> 'fee_usd')::numeric, 0);
    v_fee_tier_id := coalesce(v_quote ->> 'fee_tier', v_fee_tier_id);

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'platform_transfer', v_ref,
        'transfer:' || v_ref, v_uid
    );

    if v_fee_amount > 0 then
        v_balance := private.apply_balance_delta(
            v_uid, p_token_id, -v_fee_amount, 0,
            'platform_transfer_fee', v_ref,
            'transferfee:' || v_ref, v_uid
        );
        perform public.record_platform_revenue(
            'rev_tr_' || substr(md5(v_ref || v_fee_tier_id), 1, 24),
            'platform_transfer_fees',
            v_ref,
            v_fee_usd,
            v_symbol,
            v_fee_amount
        );
    end if;

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, to_address, status, fee,
        fee_tier, metadata, direction, chain, created_at
    ) values (
        v_uid, 'transfer', v_symbol, p_amount, p_network, v_ref, p_address,
        'completed', v_fee_amount, v_fee_tier_id,
        jsonb_build_object('fee_usd', v_fee_usd, 'fee_tier', v_fee_tier_id, 'fee_scope', 'external'),
        'out', p_network, now()
    );

    return jsonb_build_object(
        'success', true,
        'balance', v_balance,
        'fee_tier', v_fee_tier_id,
        'fee_scope', 'external',
        'fee_amount', v_fee_amount,
        'fee_usd', v_fee_usd
    );
end;
$$;

revoke all on function public.debit_platform_transfer(text, numeric, text, text, text, text) from public, anon;
grant execute on function public.debit_platform_transfer(text, numeric, text, text, text, text) to authenticated;

-- 7. Admin CRUD is scope-aware.
create or replace function public.admin_save_fee_tier(p_tier jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_scope text := lower(coalesce(nullif(trim(p_tier ->> 'scope'), ''), 'internal'));
    v_id text := lower(regexp_replace(trim(coalesce(p_tier ->> 'id', '')), '[^a-z0-9_]+', '_', 'g'));
    v_label text := left(trim(coalesce(p_tier ->> 'label', '')), 60);
    v_desc text := left(coalesce(p_tier ->> 'description', ''), 400);
    v_percent numeric := coalesce((p_tier ->> 'percent_fee')::numeric, 0);
    v_flat numeric := coalesce((p_tier ->> 'flat_fee_usd')::numeric, 0);
    v_min numeric := coalesce((p_tier ->> 'min_fee_usd')::numeric, 0);
    v_max numeric := coalesce((p_tier ->> 'max_fee_usd')::numeric, 0);
    v_speed text := left(trim(coalesce(p_tier ->> 'speed_label', '')), 40);
    v_eta text := left(trim(coalesce(p_tier ->> 'eta_label', '')), 40);
    v_requires boolean := coalesce((p_tier ->> 'requires_membership')::boolean, false);
    v_member_tier text := coalesce(nullif(trim(p_tier ->> 'membership_tier'), ''), 'any');
    v_chains jsonb := coalesce(p_tier -> 'chain_availability', '[]'::jsonb);
    v_applies jsonb := coalesce(p_tier -> 'applies_to', '["send","transfer","withdraw"]'::jsonb);
    v_active boolean := coalesce((p_tier ->> 'is_active')::boolean, true);
    v_sort integer := coalesce((p_tier ->> 'sort_order')::int, 0);
    v_row public.fee_tiers%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_scope not in ('internal', 'external') then
        return jsonb_build_object('success', false, 'error', 'Scope must be internal or external.');
    end if;
    if v_id = '' then
        return jsonb_build_object('success', false, 'error', 'Give the fee type an id (letters, numbers, underscore).');
    end if;
    if v_label = '' then
        return jsonb_build_object('success', false, 'error', 'Give the fee type a label.');
    end if;
    if v_percent < 0 or v_percent > 100 then
        return jsonb_build_object('success', false, 'error', 'Percent fee must be between 0 and 100.');
    end if;
    if v_flat < 0 or v_min < 0 or v_max < 0 then
        return jsonb_build_object('success', false, 'error', 'Fees cannot be negative.');
    end if;
    if v_max > 0 and v_max < v_min then
        return jsonb_build_object('success', false, 'error', 'Maximum fee must be at least the minimum fee.');
    end if;
    if v_member_tier not in ('any', 'plus', 'vip') then
        return jsonb_build_object('success', false, 'error', 'Membership requirement must be any, plus or vip.');
    end if;
    if jsonb_typeof(v_chains) <> 'array' then
        return jsonb_build_object('success', false, 'error', 'Chain availability must be a list of chain ids (empty = all chains).');
    end if;
    if jsonb_typeof(v_applies) <> 'array' then
        return jsonb_build_object('success', false, 'error', 'Applies-to must be a list of actions.');
    end if;

    insert into public.fee_tiers (
        scope, id, label, description, percent_fee, flat_fee_usd, min_fee_usd, max_fee_usd,
        speed_label, eta_label, requires_membership, membership_tier,
        chain_availability, applies_to, is_active, sort_order, updated_at
    ) values (
        v_scope, v_id, v_label, v_desc, v_percent, v_flat, v_min, v_max,
        v_speed, v_eta, v_requires, v_member_tier,
        v_chains, v_applies, v_active, v_sort, now()
    )
    on conflict (scope, id) do update
       set label = excluded.label,
           description = excluded.description,
           percent_fee = excluded.percent_fee,
           flat_fee_usd = excluded.flat_fee_usd,
           min_fee_usd = excluded.min_fee_usd,
           max_fee_usd = excluded.max_fee_usd,
           speed_label = excluded.speed_label,
           eta_label = excluded.eta_label,
           requires_membership = excluded.requires_membership,
           membership_tier = excluded.membership_tier,
           chain_availability = excluded.chain_availability,
           applies_to = excluded.applies_to,
           is_active = excluded.is_active,
           sort_order = excluded.sort_order,
           updated_at = now()
    returning * into v_row;

    return jsonb_build_object('success', true, 'tier', to_jsonb(v_row));
end;
$$;

drop function if exists public.admin_delete_fee_tier(text);
drop function if exists public.admin_delete_fee_tier(text, text);

create or replace function public.admin_delete_fee_tier(
    p_id text,
    p_scope text default 'internal'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_scope text := case when lower(coalesce(p_scope, 'internal')) = 'external'
                         then 'external' else 'internal' end;
    v_count integer;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    select count(*) into v_count from public.fee_tiers where scope = v_scope;
    if v_count <= 1 then
        return jsonb_build_object('success', false, 'error', 'Keep at least one fee type per scope.');
    end if;
    if p_id = 'normal' then
        return jsonb_build_object('success', false, 'error', 'The Normal fee type is the fallback and cannot be deleted.');
    end if;
    delete from public.fee_tiers where scope = v_scope and id = p_id;
    return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_fee_tier_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    return jsonb_build_object(
        'tiers', coalesce(
            (
                select jsonb_agg(to_jsonb(f) order by
                                     case when f.scope = 'internal' then 0 else 1 end,
                                     f.sort_order, f.created_at)
                  from public.fee_tiers f
            ),
            '[]'::jsonb
        ),
        'scopes', jsonb_build_object(
            'internal', (select count(*) from public.fee_tiers where scope = 'internal'),
            'external', (select count(*) from public.fee_tiers where scope = 'external')
        ),
        'membership', jsonb_build_object(
            'vip', (select count(*) from public.profiles p where private.fee_membership_tier(p.id) = 'vip'),
            'plus', (select count(*) from public.profiles p where private.fee_membership_tier(p.id) = 'plus'),
            'standard', (select count(*) from public.profiles p where private.fee_membership_tier(p.id) = 'standard')
        )
    );
end;
$$;

revoke all on function public.admin_save_fee_tier(jsonb) from public, anon;
revoke all on function public.admin_delete_fee_tier(text, text) from public, anon;
revoke all on function public.admin_fee_tier_overview() from public, anon;
grant execute on function public.admin_save_fee_tier(jsonb) to authenticated;
grant execute on function public.admin_delete_fee_tier(text, text) to authenticated;
grant execute on function public.admin_fee_tier_overview() to authenticated;
