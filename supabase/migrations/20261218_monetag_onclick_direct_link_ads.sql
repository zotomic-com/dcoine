-- ==============================================================================
-- MONETAG WEBSITE ADS: ONCLICK POPUNDER + BOOST DIRECT LINK
-- ==============================================================================
-- Publishes the live Monetag setup via public.site_ads_config (DB-first):
--   * headCode     : Onclick (Popunder) zone 12520750 for Claim / Start Mining
--                    button clicks (and general site clicks).
--   * rewardedCode : Direct link zone 12520767 wrapped in the Boost rewarded
--                    bridge. Boost requires 5 completed opens for +1 DC/24h.
--
-- The Direct link has no server callback, so the bridge counts the open once
-- window.open succeeds. handleBoost() invokes the bridge synchronously inside
-- the click gesture so popup blockers do not reject it after the Supabase RPCs.
-- Safe to re-run. ==============================================================================

insert into public.site_ads_config (id, config, updated_at)
values (
  'global',
  jsonb_build_object(
    'isPublished', true,
    'headCode', $tag$<script>(function(s){s.dataset.zone='12520750',s.src='https://al5sm.com/tag.min.js'})([document.documentElement, document.body].filter(Boolean).pop().appendChild(document.createElement('script')))</script>$tag$,
    'bodyCode', '',
    'interstitialCode', '',
    'rewardedCode', $tag$<script>
(function () {
  var boostAdUrl = 'https://uplcm.com/4/12520767';
  window.dcoineShowRewardedAd = function (done) {
    var adWindow = null;
    try {
      adWindow = window.open(boostAdUrl, '_blank');
    } catch (e) {
      adWindow = null;
    }
    if (!adWindow) {
      done('unavailable');
      return;
    }
    try { adWindow.opener = null; } catch (e) {}
    window.setTimeout(function () { done('rewarded'); }, 1500);
  };
})();
</script>$tag$,
    'slots', jsonb_build_array(
      jsonb_build_object('id', 'claim', 'label', 'Claim Button Ad', 'enabled', false, 'code', '', 'height', 90),
      jsonb_build_object('id', 'start_mining', 'label', 'Start Mining Button Ad', 'enabled', false, 'code', '', 'height', 90),
      jsonb_build_object('id', 'boost_mining', 'label', 'Boost Mining Button Ad', 'enabled', false, 'code', '', 'height', 90)
    ),
    'updatedAt', 1797613537583
  ),
  now()
)
on conflict (id) do update
  set config = excluded.config,
      updated_at = now();
