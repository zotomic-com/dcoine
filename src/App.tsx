/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { BottomNav, NavTab } from './components/BottomNav';
import { MiningView } from './components/MiningView';
import { WalletView } from './components/WalletView';
import { P2PView } from './components/P2PView';
import { SwapView } from './components/SwapView';
import { NewsView } from './components/NewsView';
import { ExplorerView } from './components/ExplorerView';
import { DashboardView } from './components/DashboardView';
import { GuestHomeView } from './components/GuestHomeView';
import { AdminView } from './components/AdminView';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminSidebar } from './components/AdminSidebar';
import { UserSidebar } from './components/UserSidebar';
import { AuthModal } from './components/AuthModal';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { AnnouncementTicker } from './components/AnnouncementTicker';
import { NotificationModal } from './components/NotificationModal';
import { GlobalAdCode } from './components/GlobalAdCode';
import { AppNotification, BlockchainNetwork, MiningSession, TokenItem, UserProfile, UserWallet } from './types';
import { NETWORKS, StorageService } from './services/storage';
import { MarketService } from './services/marketService';
import { UserSession } from './services/userSession';
import { AdsService } from './services/adsService';

const DEFAULT_VAULT: UserWallet = {
  id: 'w-primary',
  name: 'Main Dcoine Vault',
  address: '0x9fa4b2e817c6e0018a99cde3194a02be9761e05a8d90',
  network: 'dcoine',
  isNative: true,
  lockedBalance: 0.0,
  createdAt: Date.now(),
};

export default function App() {
  // Core Application State
  const [user, setUser] = useState<UserProfile | null>(() => StorageService.getUser());
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('dcoine_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [networks, setNetworks] = useState<BlockchainNetwork[]>(() => StorageService.getAllNetworks());
  const [p2pTab, setP2pTab] = useState<'market' | 'orders' | 'wallet' | 'merchant' | 'profile'>('market');
  const [wallets, setWallets] = useState<UserWallet[]>(() => {
    const list = StorageService.getWallets();
    return list && list.length > 0 ? list : [DEFAULT_VAULT];
  });
  const [activeWallet, setActiveWallet] = useState<UserWallet>(() => wallets[0] || DEFAULT_VAULT);
  const [activeNetwork, setActiveNetwork] = useState<BlockchainNetwork>(() => StorageService.getActiveNetwork() || NETWORKS[0]);
  const [tokens, setTokens] = useState<TokenItem[]>(() => MarketService.normalizeTokens(StorageService.getTokens()));
  const [pricesUpdatedAt, setPricesUpdatedAt] = useState<number>(() => Date.now());
  const [miningSession, setMiningSession] = useState<MiningSession>(() => StorageService.getMiningSession());

  // Dark / light theme (persisted) — applied at the document root for CSS overrides
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('light', theme === 'light');
    root.classList.toggle('dark', theme !== 'light');
    root.style.colorScheme = theme;
    try {
      localStorage.setItem('dcoine_theme', theme);
    } catch {}
  }, [theme]);

  const refreshNetworks = () => setNetworks(StorageService.getAllNetworks());

  // Role-Based Navigation & Mode
  const [currentTab, setCurrentTab] = useState<NavTab>(() => {
    const active = StorageService.getUser();
    // Logged-in users always land on the mining page after login
    return active && active.role !== 'admin' ? 'mining' : 'dashboard';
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

  // The wallet tab is never valid without an account (guest or expired session).
  useEffect(() => {
    if (!user && currentTab === 'wallet') setCurrentTab('dashboard');
  }, [user, currentTab]);

  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [notifications, setNotifications] = useState<AppNotification[]>(() => StorageService.getNotifications());
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);

  // Pull the published frontend ad config (Monetag etc.) for every visitor
  useEffect(() => {
    void AdsService.pull();
  }, []);

  // Restore the Supabase Auth session on boot and hydrate server-side state
  useEffect(() => {
    let cancelled = false;

    const restore = async () => {      const restored = await UserSession.restore();
      if (cancelled) return;

      if (!restored) {
        setUser(null);
        setIsAdminMode(false);
        setCurrentTab('dashboard');
        return;
      }

      setUser(restored);
      setIsAdminMode(restored.role === 'admin');
      setCurrentTab(restored.role === 'admin' ? 'admin' : 'mining');
      setWallets(StorageService.getWallets());
      setTokens(MarketService.normalizeTokens(StorageService.getTokens()));
      setMiningSession(StorageService.getMiningSession());
      setNotifications(StorageService.getNotifications());
    };

    restore();
    return () => {
      cancelled = true;
    };
  }, []);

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
              setCurrentTab('mining');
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
    setUser(null);
    setIsAdminMode(false);
    setIsAdminSidebarOpen(false);
    setIsUserSidebarOpen(false);
    setCurrentTab('dashboard');
  };

  // Safe tab change: prevent non-admins from viewing admin tab
  const handleTabChange = (tab: NavTab) => {
    // The wallet is account-only: guests must create an account first.
    if (tab === 'wallet' && !user) {
      setAuthModalInitialMode('signup');
      setAuthModalOpen(true);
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
  const handleLoginSuccess = (authenticatedUser: UserProfile, asAdmin: boolean) => {
    setUser(authenticatedUser);
    if (asAdmin || authenticatedUser.role === 'admin') {
      setIsAdminMode(true);
      setCurrentTab('admin');
    } else {
      setIsAdminMode(false);
      // Logged-in users always land on the mining page after login
      setCurrentTab('mining');
    }
    // Update live tokens and wallets for this user
    setWallets(StorageService.getWallets());
    setTokens(MarketService.normalizeTokens(StorageService.getTokens()));
    setMiningSession(StorageService.getMiningSession());
    setNotifications(StorageService.getNotifications());
    const refreshedWallets = StorageService.getWallets();
    if (refreshedWallets.length > 0) setActiveWallet(refreshedWallets[0]);
  };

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
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onSelectNetwork={handleSelectNetwork}
        onOpenWalletModal={handleOpenWallet}
        onOpenAuthModal={() => {
          setAuthModalInitialMode('login');
          setAuthModalOpen(true);
        }}
        onOpenProfile={() => {
          setCurrentTab('dashboard');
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
      />

      {/* Install App Banner (All Pages, PC / Tablet / Mobile) */}
      <PWAInstallBanner />

      {/* Live Announcement Ticker Bar */}
      <AnnouncementTicker onNavigateTab={(tab) => handleTabChange(tab as any)} />

      {/* P2P sub-navigation lives directly under the ticker */}
      {currentTab === 'p2p' && (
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
        {/* REQUIREMENT 5: SEPARATE HOME PAGE FOR LOGGED IN & NON-LOGGED IN USER */}
        {currentTab === 'dashboard' && (
          user ? (
            /* Logged-In User Home (Dashboard) */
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
          ) : (
            /* Non-Logged-In Guest Home (High-Converting Landing Showcase) */
            <GuestHomeView
              tokens={tokens}
              activeNetwork={activeNetwork}
              onOpenAuthModal={(mode) => {
                setAuthModalInitialMode(mode);
                setAuthModalOpen(true);
              }}
              onNavigateTab={(tab) => handleTabChange(tab as any)}
            />
          )
        )}

        {currentTab === 'mining' && (
          <MiningView
            user={user}
            miningSession={miningSession}
            onUpdateSession={setMiningSession}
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

        {currentTab === 'p2p' && (
          <P2PView
            activeSubTab={p2pTab}
            onSubTabChange={setP2pTab}
            user={user || {
              id: 'guest',
              username: 'Guest Trader',
              email: 'guest@dcoine.network',
              referralCode: 'DCOIN-GUEST',
              role: 'user',
              twoFactorEnabled: false,
              isMerchant: false,
              merchantSecurityPledge: 0,
              kycStatus: 'unverified',
              avatarUrl: '',
              createdAt: Date.now(),
              lockedMinedBalance: 0,
            }}
            tokens={tokens}
            onUpdateTokens={setTokens}
            onUpdateUser={(updated) => {
              if (user) {
                setUser(updated);
                StorageService.saveUser(updated);
              }
            }}
          />
        )}

        {currentTab === 'swap' && (
          <SwapView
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
              email: 'guest@dcoine.network',
              referralCode: 'DCOIN-GUEST',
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
      </main>

      {/* Bottom Footer Navigation Bar */}
      <BottomNav
        currentTab={currentTab}
        onChangeTab={handleTabChange}
        isMiningActive={Boolean(user && miningSession.isActive)}
        isAdminMode={Boolean(user?.role === 'admin' && isAdminMode)}
      />

      {/* Authentication & 2FA Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={user}
        onLoginSuccess={handleLoginSuccess}
        initialMode={authModalInitialMode}
      />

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
          email: 'guest@dcoine.network',
          referralCode: 'DCOIN-GUEST',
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
