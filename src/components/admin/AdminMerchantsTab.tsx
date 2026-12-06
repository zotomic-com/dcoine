import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  XCircle,
} from 'lucide-react';
import { MerchantApplication, MerchantApplicationStatus } from '../../types';
import { StorageService } from '../../services/storage';
import { ServerSync } from '../../services/serverSync';

type FilterKey = 'pending' | 'approved' | 'rejected' | 'all';

export const AdminMerchantsTab: React.FC = () => {
  const [applications, setApplications] = useState<MerchantApplication[]>(() =>
    StorageService.getMerchantApplications()
  );
  const [filter, setFilter] = useState<FilterKey>('pending');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const adminName = StorageService.getUser()?.username || 'Admin';

  const load = async () => {
    setLoading(true);
    const remote = await ServerSync.fetchMerchantApplications();
    if (remote) {
      setApplications(remote);
      StorageService.saveMerchantApplications(remote);
    } else {
      setApplications(StorageService.getMerchantApplications());
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const counts = useMemo(
    () => ({
      pending: applications.filter((a) => a.status === 'pending').length,
      approved: applications.filter((a) => a.status === 'approved').length,
      rejected: applications.filter((a) => a.status === 'rejected').length,
      all: applications.length,
    }),
    [applications]
  );

  const visible = applications
    .filter((a) => (filter === 'all' ? true : a.status === filter))
    .filter((a) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        a.username.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.businessName.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.submittedAt - a.submittedAt);

  const review = async (app: MerchantApplication, status: MerchantApplicationStatus) => {
    setSavingId(app.id);
    const adminNotes = notes[app.id] ?? app.adminNotes ?? '';
    const ok = await ServerSync.reviewMerchantApplication(app, status, adminNotes, adminName);
    if (!ok) {
      setSavingId(null);
      setNotice('Could not update this application on the server. Check your connection and admin permissions.');
      return;
    }

    const updated: MerchantApplication = {
      ...app,
      status,
      adminNotes,
      reviewedBy: adminName,
      reviewedAt: Date.now(),
    };
    setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    StorageService.updateMerchantApplicationStatus(app.id, status, adminNotes, adminName);

    // Keep the local user registry in sync when the applicant exists on this device.
    const users = StorageService.getUsersRegistry();
    const idx = users.findIndex((u) => u.id === app.userId);
    if (idx >= 0) {
      users[idx] = {
        ...users[idx],
        isMerchant: status === 'approved',
        merchantStatus: status,
        merchantApplicationId: app.id,
        merchantBusinessName: app.businessName,
        merchantSecurityPledge: status === 'approved' ? app.securityPledgeUsdt : 0,
      };
      StorageService.saveUsersRegistry(users);
    }

    setSavingId(null);
    setNotice(`Application ${status} for @${app.username}.`);
  };

  const statusBadge = (status: MerchantApplicationStatus) => {
    if (status === 'approved') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
          Approved
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
          Rejected
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
        Pending
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Merchant Applications</h1>
            <p className="text-xs text-slate-400">
              Review merchant onboarding requests. Applicants become merchants only after approval.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-200 hover:border-amber-500/50 transition disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {(
          [
            { key: 'pending', label: 'Pending', icon: Clock, tone: 'text-amber-300' },
            { key: 'approved', label: 'Approved', icon: CheckCircle2, tone: 'text-emerald-300' },
            { key: 'rejected', label: 'Rejected', icon: XCircle, tone: 'text-rose-300' },
            { key: 'all', label: 'Total', icon: Award, tone: 'text-slate-200' },
          ] as const
        ).map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setFilter(s.key)}
            className={`p-3 rounded-2xl border text-left transition ${
              filter === s.key
                ? 'bg-slate-900 border-amber-500/50'
                : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <s.icon className={`w-3.5 h-3.5 ${s.tone}`} />
              {s.label}
            </span>
            <span className={`block mt-1 text-lg font-bold font-mono ${s.tone}`}>{counts[s.key]}</span>
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by username, email, business or country…"
          className="w-full pl-9 pr-3.5 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
        />
      </div>

      {visible.length === 0 ? (
        <div className="p-10 text-center rounded-3xl bg-slate-900 border border-slate-800 text-sm text-slate-400">
          No {filter === 'all' ? '' : filter} merchant applications.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((app) => (
            <div
              key={app.id}
              className="rounded-3xl bg-slate-900 border border-slate-800 p-4 shadow-lg space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{app.businessName}</span>
                    {statusBadge(app.status)}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    @{app.username} · {app.email} · {app.country}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Submitted {new Date(app.submittedAt).toLocaleString()}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] text-slate-500 block">Security Pledge</span>
                  <span className="text-sm font-mono font-bold text-amber-300">
                    {app.securityPledgeUsdt.toLocaleString()} USDT
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-300">
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div>
                    <span className="text-slate-500">Contact: </span>
                    {app.contactPhone}
                  </div>
                  <div>
                    <span className="text-slate-500">Telegram: </span>
                    {app.telegram || '—'}
                  </div>
                  <div>
                    <span className="text-slate-500">Monthly volume: </span>$
                    {app.monthlyVolumeUsd.toLocaleString()} USD
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div>
                    <span className="text-slate-500">Payment methods: </span>
                    {app.paymentMethods.length > 0 ? app.paymentMethods.join(', ') : '—'}
                  </div>
                  <div>
                    <span className="text-slate-500">Experience: </span>
                    {app.experience || '—'}
                  </div>
                </div>
              </div>

              {app.status === 'pending' ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={notes[app.id] ?? app.adminNotes ?? ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [app.id]: e.target.value }))}
                    placeholder="Reviewer note (shown to the applicant when rejected)…"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingId === app.id}
                      onClick={() => void review(app, 'approved')}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Merchant
                    </button>
                    <button
                      type="button"
                      disabled={savingId === app.id}
                      onClick={() => void review(app, 'rejected')}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 font-bold text-xs transition disabled:opacity-60"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                    Reviewed by {app.reviewedBy || 'admin'}
                    {app.reviewedAt ? ` · ${new Date(app.reviewedAt).toLocaleString()}` : ''}
                  </span>
                  {app.adminNotes && <span className="text-slate-300">Note: {app.adminNotes}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
