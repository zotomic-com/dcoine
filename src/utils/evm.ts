/**
 * EVM wallet helpers. This module imports ethers, so it is only referenced by
 * the lazily loaded wallet views rather than the initial application bundle.
 */
import { Wallet as EthersWallet } from 'ethers';

export interface GeneratedEvmWallet {
  address: string;
  privateKey: string;
  mnemonic: string;
}

/**
 * Create a real HD wallet whose private key and mnemonic control the address.
 * This is what makes a platform wallet importable into MetaMask / TronLink and
 * therefore able to sign real withdrawals.
 */
export function createEvmWallet(): GeneratedEvmWallet {
  const wallet = EthersWallet.createRandom();
  return {
    address: wallet.address,
    privateKey: wallet.privateKey,
    mnemonic: wallet.mnemonic?.phrase || '',
  };
}

/** Derive the EVM address controlled by a private key. */
export function deriveEvmAddress(privateKey: string): string | null {
  try {
    return new EthersWallet(privateKey).address;
  } catch {
    return null;
  }
}

/** True when the supplied private key controls the supplied address. */
export function privateKeyMatchesAddress(privateKey: string, address: string): boolean {
  const derived = deriveEvmAddress(privateKey);
  return Boolean(derived && derived.toLowerCase() === address.toLowerCase());
}
