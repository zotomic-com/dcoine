"use client";

import { useState, useEffect } from "react";
import AppHeader from "@/components/AppHeader";
import BottomNav from "@/components/BottomNav";
import { store, User, NewsSource } from "@/lib/store";
import Link from "next/link";
import {
  ShieldAlert,
  Rss,
  Radio,
  Trash2,
  Users,
  CheckCircle2,
  Activity,
  Plus,
  Coins,
  Lock,
} from "lucide-react";

export default function AdminDashboard() {
  const [user, setUser] = useState<User>(() => store.getCurrentUser());
  const [sources, setSources] = useState<NewsSource[]>(() => store.getNewsSources());
  const [usersList, setUsersList] = useState<User[]>(() => store.getUsers());
  const [newSourceName, setNewSourceName] = useState("");
  const [newSourceUrl, setNewSourceUrl] = useState("");
  const [newSourceType, setNewSourceType] = useState<"rss" | "json_api">("rss");
  const [testingId, setTestingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    const unsub = store.subscribe(() => {
      setUser(store.getCurrentUser());
      setSources(store.getNewsSources());
      setUsersList(store.getUsers());
    });
    return unsub;
  }, []);

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSourceName.trim() || !newSourceUrl.trim()) return;

    store.addNewsSource(newSourceName.trim(), newSourceUrl.trim(), newSourceType);
    setNewSourceName("");
    setNewSourceUrl("");
    showToast(`Added source: ${newSourceName.trim()}`);
  };

  const handleToggleSource = (id: string) => {
    const active = store.toggleNewsSource(id);
    showToast(`Source is now ${active ? "ACTIVE" : "INACTIVE"}`);
  };

  const handleDeleteSource = (id: string) => {
    store.deleteNewsSource(id);
    showToast("Source removed.");
  };

  const handleTestFeed = async (src: NewsSource) => {
    setTestingId(src.id);
    try {
      const res = await fetch(`/api/news?feed=${encodeURIComponent(src.url)}`);
      const data = await res.json();
      if (data && data.articles) {
        showToast(`Feed online! Fetched ${data.articles.length} headlines.`);
      } else {
        showToast("Feed returned 0 items.");
      }
    } catch {
      showToast("Error connecting to feed URL.");
    } finally {
      setTestingId(null);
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
        {/* Admin Header Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-[#131b2e] border border-[#1e293b] p-4 shadow-xl">
          <div className="absolute top-0 right-0 w-36 h-36 bg-primary/10 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-secondary" />
              <h1 className="text-sm font-bold text-[#dfe2f1]">
                Network Administration
              </h1>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                user.role === "admin"
                  ? "bg-secondary/20 text-secondary border border-secondary/30"
                  : "bg-error/20 text-error border border-error/30"
              }`}
            >
              {user.role} mode
            </span>
          </div>

          <p className="text-xs text-[#94a3b8] leading-relaxed">
            Configure decentralized news ingestion feeds, monitor node telemetry, and manage validator balances.
          </p>

          {user.role !== "admin" && (
            <div className="mt-3 p-3 rounded-xl bg-error/10 border border-error/30 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-error text-xs font-semibold">
                <Lock className="w-4 h-4" />
                <span>Restricted Access: Administrator Role Required</span>
              </div>
              <p className="text-[11px] text-[#94a3b8]">
                Please sign in with an administrator account to view or modify network parameters.
              </p>
              <Link
                href="/login"
                className="w-full py-2 rounded-lg bg-[#1c1f2a] hover:bg-[#262a35] text-xs font-bold text-center text-[#dfe2f1] border border-[#1e293b] transition"
              >
                Sign in with Admin Credentials
              </Link>
            </div>
          )}
        </section>

        {user.role === "admin" && (
          <>
            {/* Platform Telemetry Matrix */}
            <section className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-[#131b2e] border border-[#1e293b]">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase text-[#94a3b8]">
                    Network Miners
                  </span>
                  <Users className="w-4 h-4 text-primary" />
                </div>
                <span className="font-mono text-lg font-bold text-primary mt-1 block">
                  1,420 Active
                </span>
                <span className="text-[10px] text-[#94a3b8]">Across 42 regions</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#131b2e] border border-[#1e293b]">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase text-[#94a3b8]">
                    Total Mined DC
                  </span>
                  <Coins className="w-4 h-4 text-secondary" />
                </div>
                <span className="font-mono text-lg font-bold text-secondary mt-1 block">
                  248,910 DC
                </span>
                <span className="text-[10px] text-[#94a3b8]">Circulating off-chain</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#131b2e] border border-[#1e293b]">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase text-[#94a3b8]">
                    News Feeds
                  </span>
                  <Rss className="w-4 h-4 text-tertiary" />
                </div>
                <span className="font-mono text-lg font-bold text-tertiary mt-1 block">
                  {sources.filter((s) => s.active).length} / {sources.length} Active
                </span>
                <span className="text-[10px] text-[#94a3b8]">Auto-sync every 5m</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#131b2e] border border-[#1e293b]">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase text-[#94a3b8]">
                    Protocol SLA
                  </span>
                  <Activity className="w-4 h-4 text-primary" />
                </div>
                <span className="font-mono text-lg font-bold text-primary mt-1 block">
                  99.98%
                </span>
                <span className="text-[10px] text-primary">All clusters synced</span>
              </div>
            </section>

            {/* Manage News Sources Section */}
            <section className="flex flex-col p-4 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-md gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#dfe2f1] flex items-center gap-1.5">
                  <Rss className="w-4 h-4 text-primary" />
                  <span>Manage News APIs & Feeds</span>
                </h2>
                <span className="text-[10px] text-[#94a3b8]">
                  {sources.length} Configured
                </span>
              </div>

              {/* Add Source Form */}
              <form onSubmit={handleAddSource} className="flex flex-col gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Source Name (e.g. CoinDesk RSS)"
                  value={newSourceName}
                  onChange={(e) => setNewSourceName(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-[#0a0e18] border border-[#1e293b] text-xs text-[#dfe2f1] placeholder-[#64748b] focus:border-primary focus:outline-none"
                  required
                />
                <div className="flex gap-2">
                  <input
                    type="url"
                    placeholder="https://example.com/rss"
                    value={newSourceUrl}
                    onChange={(e) => setNewSourceUrl(e.target.value)}
                    className="flex-1 h-9 px-3 rounded-xl bg-[#0a0e18] border border-[#1e293b] text-xs text-[#dfe2f1] placeholder-[#64748b] focus:border-primary focus:outline-none"
                    required
                  />
                  <select
                    value={newSourceType}
                    onChange={(e) => setNewSourceType(e.target.value as "rss" | "json_api")}
                    className="h-9 px-2 rounded-xl bg-[#0a0e18] border border-[#1e293b] text-xs text-[#dfe2f1] focus:border-primary focus:outline-none"
                  >
                    <option value="rss">RSS</option>
                    <option value="json_api">JSON</option>
                  </select>
                  <button
                    type="submit"
                    className="px-3 h-9 rounded-xl bg-primary text-[#003824] text-xs font-bold hover:bg-primary-container active:scale-95 transition-all shadow-[0_0_12px_rgba(78,222,163,0.3)] flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </form>

              {/* Sources List */}
              <div className="space-y-2 pt-2 border-t border-[#1e293b]">
                {sources.map((src) => (
                  <div
                    key={src.id}
                    className="p-3 rounded-xl bg-[#0f131d] border border-[#1e293b] flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-2 h-2 rounded-full ${
                            src.active ? "bg-primary animate-pulse" : "bg-[#64748b]"
                          }`}
                        />
                        <span className="text-xs font-bold text-[#dfe2f1] truncate">
                          {src.name}
                        </span>
                      </div>

                      {/* Toggle Active Switch */}
                      <button
                        type="button"
                        onClick={() => handleToggleSource(src.id)}
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          src.active ? "bg-primary" : "bg-[#1e293b]"
                        }`}
                        title={src.active ? "Active" : "Inactive"}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            src.active ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    <span className="text-[10px] text-[#64748b] font-mono truncate">
                      {src.url}
                    </span>

                    <div className="flex items-center justify-between pt-1 border-t border-[#1e293b]/50">
                      <button
                        onClick={() => handleTestFeed(src)}
                        disabled={testingId === src.id}
                        type="button"
                        className="text-[11px] font-bold text-secondary hover:underline flex items-center gap-1"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>{testingId === src.id ? "Testing..." : "Test Feed"}</span>
                      </button>

                      <button
                        onClick={() => handleDeleteSource(src.id)}
                        type="button"
                        className="text-[11px] text-error hover:underline flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Users & Mining Explorer */}
            <section className="flex flex-col p-4 rounded-2xl bg-[#131b2e] border border-[#1e293b] shadow-md gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#dfe2f1] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-tertiary" />
                  <span>Registered Miners & Balances</span>
                </h2>
                <span className="text-[10px] text-[#94a3b8]">
                  {usersList.length} Accounts
                </span>
              </div>

              <div className="space-y-2">
                {usersList.map((u) => (
                  <div
                    key={u.id}
                    className="p-3 rounded-xl bg-[#0f131d] border border-[#1e293b] flex items-center justify-between text-xs"
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[#dfe2f1] truncate">
                          {u.email}
                        </span>
                        <span className="px-1.5 py-0.2 rounded text-[9px] uppercase font-bold bg-[#1c1f2a] text-secondary">
                          {u.role}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[#94a3b8] mt-0.5">
                        Ref: {u.referralCode}
                      </span>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="font-mono font-bold text-primary">
                        {u.balance.toFixed(2)} DC
                      </span>
                      <span className="text-[10px] text-[#64748b]">
                        {u.streakDays}d streak
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}