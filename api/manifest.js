// Live PWA manifest so the admin-managed site name and app icon apply to new
// installs without a redeploy. Falls back to the shipped icon set if Supabase
// is unreachable. Cache is short; clients bust it with a branding hash query.

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://qjyueqvvomgyuvxknlaw.supabase.co';

const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_VzkT0TfW3uPBCEFMu7tjSg_s1kFq7Wj';

const SITE_ORIGIN = 'https://dcoine.com';

function absoluteUrl(raw) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('//')) return `https:${value}`;
  if (value.startsWith('/')) return `${SITE_ORIGIN}${value}`;
  return `${SITE_ORIGIN}/${value}`;
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');

  let branding = {};
  try {
    const endpoint = `${SUPABASE_URL}/rest/v1/app_content?key=eq.site_branding&select=value`;
    const response = await fetch(endpoint, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Accept: 'application/json',
      },
    });
    if (response.ok) {
      const rows = await response.json();
      branding = (Array.isArray(rows) && rows[0] && rows[0].value) || {};
    }
  } catch {
    // Use defaults from the shipped manifest/icon set.
  }

  const siteName =
    (typeof branding.siteName === 'string' && branding.siteName.trim()) || 'Dcoine';
  const tagline =
    (typeof branding.tagline === 'string' && branding.tagline.trim()) ||
    'Decentralized Coin Ecosystem';
  const appIcon =
    absoluteUrl(branding.pwaIconUrl) || `${SITE_ORIGIN}/pwa-any-512x512.png`;

  const manifest = {
    id: '/',
    short_name: siteName,
    name: `${siteName} - ${tagline}`,
    lang: 'en',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#020617',
    theme_color: '#0b0f19',
    categories: ['finance', 'crypto', 'utilities'],
    description:
      'Decentralized blockchain ecosystem with 24h cloud mining, non-custodial multi-chain wallets, P2P escrow trading, DEX swap, crypto news, and a Web3 explorer.',
    // Bundled icons always satisfy installability rules (exact declared sizes).
    // The admin-managed icon is listed first so installs pick up the custom
    // brand mark where the platform accepts it.
    icons: [
      { src: appIcon, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: appIcon, sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: `${SITE_ORIGIN}/pwa-any-192x192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${SITE_ORIGIN}/pwa-any-512x512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `${SITE_ORIGIN}/pwa-maskable-192x192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: `${SITE_ORIGIN}/pwa-maskable-512x512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };

  res.statusCode = 200;
  res.end(JSON.stringify(manifest));
}
