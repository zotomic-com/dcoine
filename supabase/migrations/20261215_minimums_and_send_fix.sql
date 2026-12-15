-- ============================================================================
-- 20261215 · Minimum transfer amounts + user-to-user send hotfix
--
-- 1. Fixes `function md5(boolean) does not exist` in public.send_to_user
--    (the tx hash was built with `md5(v_key <> '')`).
-- 2. Enforces the platform minimums server-side:
--      deposit / withdrawal / swap  >= 5 USDT (or equivalent value)
--      account-to-account send      >= 0.01 USDT (or equivalent value)
-- 3. Adds trusted-price helpers used by those checks.
-- 4. Documents the `wallets` id collision that silently dropped every non-admin
--    wallet row (`w-primary` is a global primary key, so only the first account
--    could persist a vault). The client now generates account-scoped wallet ids
--    and re-keys legacy `w-primary` vaults before pushing them.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Trusted USD price per token (stablecoins pinned to 1, then platform prices,
-- then the live market feed). Returns null when no trusted price is available.
-- ----------------------------------------------------------------------------
create or replace function private.token_usd_price(p_token_id text)
returns numeric
language sql
stable
security definer
set search_path to 'public', 'private'
as $$
    select case
        when t.id is null then null
        when upper(t.symbol) in ('USDT', 'USDC', 'DAI', 'BUSD', 'TUSD', 'FDUSD') then 1::numeric
        when coalesce(t.platform_sell_price_usd, 0) > 0 then t.platform_sell_price_usd
        when coalesce(t.platform_buy_price_usd, 0) > 0 then t.platform_buy_price_usd
        when coalesce(t.price_usd, 0) > 0 then t.price_usd
        when mp.price_usd > 0 then mp.price_usd
        else null
    end
      from public.tokens t
      left join public.market_prices mp on mp.token_id = t.id
     where t.id = p_token_id;
$$;

revoke all on function private.token_usd_price(text) from public;
grant execute on function private.token_usd_price(text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Raises a friendly, human-readable error when the USD value of an amount is
-- below the platform minimum. When no trusted price exists the check is skipped
-- (the client still enforces it with live prices).
-- ----------------------------------------------------------------------------
create or replace function private.assert_min_usd(
    p_token_id text,
    p_amount numeric,
    p_min_usd numeric,
    p_label text
)
returns void
language plpgsql
security definer
set search_path to 'public', 'private'
as $$
declare
    v_price numeric;
    v_symbol text;
    v_equivalent numeric;
begin
    if p_min_usd is null or p_min_usd <= 0 then
        return;
    end if;
    if p_amount is null or p_amount <= 0 then
        return;
    end if;

    v_price := private.token_usd_price(p_token_id);
    if v_price is null or v_price <= 0 then
        return;
    end if;

    if (p_amount * v_price) + 0.00000001 >= p_min_usd then
        return;
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    v_equivalent := round(p_min_usd / v_price, 8);

    raise exception
        'The minimum % amount is % USDT (about % %).',
        coalesce(p_label, 'transfer'),
        trim(to_char(p_min_usd, 'FM999999990.00')),
        trim(to_char(v_equivalent, 'FM999999990.########')),
        coalesce(v_symbol, 'tokens');
end;
$$;

revoke all on function private.assert_min_usd(text, numeric, numeric, text) from public;
grant execute on function private.assert_min_usd(text, numeric, numeric, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- public.send_to_user
--   * `md5(v_key <> '')` -> `md5(v_key)` (boolean had no md5 overload)
--   * minimum 0.01 USDT (or equivalent)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.send_to_user(p_recipient text, p_token_id text, p_amount numeric, p_note text DEFAULT NULL::text, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
    v_uid text := auth.uid()::text;
    v_lookup text := lower(trim(coalesce(p_recipient, '')));
    v_recipient public.profiles%rowtype;
    v_symbol text;
    v_sender_balance numeric(28, 8);
    v_tx_hash text;
    v_key text := coalesce(nullif(trim(p_idempotency_key), ''), gen_random_uuid()::text);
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

    v_sender_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'send_out', v_recipient.id, 'send:' || v_key || ':out', v_uid
    );

    perform private.apply_balance_delta(
        v_recipient.id, p_token_id, p_amount, 0,
        'send_in', v_uid, 'send:' || v_key || ':in', v_uid
    );

    v_tx_hash := 'send_' || substr(md5(v_key), 1, 20);

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, from_address, to_address,
        status, fee, metadata, created_at
    ) values (
        v_uid, 'send', v_symbol, p_amount, 'dcoine', v_tx_hash,
        v_uid, v_recipient.id, 'completed', 0,
        jsonb_build_object(
            'recipient_id', v_recipient.id,
            'recipient_username', v_recipient.username,
            'note', nullif(trim(coalesce(p_note, '')), '')
        ),
        now()
    );

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, from_address, to_address,
        status, fee, metadata, created_at
    ) values (
        v_recipient.id, 'receive', v_symbol, p_amount, 'dcoine', v_tx_hash,
        v_uid, v_recipient.id, 'completed', 0,
        jsonb_build_object(
            'sender_id', v_uid,
            'note', nullif(trim(coalesce(p_note, '')), '')
        ),
        now()
    );

    return jsonb_build_object(
        'success', true,
        'recipient_id', v_recipient.id,
        'recipient_username', v_recipient.username,
        'balance', v_sender_balance,
        'tx_hash', v_tx_hash
    );
end;
$function$;

revoke all on function public.send_to_user(text, text, numeric, text, text) from public;
grant execute on function public.send_to_user(text, text, numeric, text, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- public.credit_deposit  (minimum 5 USDT or equivalent)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.credit_deposit(p_token_id text, p_amount numeric, p_tx_hash text, p_network text DEFAULT 'dcoine'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
    v_uid text := auth.uid()::text;
    v_balance numeric(28, 8);
    v_symbol text;
    v_claim public.deposit_claims%rowtype;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
        raise exception 'Invalid deposit amount';
    end if;
    if coalesce(p_tx_hash, '') = '' then
        raise exception 'A transaction reference is required';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;
    if upper(v_symbol) = 'DCOIN' then
        raise exception 'DCOIN (DC) is minted by mining and cannot be deposited';
    end if;

    perform private.assert_min_usd(p_token_id, p_amount, 5, 'deposit');

    select * into v_claim
      from public.deposit_claims
     where network = p_network and token_id = p_token_id and tx_hash = p_tx_hash;

    if found then
        select balance into v_balance
          from public.user_balances
         where user_id = v_uid and token_id = p_token_id;
        return jsonb_build_object(
            'success', true,
            'already_credited', true,
            'balance', coalesce(v_balance, 0)
        );
    end if;

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, p_amount, 0,
        'deposit', p_tx_hash,
        'deposit:' || p_network || ':' || p_token_id || ':' || p_tx_hash,
        v_uid
    );

    insert into public.deposit_claims (user_id, token_id, network, tx_hash, amount)
    values (v_uid, p_token_id, p_network, p_tx_hash, p_amount);

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, status, created_at
    ) values (
        v_uid, 'deposit', v_symbol, p_amount, p_network, p_tx_hash, 'completed', now()
    );

    return jsonb_build_object(
        'success', true,
        'already_credited', false,
        'balance', v_balance
    );
exception
    when unique_violation then
        select balance into v_balance
          from public.user_balances where user_id = v_uid and token_id = p_token_id;
        return jsonb_build_object(
            'success', true,
            'already_credited', true,
            'balance', coalesce(v_balance, 0)
        );
end;
$function$;

revoke all on function public.credit_deposit(text, numeric, text, text) from public;
grant execute on function public.credit_deposit(text, numeric, text, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- public.debit_withdrawal  (minimum 5 USDT or equivalent)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.debit_withdrawal(p_token_id text, p_amount numeric, p_network text, p_address text, p_tx_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
    v_uid text := auth.uid()::text;
    v_balance numeric(28, 8);
    v_symbol text;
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

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'withdrawal', p_tx_hash,
        'withdraw:' || coalesce(p_tx_hash, gen_random_uuid()::text),
        v_uid
    );

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, to_address, status, created_at
    ) values (
        v_uid, 'withdraw', v_symbol, p_amount, p_network, p_tx_hash,
        p_address, 'completed', now()
    );

    return jsonb_build_object('success', true, 'balance', v_balance);
end;
$function$;

revoke all on function public.debit_withdrawal(text, numeric, text, text, text) from public;
grant execute on function public.debit_withdrawal(text, numeric, text, text, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- public.execute_swap  (minimum 5 USDT or equivalent notional)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.execute_swap(p_from_token text, p_to_token text, p_from_amount numeric, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
    v_uid text := auth.uid()::text;
    v_from public.tokens%rowtype;
    v_to public.tokens%rowtype;
    v_from_price numeric;
    v_to_price numeric;
    v_market_from numeric;
    v_market_to numeric;
    v_fee_pct numeric := 0.15;
    v_discount numeric := 0;
    v_fee numeric;
    v_output numeric(28, 8);
    v_tx text;
    v_from_balance numeric;
    v_to_balance numeric;
    v_swap_id text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_from_token = p_to_token then
        raise exception 'Choose two different assets';
    end if;
    if p_from_amount is null or p_from_amount <= 0 then
        raise exception 'Amount must be greater than zero';
    end if;

    select * into v_from from public.tokens where id = p_from_token;
    select * into v_to from public.tokens where id = p_to_token;
    if v_from.id is null or v_to.id is null then
        raise exception 'Unknown swap pair';
    end if;
    if upper(v_from.symbol) = 'DCOIN' or upper(v_to.symbol) = 'DCOIN' then
        raise exception 'DCOIN (DC) is locked and cannot be swapped';
    end if;
    if v_from.listing_status = 'coming_soon' or v_to.listing_status = 'coming_soon' then
        raise exception 'This asset is not tradable yet';
    end if;

    -- Refresh trusted prices (cached for 2 minutes).
    perform public.refresh_market_prices(false);

    select price_usd into v_market_from from public.market_prices where token_id = v_from.id;
    select price_usd into v_market_to from public.market_prices where token_id = v_to.id;

    v_from_price := case
        when v_from.platform_buy_price_usd > 0 then v_from.platform_buy_price_usd
        when v_market_from is not null and v_market_from > 0 then v_market_from
        when v_from.price_usd > 0 then v_from.price_usd
        else 0 end;
    v_to_price := case
        when v_to.platform_sell_price_usd > 0 then v_to.platform_sell_price_usd
        when v_market_to is not null and v_market_to > 0 then v_market_to
        when v_to.price_usd > 0 then v_to.price_usd
        else 0 end;

    if v_from_price <= 0 or v_to_price <= 0 then
        raise exception 'A trusted market price is not available for this pair';
    end if;

    -- Minimum trade size: 5 USDT notional (or equivalent).
    perform private.assert_min_usd(v_from.id, p_from_amount, 5, 'swap');

    select coalesce((value ->> 'swapBuyRatePercent')::numeric, 0.15),
           coalesce((value ->> 'discountPercent')::numeric, 0)
      into v_fee_pct, v_discount
      from public.app_content where key = 'commission_config';

    v_fee_pct := coalesce(v_fee_pct, 0.15);
    if v_from.symbol = 'DCOIN' and coalesce(v_discount, 0) > 0 then
        v_fee_pct := v_fee_pct * (1 - v_discount / 100.0);
    end if;

    v_fee := round(p_from_amount * v_fee_pct / 100.0, 8);
    v_output := round(((p_from_amount - v_fee) * v_from_price / v_to_price), 8);
    if v_output <= 0 then
        raise exception 'Swap output is too small';
    end if;

    -- Enforce the platform sell limit for delisted tokens.
    if v_to.listing_status = 'delisted' and v_to.purchase_limit_usd > 0 then
        if (select coalesce(sold_usd, 0) from public.platform_token_stats where token_id = v_to.id)
           + (p_from_amount * v_from_price) > v_to.purchase_limit_usd then
            raise exception 'Platform purchase limit reached for %', v_to.symbol;
        end if;
    end if;

    v_from_balance := private.apply_balance_delta(
        v_uid, v_from.id, -p_from_amount, 0,
        'swap_out', p_idempotency_key, 'swap:' || coalesce(p_idempotency_key, gen_random_uuid()::text) || ':out', v_uid
    );
    v_to_balance := private.apply_balance_delta(
        v_uid, v_to.id, v_output, 0,
        'swap_in', p_idempotency_key, 'swap:' || coalesce(p_idempotency_key, gen_random_uuid()::text) || ':in', v_uid
    );

    -- Fee is retained by the platform (recorded in USD notional).
    if v_fee > 0 then
        perform public.record_platform_swap(v_from.id, 0, v_fee * v_from_price);
        perform public.record_platform_revenue(
            'rev_swap_' || gen_random_uuid(),
            'swap_fees',
            p_idempotency_key,
            round(v_fee * v_from_price, 4),
            v_from.symbol,
            v_fee
        );
    end if;

    v_swap_id := 'swap_' || gen_random_uuid();
    v_tx := '0x' || md5(random()::text || clock_timestamp()::text);
    insert into public.swap_trades (
        id, user_id, from_token, to_token, from_amount, to_amount,
        execution_rate, slippage_percent, protocol_fee_usd, tx_hash, network, status
    ) values (
        v_swap_id, v_uid, v_from.id, v_to.id, p_from_amount, v_output,
        round(v_from_price / v_to_price, 8), 0.5, round(v_fee * v_from_price, 4),
        v_tx, v_from.network, 'completed'
    );

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash, status, fee, metadata, created_at
    ) values (
        v_uid, 'swap', v_from.symbol, p_from_amount, v_from.network, v_tx, 'completed', v_fee,
        jsonb_build_object('to_token', v_to.id, 'to_amount', v_output, 'swap_id', v_swap_id),
        now()
    );

    return jsonb_build_object(
        'success', true,
        'swap_id', v_swap_id,
        'tx_hash', v_tx,
        'from_token', v_from.id,
        'to_token', v_to.id,
        'from_amount', p_from_amount,
        'to_amount', v_output,
        'fee_amount', v_fee,
        'fee_percent', v_fee_pct,
        'from_balance', v_from_balance,
        'to_balance', v_to_balance
    );
end;
$function$;

revoke all on function public.execute_swap(text, text, numeric, text) from public;
grant execute on function public.execute_swap(text, text, numeric, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Wallet id collision (client-side repair)
--
-- `public.wallets.id` is a global primary key, but every account used to create
-- its vault with the same id (`w-primary`). Only the first row could ever
-- persist, so every other account silently lost its vault/PIN on a new device.
-- The client now generates account-scoped ids (`w-<account>-<random>`) and
-- re-keys legacy `w-primary` vaults before pushing them, so no SQL data rewrite
-- is needed here. The seed for an already-lost vault cannot be recovered; the
-- row was never stored.
-- ----------------------------------------------------------------------------
