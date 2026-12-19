import { createClient } from 'npm:@supabase/supabase-js@2';

/**
 * Mining Assistant + Membership payment verification.
 *
 * The user sends USDT (BEP20) to the platform address and submits the tx hash.
 * This function reads the transaction receipt from a public BSC RPC, checks a
 * successful USDT Transfer to the configured address for at least the plan
 * price, rejects reused hashes, and activates the subscription or membership
 * server-side.
 *
 * Body: { subscriptionId, txHash } for Mining Assistant plans
 *    or { purchaseId, txHash }     for Membership plans.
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

const TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

const BSC_RPCS = [
  Deno.env.get('BSC_RPC_URL') || '',
  'https://bsc-dataseed.binance.org',
  'https://bsc-dataseed1.defibit.io',
  'https://bsc-dataseed1.ninicoin.io',
  'https://bsc.publicnode.com',
].filter(Boolean);

async function rpc(method: string, params: unknown[]): Promise<any> {
  let lastError: unknown = null;
  for (const endpoint of BSC_RPCS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!response.ok) {
        lastError = new Error(`RPC ${endpoint} returned HTTP ${response.status}`);
        continue;
      }
      const payload = await response.json();
      if (payload?.error) {
        lastError = new Error(payload.error.message || 'RPC error');
        continue;
      }
      return payload?.result ?? null;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('BSC RPC unavailable');
}

const hexToBigInt = (value: string | undefined | null): bigint => {
  if (!value) return 0n;
  const clean = String(value).toLowerCase().startsWith('0x') ? String(value).slice(2) : String(value);
  if (!clean) return 0n;
  try {
    return BigInt(`0x${clean}`);
  } catch {
    return 0n;
  }
};

const topicToAddress = (topic: string | undefined): string => {
  if (!topic) return '';
  return `0x${String(topic).toLowerCase().replace(/^0x/, '').slice(-40)}`;
};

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

  let payload: { subscriptionId?: string; purchaseId?: string; txHash?: string } = {};
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'invalid_body' }, 400);
  }

  const subscriptionId = String(payload.subscriptionId || '').trim();
  const purchaseId = String(payload.purchaseId || '').trim();
  const txHash = String(payload.txHash || '').trim().toLowerCase();
  if ((!subscriptionId && !purchaseId) || (subscriptionId && purchaseId)) {
    return json(
      { error: 'invalid_request', message: 'Provide either a subscription or a membership purchase.' },
      400
    );
  }
  if (!/^0x[0-9a-f]{64}$/.test(txHash)) {
    return json(
      { error: 'invalid_request', message: 'A valid transaction hash is required.' },
      400
    );
  }

  const isMembership = Boolean(purchaseId);
  let priceUsdt = 0;

  if (!isMembership) {
    const { data: subscription, error: subError } = await admin
      .from('mining_assistant_subscriptions')
      .select('*')
      .eq('id', subscriptionId)
      .maybeSingle();

    if (subError) return json({ error: 'lookup_failed', message: subError.message }, 500);
    if (!subscription) return json({ error: 'not_found', message: 'Subscription not found.' }, 404);
    if (subscription.user_id !== callerData.user.id) {
      return json({ error: 'forbidden', message: 'This subscription belongs to another account.' }, 403);
    }
    if (subscription.status === 'active') {
      return json({ status: 'active', alreadyActive: true, expiresAt: subscription.expires_at });
    }
    if (!['awaiting_payment', 'verifying', 'rejected'].includes(subscription.status)) {
      return json(
        { error: 'invalid_status', message: 'This subscription can no longer be paid.' },
        409
      );
    }

    const [{ data: usedBySub }, { data: usedByMembership }] = await Promise.all([
      admin
        .from('mining_assistant_subscriptions')
        .select('id')
        .eq('tx_hash', txHash)
        .neq('id', subscriptionId)
        .maybeSingle(),
      admin.from('membership_purchases').select('id').eq('tx_hash', txHash).maybeSingle(),
    ]);
    if (usedBySub || usedByMembership) {
      return json(
        { error: 'tx_reused', message: 'That transaction hash was already used for another activation.' },
        409
      );
    }
    priceUsdt = Number(subscription.price_usdt || 0);
  } else {
    const { data: purchase, error: purchaseError } = await admin
      .from('membership_purchases')
      .select('*')
      .eq('id', purchaseId)
      .maybeSingle();

    if (purchaseError) return json({ error: 'lookup_failed', message: purchaseError.message }, 500);
    if (!purchase) return json({ error: 'not_found', message: 'Membership purchase not found.' }, 404);
    if (purchase.user_id !== callerData.user.id) {
      return json({ error: 'forbidden', message: 'This membership belongs to another account.' }, 403);
    }
    if (purchase.status === 'active') {
      return json({
        status: 'active',
        alreadyActive: true,
        expiresAt: purchase.expires_at,
        assistantUntil: purchase.assistant_until,
      });
    }
    if (!['awaiting_payment', 'verifying', 'rejected'].includes(purchase.status)) {
      return json(
        { error: 'invalid_status', message: 'This membership purchase can no longer be paid.' },
        409
      );
    }

    const [{ data: usedByPurchase }, { data: usedBySub }] = await Promise.all([
      admin
        .from('membership_purchases')
        .select('id')
        .eq('tx_hash', txHash)
        .neq('id', purchaseId)
        .maybeSingle(),
      admin.from('mining_assistant_subscriptions').select('id').eq('tx_hash', txHash).maybeSingle(),
    ]);
    if (usedByPurchase || usedBySub) {
      return json(
        { error: 'tx_reused', message: 'That transaction hash was already used for another activation.' },
        409
      );
    }
    priceUsdt = Number(purchase.price_usdt || 0);
  }

  const { data: settingsRow } = await admin
    .from('app_content')
    .select('value')
    .eq('key', 'mining_assistant_settings')
    .maybeSingle();

  const settings = (settingsRow?.value || {}) as Record<string, unknown>;
  const payAddress = String(settings.payAddress || '').trim().toLowerCase();
  const tokenContract = String(settings.tokenContract || '').trim().toLowerCase();
  const decimals = Number(settings.tokenDecimals ?? 18);
  const minConfirmations = Math.max(1, Number(settings.minConfirmations ?? 1));

  if (!/^0x[0-9a-f]{40}$/.test(payAddress) || !/^0x[0-9a-f]{40}$/.test(tokenContract)) {
    return json(
      {
        error: 'not_configured',
        message: isMembership
          ? 'Membership payments are not configured yet.'
          : 'Assistant payments are not configured yet.',
      },
      503
    );
  }

  // Give a fresh transaction a few seconds to be mined before reporting pending.
  let receipt: any = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      receipt = await rpc('eth_getTransactionReceipt', [txHash]);
    } catch (error) {
      return json(
        { error: 'rpc_unavailable', message: error instanceof Error ? error.message : 'BSC RPC unavailable' },
        502
      );
    }
    if (receipt) break;
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }

  if (!receipt) {
    return json({
      status: 'pending',
      message: 'The transaction is not mined yet. Wait a few seconds and verify again.',
    });
  }

  if (String(receipt.status) !== '0x1') {
    return json({ status: 'failed', message: 'That transaction failed on-chain.' });
  }

  let received = 0n;
  let payer = '';
  for (const log of receipt.logs || []) {
    if (String(log.address || '').toLowerCase() !== tokenContract) continue;
    const topics = log.topics || [];
    if (String(topics[0] || '').toLowerCase() !== TRANSFER_TOPIC) continue;
    if (topicToAddress(topics[2]) !== payAddress) continue;
    received += hexToBigInt(log.data);
    payer = payer || topicToAddress(topics[1]);
  }

  const required =
    (BigInt(Math.round(Number(priceUsdt) * 1_000_000)) * 10n ** BigInt(decimals)) / 1_000_000n;

  if (received <= 0n) {
    return json({
      status: 'invalid',
      message: 'No USDT (BEP20) transfer to the platform address was found in this transaction.',
    });
  }
  if (received < required) {
    return json({
      status: 'underpaid',
      message: `Underpaid: the transaction transferred ${Number(received) / 10 ** decimals} USDT but the plan costs ${priceUsdt} USDT.`,
    });
  }

  // Confirmations
  try {
    const latestHex = await rpc('eth_blockNumber', []);
    const latest = hexToBigInt(latestHex);
    const mined = hexToBigInt(receipt.blockNumber);
    if (latest - mined + 1n < BigInt(minConfirmations)) {
      return json({
        status: 'pending',
        message: 'The transfer is mined but not confirmed enough yet. Try again in a moment.',
      });
    }
  } catch {
    // A missing block number should not block activation once the receipt exists.
  }

  const amount = Number(received) / 10 ** decimals;

  if (!isMembership) {
    const { data: settled, error: settleError } = await admin.rpc('settle_mining_assistant_payment', {
      p_subscription_id: subscriptionId,
      p_tx_hash: txHash,
      p_amount: amount,
      p_payer: payer || null,
      p_block: Number(hexToBigInt(receipt.blockNumber)),
    });

    if (settleError) {
      return json({ error: 'activation_failed', message: settleError.message }, 500);
    }
    if (!settled?.success) {
      return json(
        { error: 'activation_failed', message: settled?.error || 'Could not activate the assistant.' },
        400
      );
    }

    return json({
      status: 'active',
      subscriptionId,
      txHash,
      amountUsdt: amount,
      expiresAt: settled.expires_at,
      startedAt: settled.started_at,
    });
  }

  const { data: settled, error: settleError } = await admin.rpc('settle_membership_payment', {
    p_purchase_id: purchaseId,
    p_tx_hash: txHash,
    p_amount: amount,
    p_payer: payer || null,
    p_block: Number(hexToBigInt(receipt.blockNumber)),
  });

  if (settleError) {
    return json({ error: 'activation_failed', message: settleError.message }, 500);
  }
  if (!settled?.success) {
    return json(
      { error: 'activation_failed', message: settled?.error || 'Could not activate the membership.' },
      400
    );
  }

  return json({
    status: 'active',
    purchaseId,
    txHash,
    amountUsdt: amount,
    expiresAt: settled.expires_at,
    startedAt: settled.started_at,
    assistantUntil: settled.assistant_until,
    badgeSlug: settled.badge_slug,
  });
});
