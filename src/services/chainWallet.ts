import { BlockchainNetwork, TokenItem } from '../types';

/**
 * Real chain access for the non-custodial wallet flows:
 * - balances are read from public RPC / TronGrid
 * - withdrawals are signed by the user's own connected wallet (EIP-1193 / TronLink)
 * Dcoine never signs transactions and never holds signing keys for these flows.
 */

declare global {
  interface Window {
    tronWeb?: {
      defaultAddress?: { base58?: string };
      trx?: {
        sendTransaction: (
          to: string,
          amountSun: number | string
        ) => Promise<{ result?: boolean; txid?: string; message?: string }>;
      };
      contract: () => {
        at: (address: string) => Promise<{
          methods: {
            transfer: (
              to: string,
              amount: string | number
            ) => { send: (options?: Record<string, unknown>) => Promise<unknown> };
          };
        }>;
      };
    };
  }
}

export interface OnChainAmount {
  raw: bigint;
  formatted: number;
}

const ZERO = BigInt(0);

export function formatUnits(value: bigint, decimals: number): number {
  if (value <= ZERO) return 0;
  const s = value.toString().padStart(decimals + 1, '0');
  const whole = s.slice(0, s.length - decimals) || '0';
  const frac = s.slice(s.length - decimals).replace(/0+$/, '');
  return Number(frac ? `${whole}.${frac}` : whole);
}

export function parseUnits(value: string | number, decimals: number): bigint {
  const str = String(value).trim();
  if (!/^\d*\.?\d*$/.test(str) || str === '' || str === '.') {
    throw new Error('Invalid amount');
  }
  const [whole = '0', fracRaw = ''] = str.split('.');
  const frac = (fracRaw + '0'.repeat(decimals)).slice(0, decimals);
  return BigInt((whole || '0') + frac || '0');
}

const padAddress = (address: string): string =>
  address.replace(/^0x/i, '').toLowerCase().padStart(64, '0');

const padUint = (value: bigint): string => value.toString(16).padStart(64, '0');

export const ERC20_BALANCE_OF = '0x70a08231';
export const ERC20_TRANSFER = '0xa9059cbb';

function isEvmNetwork(network: BlockchainNetwork): boolean {
  return network.evm !== false && network.id !== 'solana' && network.id !== 'tron';
}

function isTron(network: BlockchainNetwork): boolean {
  return network.id === 'tron';
}

async function rpc<T = unknown>(
  network: BlockchainNetwork,
  method: string,
  params: unknown[] = []
): Promise<T> {
  if (!network.rpcUrl) throw new Error(`No RPC URL configured for ${network.name}.`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(network.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`${network.name} RPC returned HTTP ${res.status}.`);
    const json = await res.json();
    if (json?.error) throw new Error(json.error.message || `${network.name} RPC error.`);
    return json.result as T;
  } finally {
    clearTimeout(timer);
  }
}

/** Native coin balance (ETH, BNB, POL, ...). */
export async function getNativeBalance(
  network: BlockchainNetwork,
  address: string
): Promise<OnChainAmount> {
  if (!isEvmNetwork(network)) {
    throw new Error(`${network.name} native balance is not supported here.`);
  }
  const hex = await rpc<string>(network, 'eth_getBalance', [address, 'latest']);
  const raw = hex ? BigInt(hex) : ZERO;
  return { raw, formatted: formatUnits(raw, 18) };
}

/** ERC-20 / BEP-20 balance via eth_call. */
export async function getErc20Balance(
  network: BlockchainNetwork,
  contractAddress: string,
  address: string,
  decimals: number
): Promise<OnChainAmount> {
  if (!isEvmNetwork(network)) {
    throw new Error(`${network.name} token balance is not supported here.`);
  }
  const data = `${ERC20_BALANCE_OF}${padAddress(address)}`;
  const result = await rpc<string>(network, 'eth_call', [
    { to: contractAddress, data },
    'latest',
  ]);
  const raw = result && result !== '0x' ? BigInt(result) : ZERO;
  return { raw, formatted: formatUnits(raw, decimals) };
}

/** Real on-chain balance for the selected token (native or token contract). */
export async function getTokenOnChainBalance(
  network: BlockchainNetwork,
  token: TokenItem,
  address: string
): Promise<OnChainAmount> {
  if (isTron(network)) {
    return getTronBalance(token, address);
  }
  if (token.contractAddress) {
    return getErc20Balance(network, token.contractAddress, address, token.decimals || 18);
  }
  return getNativeBalance(network, address);
}

async function tronAccount(address: string): Promise<any> {
  const res = await fetch(`https://api.trongrid.io/v1/accounts/${encodeURIComponent(address)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`TronGrid returned HTTP ${res.status}.`);
  const json = await res.json();
  return json?.data?.[0] || null;
}

async function getTronBalance(token: TokenItem, address: string): Promise<OnChainAmount> {
  const account = await tronAccount(address);
  if (!account) return { raw: ZERO, formatted: 0 };

  if (token.contractAddress) {
    const entry = (account.trc20 || []).find(
      (item: Record<string, string>) =>
        Object.keys(item)[0]?.toLowerCase() === token.contractAddress!.toLowerCase()
    );
    const raw = entry ? BigInt(Object.values(entry)[0] as string) : ZERO;
    return { raw, formatted: formatUnits(raw, token.decimals || 6) };
  }

  const raw = BigInt(account.balance || 0);
  return { raw, formatted: formatUnits(raw, 6) };
}

/* -------------------------------------------------------------------------- */
/* Withdrawals (user-signed)                                                   */
/* -------------------------------------------------------------------------- */

export function hasInjectedEvm(): boolean {
  return typeof window !== 'undefined' && Boolean(window.ethereum?.request);
}

export function hasTronLink(): boolean {
  return typeof window !== 'undefined' && Boolean(window.tronWeb?.defaultAddress?.base58);
}

async function requestAccounts(): Promise<string[]> {
  if (!hasInjectedEvm()) {
    throw new Error(
      'No Web3 wallet detected. Install MetaMask/Trust or open Dcoine in your wallet browser.'
    );
  }
  return window.ethereum!.request({ method: 'eth_requestAccounts' }) as Promise<string[]>;
}

async function ensureChain(network: BlockchainNetwork): Promise<void> {
  const chainIdHex = `0x${Number(network.chainId).toString(16)}`;
  try {
    await window.ethereum!.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: chainIdHex }],
    });
  } catch (err: any) {
    if (err?.code === 4902) {
      await window.ethereum!.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: chainIdHex,
            chainName: network.name,
            nativeCurrency: { name: network.symbol, symbol: network.symbol, decimals: 18 },
            rpcUrls: [network.rpcUrl],
            blockExplorerUrls: network.explorerUrl ? [network.explorerUrl] : [],
          },
        ],
      });
    } else {
      throw new Error(
        `Switch your wallet to ${network.name} (chain ${network.chainId}) and try again.`
      );
    }
  }
}

async function assertSigner(from: string): Promise<string> {
  const accounts = await requestAccounts();
  const match = accounts.find((a) => a.toLowerCase() === from.toLowerCase());
  if (!match) {
    throw new Error(
      `The connected wallet does not control ${from}. Select/import that account in your wallet (or connect the wallet that owns this address) and retry.`
    );
  }
  return match;
}

export interface SendResult {
  hash: string;
  explorerUrl?: string;
}

export async function sendEvmNative(
  network: BlockchainNetwork,
  from: string,
  to: string,
  amount: string | number
): Promise<SendResult> {
  await assertSigner(from);
  await ensureChain(network);
  const value = parseUnits(amount, 18);
  const hash = (await window.ethereum!.request({
    method: 'eth_sendTransaction',
    params: [{ from, to, value: `0x${value.toString(16)}` }],
  })) as string;
  return { hash, explorerUrl: explorerUrlFor(network, hash) };
}

export async function sendEvmToken(
  network: BlockchainNetwork,
  from: string,
  to: string,
  token: TokenItem,
  amount: string | number
): Promise<SendResult> {
  if (!token.contractAddress) throw new Error('Token contract address is missing.');
  await assertSigner(from);
  await ensureChain(network);
  const units = parseUnits(amount, token.decimals || 18);
  const data = `${ERC20_TRANSFER}${padAddress(to)}${padUint(units)}`;
  const hash = (await window.ethereum!.request({
    method: 'eth_sendTransaction',
    params: [{ from, to: token.contractAddress, data, value: '0x0' }],
  })) as string;
  return { hash, explorerUrl: explorerUrlFor(network, hash) };
}

export async function sendTronTransfer(
  network: BlockchainNetwork,
  from: string,
  to: string,
  token: TokenItem,
  amount: string | number
): Promise<SendResult> {
  const tronWeb = window.tronWeb;
  if (!tronWeb?.defaultAddress?.base58) {
    throw new Error('TronLink was not detected. Open Dcoine in TronLink or install the extension.');
  }
  if (tronWeb.defaultAddress.base58.toLowerCase() !== from.toLowerCase()) {
    throw new Error(
      `TronLink is connected to ${tronWeb.defaultAddress.base58}, not ${from}. Switch the active TronLink account and retry.`
    );
  }

  if (!token.contractAddress) {
    const sun = parseUnits(amount, 6).toString();
    const res = await tronWeb.trx!.sendTransaction(to, sun);
    if (!res?.result || !res.txid) throw new Error('TronLink rejected the transaction.');
    return {
      hash: res.txid,
      explorerUrl: `${network.explorerUrl || 'https://tronscan.org/#/transaction'}/${res.txid}`,
    };
  }

  const units = parseUnits(amount, token.decimals || 6);
  const contract = await tronWeb.contract().at(token.contractAddress);
  const res: any = await contract.methods.transfer(to, units.toString()).send();
  const hash =
    typeof res === 'string' ? res : res?.txid || res?.transaction?.txID || res?.transaction?.txid;
  if (!hash) throw new Error('TronLink did not return a transaction id.');
  return {
    hash,
    explorerUrl: `${network.explorerUrl || 'https://tronscan.org/#/transaction'}/${hash}`,
  };
}

export function explorerUrlFor(network: BlockchainNetwork, hash: string): string {
  const base = (network.explorerUrl || '').replace(/\/$/, '');
  if (!base) return '';
  return `${base}/tx/${hash}`;
}

/** Wait until a transaction is mined. Throws on revert or timeout. */
export async function waitForEvmReceipt(
  network: BlockchainNetwork,
  hash: string,
  timeoutMs = 180000
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const receipt = await rpc<{ status?: string } | null>(
      network,
      'eth_getTransactionReceipt',
      [hash]
    );
    if (receipt?.status) {
      if (receipt.status === '0x1') return;
      throw new Error('The on-chain transaction reverted.');
    }
    await new Promise((resolve) => setTimeout(resolve, 3500));
  }
  throw new Error(
    'Timed out waiting for network confirmation. The transaction may still confirm; check the explorer before retrying.'
  );
}

/** Whether we can perform real on-chain withdrawal for this network/token. */
export function canWithdrawOnChain(network: BlockchainNetwork, token: TokenItem): boolean {
  if (isTron(network)) return hasTronLink();
  if (!isEvmNetwork(network)) return false;
  if (!network.chainId || !network.rpcUrl) return false;
  return hasInjectedEvm();
}

export function networkSupportsOnChainReads(network: BlockchainNetwork): boolean {
  if (isTron(network)) return Boolean(network.rpcUrl);
  return isEvmNetwork(network) && Boolean(network.rpcUrl);
}

/* -------------------------------------------------------------------------- */
/* Deposit verification                                                        */
/* -------------------------------------------------------------------------- */

/** ERC-20/TRC-20 Transfer(address,address,uint256) event topic. */
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

export interface VerifiedDeposit {
  /** Formatted token amount actually moved by the transaction. */
  amount: number;
  /** Raw integer amount (smallest unit). */
  raw: bigint;
  hash: string;
  explorerUrl?: string;
  confirmations: number;
  /** Native coin or token symbol. */
  symbol: string;
}

async function getEvmBlockNumber(network: BlockchainNetwork): Promise<number> {
  const hex = await rpc<string>(network, 'eth_blockNumber', []);
  return Number(BigInt(hex || '0x0'));
}

/**
 * Verify a real EVM deposit by its transaction hash. Checks the receipt status,
 * confirmations, destination address and the exact amount transferred. This is
 * what prevents a user from typing an amount they never sent.
 */
export async function verifyEvmDeposit(
  network: BlockchainNetwork,
  hash: string,
  toAddress: string,
  token: TokenItem
): Promise<VerifiedDeposit> {
  const cleanHash = hash.trim();
  if (!/^0x[a-fA-F0-9]{64}$/.test(cleanHash)) {
    throw new Error('Enter a valid 0x… transaction hash (64 hex characters).');
  }

  const receipt = await rpc<{
    status?: string;
    blockNumber?: string;
    logs?: Array<{ address?: string; topics?: string[]; data?: string }>;
  } | null>(network, 'eth_getTransactionReceipt', [cleanHash]);

  if (!receipt) {
    throw new Error('Transaction not found on this network yet. Wait for it to be mined and retry.');
  }
  if (receipt.status !== '0x1') {
    throw new Error('That transaction failed on-chain, so nothing was deposited.');
  }

  const block = receipt.blockNumber ? Number(BigInt(receipt.blockNumber)) : 0;
  const latest = await getEvmBlockNumber(network);
  const confirmations = block > 0 ? Math.max(1, latest - block + 1) : 1;

  if (token.contractAddress) {
    const contract = token.contractAddress.toLowerCase();
    const target = padAddress(toAddress);
    let raw = ZERO;
    for (const log of receipt.logs || []) {
      if ((log.address || '').toLowerCase() !== contract) continue;
      if ((log.topics?.[0] || '').toLowerCase() !== TRANSFER_TOPIC) continue;
      if ((log.topics?.[2] || '').toLowerCase() !== target) continue;
      if (!log.data || log.data === '0x') continue;
      raw += BigInt(log.data);
    }
    if (raw <= ZERO) {
      throw new Error(`No ${token.symbol} transfer to this wallet was found in that transaction.`);
    }
    return {
      amount: formatUnits(raw, token.decimals || 18),
      raw,
      hash: cleanHash,
      confirmations,
      explorerUrl: explorerUrlFor(network, cleanHash),
      symbol: token.symbol,
    };
  }

  const tx = await rpc<{ to?: string; value?: string } | null>(
    network,
    'eth_getTransactionByHash',
    [cleanHash]
  );
  if (!tx) throw new Error('Transaction details are not available yet. Retry in a moment.');
  if ((tx.to || '').toLowerCase() !== toAddress.toLowerCase()) {
    throw new Error('That transaction was not sent to this wallet address.');
  }
  const raw = tx.value ? BigInt(tx.value) : ZERO;
  if (raw <= ZERO) throw new Error('That transaction carries no native coin value.');

  return {
    amount: formatUnits(raw, 18),
    raw,
    hash: cleanHash,
    confirmations,
    explorerUrl: explorerUrlFor(network, cleanHash),
    symbol: token.symbol,
  };
}

/* --------------------------------- TRON ---------------------------------- */

const TRON_BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function tronBase58ToHex(address: string): string | null {
  let value = BigInt(0);
  for (const char of address) {
    const index = TRON_BASE58.indexOf(char);
    if (index < 0) return null;
    value = value * BigInt(58) + BigInt(index);
  }
  const bytes: number[] = [];
  while (value > BigInt(0)) {
    bytes.unshift(Number(value % BigInt(256)));
    value /= BigInt(256);
  }
  if (bytes.length !== 25 || bytes[0] !== 0x41) return null;
  return bytes
    .slice(0, 21)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function tronPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`https://api.trongrid.io${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`TronGrid returned HTTP ${res.status}.`);
  return (await res.json()) as T;
}

async function tronLatestBlock(): Promise<number> {
  const block = await tronPost<{ block_header?: { raw_data?: { number?: number } } }>(
    '/wallet/getnowblock',
    {}
  );
  return Number(block?.block_header?.raw_data?.number || 0);
}

/**
 * Verify a real TRON (TRX or TRC-20) deposit by transaction id.
 */
export async function verifyTronDeposit(
  network: BlockchainNetwork,
  hash: string,
  toAddress: string,
  token: TokenItem
): Promise<VerifiedDeposit> {
  const cleanHash = hash.trim();
  if (!/^[a-fA-F0-9]{64}$/.test(cleanHash)) {
    throw new Error('Enter a valid TRON transaction id (64 hex characters, no 0x).');
  }

  const ourHex = tronBase58ToHex(toAddress);
  if (!ourHex) throw new Error('This wallet has no valid TRON receiving address.');

  const [tx, info] = await Promise.all([
    tronPost<any>('/wallet/gettransactionbyid', { value: cleanHash }),
    tronPost<any>('/wallet/gettransactioninfobyid', { value: cleanHash }),
  ]);

  if (!tx?.txID) throw new Error('TRON transaction not found yet. Wait for it to be confirmed.');
  if (info?.receipt?.result && info.receipt.result !== 'SUCCESS') {
    throw new Error('That TRON transaction failed on-chain.');
  }
  if (tx?.ret?.[0]?.contractRet && tx.ret[0].contractRet !== 'SUCCESS') {
    throw new Error('That TRON transaction was not successful.');
  }

  const block = Number(info?.blockNumber || tx?.blockNumber || 0);
  const latest = await tronLatestBlock();
  const confirmations = block > 0 && latest > 0 ? Math.max(1, latest - block + 1) : 1;

  const contract = tx?.raw_data?.contract?.[0];
  const value = contract?.parameter?.value || {};
  const explorer = `${(network.explorerUrl || 'https://tronscan.org').replace(/\/$/, '')}/#/transaction/${cleanHash}`;

  if (token.contractAddress) {
    const contractHex = tronBase58ToHex(token.contractAddress);
    const called = String(value.contract_address || '').toLowerCase();
    if (contractHex && called !== contractHex) {
      throw new Error(`That transaction did not call the ${token.symbol} contract.`);
    }
    const data = String(value.data || '').toLowerCase();
    if (!data.startsWith('a9059cbb')) {
      throw new Error('That transaction is not a token transfer.');
    }
    const recipient = data.slice(8 + 24, 8 + 64);
    if (recipient !== ourHex.slice(2)) {
      throw new Error('That token transfer was not sent to this wallet address.');
    }
    const raw = BigInt(`0x${data.slice(8 + 64, 8 + 128)}`);
    if (raw <= ZERO) throw new Error('That transaction transferred no tokens.');
    return {
      amount: formatUnits(raw, token.decimals || 6),
      raw,
      hash: cleanHash,
      confirmations,
      explorerUrl: explorer,
      symbol: token.symbol,
    };
  }

  const toHex = String(value.to_address || '').toLowerCase();
  if (toHex !== ourHex) {
    throw new Error('That transaction was not sent to this wallet address.');
  }
  const raw = BigInt(value.amount || 0);
  if (raw <= ZERO) throw new Error('That transaction carries no TRX value.');
  return {
    amount: formatUnits(raw, 6),
    raw,
    hash: cleanHash,
    confirmations,
    explorerUrl: explorer,
    symbol: 'TRX',
  };
}
