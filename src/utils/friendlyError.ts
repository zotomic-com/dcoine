/**
 * Central sanitizer for anything that might be shown to a user.
 *
 * Backend, database and RPC errors are useful in logs but never in the UI.
 * Existing human-readable validation messages pass through untouched; anything
 * that looks technical is replaced with a short, polite fallback.
 */

const KNOWN_MESSAGES: Array<[RegExp, string]> = [
  [/invalid login credentials/i, 'Incorrect email or password. Please try again.'],
  [/email not confirmed/i, 'Please confirm your email address before signing in.'],
  [/user already registered|already been registered|already exists/i, 'An account with this email already exists. Please sign in instead.'],
  [/password should be at least|weak.?password|password is too short/i, 'Choose a stronger password with at least 6 characters.'],
  [/rate limit|too many requests|over_email_send_rate_limit/i, 'Too many attempts. Please wait a minute and try again.'],
  [/user rejected|user denied|rejected the request|denied transaction|request rejected|4001/i, 'The request was cancelled in your wallet.'],
  [/insufficient (funds|[\w-]+ balance)|insufficient balance|exceeds balance|not enough balance/i, 'Insufficient balance to complete this request.'],
  [/invalid address|bad address|address is invalid/i, 'Enter a valid wallet address.'],
  [/session (has )?expired|invalid session|jwt expired|refresh token/i, 'Your session has expired. Please sign in again.'],
  [/failed to fetch|fetch failed|networkerror|network error|timeout|timed out|econn|offline/i, 'Network issue. Check your connection and try again.'],
];

const TECHNICAL_MARKERS: RegExp[] = [
  /supabase/i,
  /postgres/i,
  /pgrst/i,
  /\bsql\b/i,
  /row.level security/i,
  /violates .*constraint/i,
  /duplicate key/i,
  /relation .* does not exist/i,
  /(function|column|operator|type|schema) .* does not exist/i,
  /does not exist/i,
  /permission denied/i,
  /null value in column/i,
  /invalid input syntax/i,
  /\bjwt\b/i,
  /access token/i,
  /refresh token/i,
  /\brpc\b/i,
  /\bjson\b/i,
  /https?:\/\//i,
  /\btypeerror\b/i,
  /cannot read/i,
  /is not a function/i,
  /unexpected token/i,
  /syntaxerror/i,
  /execution reverted/i,
  /\bnonce\b/i,
  /\bgas\b/i,
  /\bethers?\b/i,
  /\bviem\b/i,
  /stack trace/i,
  /\{.*\}/s,
];

export function friendlyError(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  let raw = '';

  if (typeof error === 'string') {
    raw = error;
  } else if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>;
    raw = String(
      record.message || record.error_description || record.msg || record.hint || ''
    );
  }

  raw = raw.trim().replace(/^error:\s*/i, '');
  if (!raw) return fallback;

  for (const [pattern, message] of KNOWN_MESSAGES) {
    if (pattern.test(raw)) return message;
  }

  if (TECHNICAL_MARKERS.some((pattern) => pattern.test(raw)) || raw.length > 250 || raw.includes('\n')) {
    return fallback;
  }

  return raw;
}
