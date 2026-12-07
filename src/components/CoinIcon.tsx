import React, { useEffect, useState } from 'react';
import { resolveTokenIcon } from '../services/tokenIcons';

interface CoinIconProps {
  symbol: string;
  network?: string;
  iconUrl?: string;
  contractAddress?: string;
  className?: string;
  /** Optional wrapper classes for the monogram fallback. */
  fallbackClassName?: string;
}

/**
 * Renders the official coin artwork with a graceful monogram fallback when a
 * remote logo is missing or fails to load.
 */
export const CoinIcon: React.FC<CoinIconProps> = ({
  symbol,
  network = 'dcoine',
  iconUrl,
  contractAddress,
  className = 'w-9 h-9 rounded-full object-contain',
  fallbackClassName = 'w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-xs text-amber-400',
}) => {
  const resolved = resolveTokenIcon({ symbol, network: network as any, iconUrl, contractAddress });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (resolved && !failed) {
    return (
      <img
        src={resolved}
        alt={`${symbol} logo`}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }

  return <div className={fallbackClassName}>{symbol.substring(0, 3).toUpperCase()}</div>;
};
