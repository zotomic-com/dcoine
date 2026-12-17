-- ============================================================================
-- 20261217 WITHDRAWAL ADDRESS DETECTION + UNIFIED FEE STRUCTURE
--
-- * public.address_detection_rules — DB-backed address patterns per network
--   (EVM, TRON, Solana) used for both send and withdrawal recipient detection.
-- * public.platform_wallet_addresses — indexed registry of Dcoine platform
--   wallet addresses (primary address + chain_addresses) so an address can be
--   recognized as belonging to a Dcoine user (internal fee scope) or an
--   external wallet / DEX / CEX withdrawal (external fee scope).
-- * resolve_fee_recipient(recipient, network) — single detection entrypoint
--   used by send, withdrawal and fee quotes.
-- * send_to_user resolves a Dcoine platform wallet address to its owning user.
-- * debit_withdrawal / debit_platform_transfer detect the destination address
--   scope on the server and charge the matching internal or external tiers.
--
-- Re-runnable: guarded DDL + upserts.
-- ============================================================================

-- 1. Address detection rules per network.
create table if not exists public.address_detection_rules (
    network text primary key,
    label text not null default '',
    address_pattern text not null,
    priority integer not null default 100,
    is_active boolean not null default true,
    updated_at timestamptz not null default now()
);

alter table public.address_detection_rules enable row level security;

insert into public.address_detection_rules (network, label, address_pattern, priority, is_active, updated_at)
values
    ('tron', 'TRON', '^T[1-9A-HJ-NP-Za-km-z]{33}$', 5, true, now()),
    ('ethereum', 'Ethereum', '^0x[a-fA-F0-9]{40}$', 10, true, now()),
    ('bsc', 'BNB Smart Chain', '^0x[a-fA-F0-9]{40}$', 10, true, now()),
    ('polygon', 'Polygon PoS', '^0x[a-fA-F0-9]{40}$', 10, true, now()),
    ('arbitrum', 'Arbitrum One', '^0x[a-fA-F0-9]{40}$', 10, true, now()),
    ('base', 'Base', '^0x[a-fA-F0-9]{40}$', 10, true, now()),
    ('sidra', 'Sidra Chain', '^0x[a-fA-F0-9]{40}$', 10, true, now()),
    ('dcoine', 'Dcoine Mainnet', '^0x[a-fA-F0-9]{40}$', 10, true, now()),
    ('solana', 'Solana', '^[1-9A-HJ-NP-Za-km-z]{32,44}$', 20, true, now())
on conflict (network) do update
   set label = excluded.label,
       address_pattern = excluded.address_pattern,
       priority = excluded.priority,
       is_active = excluded.is_active,
       updated_at = now();

revoke all on public.address_detection_rules from public, anon, authenticated;

create or replace function private.address_matches_network(p_address text, p_network text)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
    select exists (
        select 1
          from public.address_detection_rules r
         where r.is_active
           and r.network = lower(trim(coalesce(p_network, '')))
           and coalesce(trim(p_address), '') ~ r.address_pattern
    );
$$;

revoke all on function private.address_matches_network(text, text) from public, anon, authenticated;

create or replace function private.detect_address_network(p_address text)
returns text
language sql
stable
security definer
set search_path = public, private
as $$
    select r.network
      from public.address_detection_rules r
     where r.is_active
       and coalesce(trim(p_address), '') ~ r.address_pattern
     order by r.priority, r.network
     limit 1;
$$;

revoke all on function private.detect_address_network(text) from public, anon, authenticated;

-- 2. Indexed registry of platform-owned wallet addresses.
create table if not exists public.platform_wallet_addresses (
    id bigserial primary key,
    user_id text not null,
    wallet_id text not null,
    network text not null default 'dcoine',
    address text not null,
    address_lower text not null,
    created_at timestamptz not null default now(),
    unique (address_lower)
);

create index if not exists platform_wallet_addresses_wallet_idx
    on public.platform_wallet_addresses (wallet_id);
create index if not exists platform_wallet_addresses_user_idx
    on public.platform_wallet_addresses (user_id);

alter table public.platform_wallet_addresses enable row level security;
revoke all on public.platform_wallet_addresses from public, anon, authenticated;

create or replace function private.sync_platform_wallet_addresses()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
    if tg_op in ('UPDATE', 'DELETE') then
        delete from public.platform_wallet_addresses where wallet_id = old.id;
    end if;

    if tg_op in ('INSERT', 'UPDATE') then
        if coalesce(trim(new.address), '') <> '' then
            insert into public.platform_wallet_addresses (user_id, wallet_id, network, address, address_lower)
            values (
                new.user_id,
                new.id,
                coalesce(nullif(trim(new.network), ''), 'dcoine'),
                trim(new.address),
                lower(trim(new.address))
            )
            on conflict (address_lower) do update
               set user_id = excluded.user_id,
                   wallet_id = excluded.wallet_id,
                   network = excluded.network,
                   address = excluded.address;
        end if;

        if new.chain_addresses is not null and jsonb_typeof(new.chain_addresses) = 'object' then
            insert into public.platform_wallet_addresses (user_id, wallet_id, network, address, address_lower)
            select distinct on (lower(trim(c.value)))
                new.user_id,
                new.id,
                lower(trim(c.key)),
                trim(c.value),
                lower(trim(c.value))
              from jsonb_each_text(new.chain_addresses) as c(key, value)
             where c.value is not null and trim(c.value) <> ''
             order by lower(trim(c.value)), c.key
            on conflict (address_lower) do update
               set user_id = excluded.user_id,
                   wallet_id = excluded.wallet_id,
                   network = excluded.network,
                   address = excluded.address;
        end if;
    end if;

    return coalesce(new, old);
end;
$$;

revoke all on function private.sync_platform_wallet_addresses() from public, anon, authenticated;

drop trigger if exists sync_platform_wallet_addresses_trg on public.wallets;
create trigger sync_platform_wallet_addresses_trg
after insert or update or delete on public.wallets
for each row execute function private.sync_platform_wallet_addresses();

-- Backfill current wallets (primary address + chain_addresses).
insert into public.platform_wallet_addresses (user_id, wallet_id, network, address, address_lower)
select distinct on (lower(trim(w.address)))
    w.user_id,
    w.id,
    coalesce(nullif(trim(w.network), ''), 'dcoine'),
    trim(w.address),
    lower(trim(w.address))
  from public.wallets w
 where coalesce(trim(w.address), '') <> ''
 order by lower(trim(w.address)), w.id
on conflict (address_lower) do update
   set user_id = excluded.user_id,
       wallet_id = excluded.wallet_id,
       network = excluded.network,
       address = excluded.address;

insert into public.platform_wallet_addresses (user_id, wallet_id, network, address, address_lower)
select distinct on (lower(trim(c.value)))
    w.user_id,
    w.id,
    lower(trim(c.key)),
    trim(c.value),
    lower(trim(c.value))
  from public.wallets w
 cross join lateral jsonb_each_text(coalesce(w.chain_addresses, '{}'::jsonb)) as c(key, value)
 where c.value is not null and trim(c.value) <> ''
 order by lower(trim(c.value)), w.id, c.key
on conflict (address_lower) do update
   set user_id = excluded.user_id,
       wallet_id = excluded.wallet_id,
       network = excluded.network,
       address = excluded.address;

-- 3. Unified recipient / address detection.
drop function if exists public.resolve_fee_recipient(text);

create or replace function public.resolve_fee_recipient(
    p_recipient text,
    p_network text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
    v_trim text := trim(coalesce(p_recipient, ''));
    v_lookup text := lower(v_trim);
    v_network text := lower(trim(coalesce(p_network, '')));
    v_profile public.profiles%rowtype;
    v_wallet_user text;
    v_wallet_id text;
    v_username text;
    v_selected_valid boolean := false;
    v_detected text;
begin
    if v_lookup = '' then
        return jsonb_build_object('matched', false, 'scope', 'unknown', 'kind', 'unknown');
    end if;

    -- Dcoine account identifiers: account id, username, email or referral code.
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
            'username', v_profile.username,
            'network', nullif(v_network, '')
        );
    end if;

    if v_network <> '' then
        v_selected_valid := private.address_matches_network(v_trim, v_network);
    else
        v_selected_valid := private.detect_address_network(v_trim) is not null;
    end if;

    -- Platform wallet address belonging to a Dcoine user -> internal scope.
    if v_selected_valid then
        select a.user_id, a.wallet_id, p.username
          into v_wallet_user, v_wallet_id, v_username
          from public.platform_wallet_addresses a
          left join public.profiles p on p.id = a.user_id
         where a.address_lower = v_lookup
         limit 1;

        if v_wallet_user is not null then
            return jsonb_build_object(
                'matched', true,
                'scope', 'internal',
                'kind', 'wallet',
                'recipient_id', v_wallet_user,
                'wallet_id', v_wallet_id,
                'username', v_username,
                'address', v_trim,
                'network', coalesce(nullif(v_network, ''), private.detect_address_network(v_trim))
            );
        end if;
    end if;

    -- Valid external address for the selected network -> external scope.
    if v_selected_valid then
        return jsonb_build_object(
            'matched', true,
            'scope', 'external',
            'kind', 'wallet',
            'address', v_trim,
            'network', coalesce(nullif(v_network, ''), private.detect_address_network(v_trim))
        );
    end if;

    -- Address valid on a different network -> explain the mismatch.
    v_detected := private.detect_address_network(v_trim);
    if v_detected is not null then
        return jsonb_build_object(
            'matched', false,
            'scope', 'unknown',
            'kind', 'address',
            'address', v_trim,
            'detected_network', v_detected,
            'network', nullif(v_network, ''),
            'reason', format('Address is a %s address, not a %s address.', v_detected, v_network)
        );
    end if;

    return jsonb_build_object('matched', false, 'scope', 'unknown', 'kind', 'unknown');
end;
$$;

revoke all on function public.resolve_fee_recipient(text, text) from public, anon;
grant execute on function public.resolve_fee_recipient(text, text) to anon, authenticated;

-- 4. send_to_user resolves platform wallet addresses to their owning user.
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
        raise exception 'Enter a recipient username, email, referral code, account id or wallet address';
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
        select p.* into v_recipient
          from public.platform_wallet_addresses a
          join public.profiles p on p.id = a.user_id
         where a.address_lower = v_lookup
         limit 1;
    end if;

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

-- 5. Withdrawal / platform transfer derive the fee scope from the destination
--    address using the same detection as send.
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
    v_resolution jsonb;
    v_fee_scope text := 'external';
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

    v_resolution := public.resolve_fee_recipient(p_address, p_network);
    v_fee_scope := case when v_resolution ->> 'scope' = 'internal' then 'internal' else 'external' end;

    v_quote := private.fee_quote(v_uid, 'withdraw', p_token_id, p_amount, v_fee_tier_id, v_fee_scope);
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
        jsonb_build_object(
            'fee_usd', v_fee_usd,
            'fee_tier', v_fee_tier_id,
            'fee_scope', v_fee_scope,
            'recipient_kind', coalesce(v_resolution ->> 'kind', 'wallet'),
            'recipient_scope', coalesce(v_resolution ->> 'scope', 'external')
        ),
        'out', p_network, now()
    );

    return jsonb_build_object(
        'success', true,
        'balance', v_balance,
        'fee_tier', v_fee_tier_id,
        'fee_scope', v_fee_scope,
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
    v_resolution jsonb;
    v_fee_scope text := 'external';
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

    v_resolution := public.resolve_fee_recipient(p_address, p_network);
    v_fee_scope := case when v_resolution ->> 'scope' = 'internal' then 'internal' else 'external' end;

    v_quote := private.fee_quote(v_uid, 'transfer', p_token_id, p_amount, v_fee_tier_id, v_fee_scope);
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
        jsonb_build_object(
            'fee_usd', v_fee_usd,
            'fee_tier', v_fee_tier_id,
            'fee_scope', v_fee_scope,
            'recipient_kind', coalesce(v_resolution ->> 'kind', 'wallet'),
            'recipient_scope', coalesce(v_resolution ->> 'scope', 'external')
        ),
        'out', p_network, now()
    );

    return jsonb_build_object(
        'success', true,
        'balance', v_balance,
        'fee_tier', v_fee_tier_id,
        'fee_scope', v_fee_scope,
        'fee_amount', v_fee_amount,
        'fee_usd', v_fee_usd
    );
end;
$$;

revoke all on function public.debit_platform_transfer(text, numeric, text, text, text, text) from public, anon;
grant execute on function public.debit_platform_transfer(text, numeric, text, text, text, text) to authenticated;
