-- ============================================================================
-- 20261217 STANDARD FEE POLICY (PERCENTAGE)
--
-- Standard transfer fee baseline (kept tiny like free/near-free internal
-- transfers on Binance, Bybit, Bitget, Gate.io, Trust Wallet, MetaMask and
-- TON Wallet), expressed as a percentage of the transfer amount:
--   * Normal: 0.000001% of the amount.
--   * Express (Plus): 5× Normal = 0.000005%.
--   * VIP (active Mining Assistant): 0.5× Normal = 0.0000005%.
--
-- On-chain network gas is paid by the user's own wallet; the platform fee is
-- separate. Widen percent_fee so micro-percentage tiers survive without
-- rounding to zero. Every value remains admin-manageable at any time through
-- public.admin_save_fee_tier / admin_delete_fee_tier (Admin → Earnings → Fee
-- types and Admin → Settings → Fee policy).
--
-- Re-runnable: guarded alter + upsert by id.
-- ============================================================================

alter table public.fee_tiers
    alter column percent_fee type numeric(24, 12);

insert into public.fee_tiers (
    id, label, description, percent_fee, flat_fee_usd, min_fee_usd, max_fee_usd,
    speed_label, eta_label, requires_membership, membership_tier,
    chain_availability, applies_to, is_active, sort_order, updated_at
)
values
(
    'normal', 'Normal',
    'Standard transfer fee: 0.000001% of the amount. On-chain network gas is paid by your own wallet.',
    0.000001, 0, 0, 0,
    'Standard', 'Instant internal · network speed on-chain', false, 'any',
    '[]'::jsonb, '["send","transfer","withdraw"]'::jsonb, true, 0, now()
),
(
    'express', 'Express',
    'Priority processing for Plus (verified or merchant) accounts: 0.000005% of the amount (5× Normal).',
    0.000005, 0, 0, 0,
    'Priority', 'Instant internal · priority on-chain', true, 'plus',
    '[]'::jsonb, '["send","transfer","withdraw"]'::jsonb, true, 1, now()
),
(
    'vip', 'VIP',
    'Preferred rate for active Mining Assistant members: 0.0000005% of the amount (0.5× Normal).',
    0.0000005, 0, 0, 0,
    'VIP priority', 'Instant internal · priority support', true, 'vip',
    '[]'::jsonb, '["send","transfer","withdraw"]'::jsonb, true, 2, now()
)
on conflict (id) do update
   set label = excluded.label,
       description = excluded.description,
       percent_fee = excluded.percent_fee,
       flat_fee_usd = excluded.flat_fee_usd,
       min_fee_usd = excluded.min_fee_usd,
       max_fee_usd = excluded.max_fee_usd,
       speed_label = excluded.speed_label,
       eta_label = excluded.eta_label,
       requires_membership = excluded.requires_membership,
       membership_tier = excluded.membership_tier,
       chain_availability = excluded.chain_availability,
       applies_to = excluded.applies_to,
       is_active = excluded.is_active,
       sort_order = excluded.sort_order,
       updated_at = now();
