// Dynamic logo endpoint used inside transactional emails.
//
// Email templates stay static (Supabase Auth renders them), but the admin can
// change the email logo at any time from Admin -> Branding. This route reads
// that setting from public.app_content and redirects to the configured image,
// so already-sent templates always show the current brand mark.

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://qjyueqvvomgyuvxknlaw.supabase.co';

// Publishable anon key: safe to embed, the row is world-readable branding data.
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_VzkT0TfW3uPBCEFMu7tjSg_s1kFq7Wj';

const SITE_ORIGIN = 'https://dcoine.com';

function absoluteLogo(raw) {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('//')) return `https:${value}`;
  if (value.startsWith('/')) return `${SITE_ORIGIN}${value}`;
  return `${SITE_ORIGIN}/${value}`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=300');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');

  let fallback = `${SITE_ORIGIN}/logo.png`;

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
      const value = Array.isArray(rows) ? rows[0]?.value : null;
      const emailLogo = absoluteLogo(value?.emailLogoUrl);
      const siteLogo = absoluteLogo(value?.logoUrl);
      if (siteLogo) fallback = siteLogo;
      const target = emailLogo || siteLogo;
      if (target) {
        res.statusCode = 302;
        res.setHeader('Location', target);
        return res.end();
      }
    }
  } catch {
    // Fall through to the static logo below.
  }

  res.statusCode = 302;
  res.setHeader('Location', fallback);
  res.end();
}
