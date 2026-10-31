"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { store } from "@/lib/store";
import { ArrowRight } from "lucide-react";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = store.loginUser(email);
    if (!res.success || !res.user) {
      setError(res.error || "Login failed");
      setLoading(false);
      return;
    }

    // Role-based login routing
    if (res.user.role === "admin") {
      router.push("/admin");
    } else {
      router.push("/user");
    }
  };

  const handleQuickLogin = (targetEmail: string) => {
    setEmail(targetEmail);
    const res = store.loginUser(targetEmail);
    if (res.success && res.user) {
      if (res.user.role === "admin") router.push("/admin");
      else router.push("/");
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4 bg-[#0f131d] text-[#dfe2f1] font-sans relative overflow-hidden">
      {/* Background radial glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-80 h-80 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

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
            D Coin Network
          </h1>
          <p className="text-xs text-[#94a3b8]">
            Sign in to your mining node & vault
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
              placeholder="miner@dcoine.app"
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

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 mt-2 rounded-xl bg-primary text-[#003824] font-bold text-xs shadow-[0_0_16px_rgba(78,222,163,0.35)] active:scale-95 transition-all flex items-center justify-center gap-1.5"
          >
            <span>{loading ? "Authenticating..." : "Sign In"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Quick Demo Access Bar */}
        <div className="pt-2 border-t border-[#1e293b]">
          <span className="text-[10px] text-[#94a3b8] block text-center mb-2 uppercase font-semibold">
            Instant Demo Access
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleQuickLogin("admin@dcoine.app")}
              className="py-2 rounded-xl bg-[#1b2540] hover:bg-[#262a35] text-[11px] font-bold text-secondary border border-secondary/30 transition text-center"
            >
              Demo Admin
            </button>
            <button
              type="button"
              onClick={() => handleQuickLogin("user@dcoine.app")}
              className="py-2 rounded-xl bg-[#1c1f2a] hover:bg-[#262a35] text-[11px] font-bold text-primary border border-primary/30 transition text-center"
            >
              Demo Miner
            </button>
          </div>
        </div>

        <div className="text-center pt-1">
          <p className="text-xs text-[#94a3b8]">
            No account yet?{" "}
            <Link href="/register" className="text-primary font-bold hover:underline">
              Register with referral
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}