import React, { useState } from 'react';
import {
  KeyRound,
  Plus,
  Edit2,
  Trash2,
  Save,
  X,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Type,
  Link2,
  MousePointerClick,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import {
  AuthContentKind,
  AuthContentPlacement,
  AuthContentSection,
} from '../../types';

const KIND_LABELS: Record<AuthContentKind, string> = {
  text: 'Text',
  link: 'Link',
  button: 'Button',
  both: 'Text + Link/Button',
};

const PLACEMENT_LABELS: Record<AuthContentPlacement, string> = {
  login: 'Sign In',
  signup: 'Create Account',
  both: 'Both (Sign In & Create Account)',
};

const emptySection = (order: number): AuthContentSection => ({
  id: '',
  title: '',
  kind: 'text',
  text: '',
  linkLabel: '',
  linkUrl: '',
  buttonLabel: '',
  placement: 'both',
  isPublished: true,
  order,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

export const AdminCMSAuthSectionsView: React.FC = () => {
  const [sections, setSections] = useState<AuthContentSection[]>(() =>
    StorageService.getAuthContentSections()
  );
  const [editing, setEditing] = useState<AuthContentSection | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const persist = (next: AuthContentSection[]) => {
    const sorted = [...next].sort((a, b) => a.order - b.order);
    setSections(sorted);
    StorageService.saveAuthContentSections(sorted);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.kind !== 'text' && editing.kind !== 'both' && !editing.linkUrl && !editing.buttonLabel) {
      alert('Add a link URL or button label for this section type.');
      return;
    }

    const now = Date.now();
    if (editing.id) {
      persist(
        sections.map((s) =>
          s.id === editing.id ? { ...editing, updatedAt: now } : s
        )
      );
      showToast('Auth section updated.');
    } else {
      const created: AuthContentSection = {
        ...editing,
        id: `auth-${now}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      persist([...sections, created]);
      showToast('Auth section added.');
    }
    setEditing(null);
  };

  const handleDelete = (id: string) => {
    if (!confirm('Delete this auth content section?')) return;
    persist(sections.filter((s) => s.id !== id));
    showToast('Auth section deleted.');
  };

  const handleTogglePublished = (id: string) => {
    persist(
      sections.map((s) =>
        s.id === id ? { ...s, isPublished: !s.isPublished, updatedAt: Date.now() } : s
      )
    );
    showToast('Visibility updated.');
  };

  const handleMove = (id: string, direction: -1 | 1) => {
    const index = sections.findIndex((s) => s.id === id);
    if (index < 0) return;
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    [next[index], next[target]] = [next[target], next[index]];
    persist(next.map((s, i) => ({ ...s, order: i + 1 })));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/10">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-amber-400" />
            Sign In &amp; Create Account Content
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Add, edit, reorder or delete the text, links and buttons shown on the authentication screens.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(emptySection(sections.length + 1))}
          className="flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition shadow-md shadow-amber-500/20 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Section
        </button>
      </div>

      {sections.length === 0 && (
        <div className="p-8 rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 text-center">
          <Layers className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          <p className="text-xs text-slate-400">
            No auth content sections yet. Add text, a referral link or a button to show on Sign In / Create Account.
          </p>
        </div>
      )}

      <div className="space-y-3">
        {sections.map((section, index) => (
          <div
            key={section.id}
            className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-lg"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
                    #{section.order}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-semibold flex items-center gap-1">
                    <Type className="w-2.5 h-2.5" />
                    {KIND_LABELS[section.kind]}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 font-semibold">
                    {PLACEMENT_LABELS[section.placement]}
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                      section.isPublished
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-slate-700/50 text-slate-400'
                    }`}
                  >
                    {section.isPublished ? 'Published' : 'Draft'}
                  </span>
                </div>
                {section.title && (
                  <h4 className="text-xs font-bold text-white truncate">{section.title}</h4>
                )}
                {section.text && (
                  <p className="text-[11px] text-slate-400 line-clamp-2 whitespace-pre-line">
                    {section.text}
                  </p>
                )}
                {section.linkUrl && (
                  <p className="text-[10px] text-amber-400 truncate flex items-center gap-1 mt-1">
                    <Link2 className="w-3 h-3" />
                    {section.linkLabel || 'Link'}: {section.linkUrl}
                  </p>
                )}
                {section.buttonLabel && (
                  <p className="text-[10px] text-emerald-300 truncate flex items-center gap-1 mt-0.5">
                    <MousePointerClick className="w-3 h-3" />
                    Button: {section.buttonLabel}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleMove(section.id, -1)}
                  disabled={index === 0}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  title="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(section.id, 1)}
                  disabled={index === sections.length - 1}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  title="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTogglePublished(section.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  title={section.isPublished ? 'Unpublish' : 'Publish'}
                >
                  {section.isPublished ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing({ ...section })}
                  className="p-1.5 rounded-lg text-amber-300 hover:bg-slate-800 cursor-pointer"
                  title="Edit"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(section.id)}
                  className="p-1.5 rounded-lg text-rose-400 hover:bg-slate-800 cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                {editing.id ? 'Edit Auth Section' : 'Add Auth Section'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-slate-300 block mb-1">Show On</label>
                <select
                  value={editing.placement}
                  onChange={(e) =>
                    setEditing({ ...editing, placement: e.target.value as AuthContentPlacement })
                  }
                  className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                >
                  {(Object.keys(PLACEMENT_LABELS) as AuthContentPlacement[]).map((key) => (
                    <option key={key} value={key}>
                      {PLACEMENT_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-300 block mb-1">Type</label>
                <select
                  value={editing.kind}
                  onChange={(e) => setEditing({ ...editing, kind: e.target.value as AuthContentKind })}
                  className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                >
                  {(Object.keys(KIND_LABELS) as AuthContentKind[]).map((key) => (
                    <option key={key} value={key}>
                      {KIND_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Title (optional)</label>
              <input
                type="text"
                value={editing.title || ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="e.g. Need an invite code?"
                className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>

            {(editing.kind === 'text' || editing.kind === 'both') && (
              <div>
                <label className="text-[11px] text-slate-300 block mb-1">Body Text</label>
                <textarea
                  rows={3}
                  value={editing.text || ''}
                  onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                  placeholder="Text shown on the auth screen"
                  className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white resize-y"
                />
              </div>
            )}

            {(editing.kind === 'link' || editing.kind === 'button' || editing.kind === 'both') && (
              <>
                <div>
                  <label className="text-[11px] text-slate-300 block mb-1">
                    Link / Button URL
                  </label>
                  <input
                    type="url"
                    value={editing.linkUrl || ''}
                    onChange={(e) => setEditing({ ...editing, linkUrl: e.target.value })}
                    placeholder="https://... or ?ref=DCOIN-XXXX"
                    className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                {(editing.kind === 'link' || editing.kind === 'both') && (
                  <div>
                    <label className="text-[11px] text-slate-300 block mb-1">Link Label</label>
                    <input
                      type="text"
                      value={editing.linkLabel || ''}
                      onChange={(e) => setEditing({ ...editing, linkLabel: e.target.value })}
                      placeholder="e.g. Get a referral code"
                      className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                  </div>
                )}
                {(editing.kind === 'button' || editing.kind === 'both') && (
                  <div>
                    <label className="text-[11px] text-slate-300 block mb-1">Button Label</label>
                    <input
                      type="text"
                      value={editing.buttonLabel || ''}
                      onChange={(e) => setEditing({ ...editing, buttonLabel: e.target.value })}
                      placeholder="e.g. Request Invite"
                      className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                  </div>
                )}
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-slate-300 block mb-1">Order</label>
                <input
                  type="number"
                  min={1}
                  value={editing.order}
                  onChange={(e) =>
                    setEditing({ ...editing, order: Number(e.target.value) || 1 })
                  }
                  className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 mt-6 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.isPublished}
                  onChange={(e) => setEditing({ ...editing, isPublished: e.target.checked })}
                  className="accent-amber-500"
                />
                Published
              </label>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Section
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold shadow-xl flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          {toast}
        </div>
      )}
    </div>
  );
};
