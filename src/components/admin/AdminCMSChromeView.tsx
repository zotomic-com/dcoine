import React, { useState } from 'react';
import {
  CheckCircle,
  Save,
  Plus,
  Trash2,
  Link2,
  Share2,
  PanelTop,
  PanelBottom,
  Globe,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { SiteChromeSettings, SiteFooterSection, SiteNavLink } from '../../types';

const ICON_OPTIONS = [
  'globe',
  'twitter',
  'telegram',
  'facebook',
  'instagram',
  'youtube',
  'github',
  'linkedin',
  'discord',
  'mail',
  'wallet',
  'pickaxe',
  'users',
  'repeat',
  'news',
  'shield',
];

interface LinkRowProps {
  link: SiteNavLink;
  onChange: (link: SiteNavLink) => void;
  onDelete: () => void;
}

const LinkRow: React.FC<LinkRowProps> = ({ link, onChange, onDelete }) => (
  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 space-y-2">
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
      <input
        type="text"
        value={link.label}
        onChange={(e) => onChange({ ...link, label: e.target.value })}
        placeholder="Label"
        className="sm:col-span-4 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
      />
      <div className="sm:col-span-5 relative">
        <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={link.url}
          onChange={(e) => onChange({ ...link, url: e.target.value })}
          placeholder="URL or tab (mining, wallet, https://…)"
          className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-8 pr-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
        />
      </div>
      <select
        value={link.icon || 'globe'}
        onChange={(e) => onChange({ ...link, icon: e.target.value })}
        className="sm:col-span-2 rounded-lg border border-slate-800 bg-slate-950 px-2 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
      >
        {ICON_OPTIONS.map((icon) => (
          <option key={icon} value={icon}>
            {icon}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={onDelete}
        title="Delete link"
        className="sm:col-span-1 flex items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-400 hover:text-rose-300 hover:border-rose-500/40"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
      <label className="flex items-center gap-1.5">
        <input
          type="checkbox"
          checked={link.isPublished}
          onChange={(e) => onChange({ ...link, isPublished: e.target.checked })}
          className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-950 text-amber-500"
        />
        Published
      </label>
      <label className="flex items-center gap-1.5">
        <input
          type="checkbox"
          checked={Boolean(link.openInNewTab)}
          onChange={(e) => onChange({ ...link, openInNewTab: e.target.checked })}
          className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-950 text-amber-500"
        />
        Open in new tab
      </label>
    </div>
  </div>
);

export const AdminCMSChromeView: React.FC = () => {
  const [chrome, setChrome] = useState<SiteChromeSettings>(() => StorageService.getSiteChrome());
  const [saved, setSaved] = useState(false);

  const update = (patch: Partial<SiteChromeSettings>) => setChrome((prev) => ({ ...prev, ...patch }));

  const updateHeaderLink = (index: number, link: SiteNavLink) => {
    const next = [...chrome.headerLinks];
    next[index] = link;
    update({ headerLinks: next });
  };

  const addHeaderLink = () => update({ headerLinks: [...chrome.headerLinks, StorageService.newSiteLink('New link')] });

  const removeHeaderLink = (index: number) =>
    update({ headerLinks: chrome.headerLinks.filter((_, i) => i !== index) });

  const updateSocialLink = (index: number, link: SiteNavLink) => {
    const next = [...chrome.socialLinks];
    next[index] = link;
    update({ socialLinks: next });
  };

  const addSocialLink = () => update({ socialLinks: [...chrome.socialLinks, StorageService.newSiteLink('Social')] });

  const removeSocialLink = (index: number) =>
    update({ socialLinks: chrome.socialLinks.filter((_, i) => i !== index) });

  const updateSection = (sectionIndex: number, patch: Partial<SiteFooterSection>) => {
    const next = [...chrome.footerSections];
    next[sectionIndex] = { ...next[sectionIndex], ...patch };
    update({ footerSections: next });
  };

  const addSection = () =>
    update({
      footerSections: [
        ...chrome.footerSections,
        { id: StorageService.newChromeId('footer'), title: 'New section', links: [], isPublished: true },
      ],
    });

  const removeSection = (sectionIndex: number) =>
    update({ footerSections: chrome.footerSections.filter((_, i) => i !== sectionIndex) });

  const updateSectionLink = (sectionIndex: number, linkIndex: number, link: SiteNavLink) => {
    const section = chrome.footerSections[sectionIndex];
    const links = [...section.links];
    links[linkIndex] = link;
    updateSection(sectionIndex, { links });
  };

  const addSectionLink = (sectionIndex: number) => {
    const section = chrome.footerSections[sectionIndex];
    updateSection(sectionIndex, { links: [...section.links, StorageService.newSiteLink('New link')] });
  };

  const removeSectionLink = (sectionIndex: number, linkIndex: number) => {
    const section = chrome.footerSections[sectionIndex];
    updateSection(sectionIndex, { links: section.links.filter((_, i) => i !== linkIndex) });
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    StorageService.saveSiteChrome(chrome);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Globe className="w-4 h-4 text-amber-400" />
            Header, Footer & Social Links
          </h3>
          <p className="text-xs text-slate-400">
            These links render on every page. Add, edit, reorder-free delete, and publish when ready.
          </p>
        </div>
        <button
          type="submit"
          className="flex items-center gap-2 px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition shadow-lg shadow-amber-500/20"
        >
          {saved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          <span>{saved ? 'Published!' : 'Publish Navigation'}</span>
        </button>
      </div>

      {/* Header links */}
      <section className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PanelTop className="w-4 h-4 text-amber-400" />
            <h4 className="text-sm font-bold text-white">Header Navigation</h4>
          </div>
          <button
            type="button"
            onClick={addHeaderLink}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <Plus className="h-3.5 w-3.5" />
            Add header link
          </button>
        </div>
        {chrome.headerLinks.length === 0 ? (
          <p className="text-[11px] text-slate-500">No header links. The header will show the brand only.</p>
        ) : (
          <div className="space-y-2">
            {chrome.headerLinks.map((link, index) => (
              <LinkRow
                key={link.id}
                link={link}
                onChange={(next) => updateHeaderLink(index, next)}
                onDelete={() => removeHeaderLink(index)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Footer sections */}
      <section className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PanelBottom className="w-4 h-4 text-amber-400" />
            <h4 className="text-sm font-bold text-white">Footer Sections</h4>
          </div>
          <button
            type="button"
            onClick={addSection}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <Plus className="h-3.5 w-3.5" />
            Add footer section
          </button>
        </div>

        {chrome.footerSections.length === 0 ? (
          <p className="text-[11px] text-slate-500">No footer sections yet.</p>
        ) : (
          <div className="space-y-3">
            {chrome.footerSections.map((section, sectionIndex) => (
              <div key={section.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={section.title}
                    onChange={(e) => updateSection(sectionIndex, { title: e.target.value })}
                    placeholder="Section title"
                    className="sm:col-span-5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs font-semibold text-white focus:border-amber-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={section.body || ''}
                    onChange={(e) => updateSection(sectionIndex, { body: e.target.value })}
                    placeholder="Optional short text"
                    className="sm:col-span-5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeSection(sectionIndex)}
                    title="Delete section"
                    className="sm:col-span-2 flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2 py-2 text-[11px] text-slate-400 hover:text-rose-300 hover:border-rose-500/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <input
                      type="checkbox"
                      checked={section.isPublished}
                      onChange={(e) => updateSection(sectionIndex, { isPublished: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-950 text-amber-500"
                    />
                    Published
                  </label>
                  <button
                    type="button"
                    onClick={() => addSectionLink(sectionIndex)}
                    className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
                  >
                    <Plus className="h-3 w-3" />
                    Add link
                  </button>
                </div>

                {section.links.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No links in this section.</p>
                ) : (
                  <div className="space-y-2">
                    {section.links.map((link, linkIndex) => (
                      <LinkRow
                        key={link.id}
                        link={link}
                        onChange={(next) => updateSectionLink(sectionIndex, linkIndex, next)}
                        onDelete={() => removeSectionLink(sectionIndex, linkIndex)}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div>
          <label className="text-xs font-semibold text-slate-300">Footer Note</label>
          <input
            type="text"
            value={chrome.footerNote}
            onChange={(e) => update({ footerNote: e.target.value })}
            placeholder="© 2026 Dcoine. All rights reserved."
            className="w-full mt-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
          />
        </div>
      </section>

      {/* Social links */}
      <section className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-amber-400" />
            <h4 className="text-sm font-bold text-white">Social Links</h4>
          </div>
          <button
            type="button"
            onClick={addSocialLink}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <Plus className="h-3.5 w-3.5" />
            Add social link
          </button>
        </div>
        {chrome.socialLinks.length === 0 ? (
          <p className="text-[11px] text-slate-500">No social links yet.</p>
        ) : (
          <div className="space-y-2">
            {chrome.socialLinks.map((link, index) => (
              <LinkRow
                key={link.id}
                link={link}
                onChange={(next) => updateSocialLink(index, next)}
                onDelete={() => removeSocialLink(index)}
              />
            ))}
          </div>
        )}
        <p className="text-[11px] text-slate-500">
          Pick an icon for each network. Social icons appear in the footer on every page.
        </p>
      </section>
    </form>
  );
};
