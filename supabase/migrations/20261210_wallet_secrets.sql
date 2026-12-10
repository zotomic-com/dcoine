-- ==============================================================================
-- ENCRYPTED WALLET SECRETS
-- ==============================================================================
-- Mnemonics / private keys are never stored as plaintext. They are encrypted
-- with AES-256 inside Postgres (pgcrypto) using a key held in Supabase Vault,
-- and are readable only through owner-checked SECURITY DEFINER RPCs.
--
-- Direct table access is revoked from anon/authenticated. Administrators cannot
-- read another user's secrets: the RPC only returns rows where
-- auth.uid() = wallets.user_id.
-- ==============================================================================

create schema if not exists private;
revoke all on schema private from public;

create table if not exists private.wallet_secrets (
    wallet_id text primary key references public.wallets(id) on delete cascade,
    user_id text not null references public.profiles(id) on delete cascade,
    ciphertext text not null,
    key_version integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

revoke all on private.wallet_secrets from public;
revoke all on private.wallet_secrets from anon;
revoke all on private.wallet_secrets from authenticated;
grant all on private.wallet_secrets to service_role;

-- The Vault secret is created once by the migration runner.
do $$
begin
    if not exists (
        select 1 from vault.secrets where name = 'dcoine_wallet_encryption_key'
    ) then
        perform vault.create_secret(
            encode(gen_random_bytes(32), 'base64'),
            'dcoine_wallet_encryption_key',
            'AES-256 key used to encrypt wallet mnemonics/private keys'
        );
    end if;
end $$;

create or replace function private.wallet_encryption_key()
returns text
language sql
stable
security definer
set search_path = private, vault, public, extensions
as $$
    select decrypted_secret
    from vault.decrypted_secrets
    where name = 'dcoine_wallet_encryption_key'
    limit 1;
$$;

revoke all on function private.wallet_encryption_key() from public, anon, authenticated;

create or replace function public.wallet_secret_save(
    p_wallet_id text,
    p_mnemonic text,
    p_private_key text
) returns boolean
language plpgsql
security definer
set search_path = public, private, vault, extensions
as $$
declare
    v_uid text := auth.uid()::text;
    v_key text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    if not exists (
        select 1 from public.wallets w
        where w.id = p_wallet_id and w.user_id = v_uid
    ) then
        raise exception 'Wallet not found for this account';
    end if;
    if coalesce(p_mnemonic, '') = '' and coalesce(p_private_key, '') = '' then
        return false;
    end if;

    v_key := private.wallet_encryption_key();
    if v_key is null then
        raise exception 'Wallet encryption key is not configured';
    end if;

    insert into private.wallet_secrets (wallet_id, user_id, ciphertext, key_version, updated_at)
    values (
        p_wallet_id,
        v_uid,
        encode(
            pgp_sym_encrypt(
                jsonb_build_object(
                    'mnemonic', coalesce(p_mnemonic, ''),
                    'privateKey', coalesce(p_private_key, '')
                )::text,
                v_key,
                'cipher-algo=aes256'
            ),
            'base64'
        ),
        1,
        now()
    )
    on conflict (wallet_id) do update
        set ciphertext = excluded.ciphertext,
            user_id = excluded.user_id,
            key_version = excluded.key_version,
            updated_at = now();

    return true;
end;
$$;

create or replace function public.wallet_secret_get(p_wallet_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, private, vault, extensions
as $$
declare
    v_uid text := auth.uid()::text;
    v_cipher text;
    v_key text;
    v_plain text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    select s.ciphertext into v_cipher
    from private.wallet_secrets s
    join public.wallets w on w.id = s.wallet_id
    where s.wallet_id = p_wallet_id and w.user_id = v_uid;

    if v_cipher is null then
        return null;
    end if;

    v_key := private.wallet_encryption_key();
    v_plain := pgp_sym_decrypt(decode(v_cipher, 'base64'), v_key);
    return v_plain::jsonb;
exception when others then
    raise exception 'Unable to decrypt wallet secret';
end;
$$;

create or replace function public.wallet_secret_get_all()
returns jsonb
language plpgsql
security definer
set search_path = public, private, vault, extensions
as $$
declare
    v_uid text := auth.uid()::text;
    v_key text;
    v_result jsonb := '{}'::jsonb;
    r record;
    v_plain text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;

    v_key := private.wallet_encryption_key();
    for r in
        select s.wallet_id, s.ciphertext
        from private.wallet_secrets s
        join public.wallets w on w.id = s.wallet_id
        where w.user_id = v_uid
    loop
        begin
            v_plain := pgp_sym_decrypt(decode(r.ciphertext, 'base64'), v_key);
            v_result := jsonb_set(
                v_result,
                array[r.wallet_id],
                v_plain::jsonb,
                true
            );
        exception when others then
            -- Never fail the whole hydration because one row is corrupt.
            null;
        end;
    end loop;

    return v_result;
end;
$$;

create or replace function public.wallet_secret_delete(p_wallet_id text)
returns boolean
language plpgsql
security definer
set search_path = public, private, vault, extensions
as $$
declare
    v_uid text := auth.uid()::text;
begin
    if v_uid is null then
        raise exception 'Not authenticated';
    end if;
    delete from private.wallet_secrets s
    using public.wallets w
    where s.wallet_id = w.id and w.id = p_wallet_id and w.user_id = v_uid;
    return found;
end;
$$;

revoke all on function public.wallet_secret_save(text, text, text) from public, anon;
revoke all on function public.wallet_secret_get(text) from public, anon;
revoke all on function public.wallet_secret_get_all() from public, anon;
revoke all on function public.wallet_secret_delete(text) from public, anon;
grant execute on function public.wallet_secret_save(text, text, text) to authenticated;
grant execute on function public.wallet_secret_get(text) to authenticated;
grant execute on function public.wallet_secret_get_all() to authenticated;
grant execute on function public.wallet_secret_delete(text) to authenticated;
