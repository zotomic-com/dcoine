import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Clock, Lock, Sparkles, Zap } from 'lucide-react';
import type { FeeTier } from '../types';

const RANK: Record<string, number> = { standard: 1, plus: 2, vip: 3 };

const isFreeTier = (tier: FeeTier) =>
  Number(tier.percent_fee) === 0 &&
  Number(tier.flat_fee_usd) === 0 &&
  Number(tier.min_fee_usd) === 0;

const tierRateLabel = (tier: FeeTier) => {
  if (isFreeTier(tier)) return 'Free';
  const percent = Number(tier.percent_fee) || 0;
  const flat = Number(tier.flat_fee_usd) || 0;
  if (percent > 0 && flat > 0) return `${percent}% + $${flat}`;
  if (percent > 0) return `${percent}%`;
  return `$${flat}`;
};

const formatUsdFee = (value: number) => {
  if (!Number.isFinite(value) || value === 0) return '$0';
  if (value < 0.000001) {
    return `$${value.toFixed(12).replace(/0+$/, '').replace(/\.$/, '')}`;
  }
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: 8 })}`;
};

const tierIcon = (id: string) => {
  if (id === 'express') return Zap;
  if (id === 'vip') return Sparkles;
  return Clock;
};

const isTierAvailable = (tier: FeeTier, membership: string) => {
  if (!tier.is_active) return false;
  if (!tier.requires_membership) return true;
  const rank = RANK[membership] || 1;
  if (tier.membership_tier === 'vip') return rank >= 3;
  if (tier.membership_tier === 'plus') return rank >= 2;
  return true;
};

const tierLockReason = (tier: FeeTier) => {
  if (tier.membership_tier === 'vip') return 'Needs an active Mining Assistant subscription';
  if (tier.membership_tier === 'plus') return 'Needs a verified or merchant account';
  return 'Not available for your account';
};

interface FeeTierSelectProps {
  tiers: FeeTier[];
  membership: string;
  value: string;
  onChange: (tierId: string) => void;
  /** Human label for the amount the user is moving, e.g. "send". */
  kind?: string;
  /** Server-quoted fee (in the source token) for the selected tier. */
  feeAmount?: number | null;
  feeUsd?: number | null;
  symbol?: string;
  quoteReason?: string | null;
  /** Human label for the active fee structure, e.g. "External withdrawal commission". */
  scopeLabel?: string;
  disabled?: boolean;
}

/**
 * Fee type picker. Always starts on Normal; the user opens the dropdown to pick
 * Express or VIP. Locked tiers stay visible so the requirement is discoverable.
 */
export const FeeTierSelect: React.FC<FeeTierSelectProps> = ({
  tiers,
  membership,
  value,
  onChange,
  kind = 'transfer',
  feeAmount,
  feeUsd,
  symbol,
  quoteReason,
  scopeLabel,
  disabled,
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const active = tiers.find((t) => t.id === value) || tiers[0];

  return (
    <div className="space-y-1.5" ref={wrapRef}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <label className="text-xs font-medium text-slate-300 block shrink-0">Fee type</label>
          {scopeLabel && (
            <span className="px-1.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/25 text-[9px] font-semibold text-amber-300 truncate">
              {scopeLabel}
            </span>
          )}
        </div>
        <span className="text-[10px] text-slate-500 capitalize shrink-0">{membership} member</span>
      </div>

      <div className="relative">
        <button
          type="button"
          disabled={disabled || tiers.length === 0}
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-left hover:border-amber-500/40 transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            {active
              ? React.createElement(tierIcon(active.id), { className: 'w-4 h-4 text-amber-400 shrink-0' })
              : null}
            <span className="min-w-0">
              <span className="block text-xs font-bold text-white truncate">
                {active?.label || 'Normal'}
                {active ? (
                  <span className="ml-1.5 font-mono text-[10px] text-amber-300">
                    {tierRateLabel(active)}
                  </span>
                ) : null}
              </span>
              <span className="block text-[10px] text-slate-400 truncate">
                {active?.eta_label ? `${active.speed_label} · ${active.eta_label}` : 'Standard queue'}
              </span>
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open && (
          <div
            role="listbox"
            className="absolute z-30 mt-1 w-full rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden"
          >
            {tiers.map((tier) => {
              const available = isTierAvailable(tier, membership);
              const selected = tier.id === active?.id;
              const Icon = tierIcon(tier.id);
              return (
                <button
                  key={tier.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={!available}
                  onClick={() => {
                    onChange(tier.id);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 flex items-start gap-2 border-t border-slate-800/70 first:border-t-0 transition ${
                    selected ? 'bg-amber-500/10' : 'hover:bg-slate-800/60'
                  } ${available ? 'cursor-pointer' : 'opacity-55 cursor-not-allowed'}`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      available ? 'text-amber-400' : 'text-slate-500'
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white">{tier.label}</span>
                      <span className="font-mono text-[10px] text-amber-300">{tierRateLabel(tier)}</span>
                      {!available && <Lock className="w-3 h-3 text-slate-400" />}
                      {selected && <Check className="w-3 h-3 text-emerald-400" />}
                    </span>
                    <span className="block text-[10px] text-slate-400 leading-snug">
                      {available ? tier.description : tierLockReason(tier)}
                    </span>
                    <span className="block text-[10px] text-slate-500 mt-0.5">
                      {tier.speed_label}
                      {tier.eta_label ? ` · ${tier.eta_label}` : ''}
                      {tier.min_fee_usd > 0 ? ` · min ${formatUsdFee(tier.min_fee_usd)}` : ''}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-[10px] text-slate-500 leading-snug">
        {quoteReason
          ? quoteReason
          : feeAmount === null || feeAmount === undefined
          ? `Calculating the platform fee for this ${kind}…`
          : Number(feeAmount) <= 0
          ? `No platform fee for this ${kind}.`
          : `Platform fee ${Number(feeAmount).toLocaleString('en-US', {
              maximumFractionDigits: 8,
            })} ${symbol || ''} ≈ ${formatUsdFee(Number(feeUsd || 0))} for this ${kind}.`}
      </p>
    </div>
  );
};

export const membershipRank = (membership: string) => RANK[membership] || 1;
export { isTierAvailable };
