-- ==============================================================================
-- DATABASE-FIRST CONTENT
-- ==============================================================================
-- Global site content (hero, CMS pages, FAQs, ads config, tokenomics, ...) used
-- to live only in each browser's localStorage. It now lives here so an admin
-- edit is published to every visitor.
--
-- Public rows are readable by everyone. Private rows (API keys, staff records,
-- revenue) are readable only by administrators. All writes require is_admin().
-- ==============================================================================

create table if not exists public.app_content (
    key text primary key,
    value jsonb not null,
    is_public boolean not null default true,
    updated_at timestamptz not null default now(),
    updated_by text
);

alter table public.app_content enable row level security;

drop policy if exists "Public read app content" on public.app_content;
create policy "Public read app content" on public.app_content for select
    using (is_public = true or public.is_admin());

drop policy if exists "Admins write app content" on public.app_content;
create policy "Admins write app content" on public.app_content for all
    using (public.is_admin()) with check (public.is_admin());

-- Keep updated_at/updated_by honest on every admin write.
create or replace function public.touch_app_content()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    new.updated_by := auth.uid()::text;
    return new;
end;
$$;

drop trigger if exists touch_app_content on public.app_content;
create trigger touch_app_content
    before insert or update on public.app_content
    for each row execute function public.touch_app_content();
