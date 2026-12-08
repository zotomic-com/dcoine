import { keccak_256 } from '@noble/hashes/sha3';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { TokenItem } from '../types';

/**
 * Official coin artwork.
 *
 * Dcoine-owned assets are served locally. Everything else comes from
 * CoinGecko's public asset CDN (the same source the live price feed uses),
 * with Trust Wallet's open asset repository as a fallback for long-tail
 * tokens that are not in the short list below.
 */
export const TOKEN_ICON_URLS: Record<string, string> = {
  DCOIN: '/logo.png?v=2',
  SDA: '/sda.png',
  BTC: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
  WBTC: 'https://assets.coingecko.com/coins/images/7598/large/wrapped_bitcoin_wbtc.png',
  ETH: 'https://assets.coingecko.com/coins/images/279/large/ethereum.png',
  WETH: 'https://assets.coingecko.com/coins/images/2518/large/weth.png',
  USDT: 'https://assets.coingecko.com/coins/images/325/large/Tether.png',
  USDC: 'https://assets.coingecko.com/coins/images/6319/large/usdc.png',
  DAI: 'https://assets.coingecko.com/coins/images/9956/large/Badge_Dai.png',
  BUSD: 'https://assets.coingecko.com/coins/images/9576/large/BUSD.png',
  BNB: 'https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png',
  SOL: 'https://assets.coingecko.com/coins/images/4128/large/solana.png',
  POL: 'https://assets.coingecko.com/coins/images/32440/large/polygon.png',
  MATIC: 'https://assets.coingecko.com/coins/images/4713/large/polygon.png',
  ARB: 'https://assets.coingecko.com/coins/images/16547/large/arb.jpg',
  OP: 'https://assets.coingecko.com/coins/images/25244/large/Optimism.png',
  AVAX: 'https://assets.coingecko.com/coins/images/12559/large/Avalanche_Circle_RedWhite_Trans.png',
  TRX: 'https://assets.coingecko.com/coins/images/1094/large/tron-logo.png',
  XRP: 'https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png',
  DOGE: 'https://assets.coingecko.com/coins/images/5/large/dogecoin.png',
  LTC: 'https://assets.coingecko.com/coins/images/2/large/litecoin.png',
  ADA: 'https://assets.coingecko.com/coins/images/975/large/cardano.png',
  DOT: 'https://assets.coingecko.com/coins/images/12171/large/polkadot.png',
  LINK: 'https://assets.coingecko.com/coins/images/877/large/chainlink-new-logo.png',
  UNI: 'https://assets.coingecko.com/coins/images/12504/large/uniswap-logo.png',
  ATOM: 'https://assets.coingecko.com/coins/images/1481/large/cosmos_hub.png',
  TON: 'https://assets.coingecko.com/coins/images/17980/large/ton_symbol.png',
  SHIB: 'https://assets.coingecko.com/coins/images/11939/large/shiba.png',
  PEPE: 'https://assets.coingecko.com/coins/images/29850/large/pepe-token.jpeg',
};

const TRUSTWALLET_CHAINS: Record<string, string> = {
  ethereum: 'ethereum',
  bsc: 'smartchain',
  polygon: 'polygon',
  arbitrum: 'arbitrum',
  base: 'base',
  tron: 'tron',
  solana: 'solana',
};

/** EIP-55 checksum without pulling the full ethers bundle into first paint. */
function toChecksumAddress(address: string): string {
  const lower = address.toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{40}$/.test(lower)) throw new Error('invalid address');
  const hash = bytesToHex(keccak_256(utf8ToBytes(lower)));
  let out = '0x';
  for (let i = 0; i < lower.length; i++) {
    out += parseInt(hash[i], 16) >= 8 ? lower[i].toUpperCase() : lower[i];
  }
  return out;
}

function normalizeContractAddress(network: string, address: string): string {
  if (network === 'tron' || network === 'solana') return address;
  try {
    return toChecksumAddress(address);
  } catch {
    return address;
  }
}

/**
 * Resolve the best available official icon for a token. Order:
 * 1. The icon stored on the token / catalog.
 * 2. A known symbol (USDT on every chain shares the same official mark).
 * 3. Trust Wallet's per-contract asset (works for imported/custom tokens).
 */
export function resolveTokenIcon(
  token: Pick<TokenItem, 'symbol' | 'network' | 'iconUrl' | 'contractAddress'>
): string | undefined {
  if (token.iconUrl && token.iconUrl.trim()) return token.iconUrl;

  const symbol = (token.symbol || '').toUpperCase();
  if (TOKEN_ICON_URLS[symbol]) return TOKEN_ICON_URLS[symbol];

  const chain = TRUSTWALLET_CHAINS[token.network];
  if (chain && token.contractAddress) {
    const address = normalizeContractAddress(token.network, token.contractAddress);
    return `https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/${chain}/assets/${address}/logo.png`;
  }
  return undefined;
}

/** Apply the icon resolver to a token without mutating it. */
export function withTokenIcon(token: TokenItem): TokenItem {
  const iconUrl = resolveTokenIcon(token);
  return iconUrl && iconUrl !== token.iconUrl ? { ...token, iconUrl } : token;
}
