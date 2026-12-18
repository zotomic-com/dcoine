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

function shortHash(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) + hash) ^ value.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Apply the admin-managed brand assets to the document head so the favicon,
 * Apple touch icon and installable manifest update without a redeploy.
 */
export function applyBranding(branding?: SiteBranding): void {
  if (typeof document === 'undefined') return;
  const brand = branding || StorageService.getSiteBranding();
  try {
    if (brand.faviconUrl) {
      upsertLink('icon', brand.faviconUrl);
    }
    const touchIcon = brand.pwaIconUrl || brand.faviconUrl;
    if (touchIcon) {
      upsertLink('apple-touch-icon', touchIcon);
    }

    // Point at the live same-origin manifest endpoint instead of a blob URL:
    // blob manifests cannot reliably resolve relative start_url/icon paths and
    // break Chromium's installability prompt. The hash busts cache only when a
    // manifest-visible brand field changes; dev keeps the static manifest.
    const manifestKey = `${brand.siteName}|${brand.tagline}|${brand.pwaIconUrl || ''}`;
    const manifestHref = import.meta.env.DEV
      ? '/manifest.json'
      : `/api/manifest?v=${shortHash(manifestKey)}`;
    const link = document.head.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (link) {
      if (link.getAttribute('href') !== manifestHref) {
        link.setAttribute('href', manifestHref);
      }
    } else {
      upsertLink('manifest', manifestHref);
    }
  } catch {
    // Branding is cosmetic; never let it break rendering.
  }
}
