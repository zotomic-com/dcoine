-- ============================================================================
-- 20261216 LIQUIDITY POOLS
--
-- Paired-coin liquidity pools where users deposit two tokens with equal USDT
-- value (priced with the platform swap price), earn a pool rate, and can exit
-- after the pool's minimum staking time.
--
-- 1. pool_configs        admin-managed pools / coin pairs / rules / badges
-- 2. pool_positions      per-user joined positions (running/ended/cancelled)
-- 3. pool_earnings       auditable profit credits per position
-- 4. pool_bonus_winners  published DC bonus rewards + winners
-- 5. Public state RPC    guest-safe pools, totals, winners, settings
-- 6. User state RPC       caller's positions, earnings, totals
-- 7. pool_join / pool_exit_position (server-authoritative balance moves)
-- 8. Admin RPCs           config CRUD, reorder, overview, profit distribution,
--                         bonus winner CRUD, page settings
-- 9. Default settings in app_content key 'liquidity_pool_settings'
--
-- Re-runnable: guarded DDL, upserts and `create or replace` throughout.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. POOL CONFIGURATION
-- ----------------------------------------------------------------------------
create table if not exists public.pool_configs (
    id text primary key,
    name text not null default '',
    pair_label text not null default '',
    base_token_id text not null,
    quote_token_id text not null,
    status text not null default 'active'
        check (status in ('active', 'paused', 'ended', 'coming_soon')),
    earning_rate_percent numeric(12, 6) not null default 0
        check (earning_rate_percent >= 0 and earning_rate_percent <= 1000),
    earning_period text not null default 'monthly'
        check (earning_period in ('daily', 'weekly', 'monthly')),
    min_stake_usd numeric(18, 2) not null default 5 check (min_stake_usd >= 0),
    max_stake_usd numeric(18, 2) not null default 0 check (max_stake_usd >= 0),
    min_duration_days integer not null default 7
        check (min_duration_days >= 0 and min_duration_days <= 3650),
    rules_text text not null default '',
    benefits jsonb not null default '[]'::jsonb,
    badge text not null default '',
    sort_order integer not null default 0,
    is_active boolean not null default true,
    created_by text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (base_token_id <> quote_token_id)
);

create index if not exists pool_configs_order_idx
    on public.pool_configs (sort_order, created_at);

-- ----------------------------------------------------------------------------
-- 2. POSITIONS
-- ----------------------------------------------------------------------------
create table if not exists public.pool_positions (
    id uuid primary key default gen_random_uuid(),
    user_id text not null,
    pool_id text not null references public.pool_configs (id) on delete cascade,
    base_token_id text not null,
    quote_token_id text not null,
    base_amount numeric(28, 8) not null default 0 check (base_amount >= 0),
    quote_amount numeric(28, 8) not null default 0 check (quote_amount >= 0),
    usd_value numeric(28, 8) not null default 0 check (usd_value >= 0),
    earning_rate_percent numeric(12, 6) not null default 0,
    earning_period text not null default 'monthly',
    status text not null default 'running'
        check (status in ('running', 'ended', 'cancelled')),
    started_at timestamptz not null default now(),
    ends_at timestamptz not null default (now() + interval '7 days'),
    ended_at timestamptz,
    earnings_total numeric(28, 8) not null default 0,
    last_earned_at timestamptz,
    idempotency_key text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists pool_positions_user_idx
    on public.pool_positions (user_id, created_at desc);
create index if not exists pool_positions_pool_idx
    on public.pool_positions (pool_id, status);
create unique index if not exists pool_positions_idem_idx
    on public.pool_positions (user_id, idempotency_key)
    where idempotency_key is not null;

-- ----------------------------------------------------------------------------
-- 3. EARNINGS
-- ----------------------------------------------------------------------------
create table if not exists public.pool_earnings (
    id uuid primary key default gen_random_uuid(),
    position_id uuid not null references public.pool_positions (id) on delete cascade,
    user_id text not null,
    pool_id text not null,
    token_id text not null,
    amount numeric(28, 8) not null default 0,
    usd_value numeric(28, 8) not null default 0,
    note text not null default '',
    created_at timestamptz not null default now()
);

create index if not exists pool_earnings_user_idx
    on public.pool_earnings (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 4. BONUS WINNERS
-- ----------------------------------------------------------------------------
create table if not exists public.pool_bonus_winners (
    id uuid primary key default gen_random_uuid(),
    display_name text not null default '',
    amount numeric(18, 2) not null default 0 check (amount >= 0),
    currency text not null default 'DC',
    pool_id text,
    period_label text not null default '',
    note text not null default '',
    avatar_url text not null default '',
    is_published boolean not null default true,
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists pool_bonus_winners_order_idx
    on public.pool_bonus_winners (sort_order, created_at);

-- ----------------------------------------------------------------------------
-- 5. RLS: read-only for clients, all writes go through SECURITY DEFINER RPCs
-- ----------------------------------------------------------------------------
alter table public.pool_configs enable row level security;
alter table public.pool_positions enable row level security;
alter table public.pool_earnings enable row level security;
alter table public.pool_bonus_winners enable row level security;

drop policy if exists "pool configs public read" on public.pool_configs;
create policy "pool configs public read"
    on public.pool_configs for select
    using (is_active or public.is_admin());

drop policy if exists "pool configs admin manage" on public.pool_configs;
create policy "pool configs admin manage"
    on public.pool_configs for all
    using (public.is_admin())
    with check (public.is_admin());

drop policy if exists "pool positions own read" on public.pool_positions;
create policy "pool positions own read"
    on public.pool_positions for select
    using (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "pool earnings own read" on public.pool_earnings;
create policy "pool earnings own read"
    on public.pool_earnings for select
    using (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "pool bonus winners public read" on public.pool_bonus_winners;
create policy "pool bonus winners public read"
    on public.pool_bonus_winners for select
    using (is_published or public.is_admin());

drop policy if exists "pool bonus winners admin manage" on public.pool_bonus_winners;
create policy "pool bonus winners admin manage"
    on public.pool_bonus_winners for all
    using (public.is_admin())
    with check (public.is_admin());

grant select on public.pool_configs to anon, authenticated;
grant select on public.pool_positions to authenticated;
grant select on public.pool_earnings to authenticated;
grant select on public.pool_bonus_winners to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. PUBLIC STATE (guest-safe)
-- ----------------------------------------------------------------------------
create or replace function public.get_pool_public_state()
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_settings jsonb := '{}'::jsonb;
    v_pools jsonb := '[]'::jsonb;
    v_winners jsonb := '[]'::jsonb;
    v_joined integer := 0;
    v_staked numeric := 0;
begin
    select coalesce(value, '{}'::jsonb)
      into v_settings
      from public.app_content
     where key = 'liquidity_pool_settings';

    select coalesce(jsonb_agg(pool_json order by sort_order, created_at), '[]'::jsonb)
      into v_pools
      from (
        select
            c.sort_order,
            c.created_at,
            jsonb_build_object(
                'id', c.id,
                'name', c.name,
                'pair_label', c.pair_label,
                'base_token_id', c.base_token_id,
                'quote_token_id', c.quote_token_id,
                'base_symbol', bt.symbol,
                'quote_symbol', qt.symbol,
                'base_price_usd', private.token_usd_price(c.base_token_id),
                'quote_price_usd', private.token_usd_price(c.quote_token_id),
                'status', c.status,
                'earning_rate_percent', c.earning_rate_percent,
                'earning_period', c.earning_period,
                'min_stake_usd', c.min_stake_usd,
                'max_stake_usd', c.max_stake_usd,
                'min_duration_days', c.min_duration_days,
                'rules_text', c.rules_text,
                'benefits', c.benefits,
                'badge', c.badge,
                'sort_order', c.sort_order,
                'joined_users', (
                    select count(distinct pos.user_id)
                      from public.pool_positions pos
                     where pos.pool_id = c.id
                       and pos.status = 'running'
                ),
                'total_staked_usd', (
                    select coalesce(sum(pos.usd_value), 0)
                      from public.pool_positions pos
                     where pos.pool_id = c.id
                       and pos.status = 'running'
                ),
                'total_earnings_usd', (
                    select coalesce(sum(e.usd_value), 0)
                      from public.pool_earnings e
                     where e.pool_id = c.id
                )
            ) as pool_json
          from public.pool_configs c
          left join public.tokens bt on bt.id = c.base_token_id
          left join public.tokens qt on qt.id = c.quote_token_id
         where c.is_active
      ) s;

    select coalesce(jsonb_agg(
               jsonb_build_object(
                   'id', w.id,
                   'display_name', w.display_name,
                   'amount', w.amount,
                   'currency', w.currency,
                   'pool_id', w.pool_id,
                   'pool_name', pc.name,
                   'period_label', w.period_label,
                   'note', w.note,
                   'avatar_url', w.avatar_url,
                   'sort_order', w.sort_order
               ) order by w.sort_order, w.created_at
           ), '[]'::jsonb)
      into v_winners
      from public.pool_bonus_winners w
      left join public.pool_configs pc on pc.id = w.pool_id
     where w.is_published;

    select coalesce(count(distinct user_id), 0),
           coalesce(sum(usd_value), 0)
      into v_joined, v_staked
      from public.pool_positions
     where status = 'running';

    return jsonb_build_object(
        'settings', v_settings,
        'pools', v_pools,
        'winners', v_winners,
        'stats', jsonb_build_object(
            'joined_users', v_joined,
            'total_staked_usd', v_staked,
            'active_pools', (
                select count(*) from public.pool_configs
                 where is_active and status in ('active', 'paused')
            )
        )
    );
end;
$$;

revoke all on function public.get_pool_public_state() from public;
grant execute on function public.get_pool_public_state() to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. USER STATE
-- ----------------------------------------------------------------------------
create or replace function public.get_pool_user_state()
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    return jsonb_build_object(
        'positions', coalesce(
            (
                select jsonb_agg(
                           jsonb_build_object(
                               'id', p.id,
                               'pool_id', p.pool_id,
                               'pool_name', c.name,
                               'pair_label', c.pair_label,
                               'base_token_id', p.base_token_id,
                               'quote_token_id', p.quote_token_id,
                               'base_symbol', bt.symbol,
                               'quote_symbol', qt.symbol,
                               'base_amount', p.base_amount,
                               'quote_amount', p.quote_amount,
                               'usd_value', p.usd_value,
                               'earning_rate_percent', p.earning_rate_percent,
                               'earning_period', p.earning_period,
                               'status', p.status,
                               'started_at', p.started_at,
                               'ends_at', p.ends_at,
                               'ended_at', p.ended_at,
                               'earnings_total', p.earnings_total,
                               'min_duration_days', c.min_duration_days,
                               'rules_text', c.rules_text
                           ) order by p.created_at desc
                       )
                  from public.pool_positions p
                  left join public.pool_configs c on c.id = p.pool_id
                  left join public.tokens bt on bt.id = p.base_token_id
                  left join public.tokens qt on qt.id = p.quote_token_id
                 where p.user_id = v_uid
            ),
            '[]'::jsonb
        ),
        'earnings', coalesce(
            (
                select jsonb_agg(
                           jsonb_build_object(
                               'id', e.id,
                               'position_id', e.position_id,
                               'pool_id', e.pool_id,
                               'token_id', e.token_id,
                               'symbol', tk.symbol,
                               'amount', e.amount,
                               'usd_value', e.usd_value,
                               'note', e.note,
                               'created_at', e.created_at
                           ) order by e.created_at desc
                       )
                  from public.pool_earnings e
                  left join public.tokens tk on tk.id = e.token_id
                 where e.user_id = v_uid
            ),
            '[]'::jsonb
        ),
        'totals', jsonb_build_object(
            'running_positions', (
                select count(*) from public.pool_positions
                 where user_id = v_uid and status = 'running'
            ),
            'joined_positions', (
                select count(*) from public.pool_positions where user_id = v_uid
            ),
            'staked_usd', (
                select coalesce(sum(usd_value), 0) from public.pool_positions
                 where user_id = v_uid and status = 'running'
            ),
            'earnings_usd', (
                select coalesce(sum(usd_value), 0) from public.pool_earnings
                 where user_id = v_uid
            )
        )
    );
end;
$$;

revoke all on function public.get_pool_user_state() from public, anon;
grant execute on function public.get_pool_user_state() to authenticated;

-- ----------------------------------------------------------------------------
-- 8. JOIN
-- ----------------------------------------------------------------------------
create or replace function public.pool_join(
    p_pool_id text,
    p_base_amount numeric,
    p_quote_amount numeric,
    p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_pool public.pool_configs%rowtype;
    v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
    v_base_price numeric;
    v_quote_price numeric;
    v_base_usd numeric;
    v_quote_usd numeric;
    v_total_usd numeric;
    v_spendable numeric;
    v_position_id uuid;
    v_existing public.pool_positions%rowtype;
    v_base_symbol text;
    v_quote_symbol text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if p_base_amount is null or p_base_amount <= 0 then
        raise exception 'Enter the amount of the first coin you want to add.';
    end if;
    if p_quote_amount is null or p_quote_amount <= 0 then
        raise exception 'Enter the amount of the paired coin you want to add.';
    end if;

    select * into v_pool from public.pool_configs where id = p_pool_id for update;
    if v_pool.id is null then
        raise exception 'That pool no longer exists.';
    end if;
    if not v_pool.is_active or v_pool.status = 'ended' then
        raise exception 'That pool is not accepting new deposits right now.';
    end if;
    if v_pool.status = 'coming_soon' then
        raise exception 'That pool is coming soon. Please check back later.';
    end if;
    if v_pool.status = 'paused' then
        raise exception 'That pool is temporarily paused. Please try again later.';
    end if;

    -- Idempotent replay: return the position already created for this key.
    if v_key is not null then
        select * into v_existing
          from public.pool_positions
         where user_id = v_uid and idempotency_key = v_key
         limit 1;
        if v_existing.id is not null then
            return jsonb_build_object(
                'success', true,
                'already_joined', true,
                'position_id', v_existing.id,
                'usd_value', v_existing.usd_value,
                'status', v_existing.status
            );
        end if;
    end if;

    v_base_price := private.token_usd_price(v_pool.base_token_id);
    v_quote_price := private.token_usd_price(v_pool.quote_token_id);
    if v_base_price is null or v_base_price <= 0 then
        raise exception 'The first coin has no trusted platform price yet.';
    end if;
    if v_quote_price is null or v_quote_price <= 0 then
        raise exception 'The paired coin has no trusted platform price yet.';
    end if;

    v_base_usd := p_base_amount * v_base_price;
    v_quote_usd := p_quote_amount * v_quote_price;
    v_total_usd := v_base_usd + v_quote_usd;

    -- Both sides must carry the same USDT value (platform swap price), 1% slack.
    if v_base_usd > 0 and abs(v_base_usd - v_quote_usd) > greatest(v_base_usd, v_quote_usd) * 0.01 then
        raise exception
            'Both sides must carry equal USDT value. Your first side is worth % USDT and the pair is worth % USDT.',
            round(v_base_usd, 2),
            round(v_quote_usd, 2);
    end if;

    if v_total_usd + 0.00000001 < v_pool.min_stake_usd then
        raise exception 'The minimum deposit for this pool is % USDT in total.',
            trim(to_char(v_pool.min_stake_usd, 'FM999999990.00'));
    end if;
    if v_pool.max_stake_usd > 0 and v_total_usd > v_pool.max_stake_usd + 0.00000001 then
        raise exception 'The maximum deposit for this pool is % USDT in total.',
            trim(to_char(v_pool.max_stake_usd, 'FM999999990.00'));
    end if;

    -- Locked mined DCOIN can never be spent into a pool.
    select coalesce(balance, 0) - coalesce(locked_balance, 0)
      into v_spendable
      from public.user_balances
     where user_id = v_uid and token_id = v_pool.base_token_id;
    if coalesce(v_spendable, 0) + 0.00000001 < p_base_amount then
        raise exception 'Insufficient spendable % balance.', coalesce((select symbol from public.tokens where id = v_pool.base_token_id), 'coin');
    end if;

    select coalesce(balance, 0) - coalesce(locked_balance, 0)
      into v_spendable
      from public.user_balances
     where user_id = v_uid and token_id = v_pool.quote_token_id;
    if coalesce(v_spendable, 0) + 0.00000001 < p_quote_amount then
        raise exception 'Insufficient spendable % balance.', coalesce((select symbol from public.tokens where id = v_pool.quote_token_id), 'coin');
    end if;

    insert into public.pool_positions (
        user_id, pool_id, base_token_id, quote_token_id,
        base_amount, quote_amount, usd_value,
        earning_rate_percent, earning_period,
        status, started_at, ends_at, idempotency_key
    ) values (
        v_uid, v_pool.id, v_pool.base_token_id, v_pool.quote_token_id,
        p_base_amount, p_quote_amount, v_total_usd,
        v_pool.earning_rate_percent, v_pool.earning_period,
        'running', now(), now() + make_interval(days => greatest(v_pool.min_duration_days, 0)),
        v_key
    )
    returning id into v_position_id;

    perform private.apply_balance_delta(
        v_uid, v_pool.base_token_id, -p_base_amount, 0,
        'pool_join', v_position_id::text,
        'pool:' || v_position_id::text || ':base', v_uid
    );
    perform private.apply_balance_delta(
        v_uid, v_pool.quote_token_id, -p_quote_amount, 0,
        'pool_join', v_position_id::text,
        'pool:' || v_position_id::text || ':quote', v_uid
    );

    select symbol into v_base_symbol from public.tokens where id = v_pool.base_token_id;
    select symbol into v_quote_symbol from public.tokens where id = v_pool.quote_token_id;

    insert into public.transactions (
        user_id, type, symbol, amount, fiat_value, network, hash,
        from_address, to_address, status, fee, metadata,
        direction, chain, note, pool_id, created_at
    ) values
    (
        v_uid, 'pool_join', v_base_symbol, p_base_amount, round(v_base_usd, 8),
        'dcoine', 'pool_' || substr(md5(v_position_id::text || ':base'), 1, 20),
        v_uid, v_pool.id, 'completed', 0,
        jsonb_build_object('pool_id', v_pool.id, 'pool_name', v_pool.name, 'leg', 'base'),
        'out', 'dcoine', 'Added ' || v_base_symbol || ' liquidity to ' || v_pool.name,
        v_pool.id, now()
    ),
    (
        v_uid, 'pool_join', v_quote_symbol, p_quote_amount, round(v_quote_usd, 8),
        'dcoine', 'pool_' || substr(md5(v_position_id::text || ':quote'), 1, 20),
        v_uid, v_pool.id, 'completed', 0,
        jsonb_build_object('pool_id', v_pool.id, 'pool_name', v_pool.name, 'leg', 'quote'),
        'out', 'dcoine', 'Added ' || v_quote_symbol || ' liquidity to ' || v_pool.name,
        v_pool.id, now()
    );

    return jsonb_build_object(
        'success', true,
        'position_id', v_position_id,
        'usd_value', round(v_total_usd, 8),
        'earning_rate_percent', v_pool.earning_rate_percent,
        'earning_period', v_pool.earning_period,
        'ends_at', now() + make_interval(days => greatest(v_pool.min_duration_days, 0))
    );
end;
$$;

revoke all on function public.pool_join(text, numeric, numeric, text) from public, anon;
grant execute on function public.pool_join(text, numeric, numeric, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 9. EXIT / CANCEL
-- ----------------------------------------------------------------------------
create or replace function public.pool_exit_position(p_position_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_uid text := auth.uid()::text;
    v_position public.pool_positions%rowtype;
    v_cancelled boolean;
    v_status text;
    v_base_symbol text;
    v_quote_symbol text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select * into v_position
      from public.pool_positions
     where id = p_position_id and user_id = v_uid
     for update;

    if v_position.id is null then
        raise exception 'That pool position was not found.';
    end if;
    if v_position.status <> 'running' then
        raise exception 'That position is already closed.';
    end if;

    v_cancelled := now() < v_position.ends_at;
    v_status := case when v_cancelled then 'cancelled' else 'ended' end;

    perform private.apply_balance_delta(
        v_uid, v_position.base_token_id, v_position.base_amount, 0,
        'pool_exit', v_position.id::text,
        'poolexit:' || v_position.id::text || ':base', v_uid
    );
    perform private.apply_balance_delta(
        v_uid, v_position.quote_token_id, v_position.quote_amount, 0,
        'pool_exit', v_position.id::text,
        'poolexit:' || v_position.id::text || ':quote', v_uid
    );

    update public.pool_positions
       set status = v_status,
           ended_at = now(),
           updated_at = now()
     where id = v_position.id;

    select symbol into v_base_symbol from public.tokens where id = v_position.base_token_id;
    select symbol into v_quote_symbol from public.tokens where id = v_position.quote_token_id;

    insert into public.transactions (
        user_id, type, symbol, amount, network, hash,
        from_address, to_address, status, fee, metadata,
        direction, chain, note, pool_id, created_at
    ) values
    (
        v_uid, 'pool_exit', v_base_symbol, v_position.base_amount, 'dcoine',
        'pool_' || substr(md5(v_position.id::text || ':exitbase'), 1, 20),
        v_position.pool_id, v_uid, 'completed', 0,
        jsonb_build_object('position_id', v_position.id, 'leg', 'base', 'cancelled', v_cancelled),
        'in', 'dcoine',
        case when v_cancelled then 'Cancelled pool deposit · ' else 'Exited pool · ' end
            || v_base_symbol || ' returned',
        v_position.pool_id, now()
    ),
    (
        v_uid, 'pool_exit', v_quote_symbol, v_position.quote_amount, 'dcoine',
        'pool_' || substr(md5(v_position.id::text || ':exitquote'), 1, 20),
        v_position.pool_id, v_uid, 'completed', 0,
        jsonb_build_object('position_id', v_position.id, 'leg', 'quote', 'cancelled', v_cancelled),
        'in', 'dcoine',
        case when v_cancelled then 'Cancelled pool deposit · ' else 'Exited pool · ' end
            || v_quote_symbol || ' returned',
        v_position.pool_id, now()
    );

    return jsonb_build_object(
        'success', true,
        'status', v_status,
        'cancelled', v_cancelled,
        'base_amount', v_position.base_amount,
        'quote_amount', v_position.quote_amount,
        'earnings_total', v_position.earnings_total
    );
end;
$$;

revoke all on function public.pool_exit_position(uuid) from public, anon;
grant execute on function public.pool_exit_position(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 10. ADMIN: POOL CRUD
-- ----------------------------------------------------------------------------
create or replace function public.admin_save_pool_config(p_pool jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id text := nullif(trim(coalesce(p_pool ->> 'id', '')), '');
    v_name text := left(trim(coalesce(p_pool ->> 'name', '')), 120);
    v_base text := nullif(trim(coalesce(p_pool ->> 'base_token_id', '')), '');
    v_quote text := nullif(trim(coalesce(p_pool ->> 'quote_token_id', '')), '');
    v_status text := coalesce(nullif(trim(p_pool ->> 'status'), ''), 'active');
    v_rate numeric := coalesce((p_pool ->> 'earning_rate_percent')::numeric, 0);
    v_period text := coalesce(nullif(trim(p_pool ->> 'earning_period'), ''), 'monthly');
    v_min numeric := coalesce((p_pool ->> 'min_stake_usd')::numeric, 5);
    v_max numeric := coalesce((p_pool ->> 'max_stake_usd')::numeric, 0);
    v_days integer := coalesce((p_pool ->> 'min_duration_days')::int, 7);
    v_badge text := left(trim(coalesce(p_pool ->> 'badge', '')), 40);
    v_sort integer := coalesce((p_pool ->> 'sort_order')::int, 0);
    v_active boolean := coalesce((p_pool ->> 'is_active')::boolean, true);
    v_rules text := coalesce(p_pool ->> 'rules_text', '');
    v_benefits jsonb := coalesce(p_pool -> 'benefits', '[]'::jsonb);
    v_base_symbol text;
    v_quote_symbol text;
    v_pair text;
    v_row public.pool_configs%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_name = '' then
        return jsonb_build_object('success', false, 'error', 'Give the pool a name.');
    end if;
    if v_base is null or v_quote is null then
        return jsonb_build_object('success', false, 'error', 'Choose both coins for the pair.');
    end if;
    if v_base = v_quote then
        return jsonb_build_object('success', false, 'error', 'The two coins in a pair must be different.');
    end if;
    select symbol into v_base_symbol from public.tokens where id = v_base;
    select symbol into v_quote_symbol from public.tokens where id = v_quote;
    if v_base_symbol is null or v_quote_symbol is null then
        return jsonb_build_object('success', false, 'error', 'That coin does not exist in the token catalog.');
    end if;
    if v_status not in ('active', 'paused', 'ended', 'coming_soon') then
        return jsonb_build_object('success', false, 'error', 'Unknown pool status.');
    end if;
    if v_period not in ('daily', 'weekly', 'monthly') then
        return jsonb_build_object('success', false, 'error', 'Earning period must be daily, weekly or monthly.');
    end if;
    if v_rate < 0 or v_rate > 1000 then
        return jsonb_build_object('success', false, 'error', 'Earning rate must be between 0 and 1000%.');
    end if;
    if v_min < 0 or v_max < 0 then
        return jsonb_build_object('success', false, 'error', 'Stake limits cannot be negative.');
    end if;
    if v_max > 0 and v_max < v_min then
        return jsonb_build_object('success', false, 'error', 'Maximum stake must be at least the minimum stake.');
    end if;
    if v_days < 0 or v_days > 3650 then
        return jsonb_build_object('success', false, 'error', 'Minimum staking time must be between 0 and 3650 days.');
    end if;
    if jsonb_typeof(v_benefits) <> 'array' then
        return jsonb_build_object('success', false, 'error', 'Benefits must be a list of short lines.');
    end if;
    if length(v_rules) > 8000 then
        return jsonb_build_object('success', false, 'error', 'Rules text is too long (8,000 characters max).');
    end if;

    v_pair := v_base_symbol || ' / ' || v_quote_symbol;

    if v_id is null then
        v_id := 'pool_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
    end if;

    insert into public.pool_configs (
        id, name, pair_label, base_token_id, quote_token_id, status,
        earning_rate_percent, earning_period, min_stake_usd, max_stake_usd,
        min_duration_days, rules_text, benefits, badge, sort_order, is_active,
        created_by, updated_at
    ) values (
        v_id, v_name, v_pair, v_base, v_quote, v_status,
        v_rate, v_period, v_min, v_max,
        v_days, v_rules, v_benefits, v_badge, v_sort, v_active,
        auth.uid()::text, now()
    )
    on conflict (id) do update
       set name = excluded.name,
           pair_label = excluded.pair_label,
           base_token_id = excluded.base_token_id,
           quote_token_id = excluded.quote_token_id,
           status = excluded.status,
           earning_rate_percent = excluded.earning_rate_percent,
           earning_period = excluded.earning_period,
           min_stake_usd = excluded.min_stake_usd,
           max_stake_usd = excluded.max_stake_usd,
           min_duration_days = excluded.min_duration_days,
           rules_text = excluded.rules_text,
           benefits = excluded.benefits,
           badge = excluded.badge,
           sort_order = excluded.sort_order,
           is_active = excluded.is_active,
           updated_at = now()
    returning * into v_row;

    return jsonb_build_object('success', true, 'pool', to_jsonb(v_row));
end;
$$;

create or replace function public.admin_delete_pool_config(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_running integer;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;

    select count(*) into v_running
      from public.pool_positions
     where pool_id = p_id and status = 'running';

    if v_running > 0 then
        return jsonb_build_object(
            'success', false,
            'error', format('%s user(s) are still in this pool. Close the pool (status = ended) instead of deleting it.', v_running)
        );
    end if;

    delete from public.pool_configs where id = p_id;
    return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_reorder_pools(p_ids text[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id text;
    v_index integer := 0;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if p_ids is null then
        return jsonb_build_object('success', false, 'error', 'Provide the ordered pool ids.');
    end if;

    foreach v_id in array p_ids loop
        update public.pool_configs
           set sort_order = v_index, updated_at = now()
         where id = v_id;
        v_index := v_index + 1;
    end loop;

    return jsonb_build_object('success', true, 'count', v_index);
end;
$$;

create or replace function public.admin_pool_overview()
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
        'pools', coalesce(
            (
                select jsonb_agg(
                           jsonb_build_object(
                               'id', c.id,
                               'name', c.name,
                               'pair_label', c.pair_label,
                               'base_token_id', c.base_token_id,
                               'base_symbol', bt.symbol,
                               'quote_token_id', c.quote_token_id,
                               'quote_symbol', qt.symbol,
                               'status', c.status,
                               'earning_rate_percent', c.earning_rate_percent,
                               'earning_period', c.earning_period,
                               'min_stake_usd', c.min_stake_usd,
                               'max_stake_usd', c.max_stake_usd,
                               'min_duration_days', c.min_duration_days,
                               'rules_text', c.rules_text,
                               'benefits', c.benefits,
                               'badge', c.badge,
                               'sort_order', c.sort_order,
                               'is_active', c.is_active,
                               'joined_users', (
                                   select count(distinct p.user_id)
                                     from public.pool_positions p
                                    where p.pool_id = c.id and p.status = 'running'
                               ),
                               'running_positions', (
                                   select count(*)
                                     from public.pool_positions p
                                    where p.pool_id = c.id and p.status = 'running'
                               ),
                               'total_staked_usd', (
                                   select coalesce(sum(p.usd_value), 0)
                                     from public.pool_positions p
                                    where p.pool_id = c.id and p.status = 'running'
                               ),
                               'total_earnings_usd', (
                                   select coalesce(sum(e.usd_value), 0)
                                     from public.pool_earnings e
                                    where e.pool_id = c.id
                               )
                           ) order by c.sort_order, c.created_at
                       )
                  from public.pool_configs c
                  left join public.tokens bt on bt.id = c.base_token_id
                  left join public.tokens qt on qt.id = c.quote_token_id
            ),
            '[]'::jsonb
        ),
        'positions', coalesce(
            (
                select jsonb_agg(
                           jsonb_build_object(
                               'id', p.id,
                               'user_id', p.user_id,
                               'user_name', pr.username,
                               'user_email', pr.email,
                               'pool_id', p.pool_id,
                               'pool_name', c.name,
                               'pair_label', c.pair_label,
                               'base_symbol', bt.symbol,
                               'base_amount', p.base_amount,
                               'quote_symbol', qt.symbol,
                               'quote_amount', p.quote_amount,
                               'usd_value', p.usd_value,
                               'status', p.status,
                               'earnings_total', p.earnings_total,
                               'started_at', p.started_at,
                               'ends_at', p.ends_at,
                               'ended_at', p.ended_at
                           ) order by p.created_at desc
                       )
                  from public.pool_positions p
                  left join public.pool_configs c on c.id = p.pool_id
                  left join public.profiles pr on pr.id = p.user_id
                  left join public.tokens bt on bt.id = p.base_token_id
                  left join public.tokens qt on qt.id = p.quote_token_id
            ),
            '[]'::jsonb
        ),
        'bonusWinners', coalesce(
            (
                select jsonb_agg(to_jsonb(w) order by w.sort_order, w.created_at)
                  from public.pool_bonus_winners w
            ),
            '[]'::jsonb
        ),
        'settings', coalesce(
            (select value from public.app_content where key = 'liquidity_pool_settings'),
            '{}'::jsonb
        )
    );
end;
$$;

-- ----------------------------------------------------------------------------
-- 11. ADMIN: PROFIT DISTRIBUTION
-- ----------------------------------------------------------------------------
create or replace function public.admin_distribute_pool_profit(
    p_pool_id text,
    p_percent numeric,
    p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
    v_position public.pool_positions%rowtype;
    v_price numeric;
    v_profit_usd numeric;
    v_amount numeric;
    v_credit_token text;
    v_count integer := 0;
    v_total numeric := 0;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if p_percent is null or p_percent <= 0 or p_percent > 1000 then
        return jsonb_build_object('success', false, 'error', 'Profit percentage must be between 0 and 1000.');
    end if;

    for v_position in
        select * from public.pool_positions
         where pool_id = p_pool_id and status = 'running'
         for update
    loop
        v_profit_usd := round(v_position.usd_value * p_percent / 100, 8);
        if v_profit_usd <= 0 then
            continue;
        end if;

        -- Pay the profit in the pool's quote coin at the platform price; fall
        -- back to the base coin when the quote price is unavailable.
        v_credit_token := v_position.quote_token_id;
        v_price := private.token_usd_price(v_credit_token);
        if v_price is null or v_price <= 0 then
            v_credit_token := v_position.base_token_id;
            v_price := private.token_usd_price(v_credit_token);
        end if;
        if v_price is null or v_price <= 0 then
            continue;
        end if;

        v_amount := round(v_profit_usd / v_price, 8);
        if v_amount <= 0 then
            continue;
        end if;

        perform private.apply_balance_delta(
            v_position.user_id, v_credit_token, v_amount, 0,
            'pool_profit', v_position.id::text,
            'poolprofit:' || v_position.id::text || ':' || extract(epoch from clock_timestamp())::bigint::text,
            auth.uid()::text
        );

        insert into public.pool_earnings (
            position_id, user_id, pool_id, token_id, amount, usd_value, note
        ) values (
            v_position.id, v_position.user_id, v_position.pool_id,
            v_credit_token, v_amount, v_profit_usd,
            coalesce(nullif(trim(p_note), ''), format('%s%% pool profit', trim(to_char(p_percent, 'FM9999990.######'))))
        );

        insert into public.transactions (
            user_id, type, symbol, amount, fiat_value, network, hash,
            from_address, to_address, status, fee, metadata,
            direction, chain, note, pool_id, created_at
        ) values (
            v_position.user_id, 'pool_earning',
            coalesce((select symbol from public.tokens where id = v_credit_token), 'DC'),
            v_amount, v_profit_usd, 'dcoine',
            'pool_' || substr(md5(v_position.id::text || clock_timestamp()::text), 1, 20),
            v_position.pool_id, v_position.user_id, 'completed', 0,
            jsonb_build_object('position_id', v_position.id, 'percent', p_percent),
            'in', 'dcoine', 'Liquidity pool profit', v_position.pool_id, now()
        );

        update public.pool_positions
           set earnings_total = earnings_total + v_profit_usd,
               last_earned_at = now(),
               updated_at = now()
         where id = v_position.id;

        v_count := v_count + 1;
        v_total := v_total + v_profit_usd;
    end loop;

    return jsonb_build_object(
        'success', true,
        'positions_paid', v_count,
        'total_usd', round(v_total, 8)
    );
end;
$$;

-- ----------------------------------------------------------------------------
-- 12. ADMIN: BONUS WINNERS + PAGE SETTINGS
-- ----------------------------------------------------------------------------
create or replace function public.admin_save_pool_bonus_winner(p_winner jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id uuid := nullif(trim(coalesce(p_winner ->> 'id', '')), '')::uuid;
    v_name text := left(trim(coalesce(p_winner ->> 'display_name', '')), 120);
    v_amount numeric := coalesce((p_winner ->> 'amount')::numeric, 0);
    v_currency text := coalesce(nullif(trim(p_winner ->> 'currency'), ''), 'DC');
    v_pool text := nullif(trim(coalesce(p_winner ->> 'pool_id', '')), '');
    v_period text := left(trim(coalesce(p_winner ->> 'period_label', '')), 60);
    v_note text := left(trim(coalesce(p_winner ->> 'note', '')), 400);
    v_avatar text := coalesce(p_winner ->> 'avatar_url', '');
    v_published boolean := coalesce((p_winner ->> 'is_published')::boolean, true);
    v_sort integer := coalesce((p_winner ->> 'sort_order')::int, 0);
    v_row public.pool_bonus_winners%rowtype;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if v_name = '' then
        return jsonb_build_object('success', false, 'error', 'Enter the winner name to publish.');
    end if;
    if v_amount < 0 then
        return jsonb_build_object('success', false, 'error', 'Reward amount cannot be negative.');
    end if;
    if v_pool is not null and not exists (select 1 from public.pool_configs where id = v_pool) then
        return jsonb_build_object('success', false, 'error', 'That pool does not exist.');
    end if;
    if length(v_avatar) > 3500000 then
        return jsonb_build_object('success', false, 'error', 'Winner image is too large. Use an image under 2 MB.');
    end if;

    if v_id is null then
        insert into public.pool_bonus_winners (
            display_name, amount, currency, pool_id, period_label, note,
            avatar_url, is_published, sort_order
        ) values (
            v_name, v_amount, v_currency, v_pool, v_period, v_note,
            v_avatar, v_published, v_sort
        ) returning * into v_row;
    else
        update public.pool_bonus_winners
           set display_name = v_name,
               amount = v_amount,
               currency = v_currency,
               pool_id = v_pool,
               period_label = v_period,
               note = v_note,
               avatar_url = v_avatar,
               is_published = v_published,
               sort_order = v_sort,
               updated_at = now()
         where id = v_id
        returning * into v_row;

        if v_row.id is null then
            return jsonb_build_object('success', false, 'error', 'That winner no longer exists.');
        end if;
    end if;

    return jsonb_build_object('success', true, 'winner', to_jsonb(v_row));
end;
$$;

create or replace function public.admin_delete_pool_bonus_winner(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    delete from public.pool_bonus_winners where id = p_id;
    return jsonb_build_object('success', true);
end;
$$;

create or replace function public.admin_save_pool_settings(p_settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_current jsonb := '{}'::jsonb;
    v_next jsonb;
begin
    if not public.is_admin() then
        raise exception 'Not authorized';
    end if;
    if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
        return jsonb_build_object('success', false, 'error', 'Settings must be a JSON object.');
    end if;
    if p_settings ? 'pageLayout' and jsonb_typeof(p_settings -> 'pageLayout') <> 'array' then
        return jsonb_build_object('success', false, 'error', 'Page layout must be a list of sections.');
    end if;

    select coalesce(value, '{}'::jsonb)
      into v_current
      from public.app_content
     where key = 'liquidity_pool_settings';

    v_next := v_current
        || p_settings
        || jsonb_build_object(
            'updatedAt', to_jsonb((extract(epoch from clock_timestamp()) * 1000)::bigint)
        );

    insert into public.app_content (key, value, is_public, updated_at, updated_by)
    values ('liquidity_pool_settings', v_next, true, now(), auth.uid()::text)
    on conflict (key) do update
       set value = excluded.value,
           is_public = true,
           updated_at = now(),
           updated_by = excluded.updated_by;

    return jsonb_build_object('success', true, 'settings', v_next);
end;
$$;

revoke all on function public.admin_save_pool_config(jsonb) from public, anon;
revoke all on function public.admin_delete_pool_config(text) from public, anon;
revoke all on function public.admin_reorder_pools(text[]) from public, anon;
revoke all on function public.admin_pool_overview() from public, anon;
revoke all on function public.admin_distribute_pool_profit(text, numeric, text) from public, anon;
revoke all on function public.admin_save_pool_bonus_winner(jsonb) from public, anon;
revoke all on function public.admin_delete_pool_bonus_winner(uuid) from public, anon;
revoke all on function public.admin_save_pool_settings(jsonb) from public, anon;

grant execute on function public.admin_save_pool_config(jsonb) to authenticated;
grant execute on function public.admin_delete_pool_config(text) to authenticated;
grant execute on function public.admin_reorder_pools(text[]) to authenticated;
grant execute on function public.admin_pool_overview() to authenticated;
grant execute on function public.admin_distribute_pool_profit(text, numeric, text) to authenticated;
grant execute on function public.admin_save_pool_bonus_winner(jsonb) to authenticated;
grant execute on function public.admin_delete_pool_bonus_winner(uuid) to authenticated;
grant execute on function public.admin_save_pool_settings(jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- 13. DEFAULT PAGE SETTINGS
-- ----------------------------------------------------------------------------
insert into public.app_content (key, value, is_public)
values (
    'liquidity_pool_settings',
    jsonb_build_object(
        'enabled', true,
        'pageHeaderLabel', 'LIQUIDITY POOLS',
        'pageHeaderTitle', 'Liquidity Pool',
        'pageHeaderSubtitle', 'Add paired coins, keep them working and earn from platform trading activity.',
        'heroBadge', 'Paired-coin liquidity',
        'heroTitle', 'Earn with paired-coin liquidity',
        'heroImageUrl', '',
        'heroCtaLabel', 'Browse pools',
        'heroCtaUrl', '#pool-list',
        'howItWorksTitle', 'How the pools work',
        'howItWorksText', 'Add two coins of equal USDT value. The platform prices both sides with the live swap rate, so your deposit is always balanced. Earnings accrue while the pool is running and the principal returns when you exit after the minimum staking time.',
        'bonusEnabled', true,
        'bonusTitle', 'DC bonus pool',
        'bonusAmount', '0',
        'bonusCurrency', 'DC',
        'bonusMinimumStakeUsd', 5,
        'bonusRulesText', 'Join any running pool to qualify. The bonus pool is shared every cycle among active liquidity providers; deeper and longer positions earn a larger share. The minimum qualifying deposit is 5 USDT in total value.',
        'rulesTitle', 'Pool rules',
        'rulesText', 'Both sides of a pair must carry equal USDT value at the platform swap price. Minimum staking time varies per pool and is shown on each card. Cancelling before the minimum time returns your principal without earnings. Rewards are credited in DC.',
        'pageLayout', jsonb_build_array('hero', 'stats', 'pools', 'bonus', 'howitworks', 'rules', 'positions'),
        'faq', jsonb_build_array(
            jsonb_build_object(
                'question', 'How is the USDT value of each side calculated?',
                'answer', 'The platform swap price for the coin at the moment you join. Both sides must match within 1%.'
            ),
            jsonb_build_object(
                'question', 'When can I withdraw my liquidity?',
                'answer', 'After the pool minimum staking time. Exiting earlier cancels the position and returns your principal without pool earnings.'
            ),
            jsonb_build_object(
                'question', 'How are profits paid?',
                'answer', 'An administrator distributes the profit percentage for a pool; each running position is credited in the pool quote coin.'
            )
        )
    ),
    true
)
on conflict (key) do nothing;

-- ----------------------------------------------------------------------------
-- 14. STARTER POOLS
-- Only pairs where both coins have a trusted price can accept deposits; the
-- platform prices SDA from its platform rates and pins USDT to 1 USDT. Admins
-- can edit, pause or delete these from Admin → Pool.
-- ----------------------------------------------------------------------------
insert into public.pool_configs (
    id, name, pair_label, base_token_id, quote_token_id, status,
    earning_rate_percent, earning_period, min_stake_usd, max_stake_usd,
    min_duration_days, rules_text, benefits, badge, sort_order, is_active
)
values
(
    'pool_usdt_sda',
    'USDT / SDA Liquidity',
    'USDT / SDA',
    'usdt',
    'sda',
    'active',
    12,
    'monthly',
    5,
    0,
    7,
    'Add equal USDT and SDA value to earn from SDA market activity. Exiting before 7 days returns your principal without pool earnings. Profits are credited in USDT.',
    jsonb_build_array(
        'Equal-value paired deposit, priced at the platform swap rate',
        'Earn while the pool is running',
        'Principal returns on exit after 7 days'
    ),
    'Active',
    0,
    true
),
(
    'pool_usdt_bnb',
    'USDT / BNB Liquidity',
    'USDT / BNB',
    'usdt',
    'bnb',
    'coming_soon',
    10,
    'monthly',
    10,
    0,
    14,
    'Opening soon. Deposits unlock once the BNB platform price feed is live.',
    jsonb_build_array(
        'Minimum 14-day staking time',
        'Earnings credited in USDT'
    ),
    'Coming soon',
    1,
    true
)
on conflict (id) do nothing;

