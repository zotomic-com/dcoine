import { createClient } from 'npm:@supabase/supabase-js@2';

/**
 * Admin-only account invitation.
 *
 * The admin never chooses a password: Supabase emails the address an invite
 * link that lands on /auth/confirm?type=invite, where the user sets their own
 * password and finishes signup. Only admins can call this function.
 */

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceKey) return json({ error: 'server_not_configured' }, 500);

  const authHeader = req.headers.get('Authorization') || '';
  if (!/^bearer\s+/i.test(authHeader)) return json({ error: 'not_authenticated' }, 401);

  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerData.user) return json({ error: 'not_authenticated' }, 401);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerProfile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', callerData.user.id)
    .maybeSingle();
  if (!callerProfile || callerProfile.role !== 'admin') return json({ error: 'not_admin' }, 403);

  let payload: { email?: string; username?: string; redirectTo?: string } = {};
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'invalid_body' }, 400);
  }

  const email = String(payload.email || '').trim().toLowerCase();
  const username = String(payload.username || '').trim();
  if (!email || !username) {
    return json({ error: 'A username and email address are required.' }, 400);
  }

  const redirectTo = String(payload.redirectTo || '').trim() || undefined;
  const now = new Date().toISOString();

  const { data: existingProfile } = await admin
    .from('profiles')
    .select('id, invite_sent_at')
    .eq('email', email)
    .maybeSingle();

  if (existingProfile?.id) {
    const { data: existingAuth } = await admin.auth.admin.getUserById(existingProfile.id);
    const confirmed = Boolean(
      existingAuth?.user?.email_confirmed_at || existingAuth?.user?.confirmed_at
    );
    if (confirmed) {
      return json(
        { error: 'A user with this email already exists.', existing: true, confirmed: true },
        409
      );
    }

    // An earlier invitation never completed: send a fresh set-password link.
    const { error: resendError } = await admin.auth.resetPasswordForEmail(email, { redirectTo });
    if (resendError) return json({ error: resendError.message }, 400);

    await admin
      .from('profiles')
      .update({ invite_sent_at: now, invited_by: callerData.user.id })
      .eq('id', existingProfile.id);

    return json({ ok: true, id: existingProfile.id, resent: true });
  }

  const referralCode = `DCOIN-${username.substring(0, 4).toUpperCase()}`;
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { username, referral_code: referralCode },
  });
  if (inviteError) return json({ error: inviteError.message }, 400);

  const id = invited?.user?.id;
  if (!id) return json({ error: 'Supabase did not return the invited user id.' }, 500);

  // The on_auth_user_created trigger mirrors the auth user into public.profiles.
  for (let attempt = 0; attempt < 10; attempt++) {
    const { data: row } = await admin.from('profiles').select('id').eq('id', id).maybeSingle();
    if (row) break;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  await admin.from('profiles').update({ invite_sent_at: now, invited_by: callerData.user.id }).eq('id', id);

  return json({ ok: true, id, invited: true });
});
