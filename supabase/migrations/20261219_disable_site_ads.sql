-- ============================================================================
-- DISABLE LIVE SITE ADS (temporary)
-- ============================================================================
-- The pre-ads production build does not have the click gate, so any published
-- global ad code would run on every click again. Disable the published config
-- and clear the ad snippets until the admin re-pastes them deliberately.
--
-- `updatedAt` is bumped so browsers that cached the previous published config
-- accept this disabled config on their next pull.
-- Safe to re-run.

update public.site_ads_config
set config = coalesce(config, '{}'::jsonb) || jsonb_build_object(
      'isPublished', false,
      'headCode', '',
      'bodyCode', '',
      'rewardedCode', '',
      'interstitialCode', '',
      'updatedAt', (extract(epoch from clock_timestamp()) * 1000)::bigint
    ),
    updated_at = now()
where id = 'global';
