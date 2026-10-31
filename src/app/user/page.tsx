"use client";

import { useState, useEffect } from "react";
import AppHeader from "@/components/AppHeader";
import BottomNav from "@/components/BottomNav";
import { store, User } from "@/lib/store";
import Link from "next/link";
import {
  CheckCircle2,
  Pickaxe,
  Flame,
  Newspaper,
  Copy,
  Check,
  Share2,
  Wallet,
  ArrowRight,
  LogOut,
} from "lucide-react";

export default function UserDashboard() {
  const [user, setUser] = useState<User>(() => store.getCurrentUser());
  const [copied, setCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "referrals" | "wallet">("overview");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    const unsub = store.subscribe(() => {
      setUser(store.getCurrentUser());
    });
    return unsub;
  }, []);

  const referralUrl = typeof window !== "undefined"
    ? `${window.location.origin}/register?ref=${user.referralCode}`
    : `https://dcoine.app/register?ref=${user.referralCode}`;

  const copyReferral = () => {
    navigator.clipboard?.writeText(referralUrl);
    setCopied(true);
    showToast("Referral link copied to clipboard!");
    setTimeout(() => setCopied(false), 2500);
  };

  const shareReferral = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Join D Coin Network",
          text: `Mine DC on your mobile browser with zero battery drain! Use my sponsor code: ${user.referralCode}`,
          url: referralUrl,
        });
      } catch {
        copyReferral();
      }
    } else {
      copyReferral();
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#0f131d] text-[#dfe2f1] font-sans">
      <AppHeader />

      {/* Toast */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-primary text-[#003824] font-bold text-xs shadow-lg animate-bounce flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      <main className="flex-1 w-full max-w-md mx-auto pt-20 pb-28 px-4 flex flex-col gap-4">
        {/* User Profile Header Card */}
        <section className="relative overflow-hidden rounded-2xl bg-[#131b2e] border border-[#1e293b] p-5 shadow-xl">
          <div className="absolute top-0 right-0 w-40 h-40 bg-primary/10 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-center gap-3.5 mb-4">
            <div className="relative w-12 h-12 rounded-2xl bg-[#1c1f2a] border border-primary/30 flex items-center justify-center text-primary text-xl font-bold">
              {user.email.slice(0, 2).toUpperCase()}
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#dfe2f1] truncate">
                  {user.email}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 text-[10px] font-bold uppercase">
                  {user.role}
                </span>
              </div>
              <span className="text-xs text-[#94a3b8] font-mono mt-0.5">
                Node ID: {user.id}
              </span>
            </div>
          </div>

          {/* Segmented Control Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0a0e18] border border-[#1e293b]">
            <button
              onClick={() => setActiveTab("overview")}
              type="button"
              className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "overview"
                  ? "bg-[#1b2540] text-primary border border-primary/30"
                  : "text-[#94a3b8] hover:text-[#dfe2f1]"
              }`}
            >
              Vault
            </button>
            <button
              onClick={() => setActiveTab("referrals")}
              type="button"
              className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "referrals"
                  ? "bg-[#1b2540] text-primary border border-primary/30"
                  : "text-[#94a3b8] hover:text-[#dfe2f1]"
              }`}
            >
              Referrals
            </button>
            <button
              onClick={() => setActiveTab("wallet")}
              type="button"
              className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === "wallet"
                  ? "bg-[#1b2540] text-primary border border-primary/30"
                  : "text-[#94a3b8] hover:text-[#dfe2f1]"
              }`}
            >
              Web3
            </button>
          </div>
        </section>

        {/* Tab 1: Vault Overview */}
        {activeTab === "overview" && (
          <>
            <section className="flex flex-col p-5 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-md gap-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                Off-Chain DC Balance
              </span>
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-3xl font-extrabold text-primary tabular-nums">
                  {user.balance.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DC
                </span>
                <span className="text-xs font-mono text-secondary">≈ ${(user.balance * 0.12).toFixed(2)} USD</span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1e293b]">
                <div className="p-2.5 rounded-xl bg-[#1c1f2a]">
                  <span className="text-[10px] text-[#94a3b8] block">Mining Yields</span>
                  <span className="font-mono text-sm font-bold text-[#dfe2f1]">
                    {(user.balance * 0.75).toFixed(2)} DC
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-[#1c1f2a]">
                  <span className="text-[10px] text-[#94a3b8] block">Referral Rewards</span>
                  <span className="font-mono text-sm font-bold text-tertiary">
                    {(user.balance * 0.25).toFixed(2)} DC
                  </span>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <Link
                  href="/"
                  className="flex-1 h-11 rounded-xl bg-primary text-[#003824] font-bold text-xs flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(78,222,163,0.3)] active:scale-95 transition-all"
                >
                  <Pickaxe className="w-4 h-4" />
                  <span>Go to Mining Hub</span>
                </Link>
                <Link
                  href="/wallet"
                  className="px-4 h-11 rounded-xl bg-[#1b2540] hover:bg-[#262a35] text-xs font-bold text-secondary border border-secondary/30 active:scale-95 transition-all flex items-center justify-center"
                >
                  Manage Wallet
                </Link>
              </div>
            </section>

            {/* Streak & Telemetry Card */}
            <section className="flex items-center justify-between p-4 rounded-2xl bg-[#131b2e] border border-[#1e293b]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  <Flame className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-bold text-[#dfe2f1] block">
                    {user.streakDays}-Day Mining Streak
                  </span>
                  <span className="text-[11px] text-[#94a3b8]">
                    Active validator (+15% hashrate bonus)
                  </span>
                </div>
              </div>
              <span className="font-mono text-sm font-bold text-primary">Active</span>
            </section>
          </>
        )}

        {/* Tab 2: Referrals Gate & Network */}
        {activeTab === "referrals" && (
          <section className="flex flex-col p-5 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-md gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#dfe2f1]">
                Referral Network Gate
              </h3>
              <p className="text-xs text-[#94a3b8] mt-1 leading-relaxed">
                Invite fellow miners with your unique sponsor code. Both you and your invited peer receive +15 DC rewards and a permanent +0.25 DC/h multiplier boost.
              </p>
            </div>

            {/* Referral Code Box */}
            <div className="p-3.5 rounded-xl bg-[#0a0e18] border border-[#1e293b] flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-[10px] text-[#94a3b8] uppercase font-bold">
                  Your Sponsor Code
                </span>
                <span className="font-mono text-base font-extrabold text-primary tracking-wider">
                  {user.referralCode}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={copyReferral}
                  type="button"
                  className="px-3 py-1.5 rounded-lg bg-[#1b2540] hover:bg-[#262a35] text-xs font-bold text-primary border border-primary/30 active:scale-95 transition-all flex items-center gap-1"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  onClick={shareReferral}
                  type="button"
                  className="px-3 py-1.5 rounded-lg bg-primary text-[#003824] text-xs font-bold active:scale-95 transition-all shadow-[0_0_12px_rgba(78,222,163,0.3)] flex items-center gap-1"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              </div>
            </div>

            {/* Referral Stats Matrix */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-xl bg-[#1c1f2a]">
                <span className="text-[10px] text-[#94a3b8]">Invited Miners</span>
                <span className="font-mono text-lg font-bold text-[#dfe2f1] block mt-0.5">
                  6 Peers
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#1c1f2a]">
                <span className="text-[10px] text-[#94a3b8]">Bonus Earned</span>
                <span className="font-mono text-lg font-bold text-tertiary block mt-0.5">
                  +90.00 DC
                </span>
              </div>
            </div>

            {/* List of Referred Miners */}
            <div className="space-y-2 pt-2 border-t border-[#1e293b]">
              <span className="text-[11px] font-bold text-[#94a3b8] uppercase">
                Active Node Network
              </span>
              {[
                { email: "miner-sol@peer.io", rate: "+1.25 DC/h", status: "Mining Active" },
                { email: "crypto-dev@nodes.net", rate: "+1.50 DC/h", status: "Mining Active" },
                { email: "alex.d@web3.org", rate: "+0.50 DC/h", status: "Standby" },
              ].map((peer, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-[#0f131d] border border-[#1e293b] flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-primary" />
                    <span className="font-medium text-[#dfe2f1]">{peer.email}</span>
                  </div>
                  <span className="font-mono text-primary font-bold">{peer.rate}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab 3: Web3 Wallet Manager */}
        {activeTab === "wallet" && (
          <section className="flex flex-col p-5 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-md gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#dfe2f1]">
                Web3 Wallet Integration
              </h3>
              <p className="text-xs text-[#94a3b8] mt-1 leading-relaxed">
                Connect your decentralized Ethereum/EVM wallet to claim airdrops and bridge off-chain DC rewards to on-chain tokens.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#0a0e18] border border-[#1e293b] flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#94a3b8]">Connection Status</span>
                <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  {user.walletAddress ? "Connected" : "Disconnected"}
                </span>
              </div>

              {user.walletAddress ? (
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] text-[#94a3b8]">Address:</span>
                  <span className="font-mono text-xs text-[#dfe2f1] break-all bg-[#1c1f2a] p-2 rounded-lg border border-[#1e293b]">
                    {user.walletAddress}
                  </span>
                  <div className="flex gap-2 pt-1">
                    <Link
                      href="/wallet"
                      className="flex-1 py-2 rounded-lg bg-primary text-[#003824] text-xs font-bold text-center active:scale-95 transition"
                    >
                      Open Full Wallet
                    </Link>
                    <button
                      onClick={() => {
                        store.connectWallet("");
                        showToast("Wallet disconnected.");
                      }}
                      type="button"
                      className="px-3 py-2 rounded-lg bg-error/15 text-error text-xs font-bold border border-error/30 hover:bg-error/25 transition"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => {
                    const mockAddr = "0x71C" + Math.random().toString(16).substring(2, 37);
                    store.connectWallet(mockAddr);
                    showToast("Connected to Web3 Wallet!");
                  }}
                  type="button"
                  className="w-full h-11 rounded-xl bg-primary text-[#003824] font-bold text-xs flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(78,222,163,0.3)] active:scale-95 transition-all"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Connect Web3 Wallet (MetaMask)</span>
                </button>
              )}
            </div>
          </section>
        )}

        {/* Curated Crypto News Integration Widget */}
        <section className="flex flex-col p-4 rounded-2xl bg-[#131b2e] border border-[#1e293b] gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#dfe2f1] flex items-center gap-1.5">
              <Newspaper className="w-4 h-4 text-primary" />
              <span>Top Crypto News</span>
            </span>
            <Link href="/news" className="text-xs font-bold text-primary hover:underline flex items-center gap-0.5">
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <Link
            href="/news"
            className="p-3 rounded-xl bg-[#0f131d] border border-[#1e293b] hover:border-primary/30 transition-all flex flex-col gap-1"
          >
            <span className="text-xs font-bold text-[#dfe2f1] line-clamp-1">
              Bitcoin Surges Past Key Resistance as Global Mining Hashrate Hits Record High
            </span>
            <span className="text-[10px] text-[#94a3b8] flex items-center gap-2">
              <span className="text-primary font-semibold">Google News</span> • 15m ago
            </span>
          </Link>
        </section>
      </main>

      <div className="px-4">
        <button onClick={() => { store.setCurrentUserId("user-1"); window.location.href = "/login"; }} className="w-full h-11 rounded-xl bg-[#93000a]/30 text-[#ffb4ab] font-bold flex items-center justify-center gap-2">
          <LogOut className="w-4 h-4" /> Logout
        </button>
      </div>

      <BottomNav />
    </div>
  );
}