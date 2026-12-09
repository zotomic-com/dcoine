/**
 * Bridge to the admin-configured click-triggered ad scripts.
 *
 * The admin pastes network code that defines one of these globals:
 *
 *   window.dcoineShowRewardedAd(done)                 // boost bonus
 *   window.dcoineShowInterstitial(slot, done)         // claim / start_mining
 *
 * `done` must be called exactly once with:
 *   'rewarded'    -> the rewarded ad finished and the user earned the bonus
 *   'skipped'     -> the user closed the ad early (no reward)
 *   'unavailable' -> no ad filled / ad blocker
 *
 * The function may also return a Promise resolving to one of those values.
 * Nothing here fabricates a completion: without a configured zone the result is
 * always 'unavailable' and the app continues without an ad.
 */

export type AdOutcome = 'rewarded' | 'skipped' | 'unavailable';
export type InterstitialSlot = 'claim' | 'start_mining';

type Done = (outcome: AdOutcome) => void;

declare global {
  interface Window {
    dcoineShowRewardedAd?: (done: Done) => void | Promise<AdOutcome>;
    dcoineShowInterstitial?: (
      slot: InterstitialSlot,
      done: Done
    ) => void | Promise<AdOutcome>;
  }
}

const REWARDED_TIMEOUT_MS = 90_000;
const INTERSTITIAL_TIMEOUT_MS = 30_000;

const normalize = (value: unknown): AdOutcome | null => {
  if (value === true) return 'rewarded';
  if (typeof value !== 'string') return null;
  const v = value.toLowerCase();
  if (v === 'rewarded' || v === 'completed' || v === 'complete' || v === 'success') {
    return 'rewarded';
  }
  if (v === 'skipped' || v === 'closed' || v === 'cancel' || v === 'cancelled') {
    return 'skipped';
  }
  if (v === 'unavailable' || v === 'error' || v === 'failed' || v === 'no_fill') {
    return 'unavailable';
  }
  return null;
};

const run = (
  fn: ((done: Done) => void | Promise<AdOutcome>) | undefined,
  timeoutMs: number
): Promise<AdOutcome> => {
  if (typeof fn !== 'function') return Promise.resolve('unavailable');

  return new Promise<AdOutcome>((resolve) => {
    let settled = false;
    const finish = (outcome: AdOutcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };

    const timer = setTimeout(() => finish('unavailable'), timeoutMs);

    try {
      const result = fn((outcome) => {
        clearTimeout(timer);
        finish(normalize(outcome) ?? 'skipped');
      });
      if (result && typeof (result as Promise<AdOutcome>).then === 'function') {
        (result as Promise<AdOutcome>).then(
          (value) => {
            clearTimeout(timer);
            finish(normalize(value) ?? 'skipped');
          },
          () => {
            clearTimeout(timer);
            finish('unavailable');
          }
        );
      }
    } catch {
      clearTimeout(timer);
      finish('unavailable');
    }
  });
};

export const AdBridge = {
  hasRewarded(): boolean {
    return typeof window !== 'undefined' && typeof window.dcoineShowRewardedAd === 'function';
  },

  hasInterstitial(): boolean {
    return typeof window !== 'undefined' && typeof window.dcoineShowInterstitial === 'function';
  },

  showRewarded(timeoutMs = REWARDED_TIMEOUT_MS): Promise<AdOutcome> {
    return run(window.dcoineShowRewardedAd, timeoutMs);
  },

  showInterstitial(
    slot: InterstitialSlot,
    timeoutMs = INTERSTITIAL_TIMEOUT_MS
  ): Promise<AdOutcome> {
    if (typeof window === 'undefined' || typeof window.dcoineShowInterstitial !== 'function') {
      return Promise.resolve('unavailable');
    }
    return new Promise<AdOutcome>((resolve) => {
      let settled = false;
      const finish = (outcome: AdOutcome) => {
        if (settled) return;
        settled = true;
        resolve(outcome);
      };
      const timer = setTimeout(() => finish('unavailable'), timeoutMs);
      try {
        const result = window.dcoineShowInterstitial!(slot, (outcome) => {
          clearTimeout(timer);
          finish(normalize(outcome) ?? 'skipped');
        });
        if (result && typeof (result as Promise<AdOutcome>).then === 'function') {
          (result as Promise<AdOutcome>).then(
            (value) => {
              clearTimeout(timer);
              finish(normalize(value) ?? 'skipped');
            },
            () => {
              clearTimeout(timer);
              finish('unavailable');
            }
          );
        }
      } catch {
        clearTimeout(timer);
        finish('unavailable');
      }
    });
  },
};
