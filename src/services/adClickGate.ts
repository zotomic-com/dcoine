/**
 * Gates Monetag Onclick (Popunder) listeners to the three rewarded actions.
 *
 * Monetag's Onclick tag registers a global `window.addEventListener('mousedown',
 * fn, true)` listener. That makes every click on the site (footer/bottom nav
 * icons, links, inputs, etc.) eligible to open an ad, which is too aggressive.
 *
 * The admin-managed tag is injected after the app boots, so installing this
 * wrapper first lets us wrap only activation listeners registered from the ad
 * network. The wrapped listener runs only when the clicked element (or one of
 * its ancestors) carries `data-dcoine-ad-trigger`, which MiningView sets on the
 * Claim, Start Mining and Boost buttons. All other app and browser listeners
 * are untouched.
 */

const TRIGGER_ATTR = 'data-dcoine-ad-trigger';
const ACTIVATION_EVENTS = new Set(['mousedown', 'pointerdown', 'touchstart', 'click']);
// The Monetag zone tag (tag.min.js) and its helper scripts. Include the
// network domains so the gate still recognises listeners after redirects or
// alternate zones.
const AD_SCRIPT_STACK = /(al5sm\.com|255md\.com|libtl\.com|rtmark\.net|monetag)/i;

let installed = false;

export const installAdClickGate = (): void => {
  if (installed || typeof window === 'undefined' || typeof EventTarget === 'undefined') return;
  installed = true;

  const originalAddEventListener = EventTarget.prototype.addEventListener;
  const wrapped = function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions
  ) {
    if (
      this === window &&
      listener &&
      ACTIVATION_EVENTS.has(type) &&
      AD_SCRIPT_STACK.test(new Error().stack || '')
    ) {
      const gatedListener: EventListener = (event) => {
        const target = event.target;
        const allowed =
          target instanceof Element && target.closest(`[${TRIGGER_ATTR}]`) !== null;
        if (!allowed) return;
        if (typeof listener === 'function') {
          listener.call(this, event);
        } else if (typeof listener.handleEvent === 'function') {
          listener.handleEvent(event);
        }
      };
      return originalAddEventListener.call(this, type, gatedListener, options);
    }

    return originalAddEventListener.call(this, type, listener, options);
  };

  EventTarget.prototype.addEventListener =
    wrapped as typeof EventTarget.prototype.addEventListener;
};

/** Re-exported for tests / selectors. */
export const AD_TRIGGER_ATTRIBUTE = TRIGGER_ATTR;
