-- ============================================================================
-- Branding: secure-link page logo + transactional email logo
-- ============================================================================
-- Both values live in the existing public.app_content JSONB row
-- (key = 'site_branding'), so no new table/column is required. Backfill keeps
-- admin-configured sites aligned with the existing site logo.

update public.app_content
   set value = jsonb_set(
       jsonb_set(
         value,
         '{authPageLogoUrl}',
         to_jsonb(coalesce(
           nullif(value->>'authPageLogoUrl', ''),
           nullif(value->>'logoUrl', ''),
           '/logo.png'
         )),
         true
       ),
       '{emailLogoUrl}',
       to_jsonb(coalesce(
         nullif(value->>'emailLogoUrl', ''),
         nullif(value->>'logoUrl', ''),
         '/logo.png'
       )),
       true
     )
 where key = 'site_branding'
   and jsonb_typeof(value) = 'object';
