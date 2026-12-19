import { supabaseRpc } from './supabaseClient';

export type AdAction = 'claim' | 'start_mining' | 'boost_mining';

export interface AdGateStatus {
  watched: number;
  required: number;
  remaining: number;
  rewardClaimed: boolean;
  nextResetAt: number | null;
  /** True when the caps came from Supabase rather than local storage. */
  verified: boolean;
}

export interface AdGateBegin {
  status:
    | 'ok'
    | 'limit'
    | 'busy'
    | 'too_new'
    | 'device_limit'
    | 'ip_limit'
    | 'error';
  eventId?: string;
  watched: number;
  required: number;
  remaining: number;
  verified: boolean;
}

export interface AdGateComplete {
  status: 'ok' | 'invalid' | 'expired' | 'error';
  watched: number;
  required: number;
  remaining: number;
  rewarded: boolean;
  verified: boolean;
}

const WINDOW_MS = 24 * 60 * 60 * 1000;
const REQUIRED_BOOST_ADS = 3;
const LOCAL_EVENTS_KEY = 'dcoine_ad_events_v1';
const DEVICE_KEY = 'dcoine_device_id';
const LOCAL_DEVICE_DAILY_CAP = 15;

interface LocalEvent {
  id: string;
  userId: string;
  action: AdAction;
  completedAt: number;
  rewarded: boolean;
}

const requiredFor = (action: AdAction): number =>
  action === 'boost_mining' ? REQUIRED_BOOST_ADS : 1;

const uid = (): string => {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
  } catch {}
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

const readLocal = (): LocalEvent[] => {
  try {
    const raw = localStorage.getItem(LOCAL_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - WINDOW_MS;
    return parsed.filter(
      (e): e is LocalEvent =>
        Boolean(e) &&
        typeof e.id === 'string' &&
        typeof e.userId === 'string' &&
        typeof e.action === 'string' &&
        typeof e.completedAt === 'number' &&
        e.completedAt > cutoff
    );
  } catch {
    return [];
  }
};

const writeLocal = (events: LocalEvent[]): void => {
  try {
    localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(events.slice(-500)));
  } catch {}
};

const numberFrom = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const isoToMs = (value: unknown): number | null => {
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
};

const localStatus = (action: AdAction, userId: string): AdGateStatus => {
  const cutoff = Date.now() - WINDOW_MS;
  const watched = readLocal().filter(
    (e) => e.userId === userId && e.action === action && e.completedAt > cutoff
  );
  const required = requiredFor(action);
  const oldest = watched.reduce<number | null>(
    (min, e) => (min === null || e.completedAt < min ? e.completedAt : min),
    null
  );
  return {
    watched: watched.length,
    required,
    remaining: Math.max(required - watched.length, 0),
    rewardClaimed: watched.length >= required,
    nextResetAt: oldest === null ? null : oldest + WINDOW_MS,
    verified: false,
  };
};

/**
 * Server-authoritative ad gates.
 *
 * Supabase is used when available (caps, device/IP limits, account age and
 * idempotency all live in Postgres). If the RPCs are not deployed yet, or the
 * user is offline, it degrades to a local rolling-24h store so the UI keeps
 * working. The local path is a convenience, not a security boundary.
 */
export const AdGateService = {
  requiredAds(action: AdAction): number {
    return requiredFor(action);
  },

  deviceId(): string {
    try {
      const existing = localStorage.getItem(DEVICE_KEY);
      if (existing) return existing;
      const created = uid();
      localStorage.setItem(DEVICE_KEY, created);
      return created;
    } catch {
      return 'unknown-device';
    }
  },

  async getStatus(action: AdAction, userId: string): Promise<AdGateStatus> {
    const required = requiredFor(action);
    if (userId) {
      const remote = await supabaseRpc<Record<string, unknown>>('ad_gate_status', {
        p_action: action,
      });
      if (remote && typeof remote.watched !== 'undefined') {
        const watched = numberFrom(remote.watched);
        return {
          watched,
          required: numberFrom(remote.required, required),
          remaining: numberFrom(remote.remaining, Math.max(required - watched, 0)),
          rewardClaimed: Boolean(remote.reward_claimed ?? watched >= required),
          nextResetAt: isoToMs(remote.next_reset_at),
          verified: true,
        };
      }
    }
    return localStatus(action, userId);
  },

  async begin(action: AdAction, userId: string): Promise<AdGateBegin> {
    const required = requiredFor(action);
    if (userId) {
      const remote = await supabaseRpc<Record<string, unknown>>('ad_gate_begin', {
        p_action: action,
        p_idempotency_key: uid(),
        p_device_id: this.deviceId(),
      });
      if (remote && typeof remote.status === 'string') {
        const watched = numberFrom(remote.watched);
        return {
          status: remote.status as AdGateBegin['status'],
          eventId: typeof remote.event_id === 'string' ? remote.event_id : undefined,
          watched,
          required: numberFrom(remote.required, required),
          remaining: numberFrom(remote.remaining, Math.max(required - watched, 0)),
          verified: true,
        };
      }
    }

    const current = localStatus(action, userId);
    if (current.rewardClaimed) {
      return { ...current, status: 'limit', eventId: undefined };
    }
    const cutoff = Date.now() - WINDOW_MS;
    const deviceCount = readLocal().filter((e) => e.completedAt > cutoff).length;
    if (deviceCount >= LOCAL_DEVICE_DAILY_CAP) {
      return { ...current, status: 'device_limit', eventId: undefined };
    }
    return { ...current, status: 'ok', eventId: uid() };
  },

  async complete(
    eventId: string,
    action: AdAction,
    userId: string
  ): Promise<AdGateComplete> {
    const required = requiredFor(action);
    if (userId) {
      const remote = await supabaseRpc<Record<string, unknown>>('ad_gate_complete', {
        p_event_id: eventId,
      });
      if (remote && typeof remote.status === 'string') {
        const watched = numberFrom(remote.watched);
        return {
          status: remote.status as AdGateComplete['status'],
          watched,
          required: numberFrom(remote.required, required),
          remaining: numberFrom(remote.remaining, Math.max(required - watched, 0)),
          rewarded: Boolean(remote.rewarded),
          verified: true,
        };
      }
    }

    const events = readLocal();
    const cutoff = Date.now() - WINDOW_MS;
    const already = events.some((e) => e.id === eventId);
    let rewarded = false;
    if (!already) {
      const watchedBefore = events.filter(
        (e) => e.userId === userId && e.action === action && e.completedAt > cutoff
      ).length;
      rewarded = action === 'boost_mining' && watchedBefore + 1 >= required;
      events.push({
        id: eventId,
        userId,
        action,
        completedAt: Date.now(),
        rewarded,
      });
      writeLocal(events);
    }
    const watched = events.filter(
      (e) => e.userId === userId && e.action === action && e.completedAt > cutoff
    ).length;
    return {
      status: 'ok',
      watched,
      required,
      remaining: Math.max(required - watched, 0),
      rewarded,
      verified: false,
    };
  },

  /** Release a pending event when the ad was skipped or did not fill. */
  async cancel(eventId: string, userId: string): Promise<void> {
    if (userId) {
      await supabaseRpc('ad_gate_cancel', { p_event_id: eventId });
    }
    // Local pending events are not persisted until completion, so nothing to do.
  },

  /** Test helper: clear local ad history for this browser. */
  resetLocal(): void {
    try {
      localStorage.removeItem(LOCAL_EVENTS_KEY);
    } catch {}
  },
};
