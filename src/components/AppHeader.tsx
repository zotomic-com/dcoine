"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { store, User } from "@/lib/store";
import WalletModal from "./WalletModal";
import { Wallet, User as UserIcon, Menu, X } from "lucide-react";

export default function AppHeader() {
  const [user, setUser] = useState<User | null>(() => store.getCurrentUser());
  const [walletOpen, setWalletOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const unsub = store.subscribe(() => {
      setUser(store.getCurrentUser());
    });
    return unsub;
  }, []);

  const balanceFormatted = (user?.balance ?? 2480.5).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-50 bg-[#0f131d]/90 backdrop-blur-xl pt-safe border-b border-[#1e293b]/70 shadow-[0_1px_12px_rgba(0,0,0,0.4)]">
        <div className="max-w-md mx-auto h-16 px-4 flex items-center justify-between gap-2">
          {/* Hamburger */}
          <button onClick={() => setDrawerOpen(true)} className="p-2 rounded-lg bg-[#171b26] border border-[#1e293b] hover:border-primary/40" aria-label="Menu">
            <Menu className="w-5 h-5 text-[#94a3b8]" />
          </button>
          {/* Brand Mark */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="relative w-8 h-8 flex items-center justify-center">
              <Image
                src="/logo.png"
                alt="D Coin Logo"
                width={32}
                height={32}
                className="object-contain drop-shadow-[0_0_8px_rgba(78,222,163,0.5)] transition-transform group-hover:scale-105"
                priority
              />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-bold tracking-tight text-[#dfe2f1]">
                D Coin
              </span>
              <span className="text-[10px] uppercase font-semibold tracking-wider text-primary">
                Network
              </span>
            </div>
          </Link>

          {/* Dynamic DC Balance Pill */}
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#131b2e] border border-[#1e293b] shadow-[0_0_16px_-4px_rgba(16,185,129,0.35)]">
            <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span className="text-[11px] font-semibold text-[#94a3b8]">$DC</span>
            <span className="text-xs font-bold text-primary tracking-tight tabular-nums font-mono" suppressHydrationWarning>
              {balanceFormatted}
            </span>
          </div>

          {/* Profile Icon */}
          <Link
            href={user && user.id !== "user-1" ? "/user" : "/login"}
            className="relative flex items-center justify-center w-9 h-9 rounded-full bg-[#171b26] border border-[#1e293b] hover:border-primary/40 active:scale-95 transition-all text-[#94a3b8] hover:text-primary"
            title="Profile"
          >
            <UserIcon className="w-4 h-4 text-[#94a3b8]" />
            <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-primary shadow-[0_0_8px_rgba(78,222,163,0.8)] border border-[#0f131d]" />
          </Link>
        </div>
      </header>

      {/* Left Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[80vw] bg-[#0f131d] border-r border-[#1e293b] p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-[#dfe2f1]">Menu</span>
              <button onClick={() => setDrawerOpen(false)} className="p-2 rounded-lg bg-[#171b26]">
                <X className="w-4 h-4" />
              </button>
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
              <button onClick={() => { store.setCurrentUserId("user-1"); setDrawerOpen(false); window.location.href = "/login"; }} className="w-full text-left px-3 py-2 rounded-lg bg-[#93000a]/30 text-[#ffb4ab] text-sm font-semibold">
                Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wallet / Account Modal */}
      {walletOpen && <WalletModal onClose={() => setWalletOpen(false)} />}
    </>
  );
}
