"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { store } from "@/lib/store";
import { Lock, Zap } from "lucide-react";

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [referral, setReferral] = useState(() => searchParams.get("ref") || "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!referral.trim()) {
      setError("A sponsor referral code is mandatory to join the D Coin mining protocol.");
      return;
    }

    setLoading(true);
    const res = store.registerUser(email, referral.trim());

    if (!res.success || !res.user) {
      setError(res.error || "Registration failed");
      setLoading(false);
      return;
    }

    router.push("/user");
  };

  return (
    <div className="w-full max-w-sm rounded-2xl bg-[#131b2e] border border-[#1e293b] p-6 shadow-2xl relative z-10 flex flex-col gap-4">
      {/* Brand */}
      <div className="flex flex-col items-center text-center gap-1.5 pb-2">
        <Image
          src="/logo.png"
          alt="D Coin Logo"
          width={48}
          height={48}
          className="drop-shadow-[0_0_12px_rgba(78,222,163,0.7)]"
          priority
        />
        <h1 className="text-xl font-bold tracking-tight text-[#dfe2f1]">
          Join D Coin Network
        </h1>
        <p className="text-xs text-[#94a3b8]">
          Referral-gated decentralized mobile mining
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-error/15 border border-error/30 text-error text-xs font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-[#94a3b8] uppercase">
            Email Address
          </label>
          <input
            type="email"
            placeholder="newminer@dcoine.app"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 px-3.5 rounded-xl bg-[#0a0e18] border border-[#1e293b] text-xs text-[#dfe2f1] placeholder-[#64748b] focus:border-primary focus:outline-none transition-all"
            required
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-bold text-[#94a3b8] uppercase">
            Password
          </label>
          <input
            type="password"
            placeholder="••••••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 px-3.5 rounded-xl bg-[#0a0e18] border border-[#1e293b] text-xs text-[#dfe2f1] placeholder-[#64748b] focus:border-primary focus:outline-none transition-all"
            required
          />
        </div>

        {/* Mandatory Referral Gate */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-primary uppercase flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>Referral Code Gate (Required)</span>
            </label>
            <span className="text-[10px] text-tertiary">+10 DC Airdrop</span>
          </div>
          <input
            type="text"
            placeholder="Enter sponsor code (e.g. DC-ALPHA-77)"
            value={referral}
            onChange={(e) => setReferral(e.target.value)}
            className="h-11 px-3.5 rounded-xl bg-[#0a0e18] border border-primary/40 font-mono text-xs text-primary placeholder-[#64748b] focus:border-primary focus:outline-none transition-all uppercase"
            required
          />
        </div>

        {/* Quick Referral helper chips */}
        <div className="flex items-center gap-1.5 text-[10px] text-[#94a3b8]">
          <span>Need a code? Use:</span>
          <button
            type="button"
            onClick={() => setReferral("DCOIN-ADMIN")}
            className="px-2 py-0.5 rounded bg-[#1c1f2a] text-secondary font-mono hover:text-[#dfe2f1]"
          >
            DCOIN-ADMIN
          </button>
          <button
            type="button"
            onClick={() => setReferral("DC-ALPHA-77")}
            className="px-2 py-0.5 rounded bg-[#1c1f2a] text-tertiary font-mono hover:text-[#dfe2f1]"
          >
            DC-ALPHA-77
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-11 mt-2 rounded-xl bg-primary text-[#003824] font-bold text-xs shadow-[0_0_16px_rgba(78,222,163,0.35)] active:scale-95 transition-all flex items-center justify-center gap-1.5"
        >
          <span>{loading ? "Activating Node..." : "Claim Airdrop & Create Node"}</span>
          <Zap className="w-4 h-4 fill-current" />
        </button>
      </form>

      <div className="text-center pt-1 border-t border-[#1e293b]">
        <p className="text-xs text-[#94a3b8]">
          Already have an account?{" "}
          <Link href="/login" className="text-primary font-bold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function Register() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4 bg-[#0f131d] text-[#dfe2f1] font-sans relative overflow-hidden">
      {/* Background radial glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-80 h-80 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

      <Suspense fallback={<div className="text-xs text-[#94a3b8]">Loading registration gateway...</div>}>
        <RegisterContent />
      </Suspense>
    </main>
  );
}