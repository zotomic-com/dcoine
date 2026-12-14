-- Admin "Global Platform Settings" custom key/value rows were kept in the
-- browser only. They are shared platform configuration, so they now live in
-- public.app_content (admin-only) alongside the rest of the CMS state.

insert into public.app_content (key, value, is_public)
values ('admin_custom_settings', '[]'::jsonb, false)
on conflict (key) do update
  set is_public = false,
      updated_at = now();

-- Guard against a previous row being stored as a non-array document.
update public.app_content
   set value = '[]'::jsonb,
       updated_at = now()
 where key = 'admin_custom_settings'
   and jsonb_typeof(value) <> 'array';
