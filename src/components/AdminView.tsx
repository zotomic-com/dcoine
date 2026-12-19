import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Users,
  DollarSign,
  Megaphone,
  Receipt,
  Settings,
  Plug,
  User,
  LogOut,
  Shield,
  Menu,
  ExternalLink,
  X,
  FileText,
  Users2,
  Edit2,
  Trash2,
  Plus,
  Check,
  Image as ImageIcon,
  Coins,
  Bell,
  MousePointerClick,
  Store,
  Bot,
  Layers,
  Crown,
} from 'lucide-react';
import { TokenItem, P2POrder, TransactionRecord, UserProfile, RevenueRecord } from '../types';
import { StorageService } from '../services/storage';
import { UserSession } from '../services/userSession';
import { AdminService } from '../services/adminService';

// Modular Tab Views
import { AdminDashboardTab } from './admin/AdminDashboardTab';
import { AdminUsersTab } from './admin/AdminUsersTab';
import { AdminMiningAssistantTab } from './admin/AdminMiningAssistantTab';
import { AdminMembershipTab } from './admin/AdminMembershipTab';
import { AdminEarningsTab } from './admin/AdminEarningsTab';
import { AdminP2PAdsTab } from './admin/AdminP2PAdsTab';
import { AdminTransactionsTab } from './admin/AdminTransactionsTab';
import { AdminCoinTab } from './admin/AdminCoinTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';
import { AdminIntegrationsTab } from './admin/AdminIntegrationsTab';
import { AdminProfileTab } from './admin/AdminProfileTab';
import { AdminCMSTab } from './admin/AdminCMSTab';
import { AdminStaffTab } from './admin/AdminStaffTab';
import { AdminAdsTab } from './admin/AdminAdsTab';
import { AdminMerchantsTab } from './admin/AdminMerchantsTab';
import { AdminPoolTab } from './admin/AdminPoolTab';

// Modals
import { P2PAdDetailModal } from './admin/P2PAdDetailModal';
import { TransactionDetailModal } from './admin/TransactionDetailModal';

interface AdminViewProps {
  onExitAdmin: () => void;
  onLogout?: () => void;
  currentSection?: string;
  onNavigateSection?: (section: string) => void;
  tokens?: TokenItem[];
  onUpdateTokens?: (tokens: TokenItem[]) => void;
}

export const ADMIN_SECTIONS = [
  { id: 'dashboard', label: '1. Dashboard', icon: LayoutDashboard, badge: 'Live' },
  { id: 'users', label: '2. Users', icon: Users, badge: 'Manage' },
  { id: 'assistant', label: '3. Mining Assistant', icon: Bot, badge: 'Auto-claim' },
  { id: 'membership', label: '4. Memberships', icon: Crown, badge: 'Badges' },
  { id: 'earnings', label: '5. Earnings/Revenue', icon: DollarSign, badge: 'USD' },
  { id: 'p2pads', label: '6. P2P Ads', icon: Megaphone, badge: 'P2P' },
  { id: 'merchants', label: '7. Merchants', icon: Store, badge: 'Review' },
  { id: 'ads', label: '8. Ads Management', icon: MousePointerClick, badge: 'Mining' },
  { id: 'transactions', label: '9. Transactions', icon: Receipt, badge: 'Chains' },
  { id: 'coin', label: '10. Coin (DC Native)', icon: Coins, badge: 'Native' },
  { id: 'cms', label: '11. CMS Management', icon: FileText, badge: 'Live' },
  { id: 'staff', label: '12. Staff & Team', icon: Users2, badge: 'Roles' },
  { id: 'pools', label: '13. Liquidity Pools', icon: Layers, badge: 'Pools' },
  { id: 'settings', label: '14. Settings', icon: Settings, badge: 'Full' },
  { id: 'integrations', label: '15. Integrations', icon: Plug, badge: 'API' },
  { id: 'profile', label: '16. Profile', icon: User, badge: '2FA' },
];

export const AdminView: React.FC<AdminViewProps> = ({
  onExitAdmin,
  onLogout,
  currentSection: propSection,
  onNavigateSection: propNavigate,
  tokens,
  onUpdateTokens,
}) => {
  // Local section fallback if prop not provided
  const [internalSection, setInternalSection] = useState('dashboard');
  const [sectionFilter, setSectionFilter] = useState<string | undefined>(undefined);

  // Active section resolution
  const activeSection = propSection || internalSection;
  const navigateTo = (sec: string, filter?: string) => {
    setSectionFilter(filter);
    if (propNavigate) {
      propNavigate(sec);
    } else {
      setInternalSection(sec);
    }
  };

  // Live Storage Collections State
  const [users, setUsers] = useState<UserProfile[]>(() => StorageService.getUsersRegistry());
  const [p2pOrders, setP2pOrders] = useState<P2POrder[]>(() => StorageService.getP2POrders());
  const [transactions, setTransactions] = useState<TransactionRecord[]>(() =>
    StorageService.getTransactions()
  );
  const [revenueRecords, setRevenueRecords] = useState<RevenueRecord[]>(() =>
    StorageService.getRevenueRecords()
  );

  // Modals for click-through inspections
  const [selectedAd, setSelectedAd] = useState<P2POrder | null>(null);
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);

  // Admin profile info for sidebar with image management
  const [adminProfile, setAdminProfile] = useState(() => StorageService.getAdminProfileSettings());
  const [showImageManager, setShowImageManager] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [managerNotice, setManagerNotice] = useState<string | null>(null);

  // Real-time registration notification toast for admin
  const [newRegistrationToast, setNewRegistrationToast] = useState<{
    user: UserProfile;
    referrer?: UserProfile | null;
    refDetail?: string;
    timestamp: number;
  } | null>(null);

  /**
   * The profile table is the source of truth. The local registry is only a
   * cache/fallback, so the admin list is refreshed from Supabase whenever the
   * panel opens and after every mutation.
   */
  const refreshUsers = async () => {
    try {
      const remote = await AdminService.listProfiles();
      if (remote && remote.length > 0) {
        setUsers(remote);
        StorageService.saveUsersRegistry(remote);
        return;
      }
    } catch {}
    setUsers(StorageService.getUsersRegistry());
  };

  useEffect(() => {
    void refreshUsers();
  }, []);

  useEffect(() => {
    let adminEventsBus: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        adminEventsBus = new BroadcastChannel('dcoine_admin_events_bus');
        adminEventsBus.onmessage = (event) => {
          if (event.data?.type === 'NEW_USER_REGISTERED') {
            setNewRegistrationToast(event.data.payload);
            void refreshUsers();
          }
        };
      }
    } catch {}

    const handleStorageUpdate = (e: StorageEvent) => {
      if (e.key === 'users_registry') {
        setUsers(StorageService.getUsersRegistry());
      }
    };

    window.addEventListener('storage', handleStorageUpdate);

    return () => {
      if (adminEventsBus) adminEventsBus.close();
      window.removeEventListener('storage', handleStorageUpdate);
    };
  }, []);

  // Auto-dismiss registration toast after 10 seconds
  useEffect(() => {
    if (newRegistrationToast) {
      const timer = setTimeout(() => setNewRegistrationToast(null), 10000);
      return () => clearTimeout(timer);
    }
  }, [newRegistrationToast]);

  // Sync profile when section changes or on storage update
  useEffect(() => {
    const current = StorageService.getAdminProfileSettings();
    setAdminProfile(current);
    setImageUrlInput(current.avatarUrl || '');
  }, [activeSection]);

  const presets = StorageService.getAdminAvatarPresets();

  const handleSaveAdminImage = (newUrl: string) => {
    const trimmed = newUrl.trim();
    if (!trimmed) return;
    const updated = { ...adminProfile, avatarUrl: trimmed };
    StorageService.saveAdminProfileSettings(updated);

    const currentUser = StorageService.getUser();
    if (currentUser && currentUser.role === 'admin') {
      currentUser.avatarUrl = trimmed;
      StorageService.saveUser(currentUser);
      StorageService.updateUser(currentUser);
    }

    setAdminProfile(updated);
    setImageUrlInput(trimmed);
    setManagerNotice('✓ Admin image updated successfully!');
    setTimeout(() => setManagerNotice(null), 2500);
  };

  const handleDeleteAdminImage = () => {
    const updated = { ...adminProfile, avatarUrl: '' };
    StorageService.saveAdminProfileSettings(updated);

    const currentUser = StorageService.getUser();
    if (currentUser && currentUser.role === 'admin') {
      currentUser.avatarUrl = '';
      StorageService.saveUser(currentUser);
      StorageService.updateUser(currentUser);
    }

    setAdminProfile(updated);
    setImageUrlInput('');
    setManagerNotice('✓ Admin image removed / deleted.');
    setTimeout(() => setManagerNotice(null), 2500);
  };

  // Handlers for user mutations
  const handleAddUser = async (user: UserProfile): Promise<{ ok: boolean; error?: string }> => {
    const result = await AdminService.createUser({
      username: user.username,
      email: user.email,
      password: user.password || '',
      role: user.role,
      country: user.country,
      kycStatus: user.kycStatus,
      status: user.status,
      walletBalance: Number(user.walletBalance) || 0,
    });

    if (!result.ok) return result;

    // Mirror into the local registry for legacy views, then trust the server.
    try {
      StorageService.addUser(user);
    } catch {}
    await refreshUsers();
    return result;
  };

  const handleUpdateUser = async (
    user: UserProfile,
    adminPassword?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const result = await AdminService.updateProfile(user, { adminPassword });
    if (!result.ok) {
      console.warn('[admin] profile update rejected:', result.error);
      return result;
    }
    StorageService.updateUser(user);
    setUsers(StorageService.getUsersRegistry());
    void refreshUsers();
    return { ok: true };
  };

  const handleDeleteUser = async (userId: string) => {
    const deleted = await UserSession.deleteUserAsAdmin(userId);
    if (!deleted) {
      alert('Unable to delete this user. Please try again.');
      return;
    }
    await refreshUsers();
  };

  // Handlers for P2P ad mutations
  const handleAddAd = (order: P2POrder) => {
    StorageService.addP2POrder(order);
    setP2pOrders(StorageService.getP2POrders());
  };

  const handleUpdateAdStatus = (orderId: string, status: P2POrder['status']) => {
    const list = StorageService.getP2POrders();
    const item = list.find((o) => o.id === orderId);
    if (item) {
      item.status = status;
      StorageService.saveP2POrders(list);
      setP2pOrders([...list]);
      if (selectedAd && selectedAd.id === orderId) {
        setSelectedAd({ ...item });
      }
    }
  };

  const handleDeleteAd = (orderId: string) => {
    StorageService.deleteP2POrder(orderId);
    setP2pOrders(StorageService.getP2POrders());
    setSelectedAd(null);
  };

  const handleAdminLogout = () => {
    if (onLogout) {
      onLogout();
    } else {
      StorageService.saveUser(null);
      onExitAdmin();
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* ========================================================================= */}
      {/* MAIN VIEWPORT CONTENT */}
      {/* ========================================================================= */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto overflow-y-auto">
        {/* Current Section Breadcrumb Navigation */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-slate-400">
            <span>Admin Console</span>
            <span className="text-slate-600">/</span>
            <span className="font-bold text-amber-400 uppercase tracking-wider">
              {ADMIN_SECTIONS.find((s) => s.id === activeSection)?.label || activeSection}
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
            {ADMIN_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                onClick={() => navigateTo(sec.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                  activeSection === sec.id
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {sec.id.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Real-Time New User Registration Live Alert for Admin */}
        {newRegistrationToast && (
          <div className="mb-4 p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 via-slate-900 to-slate-900 border border-amber-500/50 shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-slideDown">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <Bell className="w-5 h-5 animate-bounce" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-amber-400 uppercase tracking-wider">
                    New User Registration Alert
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span className="text-[10px] text-slate-400 font-mono">Just Now</span>
                </div>
                <div className="text-sm font-bold text-white mt-0.5">
                  @{newRegistrationToast.user.username}{' '}
                  <span className="text-xs font-normal text-slate-300">
                    ({newRegistrationToast.user.email})
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Registered {newRegistrationToast.refDetail || (newRegistrationToast.user.referredBy ? `via referral ${newRegistrationToast.user.referredBy}` : 'directly')} • Native vault created & ready for verification
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <button
                onClick={() => {
                  navigateTo('users');
                  setNewRegistrationToast(null);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Inspect in Users</span>
              </button>
              <button
                onClick={() => setNewRegistrationToast(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                title="Dismiss Alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Section 1: Dashboard */}
        {activeSection === 'dashboard' && (
          <AdminDashboardTab
            users={users}
            p2pOrders={p2pOrders}
            transactions={transactions}
            revenueRecords={revenueRecords}
            onNavigateSection={navigateTo}
            onInspectAd={(ad) => setSelectedAd(ad)}
            onInspectTx={(tx) => setSelectedTx(tx)}
          />
        )}

        {/* Section 2: Users */}
        {activeSection === 'users' && (
          <AdminUsersTab
            users={users}
            initialFilter={sectionFilter || 'all'}
            onAddUser={handleAddUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
          />
        )}

        {/* Section 3: Mining Assistant */}
        {activeSection === 'assistant' && <AdminMiningAssistantTab />}

        {/* Section 4: Memberships */}
        {activeSection === 'membership' && <AdminMembershipTab />}

        {/* Section 4: Earnings/Revenue */}
        {activeSection === 'earnings' && (
          <AdminEarningsTab
            revenueRecords={revenueRecords}
            initialFilter={sectionFilter || 'all'}
            onUpdateCommissionRates={() => {
              // refresh records or state if needed
            }}
          />
        )}

        {/* Section 4: P2P Ads */}
        {activeSection === 'p2pads' && (
          <AdminP2PAdsTab
            orders={p2pOrders}
            onInspectAd={(ad) => setSelectedAd(ad)}
            onAddOrder={handleAddAd}
            onUpdateStatus={handleUpdateAdStatus}
            onDeleteOrder={handleDeleteAd}
          />
        )}

        {/* Section 5: Merchants */}
        {activeSection === 'merchants' && <AdminMerchantsTab />}

        {/* Section 6: Ads Management */}
        {activeSection === 'ads' && <AdminAdsTab />}

        {/* Section 7: Transactions */}
        {activeSection === 'transactions' && (
          <AdminTransactionsTab
            transactions={transactions}
            onInspectTx={(tx) => setSelectedTx(tx)}
          />
        )}

        {/* Section 8: Native Coin Management */}
        {activeSection === 'coin' && <AdminCoinTab />}

        {/* Section 9: CMS */}
        {activeSection === 'cms' && <AdminCMSTab />}

        {/* Section 10: Staff */}
        {activeSection === 'staff' && <AdminStaffTab />}

        {/* Section 11: Liquidity Pools */}
        {activeSection === 'pools' && <AdminPoolTab />}

        {/* Section 11: Settings */}
        {activeSection === 'settings' && (
          <AdminSettingsTab tokens={tokens || []} onUpdateTokens={onUpdateTokens} />
        )}

        {/* Section 12: Integrations */}
        {activeSection === 'integrations' && <AdminIntegrationsTab />}

        {/* Section 13: Profile */}
        {activeSection === 'profile' && <AdminProfileTab />}
      </main>

      {/* Global Modals for P2P Ad and Transaction Inspection */}
      <P2PAdDetailModal
        order={selectedAd}
        onClose={() => setSelectedAd(null)}
        onUpdateStatus={handleUpdateAdStatus}
        onDeleteOrder={handleDeleteAd}
      />

      <TransactionDetailModal
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
      />
    </div>
  );
};
