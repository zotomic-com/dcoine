"use client";
import { useState, useEffect } from "react";

declare global {
  interface Window { ethereum?: any; }
}

const CHAINS = [
  { name: "Ethereum", chainId: "0x1", symbol: "ETH" },
  { name: "BNB Chain", chainId: "0x38", symbol: "BNB" },
  { name: "Polygon", chainId: "0x89", symbol: "MATIC" },
  { name: "Arbitrum", chainId: "0xa4b1", symbol: "ETH" },
];

export default function WalletPage() {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<string | null>(null);
  const [balance, setBalance] = useState<string>("0");
  const [error, setError] = useState("");

  const connect = async () => {
    if (!window.ethereum) { setError("No wallet detected. Install MetaMask/Trust/SafePal."); return; }
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
      setAddress(accounts[0]);
      const cid = await window.ethereum.request({ method: "eth_chainId" });
      setChainId(cid);
    } catch (e: any) { setError(e.message || "Connection failed"); }
  };

  const switchChain = async (cid: string) => {
    if (!window.ethereum) return;
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: cid }] });
      setChainId(cid);
    } catch (e: any) { setError(e.message || "Switch failed"); }
  };

  const disconnect = () => { setAddress(null); setBalance("0"); };

  useEffect(() => {
    if (!window.ethereum || !address) return;
    window.ethereum.request({ method: "eth_getBalance", params: [address, "latest"] }).then((b: string) => {
      setBalance((parseInt(b, 16) / 1e18).toFixed(4));
    }).catch(() => {});
  }, [address, chainId]);

  const chain = CHAINS.find((c) => c.chainId === chainId);

  return (
    <main className="min-h-screen p-6 space-y-6">
      <h1 className="text-2xl font-bold">Web3 Wallet</h1>
      {error && <p className="text-sm text-red-400">{error}</p>}

      {!address ? (
        <div className="space-y-3">
          <p className="text-sm text-[#bbcabf]">Connect MetaMask, Trust Wallet, SafePal, or any injected wallet.</p>
          <button onClick={connect} className="w-full rounded-xl bg-[#10B981] py-3 font-semibold text-[#0B0F19]">
            Connect Wallet
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4">
            <div className="text-xs text-[#bbcabf]">Address</div>
            <div className="font-mono text-sm break-all">{address}</div>
            <div className="mt-3 text-xs text-[#bbcabf]">Balance ({chain?.symbol || "ETH"})</div>
            <div className="text-2xl font-bold text-[#4edea3]">{balance}</div>
            <div className="mt-2 text-xs text-[#bbcabf]">Chain: {chain?.name || chainId}</div>
          </div>

          <div className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4 space-y-2">
            <div className="text-sm font-semibold">Switch Chain</div>
            <div className="grid grid-cols-2 gap-2">
              {CHAINS.map((c) => (
                <button key={c.chainId} onClick={() => switchChain(c.chainId)} className={`py-2 rounded-lg text-xs font-bold ${chainId === c.chainId ? "bg-[#10B981] text-[#0B0F19]" : "bg-[#1B2540]"}`}>
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <button onClick={disconnect} className="w-full rounded-xl bg-[#93000a]/30 text-[#ffb4ab] py-3 font-semibold">
            Disconnect
          </button>
        </div>
      )}
    </main>
  );
}