import React, { useState, useEffect, useCallback } from 'react';
import {
  Pickaxe,
  Zap,
  Clock,
  Users,
  Copy,
  Check,
  Share2,
  TrendingUp,
  Sparkles,
  Award,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  ChevronRight,
  Lock,
  LogIn,
  Rocket,
  Info,
  Loader2,
  BellRing,
  Bot,
  Crown,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { MiningAssistantState, MiningSession, Referee, ReferralUplineMember, UserProfile } from '../types';
import { BOOST_PER_CLICK_24H, MAX_BOOST_CLICKS, StorageService } from '../services/storage';
import { MiningAssistantService } from '../services/miningAssistant';
import { BalanceService } from '../services/balanceService';
import { AdGateService, AdGateStatus } from '../services/adGateService';
import { AdBridge } from '../services/adBridge';
import { ServerSync } from '../services/serverSync';

interface MiningViewProps {
  user: UserProfile | null;
  miningSession: MiningSession;
  onUpdateSession: (session: MiningSession) => void;
  onOpenAuthModal: () => void;
  onOpenAssistant?: () => void;
}

export const MiningView: React.FC<MiningViewProps> = ({
  user,
  miningSession,
  onUpdateSession,
  onOpenAuthModal,
  onOpenAssistant,
}) => {
  const [assistantSettings] = useState(() => StorageService.getMiningAssistantSettings());
  // Authoritative assistant subscription state (server RPC, never localStorage):
  // drives the Active / Inactive badge and the promom block placement.
  const [assistantState, setAssistantState] = useState<MiningAssistantState | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setAssistantState(null);
      return;
    }
    void (async () => {
      const state = await MiningAssistantService.getState();
      if (!cancelled && state) setAssistantState(state);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, miningSession.isActive]);
  const assistantActive = Boolean(assistantState?.active);
  const assistantExpiryLabel = (() => {
    const raw = assistantState?.active?.expires_at;
    if (raw) {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
      }
    }
    return null;
  })();
  const [referees, setReferees] = useState<Referee[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [notifyBusyId, setNotifyBusyId] = useState<string | null>(null);
  const [notifyFeedback, setNotifyFeedback] = useState<string | null>(null);
  const [upline, setUpline] = useState<ReferralUplineMember[]>([]);
  const [networkPingBusy, setNetworkPingBusy] = useState(false);
  const [networkPingFeedback, setNetworkPingFeedback] = useState<string | null>(null);
  const [teamMining, setTeamMining] = useState<Record<string, boolean>>({});
  const [teamNotified, setTeamNotified] = useState<Record<string, boolean>>({});
  const [memberEmailById, setMemberEmailById] = useState<Record<string, string>>({});
  const [localNotified, setLocalNotified] = useState<Record<string, boolean>>({});
  const branding = StorageService.getSiteBranding();
  const miningCoinImage = branding.miningCoinImageUrl || branding.logoUrl || '/logo.png';
  const [timeLeft, setTimeLeft] = useState<{ hours: number; minutes: number; seconds: number; progress: number }>({
    hours: 24,
    minutes: 0,
    seconds: 0,
    progress: 0,
  });
  const [currentSessionMined, setCurrentSessionMined] = useState<number>(miningSession.currentSessionMined);
  const [sessionUptime, setSessionUptime] = useState<{ hours: number; minutes: number; seconds: number; formatted: string }>({
    hours: 0,
    minutes: 0,
    seconds: 0,
    formatted: '00:00:00',
  });
  const [combinedTotalMined, setCombinedTotalMined] = useState<number>(0);
  const [boostStatus, setBoostStatus] = useState<AdGateStatus | null>(null);
  const [boostBusy, setBoostBusy] = useState(false);
  const [boostNotice, setBoostNotice] = useState<string | null>(null);
  const [claimBusy, setClaimBusy] = useState(false);
  const [startBusy, setStartBusy] = useState(false);

  const refreshBoostStatus = useCallback(async () => {
    if (!user) {
      setBoostStatus(null);
      return;
    }
    const status = await AdGateService.getStatus('boost_mining', user.id);
    setBoostStatus(status);
  }, [user]);

  useEffect(() => {
    void refreshBoostStatus();
  }, [refreshBoostStatus, miningSession.isActive, miningSession.boostClicks]);

  // At most one click-triggered interstitial per rolling 24h. Best effort: if no
  // ad fills, the mining action still completes.
  const maybeShowInterstitialAd = useCallback(
    async (action: 'claim' | 'start_mining') => {
      if (!user || !AdBridge.hasInterstitial()) return;
      try {
        const status = await AdGateService.getStatus(action, user.id);
        if (status.rewardClaimed) return;
        const begun = await AdGateService.begin(action, user.id);
        if (begun.status !== 'ok' || !begun.eventId) return;
        const outcome = await AdBridge.showInterstitial(action);
        if (outcome === 'unavailable') {
          await AdGateService.cancel(begun.eventId, user.id);
          return;
        }
        await AdGateService.complete(begun.eventId, action, user.id);
      } catch {}
    },
    [user]
  );

  // Auto-refresh referees registry dynamically so active count updates in real time
  useEffect(() => {
    const refreshReferees = () => {
      setReferees(StorageService.getReferees());
    };
    refreshReferees();
    window.addEventListener('storage', refreshReferees);
    window.addEventListener('dcoin_registry_updated', refreshReferees);
    const interval = setInterval(refreshReferees, 2000);
    return () => {
      window.removeEventListener('storage', refreshReferees);
      window.removeEventListener('dcoin_registry_updated', refreshReferees);
      clearInterval(interval);
    };
  }, [user]);

  // Live mining status for each referee comes from the mining ledger, not from
  // the registration row, so idle invites are not shown as "Mining Now".
  // Also loads the per-sender notified state so nudged bells stay green.
  useEffect(() => {
    setLocalNotified({});
    if (!user) {
      setTeamMining({});
      setTeamNotified({});
      setMemberEmailById({});
      return;
    }
    let cancelled = false;
    const load = async () => {
      const members = await ServerSync.fetchReferralTeam();
      if (cancelled || members.length === 0) return;
      const miningMap: Record<string, boolean> = {};
      const notifiedMap: Record<string, boolean> = {};
      const emailById: Record<string, string> = {};
      for (const member of members) {
        if (!member?.email) continue;
        const email = member.email.toLowerCase();
        miningMap[email] = Boolean(member.mining);
        notifiedMap[email] = Boolean(member.notified);
        if (member.id) emailById[String(member.id)] = email;
      }
      setTeamMining(miningMap);
      setTeamNotified(notifiedMap);
      setMemberEmailById(emailById);
    };
    void load();
    const timer = setInterval(() => void load(), 60000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user]);

  // Who invited me: read the referral chain from the server (nearest first).
  useEffect(() => {
    let cancelled = false;
    setUpline([]);
    if (!user) return;
    void ServerSync.fetchReferralUpline().then((members) => {
      if (!cancelled) setUpline(members);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.referralCode, user?.referredBy]);

  // Mining rate formulas (synchronized dynamically with Tokenomics & Referral registry):
  // 1. Base: every active user mines 1 DC every 24 hours (base rate = 1/24 DC/hr ≈ 0.041667 DC/hr)
  // 2. Boost: each "Boost Mining" click adds +0.2 DC / 24h, max 5 clicks = +1 DC / 24h
  // 3. Referral: 1 active referral = 0.1 DC / 24h (hourly rate = 0.1/24 DC/hr; 10 refs = 1 DC/24h)
  const tokenomicsConfig = StorageService.getCoinTokenomicsConfig();
  const baseReward24h = tokenomicsConfig.baseMiningRatePerUser24h ?? 1.0; // 1 DC per 24h
  const refBonusPerRef24h = tokenomicsConfig.referralMiningRatePerRef24h ?? 0.1; // 0.1 DC per active referral / 24h (10 refs = 1 DC)
  const refHourlyRatePerRef = refBonusPerRef24h / 24; // ≈ 0.004167 DC/hr per active referral
  /**
   * A referee is only "mining now" when the server says they have a live
   * session. Falls back to the hydrated status when the team lookup is
   * unavailable (e.g. offline cache).
   */
  const isRefereeMining = (ref: Referee): boolean => {
    const live = teamMining[(ref.email || '').toLowerCase()];
    if (live !== undefined) return live;
    return ref.status === 'active';
  };
  const isRefereeNotified = (ref: Referee): boolean => {
    const key = (ref.email || '').toLowerCase();
    if (localNotified[key] !== undefined) return localNotified[key];
    if (teamNotified[key] !== undefined) return teamNotified[key];
    return Boolean(ref.notified);
  };
  const activeRefereesCount = referees.filter(isRefereeMining).length;
  const referralBonus24h = activeRefereesCount * refBonusPerRef24h; // Total referral boost per 24 hours
  const boostClicks = Math.max(0, Math.min(MAX_BOOST_CLICKS, miningSession.boostClicks || 0));
  const boostReward24h = boostClicks * BOOST_PER_CLICK_24H; // 5 clicks = 1 DC / 24h
  const baseHourlyRate = baseReward24h / 24;
  const boostHourlyRate = boostReward24h / 24;
  const total24hYield = baseReward24h + boostReward24h + referralBonus24h; // base + boost + referrals
  const hourlyMiningRate = total24hYield / 24; // Effective hourly combined hashrate

  // 24-hour timer tick & Real-time Uptime Accumulator
  useEffect(() => {
    const updateCountdown = () => {
      if (!user || !miningSession.isActive || !miningSession.startTime || !miningSession.endTime) {
        setTimeLeft({ hours: 24, minutes: 0, seconds: 0, progress: 0 });
        setSessionUptime({ hours: 0, minutes: 0, seconds: 0, formatted: '00:00:00' });
        setCombinedTotalMined(0);
        return;
      }
      const now = Date.now();
      const totalDuration = 24 * 3600 * 1000;
      const remainingMs = miningSession.endTime - now;

      // Elapsed time from when user clicked the start mining button
      const elapsedMs = Math.max(0, now - miningSession.startTime);
      const cappedElapsedMs = Math.min(totalDuration, elapsedMs);

      const upHours = Math.floor(cappedElapsedMs / (1000 * 60 * 60));
      const upMinutes = Math.floor((cappedElapsedMs % (1000 * 60 * 60)) / (1000 * 60));
      const upSeconds = Math.floor((cappedElapsedMs % (1000 * 60)) / 1000);
      const uptimeFormatted = `${String(upHours).padStart(2, '0')}:${String(upMinutes).padStart(2, '0')}:${String(upSeconds).padStart(2, '0')}`;

      setSessionUptime({
        hours: upHours,
        minutes: upMinutes,
        seconds: upSeconds,
        formatted: uptimeFormatted,
      });

      // Accrued yield = elapsed hours × (base + boost + active referral hourly rates)
      const elapsedHoursDecimal = cappedElapsedMs / (1000 * 3600);
      const accruedBase = elapsedHoursDecimal * baseHourlyRate;
      const accruedBoost = elapsedHoursDecimal * boostHourlyRate;
      const accruedReferral = elapsedHoursDecimal * activeRefereesCount * refHourlyRatePerRef;
      const totalCalculated = accruedBase + accruedBoost + accruedReferral;

      setCombinedTotalMined(parseFloat(totalCalculated.toFixed(4)));

      if (remainingMs <= 0) {
        // Session finished, ready to claim exact full yield
        setTimeLeft({ hours: 0, minutes: 0, seconds: 0, progress: 100 });
        setCurrentSessionMined(parseFloat(total24hYield.toFixed(4)));
        return;
      }

      const hours = Math.floor(remainingMs / (1000 * 60 * 60));
      const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((remainingMs % (1000 * 60)) / 1000);

      const progress = Math.min(100, Math.max(0, (cappedElapsedMs / totalDuration) * 100));
      const minedSoFar = (cappedElapsedMs / (1000 * 3600)) * hourlyMiningRate;

      setTimeLeft({ hours, minutes, seconds, progress });
      setCurrentSessionMined(parseFloat(minedSoFar.toFixed(4)));
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [miningSession, hourlyMiningRate, total24hYield, user, activeRefereesCount, baseHourlyRate, boostHourlyRate, refHourlyRatePerRef]);

  const referralLink = user
    ? `${window.location.origin}/?ref=${user.referralCode || 'DCOIN-MAIN'}`
    : `${window.location.origin}/?ref=DCOIN-MAIN`;

  const handleStartMining = async () => {
    // REQUIREMENT 4: Non-login users CANNOT start mining
    if (!user) {
      onOpenAuthModal();
      return;
    }
    if (startBusy) return;
    setStartBusy(true);
    try {
      await maybeShowInterstitialAd('start_mining');

      let startMs = Date.now();
      let endMs = startMs + 24 * 3600 * 1000;
      const serverStart = await BalanceService.startMining();
      if (serverStart?.session_id) {
        startMs = serverStart.start_time ? new Date(serverStart.start_time).getTime() : startMs;
        endMs = serverStart.end_time ? new Date(serverStart.end_time).getTime() : endMs;
      }

      const updated: MiningSession = {
        ...miningSession,
        isActive: true,
        startTime: startMs,
        endTime: endMs,
        baseRatePerHour: parseFloat(baseHourlyRate.toFixed(6)),
        boostMultiplier: parseFloat((total24hYield / baseReward24h).toFixed(4)),
        referralRatePerActiveRef: parseFloat((refBonusPerRef24h / 24).toFixed(6)),
        currentSessionMined: 0,
        boostClicks: 0,
        lastBoostClickAt: null,
      };
      onUpdateSession(updated);
      StorageService.saveMiningSession(updated);
      StorageService.logActivity('mining_start', `24h mining session started · ${baseReward24h} DC base`, {
        startTime: startMs,
        endTime: updated.endTime,
        baseRatePerHour: updated.baseRatePerHour,
        boostMultiplier: updated.boostMultiplier,
        userId: user.id,
      });

      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#f59e0b', '#fbbf24', '#fef08a'],
      });
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : 'Could not start the mining session. Please try again.'
      );
    } finally {
      setStartBusy(false);
    }
  };

  // Boost Mining bonus: watch 3 short ads (max 3 per rolling 24h) to unlock
  // +1 DC/24h for the current session. Optional: skipping costs no bonus.
  const handleBoost = async () => {
    if (!user) {
      onOpenAuthModal();
      return;
    }
    if (boostBusy) return;
    if (!miningSession.isActive) {
      setBoostNotice('Start a 24h mining session first, then watch ads to boost it.');
      return;
    }

    const status = boostStatus ?? (await AdGateService.getStatus('boost_mining', user.id));
    if (status.rewardClaimed || boostClicks >= MAX_BOOST_CLICKS) {
      setBoostNotice('Bonus already claimed for this 24h window.');
      return;
    }

    setBoostBusy(true);
    setBoostNotice(null);
    let eventId: string | undefined;
    try {
      const begun = await AdGateService.begin('boost_mining', user.id);
      if (begun.status !== 'ok' || !begun.eventId) {
        setBoostNotice(
          begun.status === 'too_new'
            ? 'The ad bonus unlocks 10 minutes after signup. Try again shortly.'
            : begun.status === 'busy'
            ? 'Finish the current ad before starting another.'
            : begun.status === 'limit'
            ? 'Bonus already claimed for this 24h window.'
            : begun.status === 'device_limit' || begun.status === 'ip_limit'
            ? 'Ad limit reached on this device. Try again later.'
            : 'No ad available right now. Try again later.'
        );
        await refreshBoostStatus();
        return;
      }
      eventId = begun.eventId;

      const outcome = await AdBridge.showRewarded();
      if (outcome !== 'rewarded') {
        await AdGateService.cancel(eventId, user.id);
        setBoostNotice(
          outcome === 'unavailable'
            ? 'No ad available right now. You can try again later.'
            : 'Ad closed early — no bonus this time.'
        );
        return;
      }

      const result = await AdGateService.complete(eventId, 'boost_mining', user.id);
      if (result.status !== 'ok') {
        setBoostNotice('Could not confirm the ad. Please try again.');
        return;
      }

      if (result.rewarded) {
        const serverBoost = await BalanceService.boostMining();
        if (serverBoost && serverBoost.success === false) {
          setBoostNotice(serverBoost.error || 'The mining session is not ready to boost.');
          await refreshBoostStatus();
          return;
        }
        const boosted24h = BOOST_PER_CLICK_24H * MAX_BOOST_CLICKS;
        const updated: MiningSession = {
          ...miningSession,
          boostClicks: MAX_BOOST_CLICKS,
          boostMultiplier: parseFloat(
            ((baseReward24h + boosted24h + referralBonus24h) / baseReward24h).toFixed(4)
          ),
        };
        onUpdateSession(updated);
        StorageService.saveMiningSession(updated);
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#a855f7', '#d946ef', '#f59e0b'],
        });
        setBoostNotice('+1 DC / 24h bonus unlocked. Nice work!');
      } else {
        const remaining = Math.max(result.remaining, 0);
        setBoostNotice(
          remaining > 0
            ? `Ad ${result.watched}/${result.required} counted. Watch ${remaining} more to unlock +1 DC.`
            : `Ad ${result.watched}/${result.required} counted.`
        );
      }
      await refreshBoostStatus();
    } catch {
      if (eventId) await AdGateService.cancel(eventId, user.id);
      setBoostNotice('Something went wrong while loading the ad. Please try again.');
    } finally {
      setBoostBusy(false);
    }
  };

  const handleClaim = async () => {
    if (!user) {
      onOpenAuthModal();
      return;
    }
    if (claimBusy) return;
    setClaimBusy(true);
    try {
      await maybeShowInterstitialAd('claim');
      await performClaim();
    } catch (err) {
      alert(
        err instanceof Error ? err.message : 'Could not claim the mining reward. Please try again.'
      );
    } finally {
      setClaimBusy(false);
    }
  };

  const performClaim = async () => {
    if (!user) return;

    let claimed = currentSessionMined > 0 ? currentSessionMined : parseFloat(total24hYield.toFixed(4));
    const serverClaim = await BalanceService.claimMining();
    if (serverClaim) {
      if (!serverClaim.success) {
        alert(serverClaim.error || 'Nothing to claim yet.');
        return;
      }
      claimed = Number(serverClaim.claimed_amount) || claimed;

      const tokens = StorageService.getTokens();
      const dcoinIndex = tokens.findIndex((t) => t.id === 'dcoin');
      if (dcoinIndex !== -1) {
        tokens[dcoinIndex].balance = Number(serverClaim.balance ?? tokens[dcoinIndex].balance + claimed);
        tokens[dcoinIndex].lockedBalance = parseFloat(
          ((tokens[dcoinIndex].lockedBalance || 0) + claimed).toFixed(4)
        );
        StorageService.saveTokens(tokens);
      }
    } else {
      // Offline demo fallback only; the server is authoritative when configured.
      const tokens = StorageService.getTokens();
      const dcoinIndex = tokens.findIndex((t) => t.id === 'dcoin');
      if (dcoinIndex !== -1) {
        tokens[dcoinIndex].balance = parseFloat((tokens[dcoinIndex].balance + claimed).toFixed(4));
        tokens[dcoinIndex].lockedBalance = parseFloat(
          ((tokens[dcoinIndex].lockedBalance || 0) + claimed).toFixed(4)
        );
        StorageService.saveTokens(tokens);
      }
    }

    const updated: MiningSession = {
      ...miningSession,
      isActive: false,
      startTime: null,
      endTime: null,
      currentSessionMined: 0,
      totalMinedLifetime: parseFloat((miningSession.totalMinedLifetime + claimed).toFixed(4)),
      lastClaimTime: Date.now(),
      consecutiveDays: miningSession.consecutiveDays + 1,
      lockedMinedBalance: parseFloat(((miningSession.lockedMinedBalance || 0) + claimed).toFixed(4)),
      boostClicks: 0,
      lastBoostClickAt: null,
    };

    // Mirror the locked amount onto the native vault for display consistency.
    const wallets = StorageService.getWallets();
    const nativeWallet = wallets.find((w) => w.network === 'dcoine' || w.isNative) || wallets[0];
    if (nativeWallet) {
      nativeWallet.lockedBalance = parseFloat(((nativeWallet.lockedBalance || 0) + claimed).toFixed(4));
      StorageService.saveWallets(wallets);
    }

    user.lockedMinedBalance = parseFloat(((user.lockedMinedBalance || 0) + claimed).toFixed(4));
    StorageService.saveUser(user);

    StorageService.addTransaction({
      id: `tx-claim-${Date.now()}`,
      type: 'mine',
      symbol: 'DCOIN',
      amount: claimed,
      network: 'dcoine',
      hash: `0x${Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('')}`,
      status: 'completed',
      timestamp: Date.now(),
    });

    onUpdateSession(updated);
    StorageService.saveMiningSession(updated);

    confetti({
      particleCount: 90,
      spread: 80,
      origin: { y: 0.5 },
      colors: ['#f59e0b', '#eab308', '#22c55e', '#3b82f6'],
    });
  };

  const handleCopyLink = () => {
    if (!user) {
      onOpenAuthModal();
      return;
    }
    navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    if (!user) {
      onOpenAuthModal();
      return;
    }
    navigator.clipboard.writeText(user.referralCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleShare = async () => {
    if (!user) {
      onOpenAuthModal();
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join Dcoine Ecosystem Mining',
          text: `Join Dcoine decentralized cloud mining using my referral code ${user.referralCode} and get a 10% hashrate boost!`,
          url: referralLink,
        });
      } catch {
        handleCopyLink();
      }
    } else {
      handleCopyLink();
    }
  };

  const isSessionFinished = miningSession.isActive && timeLeft.hours === 0 && timeLeft.minutes === 0 && timeLeft.seconds === 0;

  /** Nudge an idle downline member to come back and start mining. */
  const handleNotifyReferee = async (ref: Referee) => {
    if (!user || isRefereeMining(ref)) return;
    setNotifyBusyId(ref.id);
    setNotifyFeedback(null);
    const result = await ServerSync.notifyReferral(
      ref.id,
      'Your mining reactor is idle',
      `${user.username} invited you back to Dcoine. Start your free 24-hour mining session to keep earning DCOIN.`
    );
    if (result.success) {
      setLocalNotified((prev) => ({ ...prev, [(ref.email || '').toLowerCase()]: true }));
      setNotifyFeedback(`Reminder sent to ${ref.name}.`);
    } else if (result.reason === 'already_notified_recently') {
      setLocalNotified((prev) => ({ ...prev, [(ref.email || '').toLowerCase()]: true }));
      setNotifyFeedback(`${ref.name} was already reminded in the last 20 hours.`);
    } else if (result.reason === 'offline' || result.reason === 'network') {
      setNotifyFeedback('You are offline — the reminder was not sent.');
    } else {
      setNotifyFeedback(`Could not notify ${ref.name} right now. Please try again later.`);
    }
    setNotifyBusyId(null);
    setTimeout(() => setNotifyFeedback(null), 5000);
  };

  /**
   * Ping every upline and downline member who is not mining right now. The
   * server enforces one reminder per recipient per 24 hours.
   */
  const handlePingNetwork = async () => {
    if (!user) {
      onOpenAuthModal();
      return;
    }
    setNetworkPingBusy(true);
    setNetworkPingFeedback(null);
    const result = await ServerSync.notifyNetworkInactiveMiners();
    if (result.success) {
      const count = result.count || 0;
      const recipientEmails = (result.recipients || [])
        .map((id) => memberEmailById[String(id)])
        .filter(Boolean);
      if (recipientEmails.length > 0) {
        setLocalNotified((prev) => {
          const next = { ...prev };
          for (const email of recipientEmails) next[email.toLowerCase()] = true;
          return next;
        });
      }
      setNetworkPingFeedback(
        count > 0
          ? `Pinged ${count} inactive miner${count === 1 ? '' : 's'} in your network.`
          : 'Every inactive miner in your network was already pinged in the last 24 hours.'
      );
    } else if (result.reason === 'offline' || result.reason === 'network') {
      setNetworkPingFeedback('You are offline — the network ping was not sent.');
    } else {
      setNetworkPingFeedback('Could not ping your network right now. Please try again later.');
    }
    setNetworkPingBusy(false);
    setTimeout(() => setNetworkPingFeedback(null), 7000);
  };

  const requiredBoostAds = AdGateService.requiredAds('boost_mining');
  const boostWatched = Math.max(
    boostStatus?.watched ?? 0,
    boostClicks >= MAX_BOOST_CLICKS ? requiredBoostAds : 0
  );
  const boostClaimed =
    boostClicks >= MAX_BOOST_CLICKS || Boolean(boostStatus?.rewardClaimed);
  const boostResetText = (() => {
    if (!boostClaimed || !boostStatus?.nextResetAt) return null;
    const ms = boostStatus.nextResetAt - Date.now();
    if (ms <= 0) return null;
    const hours = Math.floor(ms / 3_600_000);
    const mins = Math.floor((ms % 3_600_000) / 60_000);
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  })();

  return (
    <div className="space-y-5 pb-24 max-w-3xl mx-auto px-3 sm:px-4">
      {/* Top Banner & Title */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900/90 to-amber-950/30 border border-slate-800 p-5 shadow-2xl">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold mb-2.5 leading-none">
              <Zap className="w-3.5 h-3.5 fill-amber-400 flex-shrink-0" />
              <span className="inline-block leading-normal">Layer-1 Proof of Engagement</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              24-Hour Cloud Mining
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-md">
              Start one session every 24 hours. No battery drain, zero hardware overhead. Earn native <span className="text-amber-400 font-bold">DCOIN</span> tokens continuously.
            </p>
          </div>

          <div className="flex sm:flex-col items-center sm:items-end gap-2 w-full sm:w-auto justify-between sm:justify-start border-t sm:border-t-0 border-slate-800 pt-3 sm:pt-0">
            <span className="text-xs text-slate-400">Total Lifetime Mined</span>
            <div className="flex items-center gap-1.5 bg-slate-950/60 px-3 py-1.5 rounded-2xl border border-slate-800">
              <img src={miningCoinImage} alt="DCOIN" className="w-5 h-5 rounded-full object-contain" />
              <span className="text-base sm:text-lg font-mono font-bold text-amber-300">
                {(user ? miningSession.totalMinedLifetime : 0).toFixed(2)}
              </span>
              <span className="text-xs text-slate-400 font-semibold">DCOIN</span>
            </div>
          </div>
        </div>
      </div>

      {/* NON-LOGGED-IN GATE BANNER */}
      {!user && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 via-slate-900 to-amber-500/15 border border-amber-500/40 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Sign In Required to Start Mining</h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Proof-of-Engagement assigns 1 DC every 24h directly to your verified account. Please sign in or register to participate.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs shadow-md transition whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In / Register</span>
          </button>
        </div>
      )}

      {/* MINING ASSISTANT — sits under the hero, above the mining section */}
      {assistantSettings.enabled && user && assistantActive && (
        <div className="rounded-3xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-500/30 p-4 shadow-xl flex flex-col sm:flex-row sm:items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center flex-shrink-0">
            <Bot className="w-5 h-5 text-emerald-300" />
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-white">
                {assistantState?.active?.plan_name || assistantSettings.headline || 'Mining Assistant'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold uppercase tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Active
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 leading-snug">
              Auto-claiming your DCOIN and restarting mining every day
              {assistantExpiryLabel ? ` · renews ${assistantExpiryLabel}` : ''}. No ads needed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAssistant?.()}
            className="flex-shrink-0 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-slate-950 border border-emerald-500/30 hover:border-emerald-400/60 text-emerald-300 text-[11px] font-bold transition cursor-pointer"
          >
            Manage
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {assistantSettings.enabled && user && !assistantActive && (
        <button
          type="button"
          onClick={() => onOpenAssistant?.()}
          className="w-full flex items-center gap-3 p-3.5 rounded-3xl bg-gradient-to-r from-purple-950/60 via-slate-900 to-slate-900 border border-purple-500/30 hover:border-purple-400/60 shadow-xl transition text-left group cursor-pointer"
        >
          <span className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center flex-shrink-0">
            {branding.miningCoinImageUrl ? (
              <img src={branding.miningCoinImageUrl} alt="" className="w-6 h-6 object-contain" />
            ) : (
              <Bot className="w-4 h-4 text-purple-300" />
            )}
          </span>
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">
              {assistantSettings.headline || 'Mining Assistant'}
              <Crown className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            </span>
            <span className="block text-[10px] sm:text-[11px] text-slate-400 leading-snug">
              Auto-claims your DCOIN + boost every day. No ads, no missed sessions.
            </span>
          </span>
          <span className="flex-shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-500 text-white text-[10px] sm:text-[11px] font-bold group-hover:bg-purple-400 transition">
            {assistantSettings.ctaLabel || 'Get Assistant'}
            <ChevronRight className="w-3 h-3" />
          </span>
        </button>
      )}

      {/* Main Mining Reactor Card */}
      <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col items-center text-center">
          {/* Mining Assistant shortcut: icon only, green = active, gray = inactive.
              Clicking opens the assistant page to manage or buy the assistant. */}
          {user && (
            <button
              type="button"
              onClick={() => onOpenAssistant?.()}
              aria-label={
                assistantActive
                  ? 'Mining Assistant active — open assistant'
                  : 'Mining Assistant inactive — get assistant'
              }
              title={
                assistantActive
                  ? 'Mining Assistant Active — manage assistant'
                  : 'Mining Assistant Inactive — get assistant'
              }
              className="group absolute top-4 left-4 z-10 inline-flex items-center justify-center p-1.5 rounded-xl transition hover:bg-slate-800/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 cursor-pointer"
            >
              <Bot
                className={`w-6 h-6 transition-colors ${
                  assistantActive
                    ? 'text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.45)]'
                    : 'text-slate-500 group-hover:text-slate-300'
                }`}
              />
            </button>
          )}

          {/* Animated Reactor Core with Progress Ring */}
          <div className="relative w-48 h-48 sm:w-56 sm:h-56 flex items-center justify-center my-3">
            {/* Outer spinning ring */}
            <div
              className={`absolute inset-0 rounded-full border-4 border-dashed transition-all duration-1000 ${
                user && miningSession.isActive
                  ? 'border-amber-400/40 animate-[spin_18s_linear_infinite]'
                  : 'border-slate-800'
              }`}
            />
            {/* Glowing background halo */}
            <div
              className={`absolute w-36 h-36 rounded-full blur-xl transition-all duration-700 ${
                user && miningSession.isActive ? 'bg-amber-500/25 animate-pulse' : 'bg-slate-800/20'
              }`}
            />
            {/* Central Coin & Button */}
            <div className="relative z-10 flex flex-col items-center justify-center p-4">
              <img
                src={miningCoinImage}
                alt="Dcoine Logo"
                className={`w-20 h-20 sm:w-24 sm:h-24 object-contain filter drop-shadow-[0_0_20px_rgba(245,158,11,0.6)] transition-transform duration-500 ${
                  user && miningSession.isActive ? 'scale-105 animate-[bounce_4s_ease-in-out_infinite]' : 'opacity-85'
                }`}
              />
              <div className="mt-2 text-center">
                <span className="text-xs text-slate-400 font-medium">Session Yield</span>
                <div className="text-lg sm:text-xl font-bold font-mono text-amber-300">
                  +{user ? currentSessionMined.toFixed(4) : '0.0000'} <span className="text-xs text-amber-400">DCOIN</span>
                </div>
              </div>
            </div>
          </div>

          {/* Countdown & Status */}
          <div className="w-full max-w-sm mt-3 space-y-3">
            {user && miningSession.isActive ? (
              <>
                <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                  <span className="flex items-center gap-1 text-emerald-400 font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping inline-block" />
                    Mining Active (24H Cycle)
                  </span>
                  <span className="font-mono text-amber-300 font-semibold">
                    {String(timeLeft.hours).padStart(2, '0')}:{String(timeLeft.minutes).padStart(2, '0')}:
                    {String(timeLeft.seconds).padStart(2, '0')}
                  </span>
                </div>
                {/* Progress Bar */}
                <div className="w-full h-2.5 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-1000 shadow-[0_0_10px_rgba(245,158,11,0.5)]"
                    style={{ width: `${timeLeft.progress}%` }}
                  />
                </div>
                {isSessionFinished ? (
                  <>
                    <button
                      onClick={handleClaim}
                      className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-sm tracking-wide shadow-lg shadow-emerald-500/25 transition transform active:scale-98 inline-flex items-center justify-center gap-2.5 text-center cursor-pointer"
                    >
                      <Award className="w-5 h-5 flex-shrink-0" />
                      <span>Claim {currentSessionMined.toFixed(2)} DCOIN Reward</span>
                    </button>
                  </>
                ) : (
                  <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-300 inline-flex items-center justify-center gap-2 text-center w-full">
                    <Clock className="w-4 h-4 text-amber-400 flex-shrink-0" />
                    <span>Session resets automatically when 24 hours conclude.</span>
                  </div>
                )}
              </>
            ) : (
              <>
                <button
                  onClick={handleStartMining}
                  className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-extrabold text-sm tracking-wide shadow-lg shadow-amber-500/30 transition transform active:scale-98 inline-flex items-center justify-center gap-2.5 text-center cursor-pointer"
                >
                  <Pickaxe className="w-5 h-5 fill-slate-950 flex-shrink-0" />
                  <span>{user ? 'START 24H MINING SESSION' : 'SIGN IN TO START MINING'}</span>
                </button>
              </>
            )}

            {/* Boost: optional rewarded ads (max 3 per rolling 24h -> +1 DC/24h) */}
            {user && (
              <div className="space-y-2">
                <button
                  onClick={handleBoost}
                  disabled={boostBusy || boostClaimed || !miningSession.isActive}
                  aria-disabled={boostBusy || boostClaimed || !miningSession.isActive}
                  className={`w-full py-3 px-6 rounded-2xl font-extrabold text-sm tracking-wide transition transform inline-flex items-center justify-center gap-2.5 text-center ${
                    boostClaimed
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : !miningSession.isActive
                      ? 'bg-slate-800/80 text-slate-400 cursor-not-allowed border border-purple-500/20'
                      : 'bg-gradient-to-r from-fuchsia-500 via-purple-500 to-indigo-500 hover:from-fuchsia-400 hover:to-indigo-400 text-white shadow-lg shadow-purple-500/25 active:scale-98 cursor-pointer'
                  }`}
                >
                  {boostBusy ? (
                    <Loader2 className="w-5 h-5 flex-shrink-0 animate-spin" />
                  ) : (
                    <Rocket className="w-5 h-5 flex-shrink-0" />
                  )}
                  <span>
                    {boostClaimed
                      ? 'BONUS CLAIMED (RESETS IN 24H)'
                      : boostBusy
                      ? 'LOADING AD…'
                      : !miningSession.isActive
                      ? 'START MINING TO UNLOCK BOOST'
                      : 'WATCH AD & BOOST (+1 DC)'}
                  </span>
                </button>

                <p className="text-center text-[11px] text-purple-200/90 font-medium">
                  Watch {requiredBoostAds} short ads → +1 DC
                  <span className="text-slate-500"> · optional, skip anytime</span>
                </p>

                {boostNotice && (
                  <div className="flex items-start justify-center gap-1.5 text-[11px] text-amber-300/90 font-medium px-1 text-center">
                    <Info className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                    <span>{boostNotice}</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                  <span>
                    {boostWatched}/{requiredBoostAds} ads watched
                    {boostResetText ? ` · resets in ${boostResetText}` : ''}
                  </span>
                  <span className="font-mono text-purple-300 font-semibold">
                    +{boostReward24h.toFixed(2)} DC / 24h
                  </span>
                </div>
                <div className="flex gap-1.5 justify-center">
                  {Array.from({ length: requiredBoostAds }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 flex-1 rounded-full transition-colors ${
                        i < boostWatched ? 'bg-purple-400' : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Hashrate & Mining Power Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 mt-6 pt-5 border-t border-slate-800/80">
          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-950/50 border border-slate-800 text-center flex flex-col justify-between min-h-[88px]">
            <span className="text-[11px] text-slate-400 block font-medium leading-tight">Base Rate</span>
            <span className="text-xs sm:text-sm font-bold text-slate-100 font-mono my-1 block leading-none whitespace-nowrap">
              {baseReward24h.toFixed(2)} DC
            </span>
            <span className="text-[10px] text-slate-500 leading-tight whitespace-nowrap mt-auto">
              24h = {baseReward24h.toFixed(2)} DC ({baseHourlyRate.toFixed(4)}/h)
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-950/50 border border-slate-800 text-center flex flex-col justify-between min-h-[88px]">
            <span className="text-[11px] text-slate-400 block font-medium leading-tight">Boost Rate</span>
            <span className="text-xs sm:text-sm font-bold text-purple-400 font-mono my-1 block leading-none whitespace-nowrap">
              +{boostReward24h.toFixed(2)} DC
            </span>
            <span className="text-[10px] text-purple-400/80 leading-tight whitespace-nowrap mt-auto">
              {boostClaimed ? 'Bonus unlocked' : `${boostWatched}/${requiredBoostAds} ads`} · +1 DC
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-950/50 border border-slate-800 text-center flex flex-col justify-between min-h-[88px]">
            <span className="text-[11px] text-slate-400 block font-medium leading-tight">Referral Boost</span>
            <span className="text-xs sm:text-sm font-bold text-amber-400 font-mono my-1 block leading-none whitespace-nowrap">
              +{referralBonus24h.toFixed(2)} DC
            </span>
            <span className="text-[10px] text-amber-500/80 leading-tight whitespace-nowrap mt-auto">
              +{refHourlyRatePerRef.toFixed(4)}/h • {activeRefereesCount} Active
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl bg-slate-950/50 border border-slate-800 text-center flex flex-col justify-between min-h-[88px]">
            <span className="text-[11px] text-slate-400 block font-medium leading-tight truncate max-w-full">
              Total Mined
            </span>
            <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono my-1 block leading-none whitespace-nowrap">
              {combinedTotalMined.toFixed(4)} DC
            </span>
            <span className="text-[10px] text-emerald-500/80 font-mono flex items-center justify-center gap-1 leading-tight whitespace-nowrap mt-auto">
              {user && miningSession.isActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block flex-shrink-0" />
              )}
              <span>
                {user && miningSession.isActive ? `Up: ${sessionUptime.formatted}` : 'Up: 00:00:00'}
              </span>
            </span>
          </div>
        </div>

        {/* Projected 24h yield (base + boost + active referrals) */}
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
          <span>
            Projected 24h yield:{' '}
            <span className="font-mono font-bold text-emerald-300">{total24hYield.toFixed(2)} DC</span>
          </span>
          <span className="text-slate-600">=</span>
          <span>base {baseReward24h.toFixed(2)}</span>
          <span className="text-purple-400">+ boost {boostReward24h.toFixed(2)}</span>
          <span className="text-amber-400">+ referrals {referralBonus24h.toFixed(2)}</span>
        </div>

        {/* Native Platform Wallet Lock Notice */}
        <div className="mt-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-200/90 text-left">
          <Lock className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-bold text-amber-400">Locked in Native Platform Wallet: </span>
            All mined DC rewards are securely credited and locked in your native platform DC wallet. Mined coins cannot be moved or transferred to other external wallets.
          </div>
        </div>
      </div>

      {/* Mandatory Referral & Team Section */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">First-Layer Referral System</h2>
              <p className="text-xs text-slate-400">
                1 active referral = +{refBonusPerRef24h.toFixed(2)} DC/24h (+{refHourlyRatePerRef.toFixed(4)} DC/h). 10 refs = +1.0 DC/24h. Mined DC is locked in native wallet.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 font-mono text-xs font-semibold leading-none tracking-wide whitespace-nowrap shadow-sm text-center">
            {referees.length} Referees
          </span>
        </div>

        {/* Who referred me */}
        {user && upline.length > 0 && (
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Referred by
            </div>
            {upline.slice(0, 1).map((member) => (
              <div key={member.id} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-amber-500/10 border border-amber-500/25 flex items-center justify-center font-bold text-xs text-amber-400">
                    {member.username.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-white">{member.username}</span>
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded-full font-medium ${
                          member.mining
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {member.mining ? 'Mining Now' : 'Idle'}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Code: {member.referralCode}
                    </span>
                  </div>
                </div>
              </div>
            ))}
            {upline.length > 1 && (
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Upline chain: {upline.slice(1).map((member) => member.username).join(' → ')}
              </p>
            )}
          </div>
        )}

        {/* Who referred me (fallback when the upline lookup is unavailable) */}
        {user && upline.length === 0 && user.referredBy && (
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Referred by
            </div>
            <div className="text-xs text-slate-300 mt-1">
              Invited with code{' '}
              <span className="font-mono font-bold text-amber-400">{user.referredBy}</span>
            </div>
          </div>
        )}

        {/* Network-wide mining ping */}
        {user && (
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <BellRing className="w-3.5 h-3.5 text-amber-400" />
                  Network mining ping
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Notify every upline and downline member who is not mining right now. Each person
                  receives at most one ping per 24 hours.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handlePingNetwork()}
                disabled={networkPingBusy}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-sm transition disabled:opacity-50 whitespace-nowrap"
              >
                {networkPingBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BellRing className="w-3.5 h-3.5" />
                )}
                <span>{networkPingBusy ? 'Pinging…' : 'Ping inactive miners'}</span>
              </button>
            </div>
            {networkPingFeedback && (
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300">
                {networkPingFeedback}
              </div>
            )}
          </div>
        )}

        {/* Shareable Link Generator */}
        {user ? (
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex-1 flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-slate-300 overflow-hidden">
                <span className="truncate">{referralLink}</span>
                <button
                  onClick={handleCopyLink}
                  className="ml-2 text-amber-400 hover:text-amber-300 p-1 flex-shrink-0 cursor-pointer"
                  title="Copy Link"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyCode}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-mono text-amber-400 font-semibold cursor-pointer"
                >
                  <span>Code: {user.referralCode}</span>
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>

                <button
                  onClick={handleShare}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-sm transition cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Anyone clicking your link auto-fills your code during registration!</span>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-2">
            <p className="text-xs text-slate-400">
              Sign in to unlock your personal referral code, shareable link, and live referee team tracking.
            </p>
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In to View Referral Code</span>
            </button>
          </div>
        )}

        {/* Referees List */}
        {user && (
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2.5">
              Your Mining Team ({referees.length})
            </h3>
            {notifyFeedback && (
              <div className="mb-2 p-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300">
                {notifyFeedback}
              </div>
            )}
            {referees.length === 0 ? (
              <div className="p-6 rounded-2xl bg-slate-950/60 border border-slate-800/80 text-center text-xs text-slate-500">
                No referrals yet. Share your code <strong className="text-amber-400">{user.referralCode}</strong> to earn +0.1 DC/24h per active invitee!
              </div>
            ) : (
              <div className="space-y-2">
                {referees.map((ref) => {
                  const mining = isRefereeMining(ref);
                  return (
                  <div
                    key={ref.id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center font-bold text-xs text-amber-400">
                        {ref.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white">{ref.name}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded-full font-medium ${
                              mining
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {mining ? 'Mining Now' : 'Idle'}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">{ref.email}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-amber-300">
                          +{ref.dcoinEarnedBonus.toFixed(1)} DCOIN
                        </span>
                        <span className="block text-[10px] text-slate-500">Tier-1 Bonus</span>
                      </div>
                      {!mining && (
                        <button
                          type="button"
                          onClick={() => void handleNotifyReferee(ref)}
                          disabled={notifyBusyId === ref.id}
                          title={
                            isRefereeNotified(ref)
                              ? 'You notified this user'
                              : `Send ${ref.name} a mining reminder`
                          }
                          aria-label={
                            isRefereeNotified(ref)
                              ? `You notified ${ref.name}`
                              : `Send ${ref.name} a mining reminder`
                          }
                          className={`p-2 rounded-xl border transition disabled:opacity-50 ${
                            isRefereeNotified(ref)
                              ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-400'
                              : 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-300'
                          }`}
                        >
                          {notifyBusyId === ref.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <BellRing
                              className={`w-3.5 h-3.5 ${
                                isRefereeNotified(ref) ? 'text-emerald-400' : ''
                              }`}
                            />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
