import React, { useEffect } from 'react';
import { StorageService } from '../services/storage';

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

export const GlobalAdCode: React.FC = () => {
  useEffect(() => {
    let headNodes: HTMLElement[] = [];
    let bodyNodes: HTMLElement[] = [];
    let lastSignature: string | null = null;

    const clearInjected = () => {
      headNodes.forEach((node) => node.remove());
      bodyNodes.forEach((node) => node.remove());
      headNodes = [];
      bodyNodes = [];
    };

    const apply = () => {
      const config = StorageService.getAdsConfig();
      // Several boot paths (mount, DB pull, BroadcastChannel, admin update)
      // can fire apply with the same config. Re-injecting identical script tags
      // would re-run Monetag's global listeners and stack duplicate popunders,
      // so only rebuild the tags when the injected code actually changes.
      const signature = config.isPublished
        ? JSON.stringify([
            config.rewardedCode || '',
            config.interstitialCode || '',
            config.headCode || '',
            config.bodyCode || '',
          ])
        : 'unpublished';
      if (signature === lastSignature) return;
      lastSignature = signature;

      clearInjected();
      if (!config.isPublished) return;
      // Click-triggered ad bridges first: they only define globals and must not
      // render anything on their own.
      headNodes = [
        ...injectHtml(config.rewardedCode || '', document.head),
        ...injectHtml(config.interstitialCode || '', document.head),
        ...injectHtml(config.headCode || '', document.head),
      ];
      bodyNodes = injectHtml(config.bodyCode || '', document.body);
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
      clearInjected();
    };
  }, []);

  return null;
};

export default GlobalAdCode;
