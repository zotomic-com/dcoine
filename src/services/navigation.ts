import type { NavTab } from '../components/BottomNav';

/**
 * The app is a single page, but every section has a real URL so the address bar
 * (and shared links) show where the user is: /wallet, /p2p, /swap, …
 * Each path is rewritten to index.html in vercel.json.
 */
const TAB_PATHS: Record<NavTab, string> = {
  dashboard: '/',
  profile: '/profile',
  mining: '/mining',
  assistant: '/assistant',
  membership: '/membership',
  wallet: '/wallet',
  pools: '/pools',
  p2p: '/p2p',
  swap: '/swap',
  news: '/news',
  explorer: '/explorer',
  admin: '/admin',
};

const PATH_TABS: Record<string, NavTab> = Object.entries(TAB_PATHS).reduce(
  (acc, [tab, path]) => {
    acc[path] = tab as NavTab;
    return acc;
  },
  {} as Record<string, NavTab>
);

/** URL path that belongs to a section. */
export const pathForTab = (tab: NavTab): string => TAB_PATHS[tab] || '/';

/** Section encoded in a URL path, or null when the path is not a tab. */
export const tabFromPath = (pathname: string): NavTab | null => {
  const clean = `/${pathname}`.replace(/\/+/g, '/').replace(/\/+$/, '').toLowerCase() || '/';
  return PATH_TABS[clean] || null;
};
