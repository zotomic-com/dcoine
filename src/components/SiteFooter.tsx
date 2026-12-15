import React, { useEffect, useMemo, useState } from 'react';
import {
  Globe,
  Twitter,
  Facebook,
  Instagram,
  Youtube,
  Github,
  Linkedin,
  Send,
  MessageCircle,
  Mail,
  Wallet,
  Pickaxe,
  Users,
  Repeat2,
  Newspaper,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { StorageService } from '../services/storage';
import { SiteBranding, SiteChromeSettings, SiteNavLink } from '../types';

const ICONS: Record<string, LucideIcon> = {
  globe: Globe,
  twitter: Twitter,
  telegram: Send,
  facebook: Facebook,
  instagram: Instagram,
  youtube: Youtube,
  github: Github,
  linkedin: Linkedin,
  discord: MessageCircle,
  mail: Mail,
  wallet: Wallet,
  pickaxe: Pickaxe,
  users: Users,
  repeat: Repeat2,
  news: Newspaper,
  shield: ShieldCheck,
};

const isExternal = (url: string) => /^https?:\/\//i.test(url) || url.startsWith('mailto:') || url.startsWith('tel:');

interface SiteFooterProps {
  onNavigateTab: (tab: string) => void;
  /** Members land on their profile dashboard from the footer Home link. */
  isLoggedIn?: boolean;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({ onNavigateTab, isLoggedIn = false }) => {
  const [chrome, setChrome] = useState<SiteChromeSettings>(() => StorageService.getSiteChrome());
  const [branding, setBranding] = useState<SiteBranding>(() => StorageService.getSiteBranding());

  useEffect(() => {
    let chromeBus: BroadcastChannel | null = null;
    let brandingBus: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        chromeBus = new BroadcastChannel('dcoine_chrome_bus');
        chromeBus.onmessage = (event) => {
          if (event.data?.type === 'CHROME_UPDATED') setChrome(event.data.payload);
        };
        brandingBus = new BroadcastChannel('dcoine_branding_bus');
        brandingBus.onmessage = (event) => {
          if (event.data?.type === 'BRANDING_UPDATED') setBranding(event.data.payload);
        };
      }
    } catch {}
    const handleStorage = () => {
      setChrome(StorageService.getSiteChrome());
      setBranding(StorageService.getSiteBranding());
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      chromeBus?.close();
      brandingBus?.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const sections = useMemo(
    () => chrome.footerSections.filter((section) => section.isPublished),
    [chrome.footerSections]
  );
  const socials = useMemo(
    () => chrome.socialLinks.filter((link) => link.isPublished && link.url),
    [chrome.socialLinks]
  );

  const navigateLink = (link: SiteNavLink) => {
    const target = (link.url || '').replace(/^\/+/, '').toLowerCase();
    const isHomeLink =
      link.label.trim().toLowerCase() === 'home' || target === '' || target === 'dashboard';
    if (isHomeLink && isLoggedIn) {
      onNavigateTab('profile');
      return;
    }
    onNavigateTab(link.url);
  };

  const renderLink = (link: SiteNavLink, className: string) => {
    if (isExternal(link.url)) {
      return (
        <a
          key={link.id}
          href={link.url}
          target={link.openInNewTab ? '_blank' : undefined}
          rel={link.openInNewTab ? 'noreferrer noopener' : undefined}
          className={className}
        >
          {link.label}
        </a>
      );
    }
    return (
      <button key={link.id} type="button" onClick={() => navigateLink(link)} className={className}>
        {link.label}
      </button>
    );
  };

  return (
    <footer className="mt-10 border-t border-slate-800/80 bg-slate-950/70">
      <div className="mx-auto max-w-5xl px-4 pt-8 pb-24 sm:pb-10 space-y-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3 lg:col-span-1">
            <div className="flex items-center gap-2">
              {branding.logoUrl && (
                <img
                  src={branding.logoUrl}
                  alt={`${branding.siteName} logo`}
                  className="h-8 w-8 object-contain"
                  loading="lazy"
                />
              )}
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-white">{branding.siteName}</div>
                <div className="truncate text-[11px] text-slate-400">{branding.tagline}</div>
              </div>
            </div>
          </div>

          {sections.map((section) => (
            <div key={section.id} className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">{section.title}</h4>
              {section.body && <p className="text-[11px] leading-relaxed text-slate-500">{section.body}</p>}
              <div className="flex flex-col items-start gap-1.5">
                {section.links
                  .filter((link) => link.isPublished && link.url)
                  .map((link) =>
                    renderLink(link, 'text-left text-xs text-slate-400 transition hover:text-amber-300')
                  )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-800/80 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-slate-500">{chrome.footerNote}</p>

          {socials.length > 0 && (
            <div className="flex items-center gap-2">
              {socials.map((link) => {
                const Icon = ICONS[(link.icon || 'globe').toLowerCase()] || Globe;
                return (
                  <a
                    key={link.id}
                    href={link.url}
                    target={link.openInNewTab ? '_blank' : undefined}
                    rel={link.openInNewTab ? 'noreferrer noopener' : undefined}
                    title={link.label}
                    aria-label={link.label}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-800 bg-slate-900 text-slate-400 transition hover:border-amber-500/40 hover:text-amber-300"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </footer>
  );
};
