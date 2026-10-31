"use client";
import { useState } from "react";
import Link from "next/link";
import { Store, Receipt, Wallet, BadgeCheck, Shield, Search, Lock, Bolt, Home, ArrowLeftRight, Menu, X } from "lucide-react";

type Tab = "market" | "orders" | "wallet" | "merchant" | "profile";

export default function P2P() {
  const [tab, setTab] = useState<Tab>("market");
  const [mode, setMode] = useState<"buy" | "sell">("buy");
  const [orderView, setOrderView] = useState<"open" | "history">("open");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const tabs: { key: Tab; label: string; icon: any }[] = [
    { key: "market", label: "Market", icon: ArrowLeftRight },
    { key: "orders", label: "Orders", icon: Receipt },
    { key: "wallet", label: "Wallet", icon: Wallet },
    { key: "merchant", label: "Merchant", icon: BadgeCheck },
    { key: "profile", label: "Profile", icon: Shield },
  ];

  return (
    <main className="min-h-screen bg-[#0f131d] text-[#dfe2f1] pb-24">
      <header className="fixed top-0 inset-x-0 z-50 bg-[#0f131d]/85 backdrop-blur-xl pt-safe shadow-[0_1px_16px_rgba(0,0,0,0.45)]">
        <div className="h-16 px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button onClick={() => setDrawerOpen(true)} className="p-2 rounded-lg bg-[#1c1f2a] border border-[#1e293b] hover:border-[#4edea3]/40" aria-label="Menu">
              <Menu className="w-5 h-5 text-[#94a3b8]" />
            </button>
            <Link href="/" className="flex items-center gap-2">
            <img alt="D Coin Logo" className="h-7 w-auto object-contain" src="/logo.png" />
          </Link>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="font-bold tracking-tight text-[#dfe2f1]">D Coin</span>
                <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#1c1f2a] text-[10px] font-bold text-[#4edea3]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4edea3] animate-pulse" /> P2P
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#171b26] shadow-[0_0_16px_-4px_rgba(16,185,129,0.35)]">
              <span className="text-xs text-[#bbcabf] font-medium">$DC</span>
              <span className="text-sm font-bold text-[#4edea3] tracking-tight">2,480.50</span>
            </div>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[80vw] bg-[#0f131d] border-r border-[#1e293b] p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-[#dfe2f1]">Menu</span>
              <button onClick={() => setDrawerOpen(false)} className="p-2 rounded-lg bg-[#1c1f2a]"><X className="w-4 h-4" /></button>
            </div>
            {[
              { label: "Home", href: "/" },
              { label: "P2P Marketplace", href: "/p2p" },
              { label: "News", href: "/news" },
              { label: "Wallet", href: "/wallet" },
              { label: "User Profile", href: "/user" },
              { label: "Merchant", href: "/merchant" },
              { label: "Admin", href: "/admin" },
            ].map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setDrawerOpen(false)} className="px-3 py-2 rounded-lg bg-[#171b26] hover:bg-[#1c1f2a] text-sm font-semibold">
                {l.label}
              </Link>
            ))}
            <div className="mt-2 border-t border-[#1e293b] pt-2 space-y-2">
              <Link href="/login" onClick={() => setDrawerOpen(false)} className="block px-3 py-2 rounded-lg bg-[#171b26] text-sm font-semibold">Login</Link>
              <Link href="/register" onClick={() => setDrawerOpen(false)} className="block px-3 py-2 rounded-lg bg-[#171b26] text-sm font-semibold">Sign Up</Link>
            </div>
          </div>
        </div>
      )}

      <div className="pt-16 px-4 space-y-4">
        {tab === "market" && (
          <>
            <section className="flex flex-col gap-2">
              <div className="p-1 rounded-xl bg-[#0a0e18] flex items-center shadow-lg">
                <button onClick={() => setMode("buy")} className={`flex-1 py-2.5 px-4 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 ${mode === "buy" ? "bg-[#10b981] text-[#003824] shadow-[0_0_18px_rgba(16,185,129,0.35)]" : "text-[#bbcabf]"}`}>
                  Buy DC
                </button>
                <button onClick={() => setMode("sell")} className={`flex-1 py-2.5 px-4 rounded-lg font-semibold transition-all flex items-center justify-center gap-1.5 ${mode === "sell" ? "bg-[#03b5d3] text-[#00424e] shadow-[0_0_18px_rgba(6,182,212,0.35)]" : "text-[#bbcabf]"}`}>
                  Sell DC
                </button>
              </div>
            </section>

            <section className="p-4 rounded-xl bg-[#171b26] flex flex-col gap-3 shadow-md relative overflow-hidden">
              <div className="absolute -right-12 -top-12 w-32 h-32 rounded-full bg-[#4edea3]/10 blur-2xl pointer-events-none" />
              <div className="flex items-center justify-between">
                <select className="appearance-none bg-[#262a35] text-[#dfe2f1] font-bold pl-3 pr-8 py-1.5 rounded-lg focus:outline-none cursor-pointer">
                  <option>DC / USDT</option>
                  <option selected>DC / USD</option>
                  <option>DC / EUR</option>
                </select>
                <span className="px-2 py-0.5 rounded-full bg-[#1c1f2a] text-[#4cd7f6] font-bold text-xs flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4cd7f6] animate-pulse" /> Non-Custodial
                </span>
              </div>
              <div className="text-right">
                <div className="flex items-baseline justify-end gap-1">
                  <span className="text-xl font-bold tracking-tight">$0.0820</span>
                  <span className="text-xs font-bold text-[#4edea3]">+4.8%</span>
                </div>
                <span className="text-xs text-[#bbcabf] block">Index Price</span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 bg-[#0a0e18]/60 p-2.5 rounded-lg">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-md bg-[#4edea3]/10 flex items-center justify-center text-[#4edea3]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] text-[#bbcabf] block">24h Locked Escrow</span>
                    <span className="text-sm font-bold">$184,200.00</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 justify-end">
                  <div className="w-7 h-7 rounded-md bg-[#4cd7f6]/10 flex items-center justify-center text-[#4cd7f6]">
                    <Bolt className="w-4 h-4" />
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-[#bbcabf] block">Avg Release Speed</span>
                    <span className="text-sm font-bold text-[#4cd7f6]">1.4 mins</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-2">
              <div className="relative w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#bbcabf]" />
                <input className="w-full h-12 pl-11 pr-24 rounded-xl bg-[#0a0e18] text-[#dfe2f1] placeholder:text-[#86948a] focus:outline-none focus:bg-[#1c1f2a] transition-all" placeholder="Enter amount (e.g. $100 or 1,000 DC)" type="text" />
                <div className="absolute inset-y-0 right-1.5 flex items-center">
                  <button className="px-2.5 py-1 rounded-md bg-[#262a35] text-[#4edea3] font-bold text-xs flex items-center gap-1 active:scale-95 transition-all">
                    Filter
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto py-1 no-scrollbar">
                {["Active", "Best Price", "Fastest", "Success Rate", "Liquidity"].map((p, i) => (
                  <button key={p} className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold ${i === 1 ? "bg-[#4edea3] text-[#003824] shadow-[0_0_10px_rgba(78,222,163,0.4)] font-bold" : "bg-[#171b26] text-[#bbcabf] hover:text-[#dfe2f1]"}`}>
                    {p}
                  </button>
                ))}
              </div>
            </section>

            <section className="flex flex-col gap-3">
              {[
                { name: "SatoshiNode_Pro", badge: "L3 Super", price: "$0.0815", avail: "68,000 DC", limits: "$50 – $3,500", payments: ["Wise", "Bank Transfer", "Revolut"], letter: "S", color: "primary" },
                { name: "CryptoWhale_OTC", badge: "Tier 1", price: "$0.0818", avail: "150,000 DC", limits: "$200 – $10,000", payments: ["SEPA", "Wire", "USDT"], letter: "C", color: "secondary" },
                { name: "ApexLiquidity", badge: "45s Flash", price: "$0.0820", avail: "32,500 DC", limits: "$30 – $1,200", payments: ["Revolut", "Instant Bank"], letter: "A", color: "tertiary" },
                { name: "GenesisEscrow_Desk", badge: "Verified", price: "$0.0822", avail: "44,000 DC", limits: "$50 – $2,000", payments: ["Bank Transfer", "Wise"], letter: "G", color: "surface-variant" },
              ].map((m) => (
                <article key={m.name} className="p-4 rounded-xl bg-[#171b26] flex flex-col gap-3 shadow-md relative overflow-hidden">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-10 h-10 rounded-full bg-${m.color === "primary" ? "[#4edea3]" : m.color === "secondary" ? "[#4cd7f6]" : m.color === "tertiary" ? "[#68dba9]" : "[#313540]"}/20 flex items-center justify-center font-bold text-xl ${m.color === "primary" ? "text-[#4edea3]" : m.color === "secondary" ? "text-[#4cd7f6]" : m.color === "tertiary" ? "text-[#68dba9]" : "text-[#dfe2f1]"}`}>
                        {m.letter}
                      </div>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-[#dfe2f1]">{m.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#1c1f2a] text-[#4edea3] text-[10px] font-bold flex items-center gap-0.5">
                            {m.badge}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-[#bbcabf]">
                          <span>trades</span><span>•</span><span className="text-[#4edea3] font-semibold">99%</span><span>•</span><span className="text-[#4cd7f6]">1.8m</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-[#bbcabf] block">Unit Price</span>
                      <span className="text-xl font-bold text-[#4edea3] tracking-tight">{m.price}</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0a0e18]/80 grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-[#bbcabf] block">Available Quantity</span>
                      <span className="text-sm font-bold">{m.avail}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-[#bbcabf] block">Order Limits</span>
                      <span className="text-sm font-bold">{m.limits}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1 flex-wrap">
                      {m.payments.map((p) => (
                        <span key={p} className="px-2 py-0.5 rounded bg-[#1c1f2a] text-xs text-[#bbcabf]">{p}</span>
                      ))}
                    </div>
                    <button className="px-5 py-2 rounded-lg bg-[#10b981] text-[#003824] font-bold text-sm shadow-[0_0_12px_rgba(16,185,129,0.3)] active:scale-95 transition-all shrink-0">
                      {mode === "buy" ? "Buy DC" : "Sell DC"}
                    </button>
                  </div>
                </article>
              ))}
            </section>

            <aside className="p-4 rounded-xl bg-[#0a0e18] flex items-center gap-3 shadow-inner">
              <div className="w-10 h-10 rounded-full bg-[#4edea3]/10 flex items-center justify-center text-[#4edea3] shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-[#dfe2f1]">Escrow Protected Trading</span>
                <span className="text-xs text-[#bbcabf]">Crypto assets are locked in automated decentralized escrow smart contracts until buyer payment confirms.</span>
              </div>
            </aside>
          </>
        )}

        {tab === "orders" && (
          <div className="space-y-4">
            <div className="flex p-1 bg-[#0a0e18] rounded-xl">
              <button onClick={() => setOrderView("open")} className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg font-bold transition-all ${orderView === "open" ? "bg-[#1c1f2a] text-[#4edea3] shadow-sm" : "text-[#bbcabf]"}`}>
                Open Orders <span className="px-1.5 py-0.2 rounded-full bg-[#4edea3]/20 text-[#4edea3] text-[10px] font-bold">2</span>
              </button>
              <button onClick={() => setOrderView("history")} className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg font-bold transition-all ${orderView === "history" ? "bg-[#1c1f2a] text-[#4edea3] shadow-sm" : "text-[#bbcabf]"}`}>
                Order History <span className="px-1.5 py-0.2 rounded-full bg-[#262a35] text-[#bbcabf] text-[10px]">28</span>
              </button>
            </div>
            <div className="py-10 text-center text-[#bbcabf] text-sm">Order cards ported above.</div>
          </div>
        )}

        {tab === "wallet" && (
          <div className="space-y-4">
            <div className="relative w-full rounded-xl p-4 bg-[#171b26] shadow-xl overflow-hidden">
              <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#4edea3]/15 blur-3xl pointer-events-none" />
              <div className="relative z-10 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#1c1f2a] flex items-center justify-center text-[#4edea3]">💳</div>
                    <div>
                      <span className="text-[10px] text-[#bbcabf] tracking-wider uppercase">P2P Escrow Vault</span>
                      <div className="flex items-center gap-1">
                        <span className="font-semibold">Non-Custodial</span>
                        <span className="text-[#4edea3]">✓</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#262a35] shadow-inner">
                    <span className="w-2 h-2 rounded-full bg-[#4edea3] animate-pulse" />
                    <span className="text-[10px] text-[#4edea3] tracking-tight font-medium">AES-GCM Local</span>
                  </div>
                </div>
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-3xl font-bold tracking-tight">$2,480.50</span>
                    <span className="text-xs font-bold text-[#4edea3] px-2 py-0.5 rounded-full bg-[#4edea3]/10">+6.42% 24h</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#bbcabf]">
                    <span className="text-sm font-medium text-[#4cd7f6]">~30,250.00 DC</span>
                    <span className="text-[#313540]">•</span>
                    <span className="text-[10px] text-[#bbcabf]">1 DC ≈ $0.082 USD</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <div className="p-2.5 rounded-lg bg-[#1c1f2a] flex flex-col gap-0.5">
                    <div className="flex items-center gap-1 text-[#bbcabf]"><Lock className="w-3.5 h-3.5 text-[#4edea3]" /><span className="text-[10px]">Escrow Available</span></div>
                    <span className="font-bold">25,000 DC</span>
                    <span className="text-[10px] text-[#bbcabf] font-medium">$2,050.00 USD</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#1c1f2a] flex flex-col gap-0.5">
                    <div className="flex items-center gap-1 text-[#bbcabf]"><Lock className="w-3.5 h-3.5 text-[#4cd7f6]" /><span className="text-[10px]">Active Orders</span></div>
                    <span className="font-bold">5,250 DC</span>
                    <span className="text-[10px] text-[#bbcabf] font-medium">$430.50 USD</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { label: "Deposit", sub: "On-chain", icon: "↓", color: "bg-[#10b981] text-[#003824]" },
                { label: "Withdraw", sub: "External", icon: "↑", color: "bg-[#262a35] text-[#4cd7f6]" },
                { label: "Transfer", sub: "Mining Hub", icon: "↔", color: "bg-[#262a35] text-[#68dba9]" },
                { label: "Sync", sub: "Recheck", icon: "↻", color: "bg-[#262a35] text-[#bbcabf]" },
              ].map((a) => (
                <button key={a.label} className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl bg-[#171b26] hover:bg-[#1c1f2a] active:scale-95 transition-all text-[#dfe2f1]">
                  <div className={`w-11 h-11 rounded-full flex items-center justify-center ${a.color}`}>{a.icon}</div>
                  <span className="text-xs font-semibold">{a.label}</span>
                  <span className="text-[10px] text-[#bbcabf] -mt-1">{a.sub}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#4edea3]">_tokenize_</span>
                  <span className="font-bold">Escrow Multi-Assets</span>
                </div>
                <span className="text-xs text-[#bbcabf] font-medium">3 Assets Active</span>
              </div>
              {[
                { name: "D Coin", sub: "Native P2P", amount: "30,250.00 DC", usd: "~$2,480.50 USD", color: "bg-[#4edea3]/10 text-[#4edea3]" },
                { name: "Tether USD", sub: "Fiat Settlement", amount: "450.00 USDT", usd: "~$450.00 USD", color: "bg-[#4cd7f6]/20 text-[#4cd7f6]" },
                { name: "Wrapped DC", sub: "Sidra L2", amount: "1,200.00 WDC", usd: "~$98.40 USD", color: "bg-[#68dba9]/20 text-[#68dba9]" },
              ].map((a) => (
                <div key={a.name} className="flex flex-col p-4 rounded-xl bg-[#171b26] shadow-md gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${a.color}`}>$</div>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold">{a.name}</span>
                        </div>
                        <span className="text-xs text-[#bbcabf]">{a.sub}</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="font-bold">{a.amount}</span>
                      <span className="text-[10px] text-[#bbcabf] font-medium">{a.usd}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "merchant" && (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-xl bg-[#171b26] p-4 shadow-xl">
              <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#4edea3]/10 blur-3xl pointer-events-none" />
              <div className="relative z-10 flex flex-col gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#4edea3]/15 text-[#4edea3] text-[10px] font-bold w-fit">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4edea3] animate-pulse" /> ENROLLMENT ACTIVE
                </span>
                <h1 className="text-xl font-bold tracking-tight">Become a Verified P2P Merchant</h1>
                <p className="text-xs text-[#bbcabf] leading-relaxed">Post custom Buy & Sell advertisements, set your own profit margins, and unlock zero-latency escrow liquidity.</p>
                <div className="mt-2 py-2 px-3 rounded-lg bg-[#0a0e18]/80 flex items-center justify-between gap-2 overflow-x-auto text-xs">
                  <span className="shrink-0 flex items-center gap-1"><span className="text-[#4edea3]">%</span> 0% Maker Fee (30d)</span>
                  <span className="text-[#3c4a42]">•</span>
                  <span className="shrink-0 flex items-center gap-1"><span className="text-[#4cd7f6]">$</span> ~$3.5k/mo Arbitrage</span>
                  <span className="text-[#3c4a42]">•</span>
                  <span className="shrink-0 flex items-center gap-1"><span className="text-[#68dba9]">🎧</span> 24/7 VIP Desk</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-semibold tracking-tight">Select Merchant Tier</span>
                <span className="text-xs text-[#4edea3]">Refundable Collateral</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { name: "Standard", badge: "L1", coll: "2,000 DC", trade: "$1,500/trade", color: "text-[#4edea3]", bg: "bg-[#4edea3]/20" },
                  { name: "Pro Merchant", badge: "L2", coll: "10,000 DC", trade: "$10k/trade", color: "text-[#4cd7f6]", bg: "bg-[#4cd7f6]/20" },
                  { name: "OTC Desk", badge: "L3", coll: "50,000 DC", trade: "Unlimited API", color: "text-[#68dba9]", bg: "bg-[#68dba9]/20" },
                ].map((t, i) => (
                  <div key={t.name} className={`flex flex-col p-2.5 rounded-xl transition-all relative shadow-sm ${i === 0 ? "bg-[#1c1f2a]" : "bg-[#171b26] opacity-80"}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className={`${t.color} text-lg`}>✓</span>
                      <span className={`text-[9px] px-1 py-0.5 rounded ${t.bg} ${t.color} font-bold`}>{t.badge}</span>
                    </div>
                    <div className="font-bold text-sm">{t.name}</div>
                    <div className={`text-xs font-bold mt-1 ${t.color}`}>{t.coll}</div>
                    <div className="text-[10px] text-[#bbcabf] mt-0.5 leading-tight">{t.trade}</div>
                    {i === 0 && <div className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${t.color.replace("text", "bg")}`} />}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-semibold tracking-tight">Escrow Pre-requisites</span>
                <span className="text-xs text-[#4edea3] font-medium">3 of 4 Ready</span>
              </div>
              <div className="flex flex-col gap-1.5 bg-[#1c1f2a] rounded-xl p-3 shadow-md">
                {[
                  { title: "KYC Level 2 Verified", desc: "Passport ID & Biometrics completed", ok: true },
                  { title: "15+ Completed Trades", desc: "18 trades verified", ok: true },
                  { title: "Trade Completion ≥ 90%", desc: "98.4% average", ok: true },
                  { title: "Security Collateral", desc: "Liquid Wallet: 30,250 DC", ok: false },
                ].map((r) => (
                  <div key={r.title} className="flex items-start gap-2.5 p-2 rounded-lg bg-[#171b26]">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${r.ok ? "bg-[#4edea3]/20 text-[#4edea3]" : "bg-[#4cd7f6]/20 text-[#4cd7f6]"}`}>
                      {r.ok ? "✓" : "⏳"}
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm">{r.title}</span>
                        {!r.ok && <span className="text-xs text-[#4cd7f6] font-bold">2,000 DC Required</span>}
                      </div>
                      <p className="text-xs text-[#bbcabf]">{r.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-semibold tracking-tight">Merchant Setup Profile</span>
                <span className="text-xs text-[#bbcabf]">Public Escrow Record</span>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-[#bbcabf] uppercase tracking-wider">Merchant / Node Handle</label>
                <div className="flex items-center h-12 px-3 rounded-lg bg-[#171b26] shadow-sm">
                  <span className="mr-2 text-[#86948a]">🏪</span>
                  <input className="bg-transparent text-[#dfe2f1] w-full outline-none placeholder:text-[#3c4a42]" placeholder="e.g. SatoshiEscrow_Global" type="text" defaultValue="AlexNode_OTC" />
                  <span className="text-[#4edea3]">✓</span>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] text-[#bbcabf] uppercase tracking-wider">Payment Rails Supported</label>
                  <span className="text-[10px] text-[#4edea3]">4 Selected</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {["Bank Transfer", "Wise", "Revolut", "SEPA", "Cash App", "Zelle"].map((r, i) => (
                    <button key={r} className={`flex items-center justify-center gap-1.5 h-10 px-2 rounded-lg text-xs transition-all shadow-sm ${i < 4 ? "bg-[#1c1f2a] text-[#dfe2f1]" : "bg-[#171b26] text-[#bbcabf]"}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${i < 4 ? "bg-[#4edea3]" : "bg-[#3c4a42]"}`} />
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[10px] text-[#bbcabf] uppercase tracking-wider">Operating Currencies</label>
                <div className="flex gap-2">
                  {["USD", "EUR", "GBP", "CAD"].map((c, i) => (
                    <button key={c} className={`flex-1 h-9 rounded-lg font-bold text-sm transition-all ${i < 3 ? "bg-[#1c1f2a] text-[#4edea3]" : "bg-[#171b26] text-[#bbcabf]"}`}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2 p-3 rounded-xl bg-[#171b26] shadow-sm">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] text-[#bbcabf] uppercase tracking-wider">Daily Escrow Commitment</label>
                  <span className="text-sm font-bold text-[#4cd7f6]">$5,000 USD/day</span>
                </div>
                <input type="range" min="1000" max="25000" step="500" defaultValue="5000" className="w-full h-1.5 bg-[#262a35] rounded-lg appearance-none cursor-pointer accent-[#4cd7f6]" />
                <div className="flex justify-between text-[10px] text-[#bbcabf]">
                  <span>$1,000</span><span>$10,000</span><span>$25,000+</span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-[#bbcabf] uppercase tracking-wider">VIP Escrow Support Contact</label>
                <div className="flex items-center h-12 px-3 rounded-lg bg-[#171b26] shadow-sm">
                  <span className="mr-2 text-[#86948a]">✈</span>
                  <input className="bg-transparent text-[#dfe2f1] w-full outline-none placeholder:text-[#3c4a42]" placeholder="Telegram @handle or Signal number" type="text" defaultValue="@alex_arbitrage" />
                  <span className="text-[9px] text-[#bbcabf] px-1.5 py-0.5 rounded bg-[#1c1f2a]">Escrow Desk Only</span>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-xl bg-[#171b26]/70 cursor-pointer">
                <div className="w-5 h-5 rounded mt-0.5 flex items-center justify-center bg-[#4edea3] text-[#003824] shadow-sm">✓</div>
                <div className="flex flex-col">
                  <p className="text-sm font-medium leading-tight">Authorize smart-contract lock of <span className="text-[#4edea3] font-bold">2,000 DC</span> in security escrow.</p>
                  <span className="text-[10px] text-[#bbcabf] mt-0.5">100% refundable upon merchant deregistration after order settlement.</span>
                </div>
              </div>
              <div className="flex flex-col gap-2 mt-1">
                <button className="h-14 w-full rounded-xl bg-[#4edea3] text-[#003824] font-bold flex items-center justify-center gap-2 shadow-[0_0_24px_-4px_rgba(78,222,163,0.5)] active:scale-[0.98] transition-all">
                  🔒 Stake 2,000 DC & Submit Application
                </button>
                <div className="flex items-center justify-center gap-1.5 text-center">
                  <span className="text-[#4edea3] text-sm">⚡</span>
                  <span className="text-[10px] text-[#bbcabf]">Instant autonomous validation. Review takes &lt; 3 mins.</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "profile" && (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-xl bg-[#171b26] p-4 shadow-xl">
              <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#4edea3]/10 blur-3xl pointer-events-none" />
              <div className="relative z-10 flex items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-[#1c1f2a] border border-[#4edea3]/30 flex items-center justify-center text-[#4edea3] text-xl font-bold">DC</div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold truncate">miner@dcoine.app</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#4edea3]/15 text-[#4edea3] border border-[#4edea3]/30 text-[10px] font-bold uppercase">user</span>
                  </div>
                  <span className="text-xs text-[#bbcabf] font-mono mt-0.5">Node ID: 0x71C...92b</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Trades", value: "18" },
                { label: "Completion", value: "98.4%" },
                { label: "Volume", value: "$1,240" },
                { label: "Rating", value: "4.9★" },
              ].map((s) => (
                <div key={s.label} className="p-3 rounded-xl bg-[#171b26]">
                  <span className="text-[10px] text-[#bbcabf] block">{s.label}</span>
                  <span className="font-bold text-lg block mt-0.5">{s.value}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#171b26]">
                <span className="text-sm font-semibold">KYC Level 2</span>
                <span className="text-xs text-[#4edea3] font-bold">Verified ✓</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#171b26]">
                <span className="text-sm font-semibold">Email Verification</span>
                <span className="text-xs text-[#4edea3] font-bold">Verified ✓</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#171b26]">
                <span className="text-sm font-semibold">2FA (TOTP)</span>
                <span className="text-xs text-[#bbcabf] font-bold">Coming Soon</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#171b26]">
                <span className="text-sm font-semibold">Login Sessions</span>
                <span className="text-xs text-[#4cd7f6] font-bold">Manage →</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0a0e18] flex items-start gap-2">
              <span className="text-[#4edea3]">🛡</span>
              <span className="text-xs text-[#bbcabf]">Your account is secured with AES-GCM encrypted keys stored locally. Never share your recovery phrase.</span>
            </div>
          </div>
        )}

        {tab !== "market" && tab !== "orders" && tab !== "wallet" && tab !== "merchant" && tab !== "profile" && (
          <div className="py-20 text-center text-[#bbcabf]">
            Section — coming soon.
          </div>
        )}
      </div>

      <nav className="fixed bottom-0 inset-x-0 z-50 pb-safe bg-[#0a0e18]/90 backdrop-blur-2xl shadow-[0_-4px_24px_rgba(0,0,0,0.5)]">
        <div className="flex justify-around items-center h-20 px-2 max-w-md mx-auto">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.key} onClick={() => setTab(t.key)} className={`flex flex-col items-center justify-center gap-1 w-16 h-14 transition-all ${tab === t.key ? "text-[#4edea3]" : "text-[#bbcabf] hover:text-[#dfe2f1]"}`}>
                <Icon className="w-6 h-6" />
                <span className="text-[10px] tracking-wide">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </main>
  );
}