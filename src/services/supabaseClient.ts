import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase browser client.
 *
 * URL + publishable (anon) key are injected at build time by Vercel.
 * If they are missing the app degrades gracefully to local storage only,
 * so local development and offline usage keep working.
 */
const SUPABASE_URL = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL as string, SUPABASE_KEY as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'dcoine_supabase_auth',
      },
    })
  : null;

/** Fetch rows with a timeout so a disconnected database never blocks the UI. */
export async function supabaseSelect<T>(
  table: string,
  columns = '*',
  timeoutMs = 6000
): Promise<T[] | null> {
  if (!supabase) return null;

  try {
    const request = supabase.from(table).select(columns);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
    const result = await Promise.race([request, timeout]);
    if (!result || (result as any).error) return null;
    return ((result as any).data as T[]) || null;
  } catch {
    return null;
  }
}

/** Call a Postgres RPC with a timeout. Returns null on failure. */
export async function supabaseRpc<T = unknown>(
  fn: string,
  args: Record<string, unknown> = {},
  timeoutMs = 8000
): Promise<T | null> {
  if (!supabase) return null;

  try {
    const request = supabase.rpc(fn, args);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
    const result = await Promise.race([request, timeout]);
    if (!result || (result as any).error) return null;
    return ((result as any).data as T) ?? null;
  } catch {
    return null;
  }
}

/** Upsert rows with a timeout. Returns true when the database accepted the write. */
export async function supabaseUpsert<T extends Record<string, unknown>>(
  table: string,
  rows: T | T[],
  conflictColumns = 'id',
  timeoutMs = 10000
): Promise<boolean> {
  if (!supabase) return false;

  try {
    const request = supabase.from(table).upsert(rows as any, { onConflict: conflictColumns });
    const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), timeoutMs));
    const result = await Promise.race([request, timeout]);
    if (!result || (result as any).error) return false;
    return true;
  } catch {
    return false;
  }
}

/** Insert rows with a timeout. Returns true when the database accepted the write. */
export async function supabaseInsert<T extends Record<string, unknown>>(
  table: string,
  rows: T | T[],
  timeoutMs = 10000
): Promise<boolean> {
  if (!supabase) return false;

  try {
    const request = supabase.from(table).insert(rows as any);
    const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), timeoutMs));
    const result = await Promise.race([request, timeout]);
    if (!result || (result as any).error) return false;
    return true;
  } catch {
    return false;
  }
}

/** Update rows with a timeout. Returns true when the database accepted the write. */
export async function supabaseUpdate(
  table: string,
  values: Record<string, unknown>,
  matchColumn: string,
  matchValue: string,
  timeoutMs = 10000
): Promise<boolean> {
  if (!supabase) return false;

  try {
    const request = supabase.from(table).update(values as any).eq(matchColumn, matchValue);
    const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), timeoutMs));
    const result = await Promise.race([request, timeout]);
    if (!result || (result as any).error) return false;
    return true;
  } catch {
    return false;
  }
}

/** Current authenticated Supabase user (null when signed out / not configured). */
export async function getSupabaseUser() {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}

/** Current Supabase session (null when signed out / not configured). */
export async function getSupabaseSession() {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session ?? null;
  } catch {
    return null;
  }
}
