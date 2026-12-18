import React, { useEffect } from 'react';
import { StorageService } from '../services/storage';
import { invalidateAdListeners } from '../services/adClickGate';

/**
 * Injects the admin-managed global ad code (e.g. Monetag multitag / in-page push)
 * into the real document <head> and <body> on every frontend page.
 *
 * Click-triggered ad bridges (claim / start / boost) are injected first: they
 * only define window.dcoineShowRewardedAd / dcoineShowInterstitial and must not
 * render anything until the user presses one of those three buttons.
 * Global code runs here so networks that require first-party execution
 * (service workers, verification meta tags, push subscriptions) keep working.
 */
const injectHtml = (html: string, target: HTMLElement): HTMLElement[] => {
  const injected: HTMLElement[] = [];
  if (!html.trim()) return injected;

  const template = document.createElement('template');
  template.innerHTML = html;

  Array.from(template.content.childNodes).forEach((node) => {
    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === 'SCRIPT') {
      const original = node as HTMLScriptElement;
      // Recreate scripts so the browser actually executes them (innerHTML does not).
      const script = document.createElement('script');
      Array.from(original.attributes).forEach((attr) =>
        script.setAttribute(attr.name, attr.value)
      );
      script.text = original.text;
      script.setAttribute('data-dcoine-ad', 'global');
      target.appendChild(script);
      injected.push(script);
      return;
    }

    const clone = node.cloneNode(true) as HTMLElement;
    if (clone.nodeType === Node.ELEMENT_NODE) {
      clone.setAttribute('data-dcoine-ad', 'global');
    }
    target.appendChild(clone);
    if (clone.nodeType === Node.ELEMENT_NODE) injected.push(clone);
  });

  return injected;
};

// Module-level state keeps the global tags injected exactly once even if the
// component unmounts/remounts (for example when the device lock screen shows).
// Ad networks keep their window listeners after their <script> tag is removed,
// so re-injecting the same tag would stack duplicate popunders per click.
let activeSignature: string | null = null;
let activeHeadNodes: HTMLElement[] = [];
let activeBodyNodes: HTMLElement[] = [];

const clearActiveInjection = () => {
  const hadNodes = activeHeadNodes.length > 0 || activeBodyNodes.length > 0;
  activeHeadNodes.forEach((node) => node.remove());
  activeBodyNodes.forEach((node) => node.remove());
  activeHeadNodes = [];
  activeBodyNodes = [];
  if (hadNodes) {
    // Retire click listeners registered by the previous ad code.
    invalidateAdListeners();
  }
};

const adConfigSignature = (config: ReturnType<typeof StorageService.getAdsConfig>): string =>
  config.isPublished
    ? JSON.stringify([
        config.rewardedCode || '',
        config.interstitialCode || '',
        config.headCode || '',
        config.bodyCode || '',
      ])
    : 'unpublished';

export const GlobalAdCode: React.FC = () => {
  useEffect(() => {
    const apply = () => {
      const config = StorageService.getAdsConfig();
      const signature = adConfigSignature(config);
      if (signature === activeSignature) return;
      activeSignature = signature;

      clearActiveInjection();
      if (!config.isPublished) return;
      // Click-triggered ad bridges first: they only define globals and must not
      // render anything on their own.
      activeHeadNodes = [
        ...injectHtml(config.rewardedCode || '', document.head),
        ...injectHtml(config.interstitialCode || '', document.head),
        ...injectHtml(config.headCode || '', document.head),
      ];
      activeBodyNodes = injectHtml(config.bodyCode || '', document.body);
    };

    apply();

    window.addEventListener('storage', apply);
    window.addEventListener('dcoine_ads_updated', apply);

    let bus: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bus = new BroadcastChannel('dcoine_ads_bus');
        bus.onmessage = (event) => {
          if (event.data?.type === 'ADS_UPDATED') apply();
        };
      }
    } catch {}

    return () => {
      window.removeEventListener('storage', apply);
      window.removeEventListener('dcoine_ads_updated', apply);
      if (bus) bus.close();
      // Intentionally keep the injected global tags in the document; they are
      // app-wide and module-level state prevents duplicate injection.
    };
  }, []);

  return null;
};

export default GlobalAdCode;
