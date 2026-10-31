"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { store } from "@/lib/store";
import Link from "next/link";
import { Eye, EyeOff, X } from "lucide-react";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = store.loginUser(email);
    if (!res.success || !res.user) { setError(res.error || "Login failed"); return; }
    if (res.user.role === "admin") router.push("/admin"); else router.push("/user");
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-6 relative">
      <button onClick={() => router.push("/")} className="absolute top-4 right-4 p-2 rounded-full bg-zinc-800 hover:bg-zinc-700" aria-label="Close">
        <X className="w-5 h-5" />
      </button>
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-8">
        <h1 className="text-2xl font-bold">Login</h1>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <input className="w-full rounded bg-zinc-800 p-3" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
        <div className="relative">
          <input className="w-full rounded bg-zinc-800 p-3 pr-10" type={show ? "text" : "password"} placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400">
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <div className="text-right">
          <Link href="/forgot-password" className="text-xs text-emerald-400">Forgot password?</Link>
        </div>
        <button className="w-full rounded bg-emerald-500 py-3 font-semibold text-black">Sign in</button>
        <p className="text-sm text-zinc-400">No account? <Link href="/register" className="text-emerald-400">Register</Link></p>
      </form>
    </main>
  );
}