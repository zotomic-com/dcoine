-- ============================================================================
-- Branding: QR centre mark + coin-selector artwork
-- ============================================================================
-- Branding is already persisted in public.app_content (key = 'site_branding')
-- as JSONB, so no new table/column is required. This backfills the two new
-- keys for admin-configured sites and keeps them aligned with the existing
-- logo when they were never set.

update public.app_content
   set value = jsonb_set(
       jsonb_set(
         value,
         '{qrCenterLogoUrl}',
         to_jsonb(coalesce(
           nullif(value->>'qrCenterLogoUrl', ''),
           nullif(value->>'logoUrl', ''),
           '/logo.png'
         )),
         true
       ),
       '{coinSelectorLogoUrl}',
       to_jsonb(coalesce(
         nullif(value->>'coinSelectorLogoUrl', ''),
         nullif(value->>'logoUrl', ''),
         '/logo.png'
       )),
       true
     )
 where key = 'site_branding'
   and jsonb_typeof(value) = 'object';
