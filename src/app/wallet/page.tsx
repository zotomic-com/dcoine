"use client";
import { useState, useEffect } from "react";
import { ethers } from "ethers";

const STORAGE_KEY = "dcoine_wallet_pk";

const CHAINS = [
  { name: "Ethereum", chainId: 1, symbol: "ETH", rpc: "https://ethereum-rpc.publicnode.com" },
  { name: "BNB Chain", chainId: 56, symbol: "BNB", rpc: "https://bsc-dataseed1.binance.org" },
  { name: "Polygon", chainId: 137, symbol: "MATIC", rpc: "https://polygon-rpc.com" },
];

export default function WalletPage() {
  const [address, setAddress] = useState<string | null>(null);
  const [pk, setPk] = useState<string | null>(null);
  const [balance, setBalance] = useState<string>("0");
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"home" | "create" | "import">("home");
  const [importKey, setImportKey] = useState("");
  const [chain, setChain] = useState(CHAINS[0]);
  const [mnemonic, setMnemonic] = useState("");

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const w = new ethers.Wallet(stored);
        setAddress(w.address);
        setPk(stored);
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (!address) return;
    const provider = new ethers.JsonRpcProvider(chain.rpc);
    provider.getBalance(address).then((b) => {
      setBalance(ethers.formatEther(b));
    }).catch(() => setBalance("0"));
  }, [address, chain]);

  const createWallet = () => {
    const w = ethers.Wallet.createRandom();
    localStorage.setItem(STORAGE_KEY, w.privateKey);
    setAddress(w.address);
    setPk(w.privateKey);
    setMnemonic(w.mnemonic?.phrase || "");
    setMode("home");
  };

  const importWallet = () => {
    try {
      const w = new ethers.Wallet(importKey.trim());
      localStorage.setItem(STORAGE_KEY, w.privateKey);
      setAddress(w.address);
      setPk(w.privateKey);
      setMode("home");
    } catch { setError("Invalid private key"); }
  };

  const connectInjected = async () => {
    if (!(window as any).ethereum) { setError("No injected wallet detected. Install MetaMask/Trust/SafePal."); return; }
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();
      setAddress(await signer.getAddress());
    } catch (e: any) { setError(e.message || "Connection failed"); }
  };

  const disconnect = () => {
    localStorage.removeItem(STORAGE_KEY);
    setAddress(null);
    setPk(null);
    setMnemonic("");
  };

  return (
    <main className="min-h-screen p-6 space-y-6">
      <h1 className="text-2xl font-bold">Web3 Wallet</h1>
      {error && <p className="text-sm text-red-400">{error}</p>}

      {mode === "create" && (
        <div className="space-y-3">
          <p className="text-sm text-[#bbcabf]">This generates a new wallet locally. Back up your private key / seed phrase.</p>
          <button onClick={createWallet} className="w-full rounded-xl bg-[#10B981] py-3 font-semibold text-[#0B0F19]">Generate Wallet</button>
          <button onClick={() => setMode("home")} className="w-full rounded-xl bg-[#1B2540] py-3 font-semibold">Cancel</button>
        </div>
      )}

      {mode === "import" && (
        <div className="space-y-3">
          <input value={importKey} onChange={(e) => setImportKey(e.target.value)} placeholder="0x... private key" className="w-full rounded bg-[#0a0e18] border border-[#1E293B] p-3 font-mono text-xs" />
          <button onClick={importWallet} className="w-full rounded-xl bg-[#10B981] py-3 font-semibold text-[#0B0F19]">Import Wallet</button>
          <button onClick={() => setMode("home")} className="w-full rounded-xl bg-[#1B2540] py-3 font-semibold">Cancel</button>
        </div>
      )}

      {mode === "home" && !address && (
        <div className="space-y-3">
          <button onClick={() => setMode("create")} className="w-full rounded-xl bg-[#10B981] py-3 font-semibold text-[#0B0F19]">Create New Wallet</button>
          <button onClick={() => setMode("import")} className="w-full rounded-xl bg-[#1B2540] py-3 font-semibold">Import Private Key</button>
          <button onClick={connectInjected} className="w-full rounded-xl bg-[#1B2540] py-3 font-semibold">Connect MetaMask / Trust / SafePal</button>
        </div>
      )}

      {mode === "home" && address && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4">
            <div className="text-xs text-[#bbcabf]">Address</div>
            <div className="font-mono text-sm break-all">{address}</div>
            <div className="mt-3">
              <label className="text-xs text-[#bbcabf]">Chain</label>
              <select value={chain.chainId} onChange={(e) => setChain(CHAINS.find((c) => c.chainId === Number(e.target.value))!)} className="w-full mt-1 rounded bg-[#0a0e18] border border-[#1E293B] p-2">
                {CHAINS.map((c) => <option key={c.chainId} value={c.chainId}>{c.name}</option>)}
              </select>
            </div>
            <div className="mt-3 text-xs text-[#bbcabf]">Balance ({chain.symbol})</div>
            <div className="text-2xl font-bold text-[#4edea3]">{balance}</div>
            {pk && (
              <div className="mt-3">
                <div className="text-xs text-[#bbcabf]">Private Key (keep secret)</div>
                <div className="font-mono text-[10px] break-all bg-[#0a0e18] p-2 rounded">{pk}</div>
              </div>
            )}
            {mnemonic && (
              <div className="mt-3">
                <div className="text-xs text-[#bbcabf]">Seed Phrase (keep secret)</div>
                <div className="font-mono text-[10px] break-all bg-[#0a0e18] p-2 rounded">{mnemonic}</div>
              </div>
            )}
          </div>
          <button onClick={disconnect} className="w-full rounded-xl bg-[#93000a]/30 text-[#ffb4ab] py-3 font-semibold">Disconnect / Remove</button>
        </div>
      )}
    </main>
  );
}