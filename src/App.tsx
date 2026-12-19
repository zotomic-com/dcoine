/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { Header } from './components/Header';
import { BottomNav, NavTab } from './components/BottomNav';
import { GuestHomeView } from './components/GuestHomeView';
import { SiteFooter } from './components/SiteFooter';
import { AdminSidebar } from './components/AdminSidebar';
import { UserSidebar } from './components/UserSidebar';

import { PWAInstallBanner } from './components/PWAInstallBanner';
import { AnnouncementTicker } from './components/AnnouncementTicker';
import { NotificationModal } from './components/NotificationModal';
import { GlobalAdCode } from './components/GlobalAdCode';
import { AppLockScreen } from './components/AppLockScreen';
import { WalletPasswordModal } from './components/WalletPasswordModal';
import {
  AppNotification,
  BlockchainNetwork,
  MiningSession,
  TokenItem,
  UserProfile,
  UserSecuritySettings,
  UserWallet,
} from './types';
import { NETWORKS, StorageService } from './services/storage';
import { MarketService } from './services/marketService';
import { UserSession } from './services/userSession';
import { AdsService } from './services/adsService';
import { applyBranding } from './services/branding';
import { DeviceLock } from './services/deviceLock';
import { SecurityService } from './services/securityService';
import { MiningAssistantService } from './services/miningAssistant';
import { MembershipService } from './services/membership';
import { pathForTab, tabFromPath } from './services/navigation';

// Route-level code splitting: heavy views load on demand so first paint stays light.
const MiningView = React.lazy(() =>
  import('./components/MiningView').then((m) => ({ default: m.MiningView }))
);
const WalletView = React.lazy(() =>
  import('./components/WalletView').then((m) => ({ default: m.WalletView }))
);
const PoolsView = React.lazy(() =>
  import('./components/PoolsView').then((m) => ({ default: m.PoolsView }))
);
const P2PView = React.lazy(() =>
  import('./components/P2PView').then((m) => ({ default: m.P2PView }))
);
const SwapView = React.lazy(() =>
  import('./components/SwapView').then((m) => ({ default: m.SwapView }))
);
const NewsView = React.lazy(() =>
  import('./components/NewsView').then((m) => ({ default: m.NewsView }))
);
const ExplorerView = React.lazy(() =>
  import('./components/ExplorerView').then((m) => ({ default: m.ExplorerView }))
);
const DashboardView = React.lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const MiningAssistantView = React.lazy(() =>
  import('./components/MiningAssistantView').then((m) => ({ default: m.MiningAssistantView }))
);
const MembershipView = React.lazy(() =>
  import('./components/MembershipView').then((m) => ({ default: m.MembershipView }))
);
const AdminView = React.lazy(() =>
  import('./components/AdminView').then((m) => ({ default: m.AdminView }))
);
// Auth modal carries the TOTP library; load it only when the user opens it.
const AuthModal = React.lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);

const DEFAULT_VAULT: UserWallet = {
  id: 'w-primary',
  name: 'Main Dcoine Vault',
  // Address is generated per account by StorageService; never a shared constant.
  address: '',
  network: 'dcoine',
  isNative: true,
  lockedBalance: 0.0,
  createdAt: Date.now(),
};

type AppTheme = 'dark' | 'light';

const THEME_CHOICE_KEY = 'dcoine_theme_choice';

function getStoredTheme(): AppTheme | null {
  try {
    // Only an explicit toggle is stored here. The older `dcoine_theme` key
    // was written on every load (even without a toggle), so it cannot be
    // trusted to distinguish a manual choice from the old dark default.
    const stored = localStorage.getItem(THEME_CHOICE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : null;
  } catch {
    return null;
  }
}

function getSystemTheme(): AppTheme {
  try {
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export default function App() {
  // Core Application State
  const [user, setUser] = useState<UserProfile | null>(() => StorageService.getUser());
  // A saved choice wins; otherwise follow the device's colour preference and
  // keep following it until the user explicitly toggles the theme.
  const [theme, setTheme] = useState<AppTheme>(() => getStoredTheme() || getSystemTheme());
  const hasExplicitTheme = useRef<boolean>(getStoredTheme() !== null);
  const [networks, setNetworks] = useState<BlockchainNetwork[]>(() => StorageService.getAllNetworks());
  const [p2pTab, setP2pTab] = useState<'market' | 'orders' | 'wallet' | 'merchant' | 'profile'>('market');
  const [wallets, setWallets] = useState<UserWallet[]>(() => StorageService.getWallets());
  const [activeWallet, setActiveWallet] = useState<UserWallet>(() => wallets[0] || DEFAULT_VAULT);
  const hasNativeWallet = wallets.some((w) => !w.isExternal && Boolean(w.address));
  const [activeNetwork, setActiveNetwork] = useState<BlockchainNetwork>(() => StorageService.getActiveNetwork() || NETWORKS[0]);
  const [tokens, setTokens] = useState<TokenItem[]>(() => MarketService.normalizeTokens(StorageService.getTokens()));
  const [pricesUpdatedAt, setPricesUpdatedAt] = useState<number>(() => Date.now());
  const [miningSession, setMiningSession] = useState<MiningSession>(() => StorageService.getMiningSession());

  // Device PIN lock: armed after a wallet has a 6-digit PIN. It unlocks the app
  // only after the user's configured inactivity timeout on untrusted devices.
  const [isLocked, setIsLocked] = useState(false);
  const [pinSetupWallet, setPinSetupWallet] = useState<UserWallet | null>(null);
  const [securitySettings, setSecuritySettings] = useState<UserSecuritySettings>(() => {
    const uid = StorageService.getUser()?.id;
    const cached = uid ? DeviceLock.getCachedSettings(uid) : null;
    return cached ? SecurityService.normalize(cached) : SecurityService.defaults();
  });
  const [securityReady, setSecurityReady] = useState(false);

  // Dark / light theme — applied at the document root for CSS overrides.
  useEffect(() => {
    const root = document.documentElement;
    const light = theme === 'light';
    root.classList.toggle('light', light);
    root.classList.toggle('dark', !light);
    root.style.colorScheme = theme;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = light ? '#f8fafc' : '#0b0f19';
  }, [theme]);

  // Follow live device appearance changes only while the user has not picked a
  // theme manually. Once toggled, their stored choice remains authoritative.
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: light)');
    if (!media) return;
    const handleChange = (event: MediaQueryListEvent) => {
      if (!hasExplicitTheme.current) setTheme(event.matches ? 'light' : 'dark');
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const handleToggleTheme = () => {
    const next: AppTheme = theme === 'dark' ? 'light' : 'dark';
    hasExplicitTheme.current = true;
    try {
      localStorage.setItem(THEME_CHOICE_KEY, next);
      localStorage.setItem('dcoine_theme', next);
    } catch {}
    setTheme(next);
  };

  const refreshNetworks = () => setNetworks(StorageService.getAllNetworks());

  // Role-Based Navigation & Mode
  const [currentTab, setCurrentTab] = useState<NavTab>(() => {
    // Deep links win: /wallet opens the wallet section directly.
    const fromUrl = tabFromPath(window.location.pathname);
    if (fromUrl) return fromUrl;
    // The home page is the public landing page for guests and members alike.
    return 'dashboard';
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalInitialMode, setAuthModalInitialMode] = useState<'login' | 'signup' | 'admin_login'>('login');
  const [isAdminMode, setIsAdminMode] = useState<boolean>(() => {
    const active = StorageService.getUser();
    return active?.role === 'admin';
  });
  const [isAdminSidebarOpen, setIsAdminSidebarOpen] = useState(false);
  const [isUserSidebarOpen, setIsUserSidebarOpen] = useState(false);
  const [adminSection, setAdminSection] = useState('dashboard');

  // Wallet, Pools, P2P, Swap and the profile dashboard are account-only.
  useEffect(() => {
    if (
      !user &&
      (currentTab === 'wallet' ||
        currentTab === 'pools' ||
        currentTab === 'p2p' ||
        currentTab === 'swap' ||
        currentTab === 'profile')
    ) {
      setCurrentTab('dashboard');
    }
    if (currentTab === 'admin' && user?.role !== 'admin') {
      setCurrentTab('dashboard');
    }
  }, [user, currentTab]);

  // Keep the address bar in step with the active section (/wallet, /p2p, …).
  const urlSyncReady = useRef(false);
  const poppedHistory = useRef(false);
  useEffect(() => {
    const nextPath = pathForTab(currentTab);
    const query = window.location.search || '';
    const currentPath =
      `/${window.location.pathname}`.replace(/\/+/g, '/').replace(/\/+$/, '') || '/';

    if (currentPath === nextPath) {
      urlSyncReady.current = true;
      poppedHistory.current = false;
      return;
    }

    // On the very first render only rewrite known paths; leave marketing pages
    // such as /about untouched until the user actually navigates.
    if (!urlSyncReady.current) {
      urlSyncReady.current = true;
      if (tabFromPath(currentPath) || currentPath === '/') {
        window.history.replaceState({ tab: currentTab }, '', nextPath + query);
      }
      return;
    }

    const state = { tab: currentTab };
    if (poppedHistory.current) {
      poppedHistory.current = false;
      window.history.replaceState(state, '', nextPath + query);
    } else {
      window.history.pushState(state, '', nextPath + query);
    }
  }, [currentTab]);

  // Browser back/forward moves between sections.
  useEffect(() => {
    const handlePopState = () => {
      poppedHistory.current = true;
      setCurrentTab(tabFromPath(window.location.pathname) || 'dashboard');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Keep the selected wallet in sync, and fall back to the empty sentinel when
  // the account has not created its wallet yet (manual onboarding).
  useEffect(() => {
    setActiveWallet((previous) => {
      const match = wallets.find((w) => w.id === previous.id);
      return match || wallets[0] || DEFAULT_VAULT;
    });
  }, [wallets]);

  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [notifications, setNotifications] = useState<AppNotification[]>(() => StorageService.getNotifications());
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);
  const [contentReady, setContentReady] = useState(false);

  // Pull the published frontend ad config (Monetag etc.) for every visitor
  useEffect(() => {
    void AdsService.pull();
  }, []);

  // Apply admin-managed favicon / PWA icon once content is hydrated.
  useEffect(() => {
    if (!contentReady) return;
    applyBranding();
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('dcoine_branding_bus');
        bc.onmessage = (event) => {
          if (event.data?.type === 'BRANDING_UPDATED') applyBranding(event.data.payload);
        };
      }
    } catch {}
    return () => {
      bc?.close();
    };
  }, [contentReady]);

  // Restore the Supabase Auth session on boot and hydrate server-side state
  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      const restored = await UserSession.restore();
      if (cancelled) return;

      try {
        // Global site content is database-backed; load it before the first
        // render so an admin's published hero/CMS text is visible everywhere.
        await StorageService.initContent();
      } catch {}
      if (cancelled) return;

      if (!restored) {
        setUser(null);
        setIsAdminMode(false);
        setCurrentTab('dashboard');
        setSecuritySettings(SecurityService.defaults());
        setIsLocked(false);
        setSecurityReady(true);
        setContentReady(true);
        return;
      }

      let restoredSecurity = SecurityService.defaults();
      try {
        restoredSecurity = await SecurityService.load(restored.id);
      } catch {}
      if (cancelled) return;
      setSecuritySettings(restoredSecurity);

      setUser(restored);
      setIsAdminMode(restored.role === 'admin');
      // Keep the section encoded in the URL on refresh/deep links instead of
      // always resetting to the home page.
      const deepTab = tabFromPath(window.location.pathname);
      if (restored.role === 'admin') {
        setCurrentTab('admin');
      } else if (deepTab && deepTab !== 'admin') {
        setCurrentTab(deepTab);
      } else {
        setCurrentTab('dashboard');
      }
      const restoredWallets = StorageService.getWallets();
      setWallets(restoredWallets);
      setActiveWallet(restoredWallets[0] || DEFAULT_VAULT);
      setTokens(MarketService.normalizeTokens(StorageService.getTokens()));
      setMiningSession(StorageService.getMiningSession());
      setNotifications(StorageService.getNotifications());

      // A hard refresh inside the inactivity window (or on a trusted device)
      // stays unlocked; otherwise the PIN screen is shown.
      let shouldLock = false;
      if (restored.role !== 'admin') {
        const pinWallet = restoredWallets.find(
          (w) => w.passwordKind === 'pin' && StorageService.hasWalletPassword(w.id)
        );
        if (pinWallet && restoredSecurity.device_lock_enabled) {
          DeviceLock.enable(restored.id, pinWallet.id);
          shouldLock = DeviceLock.shouldLockAfterInactivity(restored.id, restoredSecurity);
          if (!shouldLock) DeviceLock.markActivity(restored.id, true);
        }
      }
      setIsLocked(shouldLock);
      setSecurityReady(true);
      setContentReady(true);
    };

    restore();
    return () => {
      cancelled = true;
    };
  }, []);

  // Remember the latest interaction and lock the app once the configured
  // inactivity window elapses on an untrusted device.
  useEffect(() => {
    if (!user || isLocked) return;
    if (!securitySettings.device_lock_enabled || securitySettings.device_trusted) return;
    const userId = user.id;
    DeviceLock.markActivity(userId, true);
    const onActivity = () => DeviceLock.markActivity(userId);
    const activityEvents: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
      'wheel',
    ];
    activityEvents.forEach((eventName) =>
      window.addEventListener(eventName, onActivity, { passive: true })
    );
    const checkIdle = () => {
      if (DeviceLock.shouldLockAfterInactivity(userId, securitySettings)) {
        setIsLocked(true);
        setIsUserSidebarOpen(false);
      }
    };
    const interval = window.setInterval(checkIdle, 15000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkIdle();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      activityEvents.forEach((eventName) =>
        window.removeEventListener(eventName, onActivity)
      );
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    user?.id,
    isLocked,
    securitySettings.device_lock_enabled,
    securitySettings.device_trusted,
    securitySettings.inactivity_minutes,
  ]);

  // Arm the device lock record as soon as the signed-in member has a PIN wallet.
  useEffect(() => {
    if (!user || user.role === 'admin' || !securitySettings.device_lock_enabled) return;
    const pinWallet = wallets.find(
      (w) => w.passwordKind === 'pin' && StorageService.hasWalletPassword(w.id)
    );
    if (pinWallet && DeviceLock.get()?.walletId !== pinWallet.id) {
      DeviceLock.enable(user.id, pinWallet.id);
      DeviceLock.markActivity(user.id, true);
    }
  }, [wallets, user?.id, user?.role, securitySettings.device_lock_enabled]);

  // Returning from a mobile wallet deep link (?connect=<provider>) must land on
  // the wallet tab so the auto-connect effect can run inside the wallet browser.
  useEffect(() => {
    if (!user) return;
    try {
      const params = new URLSearchParams(window.location.search);
      let pending: string | null = null;
      try {
        pending = sessionStorage.getItem('dcoine_pending_wallet_connect');
      } catch {}
      if (params.get('connect') || pending) {
        setIsAdminMode(false);
        setCurrentTab('wallet');
      }
    } catch {}
  }, [user?.id]);

  // Poll the server for new notifications (admin "new user" alerts, etc.)
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const refresh = async () => {
      const list = await UserSession.refreshNotifications();
      if (!cancelled && list) setNotifications(list);
    };

    refresh();
    const interval = setInterval(refresh, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user?.id]);

  // Idle-mining reminder: once per 20h, drop a bell notification when the
  // signed-in user has no active mining session.
  useEffect(() => {
    if (!user || user.role === 'admin' || miningSession.isActive) return;
    const key = `dcoine_mining_reminder_${user.id}`;
    try {
      const last = Number(localStorage.getItem(key) || 0);
      if (Date.now() - last < 20 * 60 * 60 * 1000) return;
      StorageService.addNotification({
        recipientRole: 'user',
        title: 'Your mining reactor is idle',
        message: 'Start your free 24-hour mining session to keep earning DCOIN every day.',
        type: 'mining',
        linkTab: 'mining',
        isRead: false,
      });
      localStorage.setItem(key, String(Date.now()));
      setNotifications(StorageService.getNotifications());
    } catch {}
  }, [user?.id, user?.role, miningSession.isActive]);

  // Warm the membership badge cache from the database so badges rendered in
  // the header, sidebar and dashboard resolve custom admin colors/icons too.
  useEffect(() => {
    let cancelled = false;
    void MembershipService.getState().then(() => {
      if (cancelled) return;
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Paid Mining Assistant: claim + restart mining server-side on every visit
  // (plus a periodic tick). No ads are shown for assistant users.
  useEffect(() => {
    if (!user || user.role === 'admin') return;
    let cancelled = false;

    const run = async () => {
      const result = await MiningAssistantService.tick();
      if (cancelled || !result?.active) return;
      if (Number(result.claimed_now || 0) > 0) {
        const refreshed = await UserSession.hydrateFromServer(user.id);
        if (cancelled) return;
        if (refreshed) setUser(refreshed);
        setMiningSession(StorageService.getMiningSession());
        setTokens(MarketService.normalizeTokens(StorageService.getTokens()));
        setWallets(StorageService.getWallets());
      }
    };

    void run();
    const interval = setInterval(run, 15 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user?.id]);

  // Sync notifications & cross-tab session state in real-time
  useEffect(() => {
    const handleUpdate = () => {
      setNotifications(StorageService.getNotifications());
      const activeUser = StorageService.getUser();
      setUser(activeUser);
      if (activeUser?.role === 'admin') {
        setIsAdminMode(true);
      } else {
        setIsAdminMode(false);
      }
    };

    let notifChannel: BroadcastChannel | null = null;
    let sessionChannel: BroadcastChannel | null = null;

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        notifChannel = new BroadcastChannel('dcoine_notifications_bus');
        notifChannel.onmessage = handleUpdate;

        sessionChannel = new BroadcastChannel('dcoine_session_bus');
        sessionChannel.onmessage = (event) => {
          if (event.data?.type === 'USER_LOGGED_IN') {
            setUser(event.data.user);
            if (event.data.user?.role === 'admin') {
              setIsAdminMode(true);
              setCurrentTab('admin');
            } else {
              setIsAdminMode(false);
              setCurrentTab('dashboard');
            }
          } else if (event.data?.type === 'USER_LOGGED_OUT') {
            setUser(null);
            setIsAdminMode(false);
            setCurrentTab('dashboard');
          }
        };
      }
    } catch {}

    window.addEventListener('storage', handleUpdate);
    return () => {
      if (notifChannel) notifChannel.close();
      if (sessionChannel) sessionChannel.close();
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  // Compute unread count for current role
  const unreadNotificationsCount = notifications.filter((n) => {
    const applies =
      n.recipientRole === 'all' ||
      (isAdminMode ? n.recipientRole === 'admin' : n.recipientRole === 'user');
    return applies && !n.isRead;
  }).length;

  // Connectivity Listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Auto-detect referral code in URL query string: ?ref=DCOIN-ABCD
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref');
    if (!refParam) return;
    const clean = StorageService.normalizeReferralCode(refParam);
    if (!clean) return;
    try {
      localStorage.setItem('dcoine_pending_ref', clean);
    } catch {}

    // Strip ?ref from the address bar so it never re-triggers after signup/logout
    try {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    } catch {}

    if (!user) {
      setAuthModalInitialMode('signup');
      setAuthModalOpen(true);
    }
  }, [user]);

  // Live market price sync (real spot prices from CoinGecko, cached ~60s)
  const refreshLivePrices = useCallback(async (force = false) => {
    try {
      const prices = await MarketService.fetchLivePrices(force);
      if (!prices) return;
      const current = StorageService.getTokens();
      const updated = MarketService.applyLivePrices(current, prices);
      StorageService.saveTokens(updated);
      setTokens(updated);
      setPricesUpdatedAt(Date.now());
    } catch {}
  }, []);

  useEffect(() => {
    let cancelled = false;

    const boot = async () => {
      // Source the supported-asset catalog from Supabase (falls back to local tokens)
      try {
        const remote = await MarketService.fetchRemoteTokens();
        if (!cancelled && remote && remote.length > 0) {
          const merged = MarketService.mergeRemoteTokens(StorageService.getTokens(), remote);
          StorageService.saveTokens(merged);
          setTokens(merged);
        }
      } catch {}

      if (!cancelled) await refreshLivePrices(false);
    };

    boot();
    const interval = setInterval(() => refreshLivePrices(true), 60000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [refreshLivePrices]);

  // Handle Network Change
  const handleSelectNetwork = (network: BlockchainNetwork) => {
    setActiveNetwork(network);
    StorageService.setActiveNetwork(network.id);
  };

  // Handle Admin Toggle (Strictly restricted to users with role === 'admin')
  const handleToggleAdmin = () => {
    if (!user || user.role !== 'admin') {
      return;
    }
    if (isAdminMode) {
      setIsAdminMode(false);
      setCurrentTab('dashboard');
    } else {
      setIsAdminMode(true);
      setCurrentTab('admin');
    }
  };

  // Handle User Logout (Clears session, resets to guest mode)
  const handleLogout = () => {
    void UserSession.logout();
    DeviceLock.clear();
    setIsLocked(false);
    setPinSetupWallet(null);
    setSecuritySettings(SecurityService.defaults());
    setUser(null);
    setIsAdminMode(false);
    setIsAdminSidebarOpen(false);
    setIsUserSidebarOpen(false);
    setCurrentTab('dashboard');
  };

  const handleSecuritySettingsChange = (next: UserSecuritySettings) => {
    setSecuritySettings(next);
    if (!user) return;
    if (next.device_lock_enabled) {
      const pinWallet = wallets.find(
        (w) => w.passwordKind === 'pin' && StorageService.hasWalletPassword(w.id)
      );
      if (pinWallet) DeviceLock.enable(user.id, pinWallet.id);
      if (!next.device_trusted) DeviceLock.markActivity(user.id, true);
    }
  };

  const handleLockNow = () => {
    if (!user) return;
    const pinWallet = wallets.find(
      (w) => w.passwordKind === 'pin' && StorageService.hasWalletPassword(w.id)
    );
    if (!pinWallet) return;
    DeviceLock.enable(user.id, pinWallet.id);
    setIsUserSidebarOpen(false);
    setIsLocked(true);
  };

  // Safe tab change: prevent non-admins from viewing admin tab
  const handleTabChange = (tab: NavTab) => {
    // Wallet, Pools, P2P, Swap and the profile dashboard require a registered account.
    if (
      (tab === 'wallet' ||
        tab === 'pools' ||
        tab === 'p2p' ||
        tab === 'swap' ||
        tab === 'profile') &&
      !user
    ) {
      setAuthModalInitialMode('signup');
      setAuthModalOpen(true);
      return;
    }
    // Deposits, withdrawals, sends, swaps and P2P transfers need a wallet.
    // Send the user to the wallet page, where the create-wallet flow starts.
    if (user && !hasNativeWallet && (tab === 'p2p' || tab === 'swap')) {
      setCurrentTab('wallet');
      return;
    }
    if (tab === 'admin') {
      if (!user || user.role !== 'admin') {
        setCurrentTab('dashboard');
        return;
      }
      setIsAdminMode(true);
      setCurrentTab('admin');
      return;
    }
    setCurrentTab(tab);
  };

  const handleOpenWallet = () => {
    if (!user) {
      setAuthModalInitialMode('signup');
      setAuthModalOpen(true);
      return;
    }
    setCurrentTab('wallet');
  };

  // Handle successful login or registration
  const handleLoginSuccess = async (
    authenticatedUser: UserProfile,
    asAdmin: boolean,
    options?: { rememberMe?: boolean }
  ) => {
    // Re-hydrate from the database now that the signed-in account is known, so
    // admin-only settings (CMS pages, integrations, etc.) load before the admin
    // panel mounts instead of being displayed as defaults.
    const [, nextSecurity] = await Promise.all([
      StorageService.initContent(),
      SecurityService.load(authenticatedUser.id),
    ]);
    setSecuritySettings(nextSecurity);
    setUser(authenticatedUser);
    if (asAdmin || authenticatedUser.role === 'admin') {
      setIsAdminMode(true);
      setCurrentTab('admin');
    } else {
      setIsAdminMode(false);
      // Logged-in members land on the shared home (landing) page.
      setCurrentTab('dashboard');
    }
    // Update live tokens and wallets for this user
    const refreshedWallets = StorageService.getWallets();
    setWallets(refreshedWallets);
    setActiveWallet(refreshedWallets[0] || DEFAULT_VAULT);
    setTokens(MarketService.normalizeTokens(StorageService.getTokens()));
    setMiningSession(StorageService.getMiningSession());
    setNotifications(StorageService.getNotifications());
    if (refreshedWallets.length > 0) setActiveWallet(refreshedWallets[0]);
    setIsLocked(false);
    DeviceLock.markActivity(authenticatedUser.id, true);

    if (!asAdmin && authenticatedUser.role !== 'admin') {
      const pinWallet = refreshedWallets.find(
        (w) => w.passwordKind === 'pin' && StorageService.hasWalletPassword(w.id)
      );
      if (pinWallet) {
        // Arm the inactivity auto-lock for members with a wallet PIN (the app
        // stays unlocked right after login; it locks after inactivity).
        if (nextSecurity.device_lock_enabled) {
          DeviceLock.enable(authenticatedUser.id, pinWallet.id);
        }
      } else if (
        options?.rememberMe &&
        refreshedWallets[0] &&
        !StorageService.hasWalletPassword(refreshedWallets[0].id)
      ) {
        // Never ask again once any PIN/password exists for the wallet.
        setPinSetupWallet(refreshedWallets[0]);
      }
    }
  };

  if (!contentReady || !securityReady) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
        Loading Dcoine…
      </div>
    );
  }

  // Device PIN lock: shown after the configured inactivity timeout (or when
  // "Lock now" is clicked) on untrusted devices, or on a trusted device that
  // the user explicitly locked.
  if (isLocked && user) {
    const lockedWalletId = DeviceLock.get()?.walletId;
    const lockedWallet = lockedWalletId ? StorageService.getWalletById(lockedWalletId) : null;
    if (lockedWallet) {
      return (
        <AppLockScreen
          user={user}
          wallet={lockedWallet}
          onUnlock={() => {
            setIsLocked(false);
            DeviceLock.markActivity(user.id, true);
          }}
          onSignOut={() => {
            DeviceLock.clear();
            setIsLocked(false);
            handleLogout();
          }}
        />
      );
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col antialiased selection:bg-amber-500 selection:text-slate-950">
      {/* Admin-managed global frontend ad code (Monetag etc.) */}
      <GlobalAdCode />

      {/* Offline Status Banner */}
      {!isOnline && (
        <div className="bg-amber-600/95 text-slate-950 text-xs font-bold text-center py-1.5 px-3 flex items-center justify-center gap-2 shadow-md">
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          <span>Offline Mode — Cached blockchain states and offline mining are active.</span>
        </div>
      )}

      {/* Main Top Header */}
      <Header
        user={user}
        activeWallet={activeWallet}
        activeNetwork={activeNetwork}
        networks={networks}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onSelectNetwork={handleSelectNetwork}
        onOpenWalletModal={handleOpenWallet}
        onOpenAuthModal={() => {
          setAuthModalInitialMode('login');
          setAuthModalOpen(true);
        }}
        onOpenProfile={() => {
          handleTabChange('profile');
        }}
        onLogout={handleLogout}
        onToggleAdmin={handleToggleAdmin}
        onOpenAdminSidebar={() => {
          if (isAdminMode && user?.role === 'admin') {
            setIsAdminSidebarOpen(true);
          } else if (user) {
            setIsUserSidebarOpen(true);
          }
        }}
        onToggleAdminSidebar={() => {
          if (isAdminMode && user?.role === 'admin') {
            setIsAdminSidebarOpen((prev) => !prev);
          } else if (user) {
            setIsUserSidebarOpen((prev) => !prev);
          }
        }}
        isSidePanelOpen={isAdminMode ? isAdminSidebarOpen : isUserSidebarOpen}
        isAdminMode={isAdminMode}
        unreadNotificationsCount={unreadNotificationsCount}
        onOpenNotifications={() => setNotificationModalOpen(true)}
        onNavigateTab={(tab) => handleTabChange(tab as NavTab)}
      />

      {/* Install App Banner (All Pages, PC / Tablet / Mobile) */}
      <PWAInstallBanner />

      {/* Live Announcement Ticker Bar */}
      <AnnouncementTicker onNavigateTab={(tab) => handleTabChange(tab as any)} />

      {/* P2P sub-navigation lives directly under the ticker */}
      {currentTab === 'p2p' && user && (
        <div className="w-full bg-slate-950/95 border-b border-slate-800/80 backdrop-blur">
          <div className="max-w-7xl mx-auto px-2 sm:px-4 py-2 flex flex-wrap items-center justify-center gap-1">
            {[
              { id: 'market', label: 'Market' },
              { id: 'orders', label: 'Orders' },
              { id: 'wallet', label: 'P2P Wallet' },
              { id: 'merchant', label: 'Merchant' },
              { id: 'profile', label: 'Profile' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setP2pTab(tab.id as typeof p2pTab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                  p2pTab === tab.id
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-2 sm:px-4 py-3 sm:py-5 pb-24 sm:pb-28">
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-24 text-sm text-slate-400">
              Loading…
            </div>
          }
        >
        {/* Home page: the same landing page for guests and signed-in members.
            Admin CMS home-page settings keep driving this content. */}
        {currentTab === 'dashboard' && (
          <GuestHomeView
            user={user}
            tokens={tokens}
            activeNetwork={activeNetwork}
            onOpenAuthModal={(mode) => {
              setAuthModalInitialMode(mode);
              setAuthModalOpen(true);
            }}
            onNavigateTab={(tab) => handleTabChange(tab as NavTab)}
          />
        )}

        {/* Profile dashboard (header avatar, sidebar, footer Home for members) */}
        {currentTab === 'profile' && user && (
          <DashboardView
            user={user}
            tokens={tokens}
            wallets={wallets}
            activeWallet={activeWallet}
            miningSession={miningSession}
            onUpdateUser={setUser}
            onNavigateTab={handleTabChange}
            onLogout={handleLogout}
          />
        )}

        {currentTab === 'assistant' && (
          <MiningAssistantView
            user={user}
            onOpenAuthModal={(mode) => {
              setAuthModalInitialMode(mode);
              setAuthModalOpen(true);
            }}
            onNavigateTab={(tab) => handleTabChange(tab as NavTab)}
          />
        )}

        {currentTab === 'membership' && (
          <MembershipView
            user={user}
            onOpenAuthModal={(mode) => {
              setAuthModalInitialMode(mode);
              setAuthModalOpen(true);
            }}
            onNavigateTab={(tab) => handleTabChange(tab as NavTab)}
            onUserUpdated={(updated) => {
              setUser(updated);
              StorageService.saveUser(updated);
            }}
          />
        )}

        {currentTab === 'mining' && (
          <MiningView
            user={user}
            miningSession={miningSession}
            onUpdateSession={setMiningSession}
            onOpenAssistant={() => handleTabChange('assistant')}
            onOpenAuthModal={() => {
              setAuthModalInitialMode('signup');
              setAuthModalOpen(true);
            }}
          />
        )}

        {currentTab === 'wallet' && user && (
          <WalletView
            wallets={wallets}
            activeWallet={activeWallet}
            activeNetwork={activeNetwork}
            networks={networks}
            tokens={tokens}
            onSelectWallet={setActiveWallet}
            onUpdateWallets={setWallets}
            onUpdateTokens={setTokens}
            onSelectNetwork={handleSelectNetwork}
            onNetworksChanged={refreshNetworks}
          />
        )}

        {currentTab === 'pools' && user && (
          <PoolsView
            user={user}
            onOpenAuthModal={() => {
              setAuthModalInitialMode('signup');
              setAuthModalOpen(true);
            }}
          />
        )}

        {currentTab === 'p2p' && user && (
          <P2PView
            activeSubTab={p2pTab}
            onSubTabChange={setP2pTab}
            user={user}
            activeWallet={activeWallet}
            tokens={tokens}
            onUpdateTokens={setTokens}
            onUpdateUser={(updated) => {
              setUser(updated);
              StorageService.saveUser(updated);
            }}
          />
        )}

        {currentTab === 'swap' && user && (
          <SwapView
            activeWallet={activeWallet}
            tokens={tokens}
            activeNetwork={activeNetwork}
            networks={networks}
            onSelectNetwork={handleSelectNetwork}
            onUpdateTokens={setTokens}
            onNetworksChanged={refreshNetworks}
            pricesUpdatedAt={pricesUpdatedAt}
            onRefreshPrices={() => refreshLivePrices(true)}
          />
        )}

        {currentTab === 'news' && (
          <NewsView
            user={user || {
              id: 'guest',
              username: 'Guest Reader',
              email: '',
              referralCode: '',
              role: 'user',
              twoFactorEnabled: false,
              isMerchant: false,
              merchantSecurityPledge: 0,
              kycStatus: 'unverified',
              avatarUrl: '',
              createdAt: Date.now(),
              lockedMinedBalance: 0,
            }}
          />
        )}

        {currentTab === 'explorer' && <ExplorerView />}

        {/* ADMIN VIEW - STRICTLY DISCLOSED ONLY TO AUTHENTICATED ADMINS */}
        {currentTab === 'admin' && user?.role === 'admin' && (
          <AdminView
            currentSection={adminSection}
            onNavigateSection={(section) => setAdminSection(section)}
            onExitAdmin={() => {
              setIsAdminMode(false);
              setCurrentTab('dashboard');
            }}
            onLogout={() => {
              handleLogout();
            }}
            tokens={tokens}
            onUpdateTokens={setTokens}
          />
        )}
        </Suspense>

        {!isAdminMode && (
          <SiteFooter
            isLoggedIn={Boolean(user)}
            onNavigateTab={(tab) => handleTabChange(tab as NavTab)}
          />
        )}
      </main>

      {/* Bottom Footer Navigation Bar */}
      <BottomNav
        currentTab={currentTab}
        onChangeTab={handleTabChange}
        isMiningActive={Boolean(
          user &&
            miningSession.isActive &&
            (miningSession.endTime ?? 0) > Date.now()
        )}
        isAdminMode={Boolean(user?.role === 'admin' && isAdminMode)}
      />

      {/* Authentication & 2FA Modal */}
      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            currentUser={user}
            onLoginSuccess={handleLoginSuccess}
            initialMode={authModalInitialMode}
          />
        </Suspense>
      )}

      {/* First "Remember me" login: create the 6-digit device-unlock PIN. */}
      {pinSetupWallet && (
        <WalletPasswordModal
          isOpen
          wallet={pinSetupWallet}
          actionLabel="Create a 6-digit PIN to unlock this device next time."
          onClose={() => setPinSetupWallet(null)}
          onVerified={() => {
            const fresh = StorageService.getWalletById(pinSetupWallet.id) || pinSetupWallet;
            if (user) {
              DeviceLock.enable(user.id, fresh.id);
              DeviceLock.markActivity(user.id, true);
            }
            setWallets(StorageService.getWallets());
            setPinSetupWallet(null);
          }}
        />
      )}

      {/* Notification Center Modal */}
      <NotificationModal
        isOpen={notificationModalOpen}
        onClose={() => {
          setNotificationModalOpen(false);
          setNotifications(StorageService.getNotifications());
        }}
        user={user || {
          id: 'guest',
          username: 'Guest',
          email: '',
          referralCode: '',
          role: 'user',
          twoFactorEnabled: false,
          isMerchant: false,
          merchantSecurityPledge: 0,
          kycStatus: 'unverified',
          avatarUrl: '',
          createdAt: Date.now(),
          lockedMinedBalance: 0,
        }}
        isAdmin={Boolean(user?.role === 'admin' && isAdminMode)}
        onNavigateTab={(tab) => {
          handleTabChange(tab as any);
        }}
      />
      {/* Platform User Sidebar - Separate from Admin */}
      {user && !isAdminMode && (
        <UserSidebar
          open={isUserSidebarOpen}
          onClose={() => setIsUserSidebarOpen(false)}
          onNavigateTab={(tab) => {
            handleTabChange(tab);
            setIsUserSidebarOpen(false);
          }}
          onLogout={handleLogout}
          user={user}
          currentTab={currentTab}
          onUserUpdated={(updated) => setUser(updated)}
          securitySettings={securitySettings}
          onSecuritySettingsChange={handleSecuritySettingsChange}
          onLockNow={handleLockNow}
          hasPinWallet={wallets.some(
            (w) => w.passwordKind === 'pin' && StorageService.hasWalletPassword(w.id)
          )}
        />
      )}

      {/* Admin Sidebar */}
      {isAdminMode && (
        <AdminSidebar
          open={isAdminSidebarOpen}
          onClose={() => setIsAdminSidebarOpen(false)}
          onNavigate={(section) => {
            setAdminSection(section);
            setIsAdminSidebarOpen(false);
            if (currentTab !== 'admin') {
              setCurrentTab('admin');
            }
          }}
          onLogout={() => {
            handleLogout();
          }}
          activeSection={adminSection}
          onViewLiveSite={() => {
            setIsAdminMode(false);
            setCurrentTab('dashboard');
          }}
        />
      )}
    </div>
  );
}
