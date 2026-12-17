-- ==============================================================================
-- WALLET LEDGER: SEND / TRANSFER / P2P WALLET DETAILS
-- ==============================================================================
-- The wallet "Transaction Activity" list used to be browser-only and could not
-- show `send`, `receive`, P2P-wallet moves or full receipt details. This
-- migration makes the ledger database-authoritative and complete:
--
--   * transactions gains `transfer`, `pool_join`, `pool_exit`, `pool_earning`
--   * detail columns: direction, counterparty, block number, gas fee, fee tier,
--     chain, note, pool id
--   * a trigger fills the derived detail columns for every new row so existing
--     money RPCs (send_to_user, debit_withdrawal, execute_swap, ...) keep
--     working unchanged
--   * public.get_wallet_ledger() returns one merged, self-scoped feed:
--     every transactions row for the caller PLUS P2P-wallet transfers that
--     only existed in balance_ledger
--
-- Re-runnable: every statement is guarded.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TRANSACTION TYPES
-- ------------------------------------------------------------------------------
alter table public.transactions drop constraint if exists transactions_type_check;
alter table public.transactions
    add constraint transactions_type_check check (
        type in (
            'mine', 'deposit', 'withdraw', 'swap',
            'p2p_buy', 'p2p_sell', 'referral',
            'admin_credit', 'admin_debit',
            'send', 'receive', 'transfer',
            'pool_join', 'pool_exit', 'pool_earning'
        )
    );

-- ------------------------------------------------------------------------------
-- 2. RECEIPT DETAIL COLUMNS
-- ------------------------------------------------------------------------------
alter table public.transactions add column if not exists direction text;
alter table public.transactions add column if not exists counterparty_id text;
alter table public.transactions add column if not exists counterparty_name text;
alter table public.transactions add column if not exists counterparty_address text;
alter table public.transactions add column if not exists block_number bigint;
alter table public.transactions add column if not exists gas_fee numeric(28, 8);
alter table public.transactions add column if not exists fee_tier text;
alter table public.transactions add column if not exists chain text;
alter table public.transactions add column if not exists note text;
alter table public.transactions add column if not exists pool_id text;

create index if not exists transactions_user_created_idx
    on public.transactions (user_id, created_at desc);

-- Backfill derived detail from the JSON metadata older rows already carry.
update public.transactions t
   set chain = coalesce(t.chain, t.metadata ->> 'chain', t.network),
       note = coalesce(t.note, t.metadata ->> 'note'),
       counterparty_id = coalesce(
           t.counterparty_id,
           case
               when t.type in ('send') then nullif(t.to_address, '')
               when t.type in ('receive') then nullif(t.from_address, '')
               else coalesce(t.metadata ->> 'recipient_id', t.metadata ->> 'sender_id')
           end
       ),
       block_number = coalesce(
           t.block_number,
           case
               when (t.metadata ->> 'blockNumber') ~ '^[0-9]{1,18}$'
                   then (t.metadata ->> 'blockNumber')::bigint
               else null
           end
       ),
       gas_fee = coalesce(
           t.gas_fee,
           case
               when (t.metadata ->> 'gasFee') ~ '^[0-9]+(\.[0-9]+)?$'
                   then (t.metadata ->> 'gasFee')::numeric
               else null
           end
       )
 where t.metadata is not null;

-- ------------------------------------------------------------------------------
-- 3. DERIVED DETAIL TRIGGER
-- ------------------------------------------------------------------------------
create or replace function public.transactions_fill_details()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if new.direction is null then
        new.direction := case
            when new.type in ('withdraw', 'send', 'admin_debit', 'pool_join', 'pool_exit') then 'out'
            else 'in'
        end;
    end if;

    if new.chain is null then
        new.chain := coalesce(new.metadata ->> 'chain', new.network);
    end if;

    if new.note is null then
        new.note := new.metadata ->> 'note';
    end if;

    if new.counterparty_id is null then
        new.counterparty_id := case
            when new.type = 'send' then nullif(new.to_address, '')
            when new.type = 'receive' then nullif(new.from_address, '')
            else coalesce(new.metadata ->> 'recipient_id', new.metadata ->> 'sender_id')
        end;
    end if;

    if new.counterparty_id is not null
       and new.counterparty_id in (new.from_address, new.to_address) then
        new.counterparty_address := new.counterparty_id;
    end if;

    return new;
end;
$$;

drop trigger if exists transactions_fill_details_trg on public.transactions;
create trigger transactions_fill_details_trg
    before insert or update on public.transactions
    for each row execute function public.transactions_fill_details();

-- ------------------------------------------------------------------------------
-- 4. SELF-SCOPED MERGED LEDGER
-- ------------------------------------------------------------------------------
create or replace function public.get_wallet_ledger(p_limit integer default 300)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_limit integer := greatest(1, least(coalesce(p_limit, 300), 1000));
    v_rows jsonb;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select coalesce(jsonb_agg(q.entry order by q.sort_at desc), '[]'::jsonb)
      into v_rows
      from (
        select u.entry, u.sort_at
          from (
            select
                jsonb_build_object(
                    'id', t.id,
                    'source', 'transaction',
                    'type', t.type,
                    'symbol', t.symbol,
                    'amount', t.amount,
                    'fiat_value', t.fiat_value,
                    'direction', coalesce(
                        t.direction,
                        case when t.type in ('withdraw', 'send', 'admin_debit', 'pool_join', 'pool_exit')
                             then 'out' else 'in' end
                    ),
                    'status', t.status,
                    'hash', t.hash,
                    'network', t.network,
                    'chain', coalesce(t.chain, t.metadata ->> 'chain', t.network),
                    'fee', t.fee,
                    'gas_fee', coalesce(
                        t.gas_fee,
                        case when (t.metadata ->> 'gasFee') ~ '^[0-9]+(\.[0-9]+)?$'
                             then (t.metadata ->> 'gasFee')::numeric end
                    ),
                    'fee_tier', t.fee_tier,
                    'from_address', t.from_address,
                    'to_address', t.to_address,
                    'counterparty_id', coalesce(
                        t.counterparty_id,
                        case when t.type = 'send' then t.to_address
                             when t.type = 'receive' then t.from_address
                             else null end
                    ),
                    'counterparty_name', coalesce(
                        t.counterparty_name,
                        (select coalesce(p.username, p.email)
                           from public.profiles p
                          where p.id = coalesce(
                              t.counterparty_id,
                              case when t.type = 'send' then t.to_address
                                   when t.type = 'receive' then t.from_address end
                          ))
                    ),
                    'block_number', coalesce(
                        t.block_number,
                        case when (t.metadata ->> 'blockNumber') ~ '^[0-9]{1,18}$'
                             then (t.metadata ->> 'blockNumber')::bigint end
                    ),
                    'note', coalesce(t.note, t.metadata ->> 'note'),
                    'memo', t.metadata ->> 'memo',
                    'pool_id', t.pool_id,
                    'created_at', t.created_at
                ) as entry,
                t.created_at as sort_at
              from public.transactions t
             where t.user_id = v_uid

            union all

            -- P2P wallet moves never produced a transactions row; they were only
            -- ever recorded in the append-only balance ledger.
            select
                jsonb_build_object(
                    'id', bl.id::text,
                    'source', 'p2p_wallet',
                    'type', 'transfer',
                    'symbol', coalesce(tk.symbol, bl.token_id),
                    'amount', abs(bl.delta),
                    'fiat_value', null,
                    'direction', case when bl.delta < 0 then 'out' else 'in' end,
                    'status', 'completed',
                    'hash', bl.idempotency_key,
                    'network', 'dcoine',
                    'chain', 'dcoine',
                    'fee', 0,
                    'gas_fee', 0,
                    'fee_tier', null,
                    'from_address', case when bl.delta < 0 then bl.user_id else null end,
                    'to_address', case when bl.delta > 0 then bl.user_id else null end,
                    'counterparty_id', null,
                    'counterparty_name', 'P2P Wallet',
                    'block_number', null,
                    'note', case when bl.reason = 'p2p_escrow_in'
                                 then 'Moved to P2P wallet'
                                 else 'Moved from P2P wallet' end,
                    'memo', null,
                    'pool_id', null,
                    'created_at', bl.created_at
                ) as entry,
                bl.created_at as sort_at
              from public.balance_ledger bl
              left join public.tokens tk on tk.id = bl.token_id
             where bl.user_id = v_uid
               and bl.reason in ('p2p_escrow_in', 'p2p_escrow_out')
          ) u
         order by u.sort_at desc
         limit v_limit
      ) q;

    return v_rows;
end;
$$;

revoke all on function public.get_wallet_ledger(integer) from public, anon;
grant execute on function public.get_wallet_ledger(integer) to authenticated;

-- ------------------------------------------------------------------------------
-- 5. ADMIN AUDIT FEED (per-user receipt lookup, e.g. from the admin ledger)
-- ------------------------------------------------------------------------------
create or replace function public.admin_get_wallet_ledger(
    p_user_id text,
    p_limit integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_limit integer := greatest(1, least(coalesce(p_limit, 300), 1000));
begin
    if not public.is_admin() then
        raise exception 'Administrator authority is required';
    end if;

    return (
        select coalesce(jsonb_agg(
            jsonb_build_object(
                'id', t.id,
                'type', t.type,
                'symbol', t.symbol,
                'amount', t.amount,
                'fiat_value', t.fiat_value,
                'direction', coalesce(t.direction, case when t.type in ('withdraw', 'send') then 'out' else 'in' end),
                'status', t.status,
                'hash', t.hash,
                'chain', coalesce(t.chain, t.metadata ->> 'chain', t.network),
                'fee', t.fee,
                'gas_fee', t.gas_fee,
                'fee_tier', t.fee_tier,
                'from_address', t.from_address,
                'to_address', t.to_address,
                'block_number', t.block_number,
                'note', t.note,
                'created_at', t.created_at
            ) order by t.created_at desc
        ), '[]'::jsonb)
          from (
            select * from public.transactions
             where user_id = p_user_id
             order by created_at desc
             limit v_limit
          ) t
    );
end;
$$;

revoke all on function public.admin_get_wallet_ledger(text, integer) from public, anon;
grant execute on function public.admin_get_wallet_ledger(text, integer) to authenticated;
