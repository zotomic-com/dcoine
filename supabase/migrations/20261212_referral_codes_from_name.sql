-- ============================================================================
-- Referral codes derived from the user's full name (DB-verified uniqueness)
-- ============================================================================
-- Legacy codes used only the first four characters (`DCOIN-MAMU`), so two
-- users called "Mamun kabir" collided and one of them could not invite.
-- Codes are now built from the whole name and uniqueness is guaranteed by the
-- database itself (helper + unique index).

-- 1. Name -> code slug: MAMUN KABIR => MAMUN-KABIR
create or replace function public.referral_code_base(p_name text)
returns text
language sql
immutable
as $$
    select coalesce(
        nullif(
            left(
                trim(both '-' from regexp_replace(upper(coalesce(p_name, '')), '[^A-Z0-9]+', '-', 'g')),
                20
            ),
            ''
        ),
        'DCOIN-USER'
    );
$$;

-- 2. Unique generator: name slug, then -2, -3, ... until free
create or replace function public.generate_unique_referral_code(p_name text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
    v_base text := public.referral_code_base(p_name);
    v_code text := v_base;
    v_i integer := 1;
begin
    while exists (
        select 1 from public.profiles where upper(referral_code) = upper(v_code)
    ) loop
        v_i := v_i + 1;
        v_code := v_base || '-' || v_i;
    end loop;
    return v_code;
end;
$$;

revoke all on function public.generate_unique_referral_code(text) from public;
grant execute on function public.generate_unique_referral_code(text) to authenticated, anon, service_role;

-- 3. New signups: always derive the code from the full name server-side.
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

    insert into public.wallets (
        id, user_id, name, address, network, is_native, locked_balance
    ) values (
        'w_' || new.id::text,
        new.id::text,
        v_username || '''s Dcoine Vault',
        '0x' || md5(random()::text || new.id::text),
        'dcoine',
        true,
        0
    )
    on conflict (id) do nothing;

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
        'Your account is ready with a fixed 10 DC signup bonus. Start your 24h mining session to earn more.',
        'success',
        'mining'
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

-- 4. Backfill every legacy four-character code (DCOIN-XXXX) from the full name.
do $$
declare
    r record;
    v_new text;
begin
    for r in
        select id, username, referral_code
          from public.profiles
         where referral_code ~ '^DCOIN-[A-Z0-9]{1,8}$'
           and upper(referral_code) not in ('DCOIN-MAIN')
         order by created_at
    loop
        v_new := public.generate_unique_referral_code(r.username);
        if upper(v_new) <> upper(r.referral_code) then
            update public.profiles
               set referral_code = v_new,
                   updated_at = now()
             where id = r.id;

            -- Keep existing referral attribution pointing at the new code.
            update public.profiles
               set referred_by = v_new,
                   updated_at = now()
             where upper(referred_by) = upper(r.referral_code);
        end if;
    end loop;
end;
$$;

-- 5. The database itself now guarantees unique referral codes.
create unique index if not exists profiles_referral_code_upper_key
    on public.profiles (upper(referral_code));

-- 6. A user may also belong to no inviter; keep the lookup case-insensitive.
create index if not exists profiles_referred_by_idx
    on public.profiles (upper(referred_by));
