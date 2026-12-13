-- ============================================================================
-- Wallet PIN persistence, referral network pings and locked DCOIN transfers
-- ============================================================================
-- 1. Wallets: an explicit, race-free way to store the 6-digit PIN hash.
--    The generic wallet upsert can be skipped while hydration is running, so
--    the PIN is also written through this single-row RPC.
-- 2. Referral network: read the upline chain and let any signed-in user ping
--    every inactive miner above and below them (max once per 24h per recipient).
-- 3. DCOIN is a locked platform coin: all value-moving RPCs reject it.
-- 4. The P2P settlement vault leaves browser storage and becomes a real table.

-- ---------------------------------------------------------------------------
-- 1. Wallet PIN
-- ---------------------------------------------------------------------------
create or replace function public.wallet_set_pin(
    p_wallet_id text,
    p_password_hash text,
    p_password_salt text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'reason', 'not_authenticated');
    end if;
    if coalesce(trim(p_password_hash), '') = '' or coalesce(trim(p_password_salt), '') = '' then
        return jsonb_build_object('success', false, 'reason', 'invalid_pin_material');
    end if;

    update public.wallets
       set password_hash = p_password_hash,
           password_salt = p_password_salt,
           password_set_at = now(),
           password_kind = 'pin'
     where id = p_wallet_id
       and user_id = v_uid;

    if not found then
        return jsonb_build_object('success', false, 'reason', 'wallet_not_found');
    end if;

    return jsonb_build_object('success', true);
end;
$$;

grant execute on function public.wallet_set_pin(text, text, text) to authenticated;

-- Older rows stored a PIN hash before password_kind existed.
update public.wallets
   set password_kind = 'pin'
 where password_hash is not null
   and password_kind is null;

-- ---------------------------------------------------------------------------
-- 2a. Who referred me: walk the referred_by chain upwards.
-- ---------------------------------------------------------------------------
create or replace function public.get_referral_upline(p_max_depth integer default 10)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_result jsonb;
begin
    if v_uid is null then
        return '[]'::jsonb;
    end if;

    with recursive chain as (
        select p.id, p.username, p.referral_code, p.referred_by, 0 as depth
          from public.profiles p
         where p.id = v_uid
        union all
        select parent.id, parent.username, parent.referral_code, parent.referred_by,
               c.depth + 1
          from public.profiles parent
          join chain c on upper(parent.referral_code) = upper(c.referred_by)
         where c.referred_by is not null
           and c.depth < greatest(coalesce(p_max_depth, 10), 1)
    )
    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'id', c.id,
                'username', c.username,
                'referralCode', c.referral_code,
                'mining', exists (
                    select 1 from public.mining_sessions ms
                     where ms.user_id = c.id
                       and ms.is_active = true
                       and ms.end_time is not null
                       and ms.end_time > now()
                )
            )
            order by c.depth
        ),
        '[]'::jsonb
    )
    into v_result
    from chain c
    where c.id <> v_uid;

    return v_result;
end;
$$;

grant execute on function public.get_referral_upline(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 2b. Ping every inactive miner in my upline and downline.
-- ---------------------------------------------------------------------------
create or replace function public.notify_network_inactive_miners(
    p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_me public.profiles%rowtype;
    v_title constant text := 'Mining network reminder';
    v_message text;
    v_count integer := 0;
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'reason', 'not_authenticated');
    end if;

    select * into v_me from public.profiles where id = v_uid;
    if v_me.id is null then
        return jsonb_build_object('success', false, 'reason', 'profile_not_found');
    end if;

    v_message := coalesce(
        nullif(trim(p_message), ''),
        'Someone in your referral network invited you to start your free 24-hour DCOIN mining session.'
    );

    with recursive ancestors as (
        select p.id, p.referral_code, p.referred_by, 0 as depth
          from public.profiles p
         where p.id = v_uid
        union all
        select parent.id, parent.referral_code, parent.referred_by, a.depth + 1
          from public.profiles parent
          join ancestors a on upper(parent.referral_code) = upper(a.referred_by)
         where a.referred_by is not null
           and a.depth < 20
    ),
    downline as (
        select p.id, p.referral_code, 0 as depth
          from public.profiles p
         where upper(p.referred_by) = upper(v_me.referral_code)
        union all
        select child.id, child.referral_code, d.depth + 1
          from public.profiles child
          join downline d on upper(child.referred_by) = upper(d.referral_code)
         where d.depth < 20
    ),
    network as (
        select id from ancestors where id <> v_uid
        union
        select id from downline where id <> v_uid
    ),
    inactive as (
        select p.id
          from public.profiles p
         where p.id in (select id from network)
           and p.account_status = 'active'
           and not exists (
               select 1 from public.mining_sessions ms
                where ms.user_id = p.id
                  and ms.is_active = true
                  and ms.end_time is not null
                  and ms.end_time > now()
           )
           and not exists (
               select 1 from public.notifications n
                where n.user_id = p.id
                  and n.title = v_title
                  and n.created_at > now() - interval '24 hours'
           )
    ),
    inserted as (
        insert into public.notifications (
            user_id, recipient_role, title, message, type, link_tab, is_read, created_at
        )
        select id, 'user', v_title, v_message, 'mining', 'mining', false, now()
          from inactive
        returning 1
    )
    select count(*) into v_count from inserted;

    return jsonb_build_object('success', true, 'count', v_count);
end;
$$;

grant execute on function public.notify_network_inactive_miners(text) to authenticated;

create index if not exists notifications_user_created_idx
    on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 3. Locked DCOIN: reject value movement in every settlement RPC.
-- ---------------------------------------------------------------------------
create or replace function public.debit_withdrawal(
    p_token_id text,
    p_amount numeric,
    p_network text,
    p_address text,
    p_tx_hash text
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
$$;

grant execute on function public.debit_withdrawal(text, numeric, text, text, text) to authenticated;

create or replace function public.send_to_user(
    p_recipient text,
    p_token_id text,
    p_amount numeric,
    p_note text default null,
    p_idempotency_key text default null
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

    v_sender_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0,
        'send_out', v_recipient.id, 'send:' || v_key || ':out', v_uid
    );

    perform private.apply_balance_delta(
        v_recipient.id, p_token_id, p_amount, 0,
        'send_in', v_uid, 'send:' || v_key || ':in', v_uid
    );

    v_tx_hash := 'send_' || substr(md5(v_key <> ''), 1, 20);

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
$$;

grant execute on function public.send_to_user(text, text, numeric, text, text) to authenticated;

create or replace function public.execute_swap(
    p_from_token text,
    p_to_token text,
    p_from_amount numeric,
    p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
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
$$;

grant execute on function public.execute_swap(text, text, numeric, text) to authenticated;

create or replace function public.p2p_move_to_escrow(p_token_id text, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_balance numeric(28, 8);
    v_symbol text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Amount must be greater than zero';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;
    if upper(v_symbol) = 'DCOIN' then
        raise exception 'DCOIN (DC) is locked and cannot be moved to the P2P wallet';
    end if;

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, -p_amount, 0, 'p2p_escrow_in', null, null, v_uid
    );

    insert into public.p2p_balances (user_id, token_id, amount, updated_at)
    values (v_uid, p_token_id, p_amount, now())
    on conflict (user_id, token_id) do update
        set amount = public.p2p_balances.amount + excluded.amount,
            updated_at = now();

    return jsonb_build_object(
        'success', true,
        'spot_balance', v_balance,
        'escrow_balance', (select amount from public.p2p_balances
                            where user_id = v_uid and token_id = p_token_id)
    );
end;
$$;

grant execute on function public.p2p_move_to_escrow(text, numeric) to authenticated;

create or replace function public.p2p_move_from_escrow(p_token_id text, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_escrow numeric(28, 8);
    v_balance numeric(28, 8);
    v_symbol text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_amount is null or p_amount <= 0 then
        raise exception 'Amount must be greater than zero';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;
    if upper(v_symbol) = 'DCOIN' then
        raise exception 'DCOIN (DC) is locked and cannot be moved out of the P2P wallet';
    end if;

    select amount into v_escrow
      from public.p2p_balances
     where user_id = v_uid and token_id = p_token_id
     for update;

    if coalesce(v_escrow, 0) + 0.00000001 < p_amount then
        raise exception 'Insufficient P2P escrow balance';
    end if;

    update public.p2p_balances
       set amount = amount - p_amount,
           updated_at = now()
     where user_id = v_uid and token_id = p_token_id;

    v_balance := private.apply_balance_delta(
        v_uid, p_token_id, p_amount, 0, 'p2p_escrow_out', null, null, v_uid
    );

    return jsonb_build_object(
        'success', true,
        'spot_balance', v_balance,
        'escrow_balance', (select amount from public.p2p_balances
                            where user_id = v_uid and token_id = p_token_id)
    );
end;
$$;

grant execute on function public.p2p_move_from_escrow(text, numeric) to authenticated;

create or replace function public.p2p_lock_escrow(
    p_trade_id text,
    p_seller_id text,
    p_buyer_id text,
    p_token_id text,
    p_gross numeric,
    p_fee numeric,
    p_net numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_escrow numeric(28, 8);
    v_existing public.p2p_trade_escrow%rowtype;
    v_symbol text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_buyer_id is null or p_seller_id is null or p_buyer_id = p_seller_id then
        raise exception 'Invalid trade participants';
    end if;
    if v_uid not in (p_buyer_id, p_seller_id) and not public.is_admin() then
        raise exception 'Not a trade participant';
    end if;
    if p_gross is null or p_gross <= 0 or p_net < 0 or p_net > p_gross then
        raise exception 'Invalid escrow amounts';
    end if;

    select symbol into v_symbol from public.tokens where id = p_token_id;
    if v_symbol is null then
        raise exception 'Unknown token: %', p_token_id;
    end if;
    if upper(v_symbol) = 'DCOIN' then
        raise exception 'DCOIN (DC) is locked and cannot be traded on P2P';
    end if;

    select * into v_existing from public.p2p_trade_escrow where trade_id = p_trade_id;
    if found then
        return jsonb_build_object('success', true, 'already_locked', true, 'status', v_existing.status);
    end if;

    select amount into v_escrow
      from public.p2p_balances
     where user_id = p_seller_id and token_id = p_token_id
     for update;

    if coalesce(v_escrow, 0) + 0.00000001 < p_gross then
        raise exception 'Seller P2P escrow is not funded enough';
    end if;

    update public.p2p_balances
       set amount = amount - p_gross, updated_at = now()
     where user_id = p_seller_id and token_id = p_token_id;

    insert into public.p2p_trade_escrow (
        trade_id, seller_id, buyer_id, token_id, gross_amount, fee_amount, net_amount, status
    ) values (
        p_trade_id, p_seller_id, p_buyer_id, p_token_id, p_gross, coalesce(p_fee, 0), p_net, 'locked'
    );

    return jsonb_build_object('success', true, 'already_locked', false, 'status', 'locked');
end;
$$;

grant execute on function public.p2p_lock_escrow(text, text, text, text, numeric, numeric, numeric) to authenticated;

create or replace function public.credit_deposit(
    p_token_id text,
    p_amount numeric,
    p_tx_hash text,
    p_network text default 'dcoine'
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
$$;

grant execute on function public.credit_deposit(text, numeric, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. P2P platform settlement vault (was browser-only before this migration).
-- ---------------------------------------------------------------------------
create table if not exists public.p2p_platform_vault (
    token_id text primary key references public.tokens(id) on delete cascade,
    amount numeric(28, 8) not null default 0,
    updated_at timestamptz not null default now()
);

alter table public.p2p_platform_vault enable row level security;

drop policy if exists "Admins can read the P2P vault" on public.p2p_platform_vault;
create policy "Admins can read the P2P vault"
    on public.p2p_platform_vault
    for select
    using (public.is_admin());

create or replace function public.p2p_vault_adjust(p_token_id text, p_delta numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid text := auth.uid()::text;
    v_amount numeric(28, 8);
begin
    if v_uid is null then
        return jsonb_build_object('success', false, 'reason', 'not_authenticated');
    end if;
    if p_token_id is null or p_delta is null or p_delta = 0 then
        return jsonb_build_object('success', false, 'reason', 'invalid_adjustment');
    end if;
    if not exists (select 1 from public.tokens where id = p_token_id) then
        return jsonb_build_object('success', false, 'reason', 'unknown_token');
    end if;

    insert into public.p2p_platform_vault (token_id, amount, updated_at)
    values (p_token_id, greatest(p_delta, 0), now())
    on conflict (token_id) do update
        set amount = greatest(public.p2p_platform_vault.amount + p_delta, 0),
            updated_at = now()
    returning amount into v_amount;

    return jsonb_build_object('success', true, 'amount', v_amount);
end;
$$;

grant execute on function public.p2p_vault_adjust(text, numeric) to authenticated;
