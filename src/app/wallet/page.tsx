"use client";
import { useState, useEffect } from "react";
import { ethers } from "ethers";

const STORAGE_KEY = "dcoine_wallet_pk";
const PIN_KEY = "dcoine_wallet_pin";

const CHAINS = [
  { name: "Ethereum", chainId: 1, symbol: "ETH", rpc: "https://ethereum-rpc.publicnode.com" },
  { name: "BNB Chain", chainId: 56, symbol: "BNB", rpc: "https://bsc-dataseed1.binance.org" },
  { name: "Polygon", chainId: 137, symbol: "MATIC", rpc: "https://polygon-rpc.com" },
];

type Tx = { hash: string; to: string; amount: string; symbol: string; status: string; time: number };

export default function WalletPage() {
  const [address, setAddress] = useState<string | null>(null);
  const [pk, setPk] = useState<string | null>(null);
  const [balance, setBalance] = useState<string>("0");
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"home" | "create" | "import" | "locked">("home");
  const [importKey, setImportKey] = useState("");
  const [chain, setChain] = useState(CHAINS[0]);
  const [mnemonic, setMnemonic] = useState("");
  const [pin, setPin] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [tab, setTab] = useState<"overview" | "send" | "receive" | "tokens" | "history">("overview");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [txs, setTxs] = useState<Tx[]>([]);
  const [tokens, setTokens] = useState<{ symbol: string; address: string }[]>([]);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const storedPin = localStorage.getItem(PIN_KEY);
    if (storedPin) { setMode("locked"); }
    if (stored) {
      try {
        const w = new ethers.Wallet(stored);
        setAddress(w.address);
        setPk(stored);
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (!address || !unlocked && localStorage.getItem(PIN_KEY)) return;
    if (!address) return;
    const provider = new ethers.JsonRpcProvider(chain.rpc);
    provider.getBalance(address).then((b) => setBalance(ethers.formatEther(b))).catch(() => setBalance("0"));
  }, [address, chain, unlocked]);

  const unlock = () => {
    if (pinInput === localStorage.getItem(PIN_KEY)) { setUnlocked(true); setMode("home"); setPinInput(""); }
    else setError("Wrong PIN");
  };

  const setPinFn = () => {
    if (pin.length < 4) { setError("PIN must be 4+ digits"); return; }
    localStorage.setItem(PIN_KEY, pin);
    setUnlocked(true);
    setPin("");
    setError("");
  };

  const createWallet = () => {
    const w = ethers.Wallet.createRandom();
    localStorage.setItem(STORAGE_KEY, w.privateKey);
    setAddress(w.address);
    setPk(w.privateKey);
    setMnemonic(w.mnemonic?.phrase || "");
    setMode("home");
    setUnlocked(true);
  };

  const importWallet = () => {
    try {
      const w = new ethers.Wallet(importKey.trim());
      localStorage.setItem(STORAGE_KEY, w.privateKey);
      setAddress(w.address);
      setPk(w.privateKey);
      setMode("home");
      setUnlocked(true);
    } catch { setError("Invalid private key"); }
  };

  const connectInjected = async () => {
    if (!(window as any).ethereum) { setError("No injected wallet detected."); return; }
    try {
      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const signer = await provider.getSigner();
      setAddress(await signer.getAddress());
      setUnlocked(true);
    } catch (e: any) { setError(e.message || "Connection failed"); }
  };

  const sendTx = async () => {
    if (!pk || !to || !amount) return;
    try {
      const provider = new ethers.JsonRpcProvider(chain.rpc);
      const wallet = new ethers.Wallet(pk, provider);
      const tx = await wallet.sendTransaction({ to, value: ethers.parseEther(amount) });
      setTxs((prev) => [{ hash: tx.hash, to, amount, symbol: chain.symbol, status: "pending", time: Date.now() }, ...prev]);
      await tx.wait();
      setTxs((prev) => prev.map((t) => t.hash === tx.hash ? { ...t, status: "confirmed" } : t));
      setTo(""); setAmount("");
    } catch (e: any) { setError(e.message || "Send failed"); }
  };

  const disconnect = () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(PIN_KEY);
    setAddress(null); setPk(null); setMnemonic(""); setUnlocked(false); setMode("home");
  };

  // Locked screen
  if (mode === "locked") {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-4 rounded-2xl border border-[#1E293B] bg-[#131B2E] p-8">
          <h1 className="text-2xl font-bold">Wallet Locked</h1>
          <p className="text-sm text-[#bbcabf]">Enter PIN to unlock.</p>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <input type="password" value={pinInput} onChange={(e) => setPinInput(e.target.value)} placeholder="PIN" className="w-full rounded bg-[#0a0e18] border border-[#1E293B] p-3" />
          <button onClick={unlock} className="w-full rounded-xl bg-[#10B981] py-3 font-semibold text-[#0B0F19]">Unlock</button>
        </div>
      </main>
    );
  }

  if (mode === "create") {
    return (
      <main className="min-h-screen p-6 space-y-4">
        <h1 className="text-2xl font-bold">Create Wallet</h1>
        <p className="text-sm text-[#bbcabf]">Generates a new wallet locally.</p>
        <button onClick={createWallet} className="w-full rounded-xl bg-[#10B981] py-3 font-semibold text-[#0B0F19]">Generate</button>
        <button onClick={() => setMode("home")} className="w-full rounded-xl bg-[#1B2540] py-3 font-semibold">Cancel</button>
      </main>
    );
  }

  if (mode === "import") {
    return (
      <main className="min-h-screen p-6 space-y-4">
        <h1 className="text-2xl font-bold">Import Wallet</h1>
        <input value={importKey} onChange={(e) => setImportKey(e.target.value)} placeholder="0x... private key" className="w-full rounded bg-[#0a0e18] border border-[#1E293B] p-3 font-mono text-xs" />
        <button onClick={importWallet} className="w-full rounded-xl bg-[#10B981] py-3 font-semibold text-[#0B0F19]">Import</button>
        <button onClick={() => setMode("home")} className="w-full rounded-xl bg-[#1B2540] py-3 font-semibold">Cancel</button>
      </main>
    );
  }

  if (!address) {
    return (
      <main className="min-h-screen p-6 space-y-4">
        <h1 className="text-2xl font-bold">Web3 Wallet</h1>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button onClick={() => setMode("create")} className="w-full rounded-xl bg-[#10B981] py-3 font-semibold text-[#0B0F19]">Create New Wallet</button>
        <button onClick={() => setMode("import")} className="w-full rounded-xl bg-[#1B2540] py-3 font-semibold">Import Private Key</button>
        <button onClick={connectInjected} className="w-full rounded-xl bg-[#1B2540] py-3 font-semibold">Connect MetaMask / Trust / SafePal</button>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-6 space-y-4 pb-24">
      <h1 className="text-2xl font-bold">Wallet</h1>
      {error && <p className="text-sm text-red-400">{error}</p>}

      <div className="flex gap-2 overflow-x-auto">
        {(["overview", "send", "receive", "tokens", "history"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${tab === t ? "bg-[#10B981] text-[#0B0F19]" : "bg-[#1B2540]"}`}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#131B2E] p-4 space-y-3">
          <div className="text-xs text-[#bbcabf]">Address</div>
          <div className="font-mono text-sm break-all">{address}</div>
          <div>
            <label className="text-xs text-[#bbcabf]">Chain</label>
            <select value={chain.chainId} onChange={(e) => setChain(CHAINS.find((c) => c.chainId === Number(e.target.value))!)} className="w-full mt-1 rounded bg-[#0a0e18] border border-[#1E293B] p-2">
              {CHAINS.map((c) => <option key={c.chainId} value={c.chainId}>{c.name}</option>)}
            </select>
          </div>
          <div className="text-xs text-[#bbcabf]">Balance ({chain.symbol})</div>
          <div className="text-2xl font-bold text-[#4edea3]">{balance}</div>
          {!localStorage.getItem(PIN_KEY) && (
            <div className="space-y-2 pt-2 border-t border-[#1E293B]">
              <div className="text-xs text-[#bbcabf]">Set a PIN to lock wallet</div>
              <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" className="w-full rounded bg-[#0a0e18] border border-[#1E293B] p-2" />
              <button onClick={setPinFn} className="w-full rounded-xl bg-[#10B981] py-2 font-semibold text-[#0B0F19]">Set PIN</button>
            </div>
          )}
          {pk && (
            <details className="pt-2 border-t border-[#1E293B]">
              <summary className="text-xs text-[#bbcabf] cursor-pointer">Backup (private key)</summary>
              <div className="font-mono text-[10px] break-all bg-[#0a0e18] p-2 rounded mt-1">{pk}</div>
              {mnemonic && <div className="font-mono text-[10px] break-all bg-[#0a0e18] p-2 rounded mt-1">{mnemonic}</div>}
            </details>
          )}
          <button onClick={disconnect} className="w-full rounded-xl bg-[#93000a]/30 text-[#ffb4ab] py-3 font-semibold">Disconnect / Remove</button>
        </div>
      )}

      {tab === "send" && (
        <div className="space-y-3">
          <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="Recipient address (0x...)" className="w-full rounded bg-[#0a0e18] border border-[#1E293B] p-3 font-mono text-xs" />
          <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`Amount (${chain.symbol})`} className="w-full rounded bg-[#0a0e18] border border-[#1E293B] p-3" />
          <button onClick={sendTx} className="w-full rounded-xl bg-[#10B981] py-3 font-semibold text-[#0B0F19]">Send</button>
          <p className="text-xs text-[#bbcabf]">Gas fee estimated automatically by the network.</p>
        </div>
      )}

      {tab === "receive" && (
        <div className="space-y-3 text-center">
          <div className="text-xs text-[#bbcabf]">Receive address</div>
          <div className="font-mono text-sm break-all bg-[#0a0e18] p-3 rounded">{address}</div>
          <p className="text-xs text-[#bbcabf]">Share this address to receive {chain.symbol}.</p>
        </div>
      )}

      {tab === "tokens" && (
        <div className="space-y-3">
          <p className="text-sm text-[#bbcabf]">Custom token management coming soon.</p>
          <div className="rounded-xl bg-[#131B2E] p-3 text-xs">Native: {chain.symbol} — {balance}</div>
        </div>
      )}

      {tab === "history" && (
        <div className="space-y-2">
          {txs.length === 0 && <p className="text-sm text-[#bbcabf]">No transactions yet.</p>}
          {txs.map((t) => (
            <div key={t.hash} className="rounded-xl bg-[#131B2E] p-3 text-xs space-y-1">
              <div className="flex justify-between"><span className="font-semibold">{t.amount} {t.symbol}</span><span className={t.status === "confirmed" ? "text-[#4edea3]" : "text-[#bbcabf]"}>{t.status}</span></div>
              <div className="text-[#bbcabf] truncate">To: {t.to}</div>
              <div className="text-[#bbcabf] truncate">Tx: {t.hash}</div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}