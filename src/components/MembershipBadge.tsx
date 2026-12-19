import React from 'react';
import { Crown, Gem, ShieldCheck, Sparkles, Star, User } from 'lucide-react';
import { resolveMembershipBadge } from '../services/membership';

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  crown: Crown,
  star: Star,
  gem: Gem,
  user: User,
  sparkles: Sparkles,
  shield: ShieldCheck,
};

function withAlpha(hex: string, alpha: string): string {
  const clean = String(hex || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return `${clean}${alpha}`;
  return `rgba(245, 158, 11, ${parseInt(alpha, 16) / 255})`;
}

interface MembershipBadgeProps {
  slug?: string | null;
  size?: 'xs' | 'sm' | 'md';
  showIcon?: boolean;
  className?: string;
}

export const MembershipBadge: React.FC<MembershipBadgeProps> = ({
  slug,
  size = 'sm',
  showIcon = true,
  className = '',
}) => {
  const badge = resolveMembershipBadge(slug);
  const Icon = ICONS[badge.icon] || Crown;
  const sizing =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[9px] gap-0.5'
      : size === 'md'
      ? 'px-2.5 py-1 text-xs gap-1.5'
      : 'px-2 py-0.5 text-[10px] gap-1';
  const iconSize = size === 'xs' ? 'w-2.5 h-2.5' : size === 'md' ? 'w-4 h-4' : 'w-3 h-3';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-bold uppercase tracking-wide whitespace-nowrap ${sizing} ${className}`}
      style={{
        color: badge.color,
        borderColor: withAlpha(badge.color, '4d'),
        backgroundColor: withAlpha(badge.color, '22'),
      }}
      title={badge.description || `${badge.name} member`}
    >
      {showIcon && <Icon className={iconSize} />}
      {badge.name}
    </span>
  );
};
