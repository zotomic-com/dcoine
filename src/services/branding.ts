import { SiteBranding } from '../types';
import { StorageService } from './storage';

function upsertLink(rel: string, href: string, type?: string): void {
  if (!href) return;
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  if (type) el.type = type;
  el.href = href;
}

/**
 * Apply the admin-managed brand assets to the document head so the favicon,
 * Apple touch icon and installable web-app icon update without a redeploy.
 */
export function applyBranding(branding?: SiteBranding): void {
  if (typeof document === 'undefined') return;
  const brand = branding || StorageService.getSiteBranding();
  try {
    if (brand.faviconUrl) {
      upsertLink('icon', brand.faviconUrl);
      upsertLink('apple-touch-icon', brand.faviconUrl);
    }

    if (brand.pwaIconUrl) {
      const manifest = {
        name: `${brand.siteName} - ${brand.tagline}`,
        short_name: brand.siteName,
        start_url: '/',
        display: 'standalone',
        background_color: '#020617',
        theme_color: '#0f172a',
        icons: [
          { src: brand.pwaIconUrl, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: brand.pwaIconUrl, sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: brand.pwaIconUrl, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: brand.pwaIconUrl, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      };
      const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
      const url = URL.createObjectURL(blob);
      const link = document.head.querySelector<HTMLLinkElement>('link[rel="manifest"]');
      if (link) {
        if (link.href.startsWith('blob:')) URL.revokeObjectURL(link.href);
        link.href = url;
      } else {
        upsertLink('manifest', url);
      }
    }
  } catch {
    // Branding is cosmetic; never let it break rendering.
  }
}
