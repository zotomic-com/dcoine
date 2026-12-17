import { isSupabaseConfigured, supabase } from './supabaseClient';
import type { PlatformEarningsSummary } from '../types';

/**
 * Admin platform earnings.
 *
 * Reads `public.admin_earnings_summary()` which keeps full numeric precision
 * (numeric(30,12)), so micro-earnings below $0.0000001 are visible and summable
 * instead of rounding to zero.
 */
export const EarningsService = {
  async summary(days = 30): Promise<PlatformEarningsSummary | null> {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const { data, error } = await supabase.rpc('admin_earnings_summary', { p_days: days });
      if (error) {
        console.warn('[earnings] admin_earnings_summary failed:', error.message);
        return null;
      }
      return (data ?? null) as PlatformEarningsSummary | null;
    } catch (error) {
      console.warn('[earnings] admin_earnings_summary threw:', error);
      return null;
    }
  },
};
