"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { store } from "@/lib/store";
import Link from "next/link";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = store.loginUser(email);
    if (!res.success || !res.user) { setError(res.error || "Login failed"); return; }
    if (res.user.role === "admin") router.push("/admin"); else router.push("/user");
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-8">
        <h1 className="text-2xl font-bold">Login</h1>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <input className="w-full rounded bg-zinc-800 p-3" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
        <input className="w-full rounded bg-zinc-800 p-3" type="password" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} />
        <button className="w-full rounded bg-emerald-500 py-3 font-semibold text-black">Sign in</button>
        <p className="text-sm text-zinc-400">No account? <Link href="/register" className="text-emerald-400">Register</Link></p>
      </form>
    </main>
  );
}