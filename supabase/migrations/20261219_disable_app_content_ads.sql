-- ============================================================================
-- DISABLE ADS STORED IN public.app_content (temporary)
-- ============================================================================
-- The frontend reads the admin ad config from BOTH public.site_ads_config
-- (AdsService.pull) and public.app_content key 'ads_management_config'
-- (StorageService.getAdsConfig -> GlobalAdCode / AdSlot). Clearing only
-- site_ads_config left the old Monetag / rewarded-ad snippets published in
-- app_content, so every page still loaded the ad tag.
--
-- Disable both places until ads are deliberately re-enabled. `updatedAt` is
-- bumped so clients holding an older cached config accept this disabled one.
-- Safe to re-run.

update public.app_content
set value = coalesce(value, '{}'::jsonb) || jsonb_build_object(
      'isPublished', false,
      'headCode', '',
      'bodyCode', '',
      'rewardedCode', '',
      'interstitialCode', '',
      'slots', jsonb_build_array(
        jsonb_build_object('id', 'claim', 'label', 'Claim Button Ad', 'enabled', false, 'code', '', 'height', 90),
        jsonb_build_object('id', 'start_mining', 'label', 'Start Mining Button Ad', 'enabled', false, 'code', '', 'height', 90),
        jsonb_build_object('id', 'boost_mining', 'label', 'Boost Mining Button Ad', 'enabled', false, 'code', '', 'height', 90)
      ),
      'updatedAt', (extract(epoch from clock_timestamp()) * 1000)::bigint
    ),
    updated_at = now()
where key = 'ads_management_config';
