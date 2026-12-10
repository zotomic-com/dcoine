import type { BlockchainNetwork } from '../types';

/**
 * Canonical token-standard code shown next to a chain name.
 *
 * Only chains whose users recognise a specific token standard are mapped;
 * everything else falls back to the plain network name so labels never read
 * like "Polygon PoS (Polygon)".
 */
const NETWORK_CODES: Record<string, string> = {
  ethereum: 'ERC20',
  bsc: 'BEP20',
  tron: 'TRC20',
  solana: 'SPL',
};

/** Standard code (BEP20 / ERC20 / TRC20 / SPL) for a chain, or ''. */
export function networkStandardCode(network?: string | null): string {
  if (!network) return '';
  return NETWORK_CODES[network.toLowerCase()] || '';
}

/**
 * Display label for a chain: "BNB Smart Chain (BEP20)".
 *
 * Falls back to the bare name for chains that do not have a standard code.
 */
export function networkLabel(network?: Pick<BlockchainNetwork, 'id' | 'name'> | null): string {
  if (!network) return '';
  const code = networkStandardCode(network.id);
  return code ? `${network.name} (${code})` : network.name;
}
