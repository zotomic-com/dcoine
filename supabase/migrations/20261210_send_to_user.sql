-- ==============================================================================
-- INTERNAL USER-TO-USER TRANSFERS ("Send" on the wallet)
-- ==============================================================================
-- Moves balance between two Dcoine accounts atomically through the existing
-- balance ledger. The recipient can be addressed by username, email, referral
-- code or user id. Both legs are written to balance_ledger and transactions so
-- the sender and the recipient each keep an auditable receipt.
-- ==============================================================================

-- The original constraint only allowed trade/mining types. Extend it so peer
-- transfers can be recorded without mislabelling them as swaps.
alter table public.transactions drop constraint if exists transactions_type_check;
alter table public.transactions
    add constraint transactions_type_check check (
        type in (
            'mine', 'deposit', 'withdraw', 'swap',
            'p2p_buy', 'p2p_sell', 'referral',
            'admin_credit', 'admin_debit',
            'send', 'receive'
        )
    );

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

revoke all on function public.send_to_user(text, text, numeric, text, text) from public, anon;
grant execute on function public.send_to_user(text, text, numeric, text, text) to authenticated;
