"use client";

import { useState, useEffect } from "react";
import { store, User } from "@/lib/store";
import Link from "next/link";
import { Wallet, X, Link2, Copy, Check, Shield, User as UserIcon } from "lucide-react";

interface WalletModalProps {
  onClose: () => void;
}

export default function WalletModal({ onClose }: WalletModalProps) {
  const [user, setUser] = useState<User>(() => store.getCurrentUser());
  const [connecting, setConnecting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const unsub = store.subscribe(() => {
      setUser(store.getCurrentUser());
    });
    return unsub;
  }, []);

  const connectBrowserWallet = async () => {
    setConnecting(true);
    try {
      if (typeof window !== "undefined" && (window as unknown as { ethereum?: { request: (args: { method: string }) => Promise<string[]> } }).ethereum) {
        const eth = (window as unknown as { ethereum: { request: (args: { method: string }) => Promise<string[]> } }).ethereum;
        const accounts = await eth.request({ method: "eth_requestAccounts" });
        if (accounts && accounts[0]) {
          store.connectWallet(accounts[0]);
          setConnecting(false);
          return;
        }
      }
      setTimeout(() => {
        const mockAddr = "0x" + Array.from({ length: 40 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
        store.connectWallet(mockAddr);
        setConnecting(false);
      }, 500);
    } catch {
      setConnecting(false);
    }
  };

  const copyCode = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-sm rounded-2xl bg-[#131b2e] border border-[#1e293b] p-6 shadow-2xl overflow-hidden">
        {/* Glow backdrop */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-primary/15 rounded-full blur-2xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#1e293b]">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary" />
            <h3 className="font-bold text-[#dfe2f1]">Identity & Wallet</h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#1c1f2a] text-[#94a3b8] hover:text-[#dfe2f1] active:scale-95 transition"
            type="button"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Account Info */}
        <div className="py-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#94a3b8] flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5" />
              Account Email
            </span>
            <span className="font-medium text-[#dfe2f1]">{user.email}</span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-[#94a3b8]">Account Type</span>
            <span
              className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                user.role === "admin"
                  ? "bg-secondary/15 text-secondary border border-secondary/30"
                  : "bg-primary/15 text-primary border border-primary/30"
              }`}
            >
              {user.role}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-[#94a3b8]">Referral Sponsor Code</span>
            <div className="flex items-center gap-1 font-mono text-primary font-bold">
              <span>{user.referralCode}</span>
              <button
                onClick={() => copyCode(user.referralCode)}
                className="p-1 rounded bg-[#1c1f2a] text-[#94a3b8] hover:text-[#dfe2f1] flex items-center"
                type="button"
                title="Copy code"
              >
                {copied ? <Check className="w-3 h-3 text-primary" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* Web3 Wallet Section */}
          <div className="pt-2">
            <span className="text-xs text-[#94a3b8] block mb-1.5">Connected Web3 Wallet</span>
            {user.walletAddress ? (
              <div className="p-3 rounded-xl bg-[#0f131d] border border-[#1e293b] flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  <span className="font-mono text-xs text-[#dfe2f1] truncate">
                    {user.walletAddress.slice(0, 8)}...{user.walletAddress.slice(-6)}
                  </span>
                </div>
                <button
                  onClick={() => store.connectWallet("")}
                  className="text-[11px] text-error hover:underline"
                  type="button"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                onClick={connectBrowserWallet}
                disabled={connecting}
                className="w-full h-11 rounded-xl bg-[#1c1f2a] hover:bg-[#262a35] border border-primary/30 text-primary font-semibold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all shadow-[0_0_12px_rgba(78,222,163,0.15)]"
                type="button"
              >
                <Link2 className="w-4 h-4" />
                <span>{connecting ? "Detecting Wallet..." : "Connect MetaMask / EVM"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="pt-3 border-t border-[#1e293b] flex flex-col gap-2">
          {/* Admin link only visible if current logged-in role is admin */}
          {user.role === "admin" && (
            <Link
              href="/admin"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-[#1b2540] hover:bg-[#262a35] text-xs font-semibold text-secondary flex items-center justify-center gap-2 transition border border-secondary/30"
            >
              <Shield className="w-4 h-4 text-secondary" />
              <span>Go to Admin Control Panel</span>
            </Link>
          )}

          <Link
            href="/wallet"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-primary text-[#003824] text-xs font-bold flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(78,222,163,0.3)] active:scale-95 transition"
          >
            <Wallet className="w-4 h-4" />
            <span>Open Full Wallet</span>
          </Link>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <Link
              href="/login"
              onClick={onClose}
              className="py-2 rounded-xl bg-[#0f131d] text-center text-xs text-[#94a3b8] hover:text-[#dfe2f1] transition border border-[#1e293b]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              onClick={onClose}
              className="py-2 rounded-xl bg-[#0f131d] text-center text-xs text-[#94a3b8] hover:text-[#dfe2f1] transition border border-[#1e293b]"
            >
              Register
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
