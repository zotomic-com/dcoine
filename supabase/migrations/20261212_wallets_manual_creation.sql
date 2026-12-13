-- ============================================================================
-- Wallets are created manually, one native vault per account
-- ============================================================================
-- The signup trigger used to insert a random wallet row for every account.
-- Users must instead create their own wallet: save the 12-word recovery phrase
-- and choose a 6-digit PIN. This migration:
--   1. dedupes existing native wallet rows (keep the funded / PIN-protected /
--      w-primary row, drop duplicates),
--   2. stops the signup trigger from creating wallets,
--   3. enforces one native vault per user in the database itself.

-- 1. Collapse duplicate native vaults per user.
with ranked as (
    select
        id,
        user_id,
        row_number() over (
            partition by user_id
            order by
                case when password_hash is not null then 0 else 1 end,
                case when coalesce(locked_balance, 0) > 0 then 0 else 1 end,
                case when id = 'w-primary' then 0 else 1 end,
                created_at asc
        ) as rn
    from public.wallets
    where is_external = false
)
delete from public.wallets w
 using ranked r
 where w.id = r.id
   and r.rn > 1;

-- 2. New signups start with no wallet; the user creates it from the wallet page.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
    v_username text;
    v_ref_code text;
    v_referred_by text;
    v_referrer_id text;
    v_bonus constant numeric(28, 8) := 10.00;
begin
    v_username := coalesce(
        nullif(trim(new.raw_user_meta_data->>'username'), ''),
        split_part(new.email, '@', 1)
    );
    v_referred_by := nullif(upper(trim(new.raw_user_meta_data->>'referred_by')), '');

    -- Guarantee a unique username
    if exists (select 1 from public.profiles where lower(username) = lower(v_username)) then
        v_username := v_username || '_' || substr(new.id::text, 1, 4);
    end if;

    -- Referral code comes from the full name and is verified against the table.
    v_ref_code := public.generate_unique_referral_code(v_username);

    insert into public.profiles (
        id, username, email, referral_code, referred_by, role,
        kyc_status, avatar_url, locked_mined_balance
    ) values (
        new.id::text, v_username, new.email, v_ref_code, v_referred_by, 'user',
        'unverified', '', 0
    )
    on conflict (id) do nothing;

    -- No wallet row here: the user creates the single native vault manually.

    insert into public.mining_sessions (
        id, user_id, is_active, base_rate_per_hour,
        referral_rate_per_active_ref, boost_multiplier, boost_clicks
    ) values (
        'mine_' || new.id::text, new.id::text, false,
        0.041667, 0.004167, 1.00, 0
    )
    on conflict (user_id) do nothing;

    -- Fixed 10 DC signup bonus (never more)
    insert into public.user_balances (user_id, token_id, balance, locked_balance)
    values (new.id::text, 'dcoin', v_bonus, 0)
    on conflict (user_id, token_id) do update
        set balance = v_bonus, updated_at = now();

    insert into public.transactions (
        id, user_id, type, symbol, amount, fiat_value, network,
        hash, from_address, to_address, status, fee, metadata, created_at
    ) values (
        'tx-signup-' || new.id::text,
        new.id::text,
        'referral',
        'DCOIN',
        v_bonus,
        0,
        'dcoine',
        '0x' || md5(random()::text || new.id::text),
        '0x0000000000000000000000000000000000000000',
        '0x' || md5(random()::text || new.email),
        'completed',
        0,
        jsonb_build_object('source', 'signup_bonus'),
        now()
    )
    on conflict (id) do nothing;

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab)
    values (
        new.id::text,
        'user',
        'Welcome to Dcoine',
        'Your account is ready with a fixed 10 DC signup bonus. Create your wallet, save your 12-word recovery phrase and set a PIN to start using it.',
        'success',
        'wallet'
    );

    insert into public.notifications (user_id, recipient_role, title, message, type, link_tab)
    values (
        null,
        'admin',
        'New User Registered',
        format('User @%s (%s) registered%s.', v_username, new.email,
            case when v_referred_by is null then ' directly'
                 else ' via referral ' || v_referred_by end),
        'success',
        'users'
    );

    if v_referred_by is not null then
        select p.id into v_referrer_id
        from public.profiles p
        where upper(p.referral_code) = v_referred_by
        limit 1;

        if v_referrer_id is not null then
            insert into public.referrals (
                id, referrer_id, referee_user_id, name, email, status
            ) values (
                'ref_' || new.id::text, v_referrer_id, new.id::text,
                v_username, new.email, 'active'
            )
            on conflict (id) do nothing;

            insert into public.notifications (user_id, recipient_role, title, message, type, link_tab)
            values (
                v_referrer_id,
                'user',
                'New Referee Joined Your Mining Pool!',
                format('%s registered using your referral code. Your 24h hashrate bonus increased!', v_username),
                'success',
                'mining'
            );
        end if;
    end if;

    return new;
end;
$$;

-- 3. Enforce the single-native-vault rule at the database level.
create unique index if not exists wallets_one_native_per_user
    on public.wallets (user_id)
 where is_external = false;
