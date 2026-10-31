"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import AppHeader from "@/components/AppHeader";
import BottomNav from "@/components/BottomNav";
import { store, MiningState, Transaction } from "@/lib/store";
import {
  Smartphone,
  ArrowRight,
  Zap,
  Play,
  Coins,
  Clock,
  ShieldCheck,
  Gauge,
  Users,
  Flame,
  Radio,
  Rocket,
  FileText,
  Activity,
  Cpu,
  ChevronRight,
  CheckCircle2,
  X,
} from "lucide-react";

const SESSION_TOTAL_SECONDS = 24 * 3600;

export default function Home() {
  const [miningState, setMiningState] = useState<MiningState>(() => store.getMiningState());
  const [remainingSeconds, setRemainingSeconds] = useState<number>(SESSION_TOTAL_SECONDS);
  const [sessionYield, setSessionYield] = useState<number>(23.40);
  const [blockHeight, setBlockHeight] = useState<number>(1482910);
  const [pwaInstalled, setPwaInstalled] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [boostActive, setBoostActive] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>(() => store.getTransactions());

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    const unsub = store.subscribe(() => {
      setMiningState(store.getMiningState());
      setTransactions(store.getTransactions());
    });

    return () => {
      unsub();
    };
  }, []);

  // Countdown and Mining Simulation Engine
  useEffect(() => {
    const timer = setInterval(() => {
      const state = store.getMiningState();
      if (!state.running || !state.startTime) {
        setRemainingSeconds(SESSION_TOTAL_SECONDS);
        return;
      }

      const elapsedSec = Math.floor((Date.now() - state.startTime) / 1000);
      const left = Math.max(0, SESSION_TOTAL_SECONDS - (elapsedSec % SESSION_TOTAL_SECONDS));
      setRemainingSeconds(left);

      // Calculate accrued yield
      const ratePerHour = state.baseRatePerHour * state.currentMultiplier * (boostActive ? 1.5 : 1.0);
      const earned = Math.round((elapsedSec * (ratePerHour / 3600)) * 100) / 100;
      setSessionYield(earned);

      // Increment block height slowly
      if (Math.random() > 0.6) {
        setBlockHeight((h) => h + 1);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [boostActive]);

  const handleToggleMining = () => {
    if (miningState.running) {
      store.pauseMining();
      showToast("Mining node paused.");
    } else {
      store.startMining();
      showToast("Mining node activated! Hashes syncing...");
    }
  };

  const handleClaimReward = () => {
    const claimed = store.claimSessionReward();
    setSessionYield(0);
    showToast(`Claimed +${claimed.toFixed(2)} DC to your vault!`);
  };

  const handleInstallPwa = async () => {
    if (window.deferredPrompt) {
      window.deferredPrompt.prompt();
      const choice = await window.deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setPwaInstalled(true);
        showToast("D Coin App installed successfully!");
      }
      window.deferredPrompt = null;
    } else {
      setPwaInstalled(true);
      showToast("To install, tap Share & 'Add to Home Screen' in browser");
    }
  };

  const hours = String(Math.floor(remainingSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(remainingSeconds % 60).padStart(2, "0");

  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round(((SESSION_TOTAL_SECONDS - remainingSeconds) / SESSION_TOTAL_SECONDS) * 100))
  );

  const circumference = 263.89;
  const strokeDashoffset = circumference - (circumference * progressPercent) / 100;

  return (
    <div className="flex flex-col min-h-screen bg-[#0f131d] text-[#dfe2f1] font-sans">
      <AppHeader />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-primary text-[#003824] font-bold text-xs shadow-lg animate-bounce flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      <main className="flex-1 w-full max-w-md mx-auto pt-20 pb-28 px-4 flex flex-col gap-4">
        {/* PWA Install Banner Notice */}
        {!pwaInstalled && (
          <section className="relative overflow-hidden rounded-2xl bg-[#131b2e] border border-[#1e293b] p-3 shadow-md">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1c1f2a] text-primary border border-primary/20">
                  <Smartphone className="w-5 h-5 text-primary" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-bold text-[#dfe2f1] truncate">
                    Install D Coin Web App
                  </span>
                  <span className="text-[11px] text-[#94a3b8] truncate">
                    Enable zero-battery hashrate alerts
                  </span>
                </div>
              </div>
              <button
                onClick={handleInstallPwa}
                className="shrink-0 h-8 px-3 rounded-lg bg-[#1b2540] hover:bg-[#262a35] text-primary hover:border-primary/40 border border-[#1e293b] active:scale-95 transition-all flex items-center gap-1.5 text-xs font-bold"
                type="button"
              >
                <span>Install</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        )}

        {/* Central Mining Core & Countdown Ring Widget */}
        <section className="relative flex flex-col items-center justify-center rounded-2xl bg-[#131b2e] border border-[#1e293b] py-6 px-4 shadow-xl overflow-hidden">
          {/* Atmospheric background glow */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full bg-primary/10 blur-3xl pointer-events-none" />

          {/* Active Status Chip Tag */}
          <div className="relative z-10 mb-4 flex items-center gap-2 rounded-full bg-primary/10 border border-primary/30 px-3 py-1 shadow-[0_0_16px_-4px_rgba(16,185,129,0.3)]">
            <div
              className={`h-2 w-2 rounded-full ${
                miningState.running ? "bg-primary animate-pulse" : "bg-[#64748b]"
              }`}
            />
            <span className="text-[11px] font-bold text-primary uppercase tracking-wider">
              {miningState.running
                ? `Mining Active • ${(
                    miningState.baseRatePerHour *
                    miningState.currentMultiplier *
                    (boostActive ? 1.5 : 1.0)
                  ).toFixed(2)} DC/hr`
                : "Mining Suspended • Standby"}
            </span>
          </div>

          {/* Radial Progress Ring & Center Telemetry */}
          <div className="relative z-10 flex items-center justify-center w-56 h-56">
            <svg className="w-full h-full -rotate-90 transform" viewBox="0 0 100 100">
              <circle
                className="text-[#1c1f2a]"
                cx="50"
                cy="50"
                fill="transparent"
                r="42"
                stroke="currentColor"
                strokeWidth="6"
              />
              <circle
                className="text-primary transition-all duration-1000"
                cx="50"
                cy="50"
                fill="transparent"
                r="42"
                stroke="currentColor"
                strokeDasharray="263.89"
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                strokeWidth="6"
                style={{
                  filter: "drop-shadow(0 0 6px rgba(78, 222, 163, 0.6))",
                }}
              />
            </svg>

            {/* Center Emblem & Time Remaining */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-2">
              <div className="relative w-11 h-11 mb-1 flex items-center justify-center">
                <Image
                  src="/logo.png"
                  alt="D Coin Emblem"
                  width={40}
                  height={40}
                  className={`object-contain drop-shadow-[0_0_12px_rgba(78,222,163,0.8)] ${
                    miningState.running ? "animate-pulse" : "grayscale opacity-60"
                  }`}
                  priority
                />
              </div>
              <span className="font-mono text-3xl font-extrabold tracking-tight text-[#dfe2f1] tabular-nums">
                {hours}:{minutes}:{seconds}
              </span>
              <span className="text-[10px] font-semibold text-[#94a3b8] uppercase tracking-widest mt-0.5">
                Time Remaining ({progressPercent}%)
              </span>
            </div>
          </div>

          {/* Power Arc Session CTA Button */}
          <div className="relative z-10 mt-5 w-full flex flex-col items-center gap-2">
            <div className="flex w-full gap-2">
              <button
                onClick={handleToggleMining}
                type="button"
                className={`flex-1 h-[52px] rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                  miningState.running
                    ? "bg-primary text-[#003824] shadow-[0_0_24px_-4px_rgba(16,185,129,0.5)]"
                    : "bg-[#1b2540] text-primary border border-primary/30 hover:bg-[#262a35]"
                }`}
              >
                {miningState.running ? (
                  <Zap className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current" />
                )}
                <span>
                  {miningState.running
                    ? `Session Running (${progressPercent}%)`
                    : "Tap to Start Mining"}
                </span>
              </button>

              {sessionYield > 0 && (
                <button
                  onClick={handleClaimReward}
                  type="button"
                  className="h-[52px] px-4 rounded-xl bg-secondary text-[#003640] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-[0_0_16px_rgba(76,215,246,0.35)]"
                >
                  <Coins className="w-4 h-4" />
                  <span>Claim</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-between w-full px-1 text-[#94a3b8] text-[11px] font-medium">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-primary" />
                <span>Reset in {hours}h {minutes}m</span>
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-secondary" />
                <span>Vault auto-claim on</span>
              </span>
            </div>
          </div>
        </section>

        {/* 2x2 Telemetry Metric Matrix */}
        <section className="grid grid-cols-2 gap-3">
          {/* Stat 1: Current Session Yield */}
          <div className="flex flex-col justify-between p-3.5 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                Session Yield
              </span>
              <Coins className="w-4 h-4 text-primary" />
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-lg font-bold text-primary tabular-nums">
                +{sessionYield.toFixed(2)} DC
              </span>
              <span className="text-[10px] text-[#94a3b8] mt-0.5">
                Accrued this block
              </span>
            </div>
          </div>

          {/* Stat 2: Base Rate */}
          <div className="flex flex-col justify-between p-3.5 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                Base Rate
              </span>
              <Gauge className="w-4 h-4 text-secondary" />
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-lg font-bold text-[#dfe2f1] tabular-nums">
                {miningState.baseRatePerHour.toFixed(2)} DC/h
              </span>
              <span className="text-[10px] text-[#94a3b8] mt-0.5">
                Standard core yield
              </span>
            </div>
          </div>

          {/* Stat 3: Referral Multiplier */}
          <div className="flex flex-col justify-between p-3.5 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                Multiplier
              </span>
              <Users className="w-4 h-4 text-tertiary" />
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-lg font-bold text-tertiary tabular-nums">
                x{miningState.currentMultiplier.toFixed(1)} Power
              </span>
              <span className="text-[10px] text-[#94a3b8] mt-0.5">
                Active peer nodes
              </span>
            </div>
          </div>

          {/* Stat 4: Daily Streak */}
          <div className="flex flex-col justify-between p-3.5 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8]">
                Daily Streak
              </span>
              <Flame className="w-4 h-4 text-primary" />
            </div>
            <div className="flex flex-col">
              <span className="font-mono text-lg font-bold text-[#dfe2f1] tabular-nums">
                {miningState.dailyStreak} Days
              </span>
              <span className="text-[10px] text-primary mt-0.5 font-medium">
                +15% consistency bonus
              </span>
            </div>
          </div>
        </section>

        {/* Node Infrastructure Status Module */}
        <section className="flex flex-col p-4 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-sm gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Radio className="w-4 h-4 text-secondary" />
              <span className="text-xs font-bold text-[#dfe2f1]">
                Cluster Telemetry
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-secondary/10 border border-secondary/20 text-secondary text-[10px] font-mono font-semibold">
              Node #4092-US-East
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <div className="flex flex-col p-2 rounded-xl bg-[#1c1f2a] border border-[#1e293b]">
              <span className="text-[10px] text-[#94a3b8]">Sync State</span>
              <span className="text-xs font-bold text-primary mt-0.5 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                Synced
              </span>
            </div>
            <div className="flex flex-col p-2 rounded-xl bg-[#1c1f2a] border border-[#1e293b]">
              <span className="text-[10px] text-[#94a3b8]">Block Height</span>
              <span className="font-mono text-xs font-bold text-[#dfe2f1] mt-0.5 tabular-nums">
                #{blockHeight.toLocaleString()}
              </span>
            </div>
            <div className="flex flex-col p-2 rounded-xl bg-[#1c1f2a] border border-[#1e293b]">
              <span className="text-[10px] text-[#94a3b8]">RTT Ping</span>
              <span className="font-mono text-xs font-bold text-secondary mt-0.5">
                28 ms
              </span>
            </div>
          </div>
        </section>

        {/* Quick Command & Boost Actions Row */}
        <section className="flex flex-col gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#94a3b8] px-1">
            Network Utilities
          </span>
          <div className="grid grid-cols-3 gap-3">
            {/* Boost Card */}
            <button
              type="button"
              onClick={() => {
                setBoostActive(!boostActive);
                showToast(boostActive ? "Turbo Hash Boost Deactivated" : "Turbo Hash Boost Activated (+50% Rate)!");
              }}
              className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all active:scale-95 text-center gap-1.5 ${
                boostActive
                  ? "bg-primary/15 border-primary text-primary shadow-[0_0_16px_rgba(78,222,163,0.3)]"
                  : "bg-[#131b2e] border-[#1e293b] text-[#dfe2f1] hover:bg-[#1c1f2a]"
              }`}
            >
              <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <Rocket className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold">Boost Hash</span>
              <span className="text-[10px] font-mono text-primary font-semibold">
                {boostActive ? "ACTIVE (+50%)" : "+0.35 DC/h"}
              </span>
            </button>

            {/* Ledger Card */}
            <button
              type="button"
              onClick={() => setLedgerOpen(true)}
              className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#131b2e] border border-[#1e293b] hover:bg-[#1c1f2a] active:scale-95 transition-all text-center gap-1.5"
            >
              <div className="h-9 w-9 rounded-full bg-secondary/10 flex items-center justify-center text-secondary">
                <FileText className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-[#dfe2f1]">Ledger</span>
              <span className="text-[10px] text-[#94a3b8]">24h Proofs</span>
            </button>

            {/* Node Health Card */}
            <button
              type="button"
              onClick={() => showToast("All 18 cluster nodes operational (99.98% SLA)")}
              className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#131b2e] border border-[#1e293b] hover:bg-[#1c1f2a] active:scale-95 transition-all text-center gap-1.5"
            >
              <div className="h-9 w-9 rounded-full bg-[#1c1f2a] flex items-center justify-center text-tertiary">
                <Activity className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-[#dfe2f1]">Node Health</span>
              <span className="text-[10px] font-mono text-tertiary font-semibold">
                99.98% Up
              </span>
            </button>
          </div>
        </section>

        {/* Live Micro Miner Telemetry Feed Card */}
        <section
          onClick={() => showToast("Proof #882 verified by cryptographic consensus")}
          className="flex items-center justify-between p-3.5 rounded-2xl bg-[#131b2e] border border-[#1e293b] text-[#dfe2f1] cursor-pointer hover:border-primary/30 transition-all shadow-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1c1f2a] text-primary border border-primary/20">
              <Cpu className="w-4 h-4" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-bold text-[#dfe2f1] truncate">
                Computation Proof #{blockHeight.toString().slice(-4)}
              </span>
              <span className="text-[10px] text-primary truncate font-medium">
                Validated by 18 peer nodes 3s ago
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#94a3b8]" />
        </section>
      </main>

      {/* Ledger Modal Sheet */}
      {ledgerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-sm rounded-2xl bg-[#131b2e] border border-[#1e293b] p-5 shadow-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[#1e293b]">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-secondary" />
                <h3 className="font-bold text-[#dfe2f1] text-sm">Mining & Rewards Ledger</h3>
              </div>
              <button
                type="button"
                onClick={() => setLedgerOpen(false)}
                className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#1c1f2a] text-[#94a3b8] hover:text-[#dfe2f1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl bg-[#0f131d] border border-[#1e293b] flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#1c1f2a] flex items-center justify-center text-primary text-[14px]">
                      {tx.type === "mining_reward" ? "⛏️" : tx.type === "referral_bonus" ? "👥" : "🎁"}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold text-[#dfe2f1] capitalize">
                        {tx.type.replace("_", " ")}
                      </span>
                      <span className="font-mono text-[10px] text-[#94a3b8]">
                        {tx.hash}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-primary">
                    +{tx.amount.toFixed(2)} DC
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setLedgerOpen(false)}
              className="w-full py-2.5 mt-2 rounded-xl bg-[#1b2540] text-xs font-bold text-[#dfe2f1] hover:bg-[#262a35]"
            >
              Close Ledger
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}