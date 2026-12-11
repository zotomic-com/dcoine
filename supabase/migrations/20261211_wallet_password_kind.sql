-- Mark whether a wallet secret is the 6-digit transaction PIN or a legacy
-- free-form password. Device unlock must only arm when the value is a PIN.
alter table public.wallets
    add column if not exists password_kind text;

alter table public.wallets
    drop constraint if exists wallets_password_kind_check;

alter table public.wallets
    add constraint wallets_password_kind_check
    check (password_kind is null or password_kind in ('pin', 'password'));
