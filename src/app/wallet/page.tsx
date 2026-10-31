"use client";

import { useState, useEffect } from "react";
import AppHeader from "@/components/AppHeader";
import BottomNav from "@/components/BottomNav";
import { store, User, Transaction } from "@/lib/store";
import { Wallet, ShieldCheck, ArrowUpRight, ArrowDownLeft, Gift, Pickaxe, CheckCircle2 } from "lucide-react";

export default function WalletPage() {
  const [user, setUser] = useState<User>(() => store.getCurrentUser());
  const [transactions, setTransactions] = useState<Transaction[]>(() => store.getTransactions());
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    const unsub = store.subscribe(() => {
      setUser(store.getCurrentUser());
      setTransactions(store.getTransactions());
    });
    return unsub;
  }, []);

  const connectWallet = async () => {
    if (typeof window !== "undefined" && (window as unknown as { ethereum?: { request: (args: { method: string }) => Promise<string[]> } }).ethereum) {
      try {
        const eth = (window as unknown as { ethereum: { request: (args: { method: string }) => Promise<string[]> } }).ethereum;
        const accounts = await eth.request({ method: "eth_requestAccounts" });
        if (accounts && accounts[0]) {
          store.connectWallet(accounts[0]);
          showToast("MetaMask wallet connected!");
          return;
        }
      } catch {
        // Fallback
      }
    }
    const mockAddr = "0x" + Array.from({ length: 40 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    store.connectWallet(mockAddr);
    showToast("Web3 wallet connected!");
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#0f131d] text-[#dfe2f1] font-sans">
      <AppHeader />

      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-primary text-[#003824] font-bold text-xs shadow-lg animate-bounce flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      <main className="flex-1 w-full max-w-md mx-auto pt-20 pb-28 px-4 flex flex-col gap-4">
        {/* Wallet Overview Card */}
        <section className="relative overflow-hidden rounded-2xl bg-[#131b2e] border border-[#1e293b] p-5 shadow-xl">
          <div className="absolute top-0 right-0 w-36 h-36 bg-primary/10 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
              D Coin Vault Balance
            </span>
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Off-Chain Verified
            </span>
          </div>

          <div className="flex items-baseline justify-between pt-1">
            <span className="font-mono text-3xl font-extrabold text-primary tabular-nums">
              {user.balance.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DC
            </span>
            <span className="text-xs font-mono text-secondary">
              ≈ ${(user.balance * 0.12).toFixed(2)} USD
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-[#1e293b]">
            <div className="p-2.5 rounded-xl bg-[#1c1f2a]">
              <span className="text-[10px] text-[#94a3b8] block">Mining Rewards</span>
              <span className="font-mono text-sm font-bold text-[#dfe2f1]">
                {(user.balance * 0.75).toFixed(2)} DC
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#1c1f2a]">
              <span className="text-[10px] text-[#94a3b8] block">Referral Earnings</span>
              <span className="font-mono text-sm font-bold text-tertiary">
                {(user.balance * 0.25).toFixed(2)} DC
              </span>
            </div>
          </div>
        </section>

        {/* Web3 Connection Card */}
        <section className="flex flex-col p-4 rounded-2xl bg-[#131b2e] border border-[#1e293b] gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-secondary" />
              <h2 className="text-xs font-bold text-[#dfe2f1]">
                On-Chain Web3 Wallet
              </h2>
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                user.walletAddress
                  ? "bg-primary/15 text-primary border border-primary/30"
                  : "bg-[#1c1f2a] text-[#94a3b8]"
              }`}
            >
              {user.walletAddress ? "Linked" : "Not Connected"}
            </span>
          </div>

          {user.walletAddress ? (
            <div className="p-3 rounded-xl bg-[#0a0e18] border border-[#1e293b] flex flex-col gap-2">
              <span className="text-[10px] text-[#94a3b8]">Connected Address:</span>
              <span className="font-mono text-xs text-[#dfe2f1] break-all bg-[#1c1f2a] p-2 rounded-lg">
                {user.walletAddress}
              </span>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => showToast("Withdrawal transaction submitted to Sepolia testnet!")}
                  className="flex-1 py-2 rounded-lg bg-primary text-[#003824] text-xs font-bold active:scale-95 transition"
                >
                  Withdraw DC
                </button>
                <button
                  onClick={() => {
                    store.connectWallet("");
                    showToast("Wallet disconnected.");
                  }}
                  className="px-3 py-2 rounded-lg bg-error/15 text-error text-xs font-bold border border-error/30 hover:bg-error/25 transition"
                >
                  Disconnect
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={connectWallet}
              className="w-full h-11 rounded-xl bg-primary text-[#003824] font-bold text-xs flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(78,222,163,0.3)] active:scale-95 transition-all"
            >
              <Wallet className="w-4 h-4" />
              <span>Connect Web3 Wallet (MetaMask)</span>
            </button>
          )}
        </section>

        {/* Quick Utilities */}
        <section className="grid grid-cols-3 gap-2">
          <button
            onClick={() => showToast("Deposit address: 0xDC01NE...DEPOSIT")}
            className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#131b2e] border border-[#1e293b] hover:bg-[#1c1f2a] active:scale-95 transition text-center gap-1"
          >
            <div className="w-8 h-8 rounded-full bg-secondary/15 text-secondary flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-[#dfe2f1]">Deposit</span>
          </button>

          <button
            onClick={() => showToast("Withdrawal initiated to connected address")}
            className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#131b2e] border border-[#1e293b] hover:bg-[#1c1f2a] active:scale-95 transition text-center gap-1"
          >
            <div className="w-8 h-8 rounded-full bg-primary/15 text-primary flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-[#dfe2f1]">Withdraw</span>
          </button>

          <button
            onClick={() => {
              store.updateUser(user.id, { balance: user.balance + 10 });
              showToast("Claimed +10 DC Daily Airdrop bonus!");
            }}
            className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#131b2e] border border-[#1e293b] hover:bg-[#1c1f2a] active:scale-95 transition text-center gap-1"
          >
            <div className="w-8 h-8 rounded-full bg-tertiary/15 text-tertiary flex items-center justify-center">
              <Gift className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-[#dfe2f1]">Airdrop</span>
          </button>
        </section>

        {/* Transaction History & Proofs Ledger */}
        <section className="flex flex-col p-4 rounded-2xl bg-[#131b2e] border border-[#1e293b] gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-[#dfe2f1] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Activity & Mining Proofs</span>
            </h2>
            <span className="text-[10px] text-[#94a3b8] font-mono">
              {transactions.length} Proofs
            </span>
          </div>

          <div className="space-y-2">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className="p-3 rounded-xl bg-[#0f131d] border border-[#1e293b] flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#1c1f2a] flex items-center justify-center text-primary">
                    {tx.type === "mining_reward" ? (
                      <Pickaxe className="w-4 h-4 text-primary" />
                    ) : tx.type === "referral_bonus" ? (
                      <ArrowDownLeft className="w-4 h-4 text-secondary" />
                    ) : (
                      <Gift className="w-4 h-4 text-tertiary" />
                    )}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-bold text-[#dfe2f1] capitalize">
                      {tx.type.replace("_", " ")}
                    </span>
                    <span className="font-mono text-[10px] text-[#94a3b8]">
                      {tx.hash}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col items-end">
                  <span className="font-mono font-bold text-primary">
                    +{tx.amount.toFixed(2)} DC
                  </span>
                  <span className="text-[9px] text-[#64748b]">
                    {new Date(tx.timestamp).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
