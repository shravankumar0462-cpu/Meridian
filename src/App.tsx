import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BookOpen,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Compass,
  FileBarChart2,
  FlaskConical,
  Home,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Target,
  WifiOff,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewDeck } from './components/OverviewDeck';
import { ActionDashboard } from './components/ActionDashboard';
import { PageSkeleton } from './components/PageSkeleton';
import { StorageSyncMatrix } from './components/StorageSyncMatrix';
import type { ArenaTab } from './components/ArenaView';
import { type FounderFeedTab } from './utils/founderFeed';
import type { WorkspaceSection } from './components/WorkspaceView';
import {
  buildPublicExampleReportPayload,
  decodeSharePayloadFromHash,
  type ShareableReportPayload,
} from './utils/shareableReport';
import { EDITORIAL_MEDIA } from './utils/editorialMedia';
import {
  DISCOVER_SUB_TABS,
  PRIMARY_NAV_ITEMS,
  buildRouteUrl,
  resolveRoute,
  type AnyRouteId,
  type DiscoverSubTab,
  type PrimaryNavId,
} from './utils/navigation';

const ResearchLibraryView = lazy(() =>
  import('./components/ResearchLibraryView').then((m) => ({ default: m.ResearchLibraryView }))
);
const VentureDrawer = lazy(() =>
  import('./components/VentureDrawer').then((m) => ({ default: m.VentureDrawer }))
);
const OrbitalScene = lazy(() =>
  import('./components/OrbitalScene').then((m) => ({ default: m.OrbitalScene }))
);
const AiConsoleView = lazy(() =>
  import('./components/AiConsoleView').then((m) => ({ default: m.AiConsoleView }))
);
const ArenaView = lazy(() =>
  import('./components/ArenaView').then((m) => ({ default: m.ArenaView }))
);
const FounderReelsFeed = lazy(() =>
  import('./components/FounderReelsFeed').then((m) => ({ default: m.FounderReelsFeed }))
);
const WorkspaceView = lazy(() =>
  import('./components/WorkspaceView').then((m) => ({ default: m.WorkspaceView }))
);
const ValidationWorkspaceView = lazy(() =>
  import('./components/ValidationWorkspaceView').then((m) => ({
    default: m.ValidationWorkspaceView,
  }))
);
const TeamMentorPanel = lazy(() =>
  import('./components/TeamMentorPanel').then((m) => ({ default: m.TeamMentorPanel }))
);
const IdeaMatchmaker = lazy(() =>
  import('./components/IdeaMatchmaker').then((m) => ({ default: m.IdeaMatchmaker }))
);
const StartupPlaybook = lazy(() =>
  import('./components/StartupPlaybook').then((m) => ({ default: m.StartupPlaybook }))
);
const ExperimentTrackerView = lazy(() =>
  import('./components/ExperimentTrackerView').then((m) => ({
    default: m.ExperimentTrackerView,
  }))
);
const DecisionJournalView = lazy(() =>
  import('./components/DecisionJournalView').then((m) => ({ default: m.DecisionJournalView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const PublicReportViewer = lazy(() =>
  import('./components/PublicReportViewer').then((m) => ({ default: m.PublicReportViewer }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const CheckoutModal = lazy(() =>
  import('./components/CheckoutModal').then((m) => ({ default: m.CheckoutModal }))
);
const PaywallModal = lazy(() =>
  import('./components/PaywallModal').then((m) => ({ default: m.PaywallModal }))
);
import {
  EASE_FLUID,
  RouteProgressIndicator,
  ScrollProgressBar,
} from './components/MotionPrimitives';
import { CelebrationProvider } from './components/ParticleField';
import { useTheme } from './hooks/useTheme';
import { computeStreakUpdate, type CommunityCategory, type CommunityPost } from './utils/community';
import { ARENA_CATALOG_LOTS, ROADMAP_UPDATES, WEEKLY_DROPS } from './data/arena';
import {
  FREE_PREVIEW_CREDITS,
  SHIELD_COST_FC,
  SHIELD_DURATION_MS,
  getTierStartingCredits,
  type ArenaActivityItem,
  type ArenaCompetitor,
  type ArenaTrackLot,
  type SubmittedCommunityIdea,
} from './utils/arena';
import {
  claimDailyStreakAtomic,
  commitArenaBid,
  commitArenaShield,
  commitArenaSteal,
  createCommunityIdea,
  createCommunityPost,
  deleteCommunityIdea,
  deleteCommunityPost,
  fetchMyArenaProfile,
  fetchUserDropAlerts,
  fetchUserLikedPosts,
  fetchUserVotedItems,
  postArenaActivity,
  removeUserDropAlert,
  saveCommunityIdeaAiScore,
  saveUserDropAlert,
  subscribeArenaActivity,
  subscribeArenaLots,
  subscribeArenaProfiles,
  subscribeArenaVoteCounts,
  subscribeCommunityIdeas,
  subscribeCommunityPosts,
  syncArenaProfile,
  toggleArenaItemUpvote,
  toggleCommunityIdeaUpvote,
  toggleCommunityPostLike,
  type LiveArenaLotDoc,
  type LiveCommunityIdeaDoc,
} from './lib/arenaDb';
import {
  canAccessFeature,
  generateReferralCode,
  getTierDisplayLabel,
  isVentureUnlocked,
  type FeatureKey,
  type SubscriptionTier,
} from './utils/entitlements';
import {
  initAuth,
  googleSignIn,
  connectGoogleForms,
  getAccessToken,
  getAuthHeaders,
  signOutUser,
  clearLocalWorkspaceData,
  LAST_OWNER_UID_KEY,
  fetchUserVentureStates,
  saveUserVentureState,
  createUserDeal,
  fetchWorkspaceSettings,
  saveWorkspaceSettings,
  logUserActivity,
  type StoredVentureState,
} from './lib/firebase';
import { shouldClearWorkspaceOnAccountChange } from './utils/sessionIsolation';
import {
  clearSyncFingerprints,
  pullAndMergeCloudWorkspace,
  pushAllCloudBuckets,
  type CloudSyncState,
} from './lib/cloudSyncDb';
import { emitLocalSyncNeeded, SYNC_NEEDED_EVENT } from './utils/cloudSync';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { ALL_VENTURES, VENTURE_BY_NUMBER, type DivisionId, type VentureIdea } from './data/ventures';
import { buildStandalonePreviewHtml } from './utils/economics';
import {
  buildPortfolioCsv,
  formatAuthError,
  sanitizeOrgSlug,
  type BillingCycle,
  type DemoRequestInput,
  type PlanTierId,
} from './utils/saas';

const NAV_ICONS: Record<PrimaryNavId, typeof Home> = {
  overview: Home,
  discover: Compass,
  'founder-fit': Target,
  validate: ClipboardCheck,
  experiments: FlaskConical,
  decisions: BookOpen,
  reports: FileBarChart2,
  settings: Settings,
};

const LOCAL_STORAGE_KEY = 'meridian_venture_states_v1';
const WATCHLIST_STORAGE_KEY = 'meridian_watchlist_v1';
const DEMO_REQUESTS_STORAGE_KEY = 'meridian_demo_requests_v1';
const PENDING_PLAN_STORAGE_KEY = 'meridian_pending_plan_v1';
const SUBSCRIPTION_TIER_KEY = 'meridian_subscription_tier_v1';
const BONUS_UNLOCKED_KEY = 'meridian_bonus_unlocked_v1';
const AI_PROMPTS_USED_KEY = 'meridian_ai_prompts_used_v1';
const ARENA_CREDITS_KEY = 'meridian_arena_credits_v1';
const ARENA_FREE_BIDS_KEY = 'meridian_arena_free_bids_v1';
const ALL_ARENA_VOTE_IDS = [...WEEKLY_DROPS.map((d) => d.id), ...ROADMAP_UPDATES.map((r) => r.id)];

export default function App() {
  const initialRoute = useMemo(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return resolveRoute(sp.get('view'), sp.get('tab'));
    } catch {
      return resolveRoute(null);
    }
  }, []);
  const isPopStateRef = useRef(false);
  const [activeView, setActiveView] = useState<PrimaryNavId>(initialRoute.primary);
  const [discoverTab, setDiscoverTab] = useState<DiscoverSubTab>(
    initialRoute.discoverTab ?? 'library'
  );
  const [experimentsTab, setExperimentsTab] = useState<'tracker' | 'milestones' | 'rules'>(
    initialRoute.experimentsTab ?? 'tracker'
  );
  const [decisionsTab, setDecisionsTab] = useState<'journal' | 'cloud'>(
    initialRoute.decisionsTab ?? 'journal'
  );
  const [sessionResetKey, setSessionResetKey] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [arenaInitialTab, setArenaInitialTab] = useState<ArenaTab>('auctions');
  const [pulseInitialTab, setPulseInitialTab] = useState<FounderFeedTab>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get('feed') ?? sp.get('tab');
      if (
        t === 'for-you' ||
        t === 'community' ||
        t === 'future' ||
        t === 'ideas' ||
        t === 'stories' ||
        t === 'news' ||
        t === 'saved'
      ) {
        return t;
      }
    } catch {
      // Ignore URL parse error
    }
    return 'for-you';
  });
  const [initialDivision, setInitialDivision] = useState<DivisionId | 'all'>('all');
  const [workspaceSection, setWorkspaceSection] = useState<WorkspaceSection>(
    initialRoute.workspaceTab ?? 'forms'
  );
  const [validateTab, setValidateTab] = useState<'workspace' | 'team' | 'forms' | 'crm'>(
    initialRoute.validateTab ?? 'workspace'
  );
  const [validateVentureNumber, setValidateVentureNumber] = useState<number | null>(null);
  const [activePublicReport, setActivePublicReport] = useState<ShareableReportPayload | null>(() => {
    if (typeof window === 'undefined') return null;
    return decodeSharePayloadFromHash(window.location.hash);
  });
  const [preselectedPlan, setPreselectedPlan] = useState<PlanTierId | undefined>(undefined);
  const [settingsVersion, setSettingsVersion] = useState(0);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutConfig, setCheckoutConfig] = useState<{
    plan: PlanTierId;
    cycle: BillingCycle;
    seats: number;
  }>({ plan: 'starter', cycle: 'annual', seats: 3 });
  // Never trust localStorage or URL query flags for paid feature unlocks — resolved strictly server-side
  const [subscriptionTier, setSubscriptionTier] = useState<SubscriptionTier>('free');
  const [bonusUnlocked, setBonusUnlocked] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(BONUS_UNLOCKED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 67)
        : [];
    } catch {
      return [];
    }
  });
  const [aiPromptsUsed, setAiPromptsUsed] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem(AI_PROMPTS_USED_KEY));
      return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
    } catch {
      return 0;
    }
  });
  const [liveLotsByNumber, setLiveLotsByNumber] = useState<Record<number, LiveArenaLotDoc>>({});
  const [arenaProfiles, setArenaProfiles] = useState<ArenaCompetitor[]>([]);
  const [arenaCredits, setArenaCredits] = useState<number>(() => getTierStartingCredits(subscriptionTier));
  const [freeBidsUsed, setFreeBidsUsed] = useState<number>(() => {
    try {
      const num = Number(localStorage.getItem(ARENA_FREE_BIDS_KEY));
      return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
    } catch {
      return 0;
    }
  });
  const { isDark, toggleTheme } = useTheme();
  const [stealsWon, setStealsWon] = useState<number>(0);
  const [streakDays, setStreakDays] = useState<number>(0);
  const [longestStreak, setLongestStreak] = useState<number>(0);
  const [lastCheckInDay, setLastCheckInDay] = useState<string | null>(null);
  const [arenaActivity, setArenaActivity] = useState<ArenaActivityItem[]>([]);
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});
  const [votedArenaIds, setVotedArenaIds] = useState<string[]>([]);
  const [votedIdeaIds, setVotedIdeaIds] = useState<string[]>([]);
  const [dropAlerts, setDropAlerts] = useState<Record<string, string>>({});
  const [communityIdeas, setCommunityIdeas] = useState<LiveCommunityIdeaDoc[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);
  const markerCacheUidRef = useRef<string | null>(null);
  const checkedArenaVotesRef = useRef<Set<string>>(new Set());
  const checkedIdeaVotesRef = useRef<Set<string>>(new Set());
  const checkedPostLikesRef = useRef<Set<string>>(new Set());
  const [paywallFeature, setPaywallFeature] = useState<FeatureKey | null>(null);
  const [paywallVentureNum, setPaywallVentureNum] = useState<number | undefined>(undefined);
  const [referralCopied, setReferralCopied] = useState(false);
  const [watchlist, setWatchlist] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 67)
        : [];
    } catch {
      return [];
    }
  });
  const [demoRequests, setDemoRequests] = useState<DemoRequestInput[]>(() => {
    try {
      const raw = localStorage.getItem(DEMO_REQUESTS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as DemoRequestInput[]) : [];
    } catch {
      return [];
    }
  });
  const [commandOpen, setCommandOpen] = useState(false);
  const [selectedVenture, setSelectedVenture] = useState<VentureIdea | null>(null);
  const [userStates, setUserStates] = useState<Record<number, StoredVentureState>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<number, StoredVentureState>) : {};
    } catch {
      return {};
    }
  });

  // Firebase Auth & cross-device sync state
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const { isOnline } = useNetworkStatus();
  const [syncState, setSyncState] = useState<CloudSyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const isOnlineRef = useRef<boolean>(isOnline);
  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isConnectingForms, setIsConnectingForms] = useState(false);
  const [formsConnected, setFormsConnected] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authNoticeTone, setAuthNoticeTone] = useState<'error' | 'success'>('error');

  const refreshServerEntitlement = useCallback(async (isCheckoutReturn = false) => {
    try {
      const headers = await getAuthHeaders();
      if (!headers.Authorization) {
        setSubscriptionTier('free');
        return;
      }
      const endpoint = isCheckoutReturn ? '/api/billing/verify-checkout' : '/api/billing/entitlement';
      const resp = await fetch(endpoint, {
        method: isCheckoutReturn ? 'POST' : 'GET',
        headers: isCheckoutReturn
          ? { 'Content-Type': 'application/json', ...headers }
          : headers,
      });
      if (!resp.ok) {
        setSubscriptionTier('free');
        return;
      }
      const payload = (await resp.json()) as {
        entitlement?: { effectiveTier?: SubscriptionTier; statusMessage?: string; hasActivePaidAccess?: boolean };
        message?: string;
      };
      const verifiedTier = payload.entitlement?.effectiveTier;
      if (
        verifiedTier === 'free' ||
        verifiedTier === 'starter' ||
        verifiedTier === 'growth' ||
        verifiedTier === 'enterprise'
      ) {
        setSubscriptionTier(verifiedTier);
      } else {
        setSubscriptionTier('free');
      }
      if (isCheckoutReturn) {
        setAuthNoticeTone(payload.entitlement?.hasActivePaidAccess ? 'success' : 'error');
        setAuthNotice(
          payload.message ||
            'Checkout return checked with server. Paid features unlock only after verified payment webhook confirmation.'
        );
      }
    } catch {
      setSubscriptionTier('free');
    }
  }, []);

  // Inspect ?checkout=... return parameter strictly without unlocking on the frontend;
  // hold the flag until auth readiness finishes so returning users actually get verified.
  const pendingCheckoutReturnRef = useRef(false);
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const checkoutState = params.get('checkout');
      if (checkoutState) {
        if (checkoutState === 'success') {
          pendingCheckoutReturnRef.current = true;
          setAuthNoticeTone('success');
          setAuthNotice(
            'Checking payment confirmation with the server. Features unlock only after verified webhook confirmation.'
          );
        } else if (checkoutState === 'canceled') {
          setAuthNoticeTone('error');
          setAuthNotice('Checkout was canceled. No charge was made and your plan was not changed.');
        }
        params.delete('checkout');
        params.delete('session_id');
        params.delete('plan');
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // Ignore URL parsing issues
    }
    if (pendingCheckoutReturnRef.current && !isCheckingAuth) {
      pendingCheckoutReturnRef.current = false;
      if (user) {
        void refreshServerEntitlement(true);
      }
    }
  }, [isCheckingAuth, user, refreshServerEntitlement]);

  const runCloudPull = useCallback(async (signedInUser: User) => {
    if (!signedInUser.emailVerified) return;
    if (!isOnlineRef.current) {
      setSyncState('offline');
      setSyncError(null);
      return;
    }
    setSyncState('syncing');
    setSyncError(null);
    const result = await pullAndMergeCloudWorkspace(signedInUser.uid);
    if (result.ok) {
      if (result.watchlist) {
        setWatchlist(result.watchlist);
      }
      setSyncState('synced');
      setSyncError(null);
    } else {
      const offlineLike = result.error?.toLowerCase().includes('offline');
      setSyncState(offlineLike ? 'offline' : 'error');
      setSyncError(result.error ?? 'Could not sync workspace right now. Your local copy is safe.');
    }
  }, []);

  const flushCloudPush = useCallback(async (uid: string) => {
    if (!isOnlineRef.current) {
      setSyncState('offline');
      return;
    }
    setSyncState('syncing');
    setSyncError(null);
    try {
      const res = await pushAllCloudBuckets(uid);
      if (res.ok) {
        setSyncState('synced');
        setSyncError(null);
      } else {
        const offlineLike = res.error?.toLowerCase().includes('offline');
        setSyncState(offlineLike ? 'offline' : 'error');
        setSyncError(res.error ?? 'Could not save changes to cloud right now. Saved locally.');
      }
    } catch {
      setSyncState('error');
      setSyncError('Could not save changes to cloud right now. Your local copy is safe.');
    }
  }, []);

  const resetClientWorkspaceState = useCallback((wipeStorage: boolean) => {
    clearSyncFingerprints();
    if (wipeStorage) {
      clearLocalWorkspaceData();
    }
    setFormsConnected(false);
    setSubscriptionTier('free');
    setSyncState('idle');
    setSyncError(null);
    setUserStates({});
    setWatchlist([]);
    setDemoRequests([]);
    setBonusUnlocked([]);
    setAiPromptsUsed(0);
    setArenaCredits(FREE_PREVIEW_CREDITS);
    setFreeBidsUsed(0);
    setStealsWon(0);
    setStreakDays(0);
    setLongestStreak(0);
    setLastCheckInDay(null);
    setVotedArenaIds([]);
    setVotedIdeaIds([]);
    setLikedPostIds([]);
    setDropAlerts({});
    setSessionResetKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser) => {
        // Prevent cross-account contamination if a different account signs in on the same browser
        let previousUid: string | null = null;
        try {
          previousUid = localStorage.getItem(LAST_OWNER_UID_KEY);
        } catch {
          previousUid = null;
        }
        const switchedAccount = shouldClearWorkspaceOnAccountChange(previousUid, signedInUser.uid);
        if (switchedAccount) {
          resetClientWorkspaceState(true);
        }
        try {
          localStorage.setItem(LAST_OWNER_UID_KEY, signedInUser.uid);
        } catch {
          // Ignore storage errors
        }

        setUser(signedInUser);
        setFormsConnected(Boolean(getAccessToken()));
        setIsCheckingAuth(false);
        void refreshServerEntitlement(false);
        if (signedInUser.emailVerified) {
          void runCloudPull(signedInUser);
          void fetchUserVentureStates(signedInUser.uid)
            .then((list) => {
              setUserStates((prev) => {
                const next: Record<number, StoredVentureState> = switchedAccount ? {} : { ...prev };
                for (const item of list) {
                  next[item.ventureNumber] = item;
                }
                return next;
              });
            })
            .catch(() => {
              // Keep existing local states on transient read failure
            });
          void fetchUserDropAlerts(signedInUser.uid)
            .then((alerts) => setDropAlerts(alerts))
            .catch(() => {
              // Non-blocking
            });
        }
        void fetchMyArenaProfile(signedInUser.uid)
          .then((prof) => {
            if (prof) {
              setArenaCredits(prof.credits);
              setStealsWon(prof.stealsWon);
              setStreakDays(prof.streakDays);
              setLongestStreak(prof.longestStreak);
              setLastCheckInDay(prof.lastCheckInDay);
            }
          })
          .catch(() => {
            // Keep defaults on transient failure
          });
      },
      () => {
        setUser(null);
        setFormsConnected(false);
        setIsCheckingAuth(false);
        setSubscriptionTier('free');
        clearSyncFingerprints();
        setSyncState('idle');
        setSyncError(null);
        try {
          localStorage.removeItem(SUBSCRIPTION_TIER_KEY);
        } catch {
          // Ignore storage error
        }
        setUserStates({});
        setVotedArenaIds([]);
        setVotedIdeaIds([]);
        setLikedPostIds([]);
        setDropAlerts({});
        setStreakDays(0);
        setLongestStreak(0);
        setLastCheckInDay(null);
      }
    );
    return unsubscribe;
  }, [refreshServerEntitlement, runCloudPull, resetClientWorkspaceState]);

  // Debounced cross-device cloud sync on local workspace edits, reconnect, or tab focus
  useEffect(() => {
    if (!user || !user.emailVerified) return;
    if (!isOnline) {
      setSyncState('offline');
      return;
    }

    const scheduleSync = () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = window.setTimeout(() => {
        syncTimerRef.current = null;
        void flushCloudPush(user.uid);
      }, 2000);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && isOnlineRef.current) {
        void flushCloudPush(user.uid);
      }
    };

    window.addEventListener(SYNC_NEEDED_EVENT, scheduleSync);
    document.addEventListener('visibilitychange', handleVisibility);
    if (syncState === 'offline') {
      void flushCloudPush(user.uid);
    }

    return () => {
      window.removeEventListener(SYNC_NEEDED_EVENT, scheduleSync);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [user, isOnline, flushCloudPush, syncState]);

  const isArenaActive = activeView === 'discover' && discoverTab === 'arena';
  const isPulseOrArenaActive =
    activeView === 'discover' && (discoverTab === 'arena' || discoverTab === 'pulse');

  // View-scoped real-time public Firestore Arena subscriptions
  // (avoids reading ~255+ documents and live push units on Overview, Library, Validate, and Settings)
  useEffect(() => {
    if (!isArenaActive) return;
    const unsubLots = subscribeArenaLots((map) => setLiveLotsByNumber(map));
    const unsubProfiles = subscribeArenaProfiles((list) => setArenaProfiles(list));
    const unsubActivity = subscribeArenaActivity((items) => setArenaActivity(items));
    const unsubIdeas = subscribeCommunityIdeas((ideas) => setCommunityIdeas(ideas));
    const unsubCounts = subscribeArenaVoteCounts((counts) => setVoteCounts(counts));
    return () => {
      unsubLots();
      unsubProfiles();
      unsubActivity();
      unsubIdeas();
      unsubCounts();
    };
  }, [isArenaActive]);

  useEffect(() => {
    if (!isPulseOrArenaActive) return;
    const unsubPosts = subscribeCommunityPosts((posts) => setCommunityPosts(posts));
    return () => {
      unsubPosts();
    };
  }, [isPulseOrArenaActive]);

  // Reset per-user vote/like marker cache when signed-in account changes
  useEffect(() => {
    const nextUid = user?.uid ?? null;
    if (markerCacheUidRef.current !== nextUid) {
      markerCacheUidRef.current = nextUid;
      checkedArenaVotesRef.current.clear();
      checkedIdeaVotesRef.current.clear();
      checkedPostLikesRef.current.clear();
      if (!nextUid) {
        setVotedArenaIds([]);
        setVotedIdeaIds([]);
        setLikedPostIds([]);
      }
    }
  }, [user]);

  // Fetch only uncached vote markers when Arena is active
  const ideaIdsKey = useMemo(() => communityIdeas.map((i) => i.id).sort().join(','), [communityIdeas]);
  useEffect(() => {
    if (!user || !isArenaActive) return;
    const arenaIdsToCheck = ALL_ARENA_VOTE_IDS.filter((id) => !checkedArenaVotesRef.current.has(id));
    const ideaIds = ideaIdsKey ? ideaIdsKey.split(',') : [];
    const ideaIdsToCheck = ideaIds.filter((id) => !checkedIdeaVotesRef.current.has(id));
    if (arenaIdsToCheck.length === 0 && ideaIdsToCheck.length === 0) return;

    for (const id of arenaIdsToCheck) checkedArenaVotesRef.current.add(id);
    for (const id of ideaIdsToCheck) checkedIdeaVotesRef.current.add(id);

    let active = true;
    void fetchUserVotedItems(user.uid, arenaIdsToCheck, ideaIdsToCheck).then((res) => {
      if (!active) return;
      if (res.votedArenaIds.length > 0) {
        setVotedArenaIds((prev) => Array.from(new Set([...prev, ...res.votedArenaIds])));
      }
      if (res.votedIdeaIds.length > 0) {
        setVotedIdeaIds((prev) => Array.from(new Set([...prev, ...res.votedIdeaIds])));
      }
    });
    return () => {
      active = false;
    };
  }, [user, isArenaActive, ideaIdsKey]);

  // Fetch only uncached post like markers when Pulse or Arena is active
  const postIdsKey = useMemo(() => communityPosts.map((p) => p.id).sort().join(','), [communityPosts]);
  useEffect(() => {
    if (!user || !isPulseOrArenaActive || !postIdsKey) return;
    const postIdsToCheck = postIdsKey.split(',').filter((id) => !checkedPostLikesRef.current.has(id));
    if (postIdsToCheck.length === 0) return;

    for (const id of postIdsToCheck) checkedPostLikesRef.current.add(id);

    let active = true;
    void fetchUserLikedPosts(user.uid, postIdsToCheck).then((ids) => {
      if (!active || ids.length === 0) return;
      setLikedPostIds((prev) => Array.from(new Set([...prev, ...ids])));
    });
    return () => {
      active = false;
    };
  }, [user, isPulseOrArenaActive, postIdsKey]);

  const arenaLots: ArenaTrackLot[] = useMemo(() => {
    return ARENA_CATALOG_LOTS.map((base) => {
      const live = liveLotsByNumber[base.ventureNumber];
      if (!live) return base;
      return {
        ...base,
        currentBid: live.currentBid,
        holderId: live.holderId,
        holderName: live.holderName,
        holderHandle: live.holderHandle,
        isUserHolder: Boolean(user && live.holderId === user.uid),
        shieldUntilMs: live.shieldUntilMs > 0 ? live.shieldUntilMs : null,
        bidsCount: live.bidsCount,
        stealsCount: live.stealsCount,
      };
    });
  }, [liveLotsByNumber, user]);

  // Global Cmd/Ctrl+K quick command palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Read shareable ?venture=XX deep link on initial load
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const ventureParam = Number(params.get('venture'));
      if (Number.isInteger(ventureParam) && ventureParam >= 1 && ventureParam <= 67) {
        const match = VENTURE_BY_NUMBER.get(ventureParam);
        if (match) {
          if (isVentureUnlocked(subscriptionTier, match.number, bonusUnlocked)) {
            setSelectedVenture(match);
          } else {
            setPaywallVentureNum(match.number);
            setPaywallFeature('all-ventures');
          }
        }
      }
    } catch {
      // Ignore malformed query strings
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen for #shared=<base64url> links so visitors open shared reports with no sign-in
  useEffect(() => {
    const onHashChange = () => {
      const decoded = decodeSharePayloadFromHash(window.location.hash);
      if (decoded) {
        setActivePublicReport(decoded);
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const [routeTransitioning, setRouteTransitioning] = useState(false);
  const routeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (routeTimerRef.current !== null) window.clearTimeout(routeTimerRef.current);
    };
  }, []);

  const triggerRouteProgress = useCallback(() => {
    setRouteTransitioning(true);
    if (routeTimerRef.current !== null) window.clearTimeout(routeTimerRef.current);
    routeTimerRef.current = window.setTimeout(() => {
      setRouteTransitioning(false);
    }, 280);
  }, []);

  const navigate = useCallback(
    (view: AnyRouteId) => {
      const resolved = resolveRoute(view);
      if (view === 'ventures' || view === 'discover') {
        setInitialDivision('all');
      }
      if (resolved.discoverTab) {
        setDiscoverTab(resolved.discoverTab);
      }
      if (resolved.validateTab) {
        setValidateTab(resolved.validateTab);
      }
      if (resolved.experimentsTab) {
        setExperimentsTab(resolved.experimentsTab);
      }
      if (resolved.decisionsTab) {
        setDecisionsTab(resolved.decisionsTab);
      }
      if (resolved.workspaceTab) {
        setWorkspaceSection(resolved.workspaceTab);
      }
      if (resolved.primary !== activeView) {
        triggerRouteProgress();
      }
      setActiveView(resolved.primary);
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [activeView, triggerRouteProgress]
  );

  // Sync bookmarkable URL query params with current route and sub-tab
  const hasMountedUrlSyncRef = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!hasMountedUrlSyncRef.current) {
      hasMountedUrlSyncRef.current = true;
      return;
    }
    if (isPopStateRef.current) {
      isPopStateRef.current = false;
      return;
    }
    const nextUrl = buildRouteUrl(
      {
        primary: activeView,
        discoverTab,
        validateTab,
        experimentsTab,
        decisionsTab,
        settingsTab: workspaceSection === 'billing' ? 'billing' : 'settings',
      },
      window.location.search
    );
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    const fullNext = `${nextUrl}${window.location.hash}`;
    if (currentUrl !== nextUrl) {
      window.history.pushState({ view: activeView }, '', fullNext);
    }
  }, [activeView, discoverTab, validateTab, experimentsTab, decisionsTab, workspaceSection]);

  // Browser Back / Forward support
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const resolved = resolveRoute(sp.get('view'), sp.get('tab'));
      isPopStateRef.current = true;
      setActiveView(resolved.primary);
      setDiscoverTab(resolved.discoverTab ?? 'library');
      setValidateTab(resolved.validateTab ?? 'workspace');
      setExperimentsTab(resolved.experimentsTab ?? 'tracker');
      setDecisionsTab(resolved.decisionsTab ?? 'journal');
      if (resolved.workspaceTab) {
        setWorkspaceSection(resolved.workspaceTab);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleJumpToDivision = useCallback(
    (div: DivisionId) => {
      setInitialDivision(div);
      setDiscoverTab('library');
      triggerRouteProgress();
      setActiveView('discover');
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [triggerRouteProgress]
  );

  const handleSignIn = async (rememberMe = true) => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const res = await googleSignIn(rememberMe);
      setUser(res.user);
      setFormsConnected(Boolean(res.accessToken ?? getAccessToken()));
      setAuthNoticeTone('success');
      setAuthNotice(`Signed in as ${res.user.displayName || res.user.email || 'Google account'}.`);
      window.setTimeout(() => {
        setAuthNotice((prev) => (prev && prev.startsWith('Signed in as ') ? null : prev));
      }, 3500);
      if (res.user.emailVerified) {
        try {
          const list = await fetchUserVentureStates(res.user.uid);
          const map: Record<number, StoredVentureState> = {};
          for (const item of list) {
            map[item.ventureNumber] = item;
          }
          setUserStates(map);
        } catch {
          // Keep local states if initial cloud fetch encounters a transient error
        }
      }
    } catch (err) {
      setAuthNoticeTone('error');
      setAuthNotice(formatAuthError(err, window.location.hostname));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleConnectGoogleForms = async () => {
    setIsConnectingForms(true);
    setAuthNotice(null);
    try {
      const res = await connectGoogleForms();
      setUser(res.user);
      setFormsConnected(Boolean(res.accessToken));
      if (res.accessToken) {
        setAuthNoticeTone('success');
        setAuthNotice('Google Forms access connected for this session.');
      } else {
        setAuthNoticeTone('error');
        setAuthNotice('Google Forms permission was not returned. Try clicking Connect Google Forms again.');
      }
    } catch (err) {
      setAuthNoticeTone('error');
      setAuthNotice(formatAuthError(err, window.location.hostname));
    } finally {
      setIsConnectingForms(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setUser(null);
    resetClientWorkspaceState(true);
    setAuthNotice(null);
  };

  const handleAccountDeleted = () => {
    setUser(null);
    setFormsConnected(false);
    setUserStates({});
    setWatchlist([]);
    setDemoRequests([]);
    setVotedArenaIds([]);
    setVotedIdeaIds([]);
    setLikedPostIds([]);
    setDropAlerts({});
    setSubscriptionTier('free');
    try {
      localStorage.removeItem(SUBSCRIPTION_TIER_KEY);
    } catch {
      // Ignore storage error
    }
    setAuthNoticeTone('success');
    setAuthNotice('Your account and saved workspace data have been permanently deleted.');
  };

  const handleSaveVentureState = async (payload: Omit<StoredVentureState, 'id'>) => {
    const existed = Boolean(userStates[payload.ventureNumber]);
    const nextEntry: StoredVentureState = {
      id: `v${payload.ventureNumber}`,
      ...payload,
    };

    setUserStates((prev) => {
      const next = { ...prev, [payload.ventureNumber]: nextEntry };
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });

    if (user && user.emailVerified) {
      await saveUserVentureState(user.uid, payload, existed);
      const v = VENTURE_BY_NUMBER.get(payload.ventureNumber);
      void logUserActivity(user.uid, {
        area: 'ventures',
        action: 'Updated venture allocation',
        detail: `#${String(payload.ventureNumber).padStart(2, '0')} ${v?.title ?? ''} → $${payload.allocatedMillions.toLocaleString('en-US')}M · ${payload.status} · ${payload.convictionScore}% conviction`,
      }).catch(() => {
        // Non-blocking audit write
      });
    } else if (user && !user.emailVerified) {
      setAuthNoticeTone('error');
      setAuthNotice('Saved locally on this device. Verify your email address to sync changes to the cloud.');
    }
  };

  const handleResetLocalStates = useCallback(() => {
    setUserStates({});
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleTriggerPaywall = useCallback((feature: FeatureKey, ventureNumber?: number) => {
    setPaywallVentureNum(ventureNumber);
    setPaywallFeature(feature);
  }, []);

  const handleIncrementAiPrompt = useCallback(() => {
    setAiPromptsUsed((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(AI_PROMPTS_USED_KEY, String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const handleShareReferral = useCallback(
    async (ventureNumber?: number) => {
      const code = generateReferralCode(user?.email?.split('@')[0] || 'founder');
      const url = `${window.location.origin}/?ref=${encodeURIComponent(code)}${
        ventureNumber ? `&venture=${ventureNumber}` : ''
      }`;
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // Ignore clipboard denial in restricted environments
      }
      setReferralCopied(true);
      window.setTimeout(() => setReferralCopied(false), 3000);

      // Award 1 bonus track unlock on first free share
      const candidate = ventureNumber ?? paywallVentureNum;
      if (subscriptionTier === 'free' && bonusUnlocked.length === 0 && candidate && candidate > 6) {
        setBonusUnlocked([candidate]);
        try {
          localStorage.setItem(BONUS_UNLOCKED_KEY, JSON.stringify([candidate]));
        } catch {
          // Ignore storage error
        }
      }
    },
    [user, paywallVentureNum, subscriptionTier, bonusUnlocked.length]
  );

  const handleExportCsv = useCallback(() => {
    if (!canAccessFeature(subscriptionTier, 'exports')) {
      handleTriggerPaywall('exports');
      return;
    }
    const enriched = ALL_VENTURES.map((v) => {
      const ov = userStates[v.number];
      return {
        number: v.number,
        title: v.title,
        division: v.division,
        tamBillions: v.tamBillions,
        allocatedMillions: ov?.allocatedMillions ?? v.allocatedMillions,
        convictionScore: ov?.convictionScore ?? v.convictionScore,
        status: ov?.status ?? v.status,
        summary: v.summary,
      };
    });
    const csv = buildPortfolioCsv(enriched);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meridian-startup-library.csv';
    a.click();
    URL.revokeObjectURL(url);
  }, [userStates, subscriptionTier, handleTriggerPaywall]);

  const handleExportHtml = useCallback(() => {
    if (!canAccessFeature(subscriptionTier, 'exports')) {
      handleTriggerPaywall('exports');
      return;
    }
    const enriched = ALL_VENTURES.map((v) => {
      const ov = userStates[v.number];
      return {
        ...v,
        status: ov?.status ?? v.status,
        allocatedMillions: ov?.allocatedMillions ?? v.allocatedMillions,
        convictionScore: ov?.convictionScore ?? v.convictionScore,
      };
    });
    const html = buildStandalonePreviewHtml(enriched);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meridian-startup-library-preview.html';
    a.click();
    URL.revokeObjectURL(url);
  }, [userStates, subscriptionTier, handleTriggerPaywall]);

  const handleOpenCheckout = useCallback((plan: PlanTierId, cycle: BillingCycle, seats: number) => {
    setCheckoutConfig({ plan, cycle, seats });
    setCheckoutOpen(true);
  }, []);

  const handleConfirmPlan = useCallback(
    async (selection: {
      planTier: PlanTierId;
      billingCycle: BillingCycle;
      seatCount: number;
      orgName: string;
      workEmail: string;
      paymentMethod: string;
      orderRef?: string;
      eligibilityConfirmed: boolean;
    }) => {
      // Save quote preference only — never unlock paid features on the frontend!
      setPreselectedPlan(selection.planTier);
      if (user && user.emailVerified) {
        const existing = await fetchWorkspaceSettings(user.uid);
        const nextSettings = {
          orgName: selection.orgName || existing?.orgName || 'Meridian Workspace',
          orgSlug: sanitizeOrgSlug(selection.orgName || existing?.orgSlug || 'meridian-org'),
          planTier: existing?.planTier ?? 'free',
          billingCycle: selection.billingCycle,
          seatCount: selection.seatCount,
          defaultModel: existing?.defaultModel ?? 'thinking',
          focusDivision: existing?.focusDivision ?? 'all',
        };
        await saveWorkspaceSettings(user.uid, nextSettings, Boolean(existing));
        void logUserActivity(user.uid, {
          area: 'settings',
          action: selection.orderRef ? 'Saved plan quote' : 'Updated quote preference',
          detail: `${selection.orderRef ? `${selection.orderRef} · ` : ''}${selection.planTier} quote (${selection.billingCycle}, ${selection.seatCount} seats · awaiting verified payment)`,
        }).catch(() => {
          // Non-blocking audit write
        });
        // Check server checkout endpoint; only redirects to processor URL when live billing is configured
        try {
          const authHeaders = await getAuthHeaders();
          const resp = await fetch('/api/billing/checkout-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify({
              planId: selection.planTier,
              cycle: selection.billingCycle,
              seats: selection.seatCount,
              eligibilityConfirmed: selection.eligibilityConfirmed,
            }),
          });
          if (resp.ok) {
            const payload = (await resp.json()) as { checkoutUrl?: string };
            if (payload.checkoutUrl && payload.checkoutUrl.startsWith('https://checkout.stripe.com/')) {
              window.location.assign(payload.checkoutUrl);
              return;
            }
          }
        } catch {
          // Stay safely on verified tier
        }
        await refreshServerEntitlement(false);
        setSettingsVersion((v) => v + 1);
      } else {
        try {
          localStorage.setItem(PENDING_PLAN_STORAGE_KEY, JSON.stringify(selection));
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [user, refreshServerEntitlement]
  );

  const handleRevertToFree = useCallback(() => {
    setSubscriptionTier('free');
    setPreselectedPlan(undefined);
    setArenaCredits(FREE_PREVIEW_CREDITS);
    setFreeBidsUsed(0);
    try {
      localStorage.removeItem(SUBSCRIPTION_TIER_KEY);
      localStorage.setItem(ARENA_CREDITS_KEY, String(FREE_PREVIEW_CREDITS));
      localStorage.setItem(ARENA_FREE_BIDS_KEY, '0');
    } catch {
      // Ignore storage error
    }
    if (user && user.emailVerified) {
      void fetchWorkspaceSettings(user.uid)
        .then((existing) => {
          if (!existing) return;
          return saveWorkspaceSettings(user.uid, { ...existing, planTier: 'free' }, true);
        })
        .then(() => setSettingsVersion((v) => v + 1))
        .catch(() => {
          // Ignore transient write errors
        });
    }
  }, [user]);

  const pushProfileSync = useCallback(
    async (overrides?: {
      credits?: number;
      stealsWon?: number;
      tier?: SubscriptionTier;
      deltaTracks?: number;
      deltaPortfolio?: number;
      deltaIdeas?: number;
      deltaVotes?: number;
      streakDays?: number;
      longestStreak?: number;
      lastCheckInDay?: string | null;
    }) => {
      if (!user || !user.emailVerified) return;
      const effectiveTier = overrides?.tier ?? subscriptionTier;
      const heldLots = arenaLots.filter((l) => l.isUserHolder);
      const tracksHeld = Math.max(0, heldLots.length + (overrides?.deltaTracks ?? 0));
      const portfolioValue = Math.max(
        0,
        heldLots.reduce((sum, l) => sum + l.currentBid, 0) + (overrides?.deltaPortfolio ?? 0)
      );
      const mySteals = Math.max(0, overrides?.stealsWon ?? stealsWon);
      const myIdeas = Math.max(
        0,
        communityIdeas.filter((i) => i.authorId === user.uid).length + (overrides?.deltaIdeas ?? 0)
      );
      const myVotes = Math.max(0, votedArenaIds.length + (overrides?.deltaVotes ?? 0));
      const nextStreak = overrides?.streakDays ?? streakDays;
      const nextLongest = overrides?.longestStreak ?? longestStreak;
      const nextDay = overrides?.lastCheckInDay ?? lastCheckInDay ?? undefined;
      const weeklyPoints = tracksHeld * 140 + mySteals * 220 + myIdeas * 150 + myVotes * 20 + nextStreak * 25;
      const displayName = user.displayName || user.email?.split('@')[0] || 'Founder';
      const handle = `@${displayName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'founder'}`;
      await syncArenaProfile(user.uid, {
        displayName,
        handle,
        studio: 'Meridian Workspace',
        tierLabel: getTierDisplayLabel(effectiveTier) as ArenaCompetitor['tierLabel'],
        credits: Math.max(0, overrides?.credits ?? arenaCredits),
        tracksHeld,
        portfolioValue,
        stealsWon: mySteals,
        ideasSubmitted: myIdeas,
        weeklyPoints,
        streakDays: nextStreak,
        longestStreak: nextLongest,
        lastCheckInDay: nextDay,
      }).catch(() => {
        // Non-blocking profile refresh
      });
    },
    [
      user,
      subscriptionTier,
      arenaLots,
      stealsWon,
      communityIdeas,
      votedArenaIds.length,
      arenaCredits,
      streakDays,
      longestStreak,
      lastCheckInDay,
    ]
  );

  const handlePlaceBid = useCallback(
    async (ventureNumber: number, amount: number) => {
      if (!user) throw new Error('Sign in with Google or a verified email to place a live bid.');
      if (!user.emailVerified) throw new Error('Verify your email address first to place a live bid.');
      const lot = arenaLots.find((l) => l.ventureNumber === ventureNumber);
      if (!lot) throw new Error('Track not found.');
      const actorName = user.displayName || user.email?.split('@')[0] || 'Founder';
      const handle = `@${actorName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'founder'}`;
      const { nextCredits } = await commitArenaBid({ uid: user.uid, actorName, handle, lot, amount });
      setArenaCredits(nextCredits);
      try {
        localStorage.setItem(ARENA_CREDITS_KEY, String(nextCredits));
      } catch {
        // Ignore storage error
      }
      if (subscriptionTier === 'free') {
        setFreeBidsUsed((prev) => {
          const next = prev + 1;
          try {
            localStorage.setItem(ARENA_FREE_BIDS_KEY, String(next));
          } catch {
            // Ignore storage error
          }
          return next;
        });
      }
    },
    [user, arenaLots, subscriptionTier]
  );

  const handleStealTrack = useCallback(
    async (ventureNumber: number, amount: number) => {
      if (!user) throw new Error('Sign in with Google or a verified email to steal a track.');
      if (!user.emailVerified) throw new Error('Verify your email address first to steal a track.');
      const lot = arenaLots.find((l) => l.ventureNumber === ventureNumber);
      if (!lot) throw new Error('Track not found.');
      const actorName = user.displayName || user.email?.split('@')[0] || 'Founder';
      const handle = `@${actorName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'founder'}`;
      const { nextCredits, nextSteals } = await commitArenaSteal({ uid: user.uid, actorName, handle, lot, amount });
      setArenaCredits(nextCredits);
      setStealsWon(nextSteals);
      try {
        localStorage.setItem(ARENA_CREDITS_KEY, String(nextCredits));
      } catch {
        // Ignore storage error
      }
    },
    [user, arenaLots]
  );

  const handleShieldTrack = useCallback(
    async (ventureNumber: number) => {
      if (!user) throw new Error('Sign in with Google or a verified email to shield a track.');
      if (!user.emailVerified) throw new Error('Verify your email address first to shield a track.');
      const lot = arenaLots.find((l) => l.ventureNumber === ventureNumber);
      if (!lot) throw new Error('Track not found.');
      const actorName = user.displayName || user.email?.split('@')[0] || 'Founder';
      const { nextCredits } = await commitArenaShield({
        uid: user.uid,
        actorName,
        lot,
        shieldUntilMs: Date.now() + SHIELD_DURATION_MS,
        costFc: SHIELD_COST_FC,
      });
      setArenaCredits(nextCredits);
      try {
        localStorage.setItem(ARENA_CREDITS_KEY, String(nextCredits));
      } catch {
        // Ignore storage error
      }
    },
    [user, arenaLots]
  );

  const handleToggleArenaUpvote = useCallback(
    async (id: string, title: string) => {
      if (!user) throw new Error('Sign in with Google or a verified email to upvote.');
      if (!user.emailVerified) throw new Error('Verify your email address first to upvote.');
      const currentlyVoted = votedArenaIds.includes(id);
      const actorName = user.displayName || user.email?.split('@')[0] || 'Founder';
      await toggleArenaItemUpvote({ uid: user.uid, actorName, itemId: id, title, currentlyVoted });
      setVotedArenaIds((prev) =>
        currentlyVoted ? prev.filter((item) => item !== id) : [...prev, id]
      );
      await pushProfileSync({ deltaVotes: currentlyVoted ? -1 : 1 });
    },
    [user, votedArenaIds, pushProfileSync]
  );

  const handleToggleIdeaUpvote = useCallback(
    async (ideaId: string) => {
      if (!user) throw new Error('Sign in with Google or a verified email to upvote pitches.');
      if (!user.emailVerified) throw new Error('Verify your email address first to upvote pitches.');
      const currentlyVoted = votedIdeaIds.includes(ideaId);
      await toggleCommunityIdeaUpvote({ uid: user.uid, ideaId, currentlyVoted });
      setVotedIdeaIds((prev) =>
        currentlyVoted ? prev.filter((item) => item !== ideaId) : [...prev, ideaId]
      );
    },
    [user, votedIdeaIds]
  );

  const handleSaveDropAlert = useCallback(
    async (dropId: string, email: string) => {
      if (!user) throw new Error('Sign in with Google or a verified email to save private drop alerts.');
      if (!user.emailVerified) throw new Error('Verify your email address first to save private drop alerts.');
      await saveUserDropAlert(user.uid, dropId, email);
      setDropAlerts((prev) => ({ ...prev, [dropId]: email }));
    },
    [user]
  );

  const handleRemoveDropAlert = useCallback(
    async (dropId: string) => {
      if (!user || !user.emailVerified) return;
      await removeUserDropAlert(user.uid, dropId);
      setDropAlerts((prev) => {
        const next = { ...prev };
        delete next[dropId];
        return next;
      });
    },
    [user]
  );

  const handleSubmitCommunityIdea = useCallback(
    async (idea: { title: string; division: string; summary: string; tamLabel?: string }) => {
      if (!user) throw new Error('Sign in with Google or a verified email to publish a pitch.');
      if (!user.emailVerified) throw new Error('Verify your email address first to publish a pitch.');
      const authorName = user.displayName || user.email?.split('@')[0] || 'Founder';
      await createCommunityIdea({
        uid: user.uid,
        authorName,
        title: idea.title,
        division: idea.division,
        summary: idea.summary,
        tamLabel: idea.tamLabel,
      });
      await pushProfileSync({ deltaIdeas: 1 });
    },
    [user, pushProfileSync]
  );

  const handleClaimDailyStreak = useCallback(async () => {
    if (!user) return null;
    if (!user.emailVerified) {
      throw new Error('Verify your email address first to claim your daily check-in.');
    }
    const actorName = user.displayName || user.email?.split('@')[0] || 'Founder';
    const handle = `@${actorName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'founder'}`;
    const res = await claimDailyStreakAtomic({
      uid: user.uid,
      actorName,
      handle,
      computeNext: (state) => computeStreakUpdate(state),
    });
    if (res.alreadyCheckedIn) return null;
    setStreakDays(res.nextStreakDays);
    setLongestStreak(res.nextLongestStreak);
    setLastCheckInDay(res.lastCheckInDay);
    setArenaCredits(res.nextCredits);
    try {
      localStorage.setItem(ARENA_CREDITS_KEY, String(res.nextCredits));
    } catch {
      // Ignore storage errors
    }
    return { bonusCredits: res.bonusCredits, nextStreakDays: res.nextStreakDays };
  }, [user]);

  const handleCreateCommunityPost = useCallback(
    async (post: {
      category: CommunityCategory;
      title: string;
      body: string;
      trackCode?: string;
      linkUrl?: string;
    }) => {
      if (!user) throw new Error('Sign in with Google or a verified email to publish a post.');
      if (!user.emailVerified) throw new Error('Verify your email address first to publish a post.');
      const authorName = user.displayName || user.email?.split('@')[0] || 'Founder';
      const authorHandle = `@${authorName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'founder'}`;
      await createCommunityPost({
        uid: user.uid,
        authorName,
        authorHandle,
        tierLabel: getTierDisplayLabel(subscriptionTier) as CommunityPost['tierLabel'],
        ...post,
      });
    },
    [user, subscriptionTier]
  );

  const handleToggleLikePost = useCallback(
    async (postId: string, currentlyLiked: boolean) => {
      if (!user) return;
      if (!user.emailVerified) throw new Error('Verify your email address first to like posts.');
      await toggleCommunityPostLike({ uid: user.uid, postId, currentlyLiked });
      setLikedPostIds((prev) =>
        currentlyLiked ? prev.filter((id) => id !== postId) : [...prev, postId]
      );
    },
    [user]
  );

  const handleDeleteCommunityPost = useCallback(async (postId: string) => {
    if (!user?.emailVerified) throw new Error('Verify your email address first to delete posts.');
    await deleteCommunityPost(postId);
  }, [user]);

  const handleScoreIdea = useCallback(
    async (idea: SubmittedCommunityIdea): Promise<{ score: number; verdict: string }> => {
      const authHeaders = await getAuthHeaders();
      const res = await fetch('/api/gemini/score-idea', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          title: idea.title,
          division: idea.division,
          summary: idea.summary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Live scoring failed. Please try again.');
      }
      if (typeof data.score !== 'number' || !Number.isFinite(data.score)) {
        throw new Error('Scoring response did not include a valid numeric score.');
      }
      const score = Math.max(1, Math.min(100, Math.round(data.score)));
      const verdict = String(data.verdict ?? '');
      if (user && idea.authorId === user.uid) {
        await saveCommunityIdeaAiScore(idea.id, score, verdict).catch(() => {
          // Non-blocking save; score is still shown immediately
        });
      }
      return { score, verdict };
    },
    [user]
  );

  const handleDeleteIdea = useCallback(
    async (ideaId: string) => {
      if (!user) return;
      await deleteCommunityIdea(ideaId);
      await pushProfileSync({ deltaIdeas: -1 });
    },
    [user, pushProfileSync]
  );

  const handleToggleWatchlist = useCallback((num: number) => {
    setWatchlist((prev) => {
      const next = prev.includes(num) ? prev.filter((id) => id !== num) : [...prev, num];
      try {
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(next));
        emitLocalSyncNeeded();
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const handleSubmitDemoRequest = useCallback((req: DemoRequestInput) => {
    setDemoRequests((prev) => {
      const next = [req, ...prev].slice(0, 50);
      try {
        localStorage.setItem(DEMO_REQUESTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const handleDismissDemoRequest = useCallback((leadId: string) => {
    setDemoRequests((prev) => {
      const next = prev.filter((item) => item.id !== leadId);
      try {
        localStorage.setItem(DEMO_REQUESTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const handleTrackInCrm = useCallback(
    async (venture: VentureIdea) => {
      if (!user || !user.emailVerified) {
        setSelectedVenture(null);
        setWorkspaceSection('crm');
        setActiveView('validate');
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        if (user && !user.emailVerified) {
          setAuthNoticeTone('error');
          setAuthNotice('Verify your email address to add opportunities to your private CRM pipeline.');
        }
        return;
      }
      const ov = userStates[venture.number];
      await createUserDeal(user.uid, {
        company: `${venture.title} Opportunity`,
        contactName: 'Track Lead',
        ventureNumber: venture.number,
        stage: 'prospect',
        valueMillions: ov?.allocatedMillions ?? venture.allocatedMillions,
        notes: venture.summary,
      });
      await logUserActivity(user.uid, {
        area: 'crm',
        action: 'Tracked startup idea in CRM',
        detail: `#${String(venture.number).padStart(2, '0')} ${venture.title}`,
      });
    },
    [user, userStates]
  );

  const scrollToOverviewSection = useCallback((sectionId: string) => {
    setActiveView('overview');
    window.setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  }, []);

  if (activePublicReport) {
    return (
      <Suspense fallback={<PageSkeleton view="workspace" />}>
        <PublicReportViewer
          payload={activePublicReport}
          onClose={() => {
            setActivePublicReport(null);
            if (window.location.hash.startsWith('#shared=')) {
              window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
            }
            window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          }}
        />
      </Suspense>
    );
  }

  return (
    <CelebrationProvider>
      <ErrorBoundary>
        <div className="relative min-h-screen bg-[#F7F6F1] dark:bg-[#0E1513] text-[#172321] flex flex-col">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#172321] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
          >
            Skip to main content
          </a>
          <div className="relative z-10 flex min-h-screen">
          <ScrollProgressBar />
          <RouteProgressIndicator active={routeTransitioning} />

          {/* Desktop Persistent Left Sidebar */}
          <aside className="hidden lg:flex flex-col w-[244px] shrink-0 sticky top-0 h-screen border-r border-[#DCE2DC] bg-white z-30">
            <div className="h-16 px-5 flex items-center border-b border-[#DCE2DC]/80 shrink-0">
              <button
                type="button"
                onClick={() => navigate('overview')}
                className="text-lg font-bold tracking-tight text-[#172321] whitespace-nowrap font-display"
              >
                Meridian
              </button>
            </div>

            <nav
              aria-label="Primary navigation"
              className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5"
            >
              {PRIMARY_NAV_ITEMS.map((item) => {
                const active = activeView === item.id;
                const Icon = NAV_ICONS[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium text-left transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#EAF3F0] dark:bg-[#213430] text-[#172321]'
                        : 'text-[#43504C] hover:bg-[#F2F3ED] dark:hover:bg-[#1C2A26] hover:text-[#172321]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-bar"
                        transition={{ duration: 0.18, ease: EASE_FLUID }}
                        className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[#24786A]"
                      />
                    )}
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#24786A]' : 'text-[#68736F]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-[#DCE2DC]/80 space-y-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  className="flex-1 h-9 px-3 rounded-lg border border-[#DCE2DC] bg-[#F2F3ED] hover:bg-[#EAECE5] text-xs text-[#43504C] inline-flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Search className="w-3.5 h-3.5 shrink-0" />
                    Quick jump
                  </span>
                  <kbd className="text-[11px] font-mono text-[#68736F]">⌘K</kbd>
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="h-9 w-9 rounded-lg border border-[#DCE2DC] bg-white hover:border-[#C6CFC7] text-[#43504C] hover:text-[#172321] inline-flex items-center justify-center transition-colors shrink-0"
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>

              {user ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[#DCE2DC] bg-[#F2F3ED]">
                    <span className="text-[11px] font-medium text-[#364440] truncate">
                      {user.email || user.displayName || 'Signed in'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      aria-label="Sign out"
                      title="Sign out"
                      className="text-[#68736F] hover:text-[#172321] shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {user.emailVerified && (
                    <div className="px-1 flex items-center justify-between gap-2 text-[11px] text-[#55615D]">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        {syncState === 'syncing' ? (
                          <RefreshCw className="w-3 h-3 animate-spin text-[#24786A] shrink-0" />
                        ) : syncState === 'offline' || !isOnline ? (
                          <CloudOff className="w-3 h-3 text-[#B97945] shrink-0" />
                        ) : syncState === 'error' ? (
                          <CloudOff className="w-3 h-3 text-red-700 shrink-0" />
                        ) : (
                          <Cloud className="w-3 h-3 text-[#24786A] shrink-0" />
                        )}
                        <span className="truncate">
                          {syncState === 'syncing'
                            ? 'Syncing…'
                            : !isOnline || syncState === 'offline'
                            ? 'Offline · Saved locally'
                            : syncState === 'error'
                            ? 'Sync paused'
                            : 'Synced across devices'}
                        </span>
                      </span>
                      {syncState === 'error' && isOnline && (
                        <button
                          type="button"
                          onClick={() => void runCloudPull(user)}
                          className="font-semibold text-[#24786A] hover:underline shrink-0"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={isLoggingIn}
                  className="btn-shimmer w-full h-9 px-3 text-xs font-semibold text-white bg-[#24786A] hover:bg-[#1C6055] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  {isLoggingIn ? 'Connecting...' : 'Sign in with Google'}
                </button>
              )}
            </div>
          </aside>

          {/* Mobile Drawer */}
          <AnimatePresence>
            {mobileMenuOpen && (
              <>
                <motion.div
                  key="mobile-drawer-scrim"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => setMobileMenuOpen(false)}
                  className="lg:hidden fixed inset-0 z-40 bg-[#0E1513]/50"
                />
                <motion.aside
                  key="mobile-drawer-panel"
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ duration: 0.22, ease: EASE_FLUID }}
                  aria-label="Mobile navigation menu"
                  className="lg:hidden fixed inset-y-0 left-0 z-50 w-[268px] max-w-[85vw] flex flex-col border-r border-[#DCE2DC] bg-white shadow-2xl"
                >
                  <div className="h-14 px-4 flex items-center justify-between border-b border-[#DCE2DC]">
                    <button
                      type="button"
                      onClick={() => navigate('overview')}
                      className="text-base font-bold tracking-tight text-[#172321] font-display"
                    >
                      Meridian
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-label="Close navigation menu"
                      className="h-8 w-8 rounded-lg border border-[#DCE2DC] inline-flex items-center justify-center text-[#43504C]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
                    {PRIMARY_NAV_ITEMS.map((item) => {
                      const active = activeView === item.id;
                      const Icon = NAV_ICONS[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`relative w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium text-left transition-colors ${
                            active
                              ? 'bg-[#EAF3F0] dark:bg-[#213430] text-[#172321]'
                              : 'text-[#43504C] hover:bg-[#F2F3ED] hover:text-[#172321]'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-[#24786A]' : 'text-[#68736F]'
                            }`}
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </nav>
                  <div className="p-3 border-t border-[#DCE2DC] space-y-2">
                    {user ? (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[#DCE2DC] bg-[#F2F3ED]">
                        <span className="text-[11px] font-medium text-[#364440] truncate">
                          {user.email || 'Signed in'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            void handleSignOut();
                          }}
                          className="text-[11px] font-semibold text-[#24786A]"
                        >
                          Sign out
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          void handleSignIn();
                        }}
                        disabled={isLoggingIn}
                        className="w-full h-9 px-3 text-xs font-semibold text-white bg-[#24786A] hover:bg-[#1C6055] rounded-lg"
                      >
                        {isLoggingIn ? 'Connecting...' : 'Sign in with Google'}
                      </button>
                    )}
                  </div>
                </motion.aside>
              </>
            )}
          </AnimatePresence>

          {/* Right Content Column */}
          <div className="flex-1 min-w-0 flex flex-col min-h-screen">
            {/* Mobile Compact Top Header */}
            <header className="lg:hidden sticky top-0 z-30 h-14 px-4 border-b border-[#DCE2DC] bg-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  aria-expanded={mobileMenuOpen}
                  className="h-9 w-9 rounded-lg border border-[#DCE2DC] bg-white inline-flex items-center justify-center text-[#172321] shrink-0"
                >
                  <Menu className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('overview')}
                  className="text-base font-bold tracking-tight text-[#172321] whitespace-nowrap font-display"
                >
                  Meridian
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="h-9 w-9 rounded-lg border border-[#DCE2DC] bg-white text-[#43504C] inline-flex items-center justify-center"
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
                {user ? (
                  <button
                    type="button"
                    onClick={() => navigate('validate')}
                    className="h-9 px-3 text-xs font-semibold text-[#172321] bg-[#EAECE5] border border-[#DCE2DC] rounded-lg whitespace-nowrap"
                  >
                    Validate
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSignIn()}
                    disabled={isLoggingIn}
                    className="h-9 px-3 text-xs font-semibold text-white bg-[#24786A] hover:bg-[#1C6055] rounded-lg whitespace-nowrap"
                  >
                    {isLoggingIn ? '...' : 'Sign in'}
                  </button>
                )}
              </div>
            </header>

            {/* Offline & sync recovery notice */}
            {(!isOnline || (user?.emailVerified && syncState === 'error' && syncError)) && (
              <div
                role={!isOnline ? 'status' : 'alert'}
                className={`border-b px-5 py-2.5 text-xs ${
                  !isOnline
                    ? 'border-[#E6D5C3] bg-[#FBF6F0] text-[#5C3D1E]'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                <div className="max-w-[1200px] mx-auto flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 leading-snug">
                    {!isOnline ? (
                      <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#B97945]" aria-hidden="true" />
                    ) : (
                      <CloudOff className="w-3.5 h-3.5 shrink-0 text-red-700" aria-hidden="true" />
                    )}
                    {!isOnline
                      ? 'You are offline. Changes are saved on this device and will sync when you reconnect.'
                      : syncError}
                  </span>
                  {isOnline && user?.emailVerified && syncState === 'error' && (
                    <button
                      type="button"
                      onClick={() => void runCloudPull(user)}
                      className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-2 shrink-0 hover:opacity-80"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      Retry sync
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Global sign-in / OAuth status banner */}
            {authNotice && (
              <div
                role={authNoticeTone === 'error' ? 'alert' : 'status'}
                className={`border-b px-5 py-2.5 text-xs ${
                  authNoticeTone === 'error'
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                }`}
              >
                <div className="max-w-[1200px] mx-auto flex items-center justify-between gap-4">
                  <span className="leading-snug">{authNotice}</span>
                  <button
                    type="button"
                    onClick={() => setAuthNotice(null)}
                    aria-label="Dismiss notification"
                    className="font-medium underline underline-offset-2 shrink-0 hover:opacity-75"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Main Viewport */}
            <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 focus:outline-none">
          <Suspense fallback={<PageSkeleton view="workspace" />}>
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeView}:${sessionResetKey}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: EASE_FLUID }}
            >
              {activeView === 'overview' && (
                <div className="space-y-6">
                  <section
                    id="for-sale-listings"
                    aria-label="Meridian is for sale on two marketplaces"
                    className="max-w-[1200px] mx-auto px-5 sm:px-6 pt-4 sm:pt-5 -mb-4 lg:pr-20"
                  >
                    <div className="rounded-2xl border border-[#E8CFCB] bg-[#FDF6F5] p-4 sm:p-5 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="rounded bg-[#C93B32] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white shrink-0">
                            FOR SALE
                          </span>
                          <h2 className="font-sans text-sm sm:text-[15px] font-semibold text-[#172321]">
                            Meridian is available to acquire — view verified listings
                          </h2>
                        </div>
                        <span className="text-[11px] font-mono text-[#8A4E48]">
                          Opens marketplace in a new tab
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        <a
                          href="https://www.sideprojectors.com/project/131988/meridian"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E4CBC7] bg-white px-4 py-3.5 transition-all hover:border-[#C93B32] hover:shadow-sm"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-[#F0E1DF] bg-[#FDF6F5] p-1.5 overflow-hidden">
                              <img
                                src="https://www.sideprojectors.com/img/badges/badge_2_red.png"
                                alt="Meridian is for sale at SideProjectors"
                                className="h-full w-auto object-contain border-0"
                              />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-sm sm:text-base font-semibold text-[#172321]">
                                SideProjectors
                              </div>
                              <div className="text-xs text-[#68736F]">
                                Project listing #131988 · For Sale
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 self-start sm:self-center rounded-lg border border-[#E4CBC7] bg-[#FDF6F5] px-3 py-1.5 text-xs font-semibold text-[#A52A22] group-hover:bg-[#C93B32] group-hover:border-[#C93B32] group-hover:text-white transition-colors whitespace-nowrap">
                            Open &#8599;
                          </span>
                        </a>

                        <a
                          href="https://sellmicrosaas.com/listing/meridian-saas/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E4CBC7] bg-white px-4 py-3.5 transition-all hover:border-[#1E293B] hover:shadow-sm"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
                            <div className="flex h-16 w-fit shrink-0 items-center justify-center rounded-lg border border-[#DCE2DC] bg-[#F7F6F1] px-2.5 overflow-hidden">
                              <img
                                src="https://sellmicrosaas.com/badge.svg"
                                alt="Meridian is listed on Sell Micro SaaS"
                                width={200}
                                height={44}
                                className="h-9 w-auto max-w-[164px] object-contain border-0"
                              />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-sm sm:text-base font-semibold text-[#172321]">
                                Sell Micro SaaS
                              </div>
                              <div className="text-xs text-[#68736F]">
                                Listed on Sell Micro SaaS
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 self-start sm:self-center rounded-lg border border-[#DCE2DC] bg-[#F2F3ED] px-3 py-1.5 text-xs font-semibold text-[#172321] group-hover:bg-[#172321] group-hover:border-[#172321] group-hover:text-white transition-colors whitespace-nowrap">
                            Open &#8599;
                          </span>
                        </a>
                      </div>
                    </div>
                  </section>
                  <ActionDashboard
                    user={user}
                    watchlist={watchlist}
                    onToggleWatchlist={handleToggleWatchlist}
                    onOpenVenture={(v) => {
                      if (isVentureUnlocked(subscriptionTier, v.number, bonusUnlocked)) {
                        setSelectedVenture(v);
                      } else {
                        handleTriggerPaywall('all-ventures', v.number);
                      }
                    }}
                    onNavigate={navigate}
                    onSignIn={handleSignIn}
                  />
                  <OverviewDeck
                    userStates={userStates}
                    isAuthenticated={Boolean(user)}
                    tier={subscriptionTier}
                    arenaLots={arenaLots}
                    arenaProfiles={arenaProfiles}
                    streakDays={streakDays}
                    lastCheckInDay={lastCheckInDay}
                    savedOpportunitiesCount={watchlist.length}
                    communityPosts={communityPosts}
                    onNavigate={navigate}
                    onOpenArenaTab={(tab) => {
                      setArenaInitialTab(tab);
                      navigate('arena');
                    }}
                    onOpenPulseTab={(tab) => {
                      setPulseInitialTab(tab);
                      navigate('pulse');
                    }}
                    onOpenTeamMentor={() => {
                      setValidateTab('team');
                      navigate('validate');
                    }}
                    onOpenExampleReport={() => {
                      setActivePublicReport(buildPublicExampleReportPayload());
                      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                    }}
                    onJumpToDivision={handleJumpToDivision}
                    onOpenVenture={(v) => {
                      if (isVentureUnlocked(subscriptionTier, v.number, bonusUnlocked)) {
                        setSelectedVenture(v);
                      } else {
                        handleTriggerPaywall('all-ventures', v.number);
                      }
                    }}
                    onOpenCheckout={handleOpenCheckout}
                    onTriggerPaywall={handleTriggerPaywall}
                    onShareReferral={handleShareReferral}
                    referralCopied={referralCopied}
                    onSubmitDemoRequest={handleSubmitDemoRequest}
                    onOpenCommandPalette={() => setCommandOpen(true)}
                    onExportCsv={handleExportCsv}
                  />
                </div>
              )}
              {activeView === 'discover' && (
                <div className="flex flex-col">
                  <div className="border-b border-[#DCE2DC] bg-white px-5 sm:px-6 py-3 sticky top-14 lg:top-0 z-20">
                    <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="text-xs font-semibold text-[#172321]">
                        Discover opportunities
                      </div>
                      <div
                        role="tablist"
                        aria-label="Discovery sections"
                        className="flex items-center gap-1 p-1 rounded-lg bg-[#F2F3ED] border border-[#DCE2DC] overflow-x-auto"
                      >
                        {DISCOVER_SUB_TABS.map((sub) => {
                          const active = discoverTab === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => {
                                setDiscoverTab(sub.id);
                                window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                              }}
                              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                                active
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              {sub.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {discoverTab === 'library' && (
                    <ResearchLibraryView
                      initialDivision={initialDivision}
                      watchlist={watchlist}
                      onToggleWatchlist={handleToggleWatchlist}
                      onOpenVenture={(v) => setSelectedVenture(v)}
                      onOpenCommandPalette={() => setCommandOpen(true)}
                      tier={subscriptionTier}
                      bonusUnlocked={bonusUnlocked}
                      onTriggerPaywall={handleTriggerPaywall}
                    />
                  )}
                  {discoverTab === 'pulse' && (
                    <FounderReelsFeed
                      initialTab={pulseInitialTab}
                      isAuthenticated={Boolean(user)}
                      currentUserId={user?.uid ?? null}
                      userName={user?.displayName || user?.email?.split('@')[0] || 'Founder'}
                      userHandle={`@${(user?.displayName || user?.email?.split('@')[0] || 'founder')
                        .toLowerCase()
                        .replace(/[^a-z0-9]/g, '')
                        .slice(0, 14) || 'founder'}`}
                      communityPosts={communityPosts}
                      likedPostIds={likedPostIds}
                      onSignIn={handleSignIn}
                      onCreatePost={handleCreateCommunityPost}
                      onToggleLikePost={handleToggleLikePost}
                      onOpenVenture={(v) => {
                        if (isVentureUnlocked(subscriptionTier, v.number, bonusUnlocked)) {
                          setSelectedVenture(v);
                        } else {
                          handleTriggerPaywall('all-ventures', v.number);
                        }
                      }}
                      onOpenArenaTab={(tab) => {
                        setArenaInitialTab(tab);
                        setDiscoverTab('arena');
                      }}
                    />
                  )}
                  {discoverTab === 'arena' && (
                    <ArenaView
                      initialTab={arenaInitialTab}
                      tier={subscriptionTier}
                      isAuthenticated={Boolean(user)}
                      currentUserId={user?.uid ?? null}
                      userEmail={user?.email ?? null}
                      userName={user?.displayName || user?.email?.split('@')[0] || null}
                      lots={arenaLots}
                      profiles={arenaProfiles}
                      credits={arenaCredits}
                      freeBidsUsed={freeBidsUsed}
                      stealsWon={stealsWon}
                      activity={arenaActivity}
                      voteCounts={voteCounts}
                      votedArenaIds={votedArenaIds}
                      votedIdeaIds={votedIdeaIds}
                      dropAlerts={dropAlerts}
                      communityIdeas={communityIdeas}
                      streakDays={streakDays}
                      longestStreak={longestStreak}
                      lastCheckInDay={lastCheckInDay}
                      communityPosts={communityPosts}
                      likedPostIds={likedPostIds}
                      onSignIn={handleSignIn}
                      onClaimDailyStreak={handleClaimDailyStreak}
                      onCreatePost={handleCreateCommunityPost}
                      onToggleLikePost={handleToggleLikePost}
                      onDeletePost={handleDeleteCommunityPost}
                      onPlaceBid={handlePlaceBid}
                      onStealTrack={handleStealTrack}
                      onShieldTrack={handleShieldTrack}
                      onToggleArenaUpvote={handleToggleArenaUpvote}
                      onToggleIdeaUpvote={handleToggleIdeaUpvote}
                      onSaveDropAlert={handleSaveDropAlert}
                      onRemoveDropAlert={handleRemoveDropAlert}
                      onSubmitIdea={handleSubmitCommunityIdea}
                      onScoreIdea={handleScoreIdea}
                      onDeleteIdea={handleDeleteIdea}
                      onOpenVentureByNumber={(num) => {
                        const match = VENTURE_BY_NUMBER.get(num);
                        if (!match) return;
                        if (isVentureUnlocked(subscriptionTier, match.number, bonusUnlocked)) {
                          setSelectedVenture(match);
                        } else {
                          handleTriggerPaywall('all-ventures', match.number);
                        }
                      }}
                      onOpenAdvisor={() => setDiscoverTab('advisor')}
                      onTriggerPaywall={handleTriggerPaywall}
                      onOpenUpgrade={() => handleOpenCheckout('starter', 'annual', 3)}
                    />
                  )}
                  {discoverTab === 'orbital' && (
                    <OrbitalScene
                      tier={subscriptionTier}
                      onTriggerPaywall={handleTriggerPaywall}
                      onOpenVentureByNumber={(num) => {
                        const match = VENTURE_BY_NUMBER.get(num);
                        if (!match) return;
                        if (isVentureUnlocked(subscriptionTier, match.number, bonusUnlocked)) {
                          setSelectedVenture(match);
                        } else {
                          handleTriggerPaywall('all-ventures', match.number);
                        }
                      }}
                    />
                  )}
                  {discoverTab === 'advisor' && (
                    <AiConsoleView
                      tier={subscriptionTier}
                      aiPromptsUsed={aiPromptsUsed}
                      onIncrementAiPrompt={handleIncrementAiPrompt}
                      onTriggerPaywall={handleTriggerPaywall}
                    />
                  )}
                </div>
              )}

              {activeView === 'founder-fit' && (
                <div className="max-w-[1200px] mx-auto px-5 sm:px-6 py-8 sm:py-10 space-y-6">
                  <div className="rounded-2xl border border-[#DCE2DC] bg-white overflow-hidden">
                    <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                      <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-2">
                        <p className="text-xs font-medium text-[#8A562B]">Founder fit</p>
                        <h1 className="text-3xl sm:text-4xl text-[#172321]">
                          Match your strengths to a focused opportunity
                        </h1>
                        <p className="text-sm text-[#43504C] max-w-xl leading-relaxed">
                          Provide your interests, skills, available resources, and preferred business types. Meridian explains each factor, shows normalized weights, highlights what is uncertain, and lets you adjust your priorities.
                        </p>
                      </div>
                      <div className="lg:col-span-5 relative min-h-[180px] border-t lg:border-t-0 lg:border-l border-[#DCE2DC] bg-[#EAECE5]">
                        <img
                          src={EDITORIAL_MEDIA.workflowEvaluate.src}
                          alt={EDITORIAL_MEDIA.workflowEvaluate.alt}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  </div>
                  <IdeaMatchmaker
                    tier={subscriptionTier}
                    onOpenVenture={(v) => {
                      if (isVentureUnlocked(subscriptionTier, v.number, bonusUnlocked)) {
                        setSelectedVenture(v);
                      } else {
                        handleTriggerPaywall('all-ventures', v.number);
                      }
                    }}
                    onTriggerPaywall={handleTriggerPaywall}
                    onShareReferral={handleShareReferral}
                    referralCopied={referralCopied}
                    savedIds={watchlist}
                    onToggleSaved={handleToggleWatchlist}
                    compactHeader
                    onOpenValidationWorkspace={(num) => {
                      setValidateVentureNumber(num);
                      setValidateTab('workspace');
                      navigate('validate');
                    }}
                  />
                </div>
              )}

              {activeView === 'validate' && (
                <div className="space-y-6">
                  <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10">
                    <div className="rounded-2xl border border-[#DCE2DC] bg-white overflow-hidden">
                      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-4">
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-[#8A562B]">Validate an idea</p>
                            <h1 className="text-3xl sm:text-4xl text-[#172321]">
                              Validation workspace
                            </h1>
                            <p className="text-sm text-[#43504C] max-w-xl leading-relaxed">
                              Structure every idea across problem, market, competitors, discovery questions, willingness to pay, risks, experiments, and a sourced decision.
                            </p>
                          </div>
                          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F2F3ED] border border-[#DCE2DC] self-start overflow-x-auto max-w-full">
                            <button
                              type="button"
                              onClick={() => setValidateTab('workspace')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                validateTab === 'workspace'
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              Idea workspace
                            </button>
                            <button
                              type="button"
                              onClick={() => setValidateTab('team')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                validateTab === 'team'
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              Team &amp; mentor
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setValidateTab('forms');
                                setWorkspaceSection('forms');
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                validateTab === 'forms'
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              Google Forms
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setValidateTab('crm');
                                setWorkspaceSection('crm');
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                validateTab === 'crm'
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              CRM pipeline
                            </button>
                          </div>
                        </div>
                        <div className="lg:col-span-4 relative min-h-[180px] border-t lg:border-t-0 lg:border-l border-[#DCE2DC] bg-[#EAECE5]">
                          <img
                            src={EDITORIAL_MEDIA.workflowDiscover.src}
                            alt={EDITORIAL_MEDIA.workflowDiscover.alt}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {validateTab === 'workspace' ? (
                    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pb-16">
                      <ValidationWorkspaceView
                        initialVentureNumber={validateVentureNumber}
                        savedIds={watchlist}
                        onOpenVentureBrief={(num) => {
                          const found = ALL_VENTURES.find((v) => v.number === num);
                          if (!found) return;
                          if (isVentureUnlocked(subscriptionTier, found.number, bonusUnlocked)) {
                            setSelectedVenture(found);
                          } else {
                            handleTriggerPaywall('all-ventures', found.number);
                          }
                        }}
                      />
                    </div>
                  ) : validateTab === 'team' ? (
                    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pb-16">
                      <TeamMentorPanel />
                    </div>
                  ) : (
                    <WorkspaceView
                      user={user}
                      isCheckingAuth={isCheckingAuth}
                      isLoggingIn={isLoggingIn}
                      authNotice={authNotice}
                      formsConnected={formsConnected}
                      isConnectingForms={isConnectingForms}
                      onConnectGoogleForms={handleConnectGoogleForms}
                      onSignIn={handleSignIn}
                      onSignOut={handleSignOut}
                      onAccountDeleted={handleAccountDeleted}
                      initialSection={validateTab === 'crm' ? 'crm' : 'forms'}
                      allowedSections={['forms', 'crm']}
                      heading={validateTab === 'crm' ? 'CRM pipeline' : 'Google Forms intake'}
                      subtitle={
                        validateTab === 'crm'
                          ? 'Manage buyer discovery conversations and pilot progression inside your signed-in account.'
                          : 'Create real Google Forms intake surveys directly in your Google Drive.'
                      }
                      signedOutEyebrow="Validate an idea · Google Forms & CRM"
                      signedOutHeading="Sign in to run buyer validation"
                      signedOutDescription="Connect your Google account to save private customer discovery leads and optionally create intake forms directly in your Google Drive."
                      hideChecklist
                      preselectedPlan={preselectedPlan}
                      settingsVersion={settingsVersion}
                      demoRequests={demoRequests}
                      onDismissDemoRequest={handleDismissDemoRequest}
                      onOpenCheckout={handleOpenCheckout}
                      tier={subscriptionTier}
                      onTriggerPaywall={handleTriggerPaywall}
                    />
                  )}
                </div>
              )}

              {activeView === 'experiments' && (
                <div className="space-y-6">
                  <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10 space-y-6">
                    <div className="rounded-2xl border border-[#DCE2DC] bg-white overflow-hidden">
                      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-4">
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-[#8A562B]">Experiments</p>
                            <h1 className="text-3xl sm:text-4xl text-[#172321]">
                              Turn assumptions into dated tests
                            </h1>
                            <p className="text-sm text-[#43504C] max-w-xl leading-relaxed">
                              Create experiments, assign due dates, record dated field observations, and mark outcomes — alongside your 19 execution milestones and workflow rules.
                            </p>
                          </div>
                          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F2F3ED] border border-[#DCE2DC] self-start overflow-x-auto max-w-full">
                            <button
                              type="button"
                              onClick={() => setExperimentsTab('tracker')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                experimentsTab === 'tracker'
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              Tracker
                            </button>
                            <button
                              type="button"
                              onClick={() => setExperimentsTab('milestones')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                experimentsTab === 'milestones'
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              Milestones (19)
                            </button>
                            <button
                              type="button"
                              onClick={() => setExperimentsTab('rules')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                experimentsTab === 'rules'
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              Workflow rules
                            </button>
                          </div>
                        </div>
                        <div className="lg:col-span-4 relative min-h-[180px] border-t lg:border-t-0 lg:border-l border-[#DCE2DC] bg-[#EAECE5]">
                          <img
                            src={EDITORIAL_MEDIA.experimentsTable.src}
                            alt={EDITORIAL_MEDIA.experimentsTable.alt}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    </div>

                    {experimentsTab === 'tracker' && (
                      <div className="pb-16">
                        <ExperimentTrackerView />
                      </div>
                    )}

                    {experimentsTab === 'milestones' && (
                      <div className="pb-16">
                        <StartupPlaybook
                          onAction={(target) => {
                            if (target === 'matchmaker') navigate('founder-fit');
                            else if (target === 'workspace') navigate('validate');
                            else if (target === 'arena') navigate('arena');
                            else if (target === 'advisor') navigate('ai');
                            else if (target === 'readiness') navigate('reports');
                            else navigate('discover');
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {experimentsTab === 'rules' && (
                    <WorkspaceView
                      user={user}
                      isCheckingAuth={isCheckingAuth}
                      isLoggingIn={isLoggingIn}
                      authNotice={authNotice}
                      formsConnected={formsConnected}
                      isConnectingForms={isConnectingForms}
                      onConnectGoogleForms={handleConnectGoogleForms}
                      onSignIn={handleSignIn}
                      onSignOut={handleSignOut}
                      onAccountDeleted={handleAccountDeleted}
                      initialSection="automations"
                      allowedSections={['automations']}
                      heading="Workflow rules"
                      subtitle="Save repeatable prompts and experiment triggers attached to your private account."
                      signedOutEyebrow="Experiments · Workflow rules"
                      signedOutHeading="Sign in to save workflow rules"
                      signedOutDescription="Sign in with email or Google to create, toggle, and run saved validation workflow rules."
                      hideChecklist
                      preselectedPlan={preselectedPlan}
                      settingsVersion={settingsVersion}
                      demoRequests={demoRequests}
                      onDismissDemoRequest={handleDismissDemoRequest}
                      onOpenCheckout={handleOpenCheckout}
                      tier={subscriptionTier}
                      onTriggerPaywall={handleTriggerPaywall}
                    />
                  )}
                </div>
              )}

              {activeView === 'decisions' && (
                <div className="space-y-6">
                  <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10 space-y-6">
                    <div className="rounded-2xl border border-[#DCE2DC] bg-white overflow-hidden">
                      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-4">
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-[#8A562B]">Decision journal</p>
                            <h1 className="text-3xl sm:text-4xl text-[#172321]">
                              Preserve why decisions changed
                            </h1>
                            <p className="text-sm text-[#43504C] max-w-xl leading-relaxed">
                              Keep every original assumption, available evidence, what changed, verdict, reasoning, and next review date — with immutable snapshots as your thinking evolves.
                            </p>
                          </div>
                          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F2F3ED] border border-[#DCE2DC] self-start overflow-x-auto max-w-full">
                            <button
                              type="button"
                              onClick={() => setDecisionsTab('journal')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                decisionsTab === 'journal'
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              Journal
                            </button>
                            <button
                              type="button"
                              onClick={() => setDecisionsTab('cloud')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                                decisionsTab === 'cloud'
                                  ? 'bg-white text-[#172321] shadow-xs'
                                  : 'text-[#43504C] hover:text-[#172321]'
                              }`}
                            >
                              Cloud &amp; activity log
                            </button>
                          </div>
                        </div>
                        <div className="lg:col-span-4 relative min-h-[180px] border-t lg:border-t-0 lg:border-l border-[#DCE2DC] bg-[#EAECE5]">
                          <img
                            src={EDITORIAL_MEDIA.decisionLedger.src}
                            alt={EDITORIAL_MEDIA.decisionLedger.alt}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    </div>

                    {decisionsTab === 'journal' && (
                      <div className="pb-16">
                        <DecisionJournalView />
                      </div>
                    )}
                  </div>

                  {decisionsTab === 'cloud' && (
                    <WorkspaceView
                      user={user}
                      isCheckingAuth={isCheckingAuth}
                      isLoggingIn={isLoggingIn}
                      authNotice={authNotice}
                      formsConnected={formsConnected}
                      isConnectingForms={isConnectingForms}
                      onConnectGoogleForms={handleConnectGoogleForms}
                      onSignIn={handleSignIn}
                      onSignOut={handleSignOut}
                      onAccountDeleted={handleAccountDeleted}
                      initialSection="decisions"
                      allowedSections={['decisions', 'activity']}
                      heading="Cloud decisions & activity log"
                      subtitle="Sync account-isolated decisions and review the append-only activity log when signed in."
                      signedOutEyebrow="Decision journal · Cloud sync"
                      signedOutHeading="Sign in for cloud-synced decisions"
                      signedOutDescription="Every cloud decision entry and activity event is isolated to your verified account so your team can audit changes across devices."
                      hideChecklist
                      preselectedPlan={preselectedPlan}
                      settingsVersion={settingsVersion}
                      demoRequests={demoRequests}
                      onDismissDemoRequest={handleDismissDemoRequest}
                      onOpenCheckout={handleOpenCheckout}
                      tier={subscriptionTier}
                      onTriggerPaywall={handleTriggerPaywall}
                    />
                  )}
                </div>
              )}

              {activeView === 'reports' && (
                <ReportsView
                  isAuthenticated={Boolean(user)}
                  onNavigate={navigate}
                  onExportCsv={handleExportCsv}
                  onExportHtml={handleExportHtml}
                  onOpenPublicReport={(payload) => {
                    setActivePublicReport(payload);
                    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                  }}
                />
              )}

              {activeView === 'settings' && (
                <div className="space-y-6 pb-16">
                  <WorkspaceView
                    user={user}
                    isCheckingAuth={isCheckingAuth}
                    isLoggingIn={isLoggingIn}
                    authNotice={authNotice}
                    formsConnected={formsConnected}
                    isConnectingForms={isConnectingForms}
                    onConnectGoogleForms={handleConnectGoogleForms}
                    onSignIn={handleSignIn}
                    onSignOut={handleSignOut}
                    onAccountDeleted={handleAccountDeleted}
                    initialSection={workspaceSection === 'billing' ? 'billing' : 'settings'}
                    allowedSections={['settings', 'billing']}
                    heading="Settings and billing"
                    subtitle="Manage organization preferences, verified backups, account protection, and plan quotes."
                    signedOutEyebrow="Settings and billing"
                    signedOutHeading="Sign in to manage account & settings"
                    signedOutDescription="Organization settings, verified exports, session checks, and account deletion belong strictly to your authenticated account."
                    hideChecklist
                    preselectedPlan={preselectedPlan}
                    settingsVersion={settingsVersion}
                    demoRequests={demoRequests}
                    onDismissDemoRequest={handleDismissDemoRequest}
                    onOpenCheckout={handleOpenCheckout}
                    tier={subscriptionTier}
                    onTriggerPaywall={handleTriggerPaywall}
                  />
                  <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
                    <div className="rounded-2xl border border-[#DCE2DC] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1 max-w-2xl">
                        <p className="text-xs font-medium text-[#8A562B]">
                          Small teams &amp; institutional programs
                        </p>
                        <h3 className="text-xl text-[#172321]">
                          Team roster, review threads &amp; mentor rubrics
                        </h3>
                        <p className="text-xs text-[#43504C] leading-relaxed">
                          Manage collaborators, cohort office-hour briefs, and portable Markdown review packets inside Validate an idea. Local-first preview scope; live multi-seat cloud sync is planned.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setValidateTab('team');
                          navigate('validate');
                        }}
                        className="h-10 px-4 rounded-xl bg-[#24786A] hover:bg-[#1C6055] text-white text-xs font-semibold inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0"
                      >
                        Open Team &amp; Mentor
                      </button>
                    </div>
                    <div className="mt-6">
                      <StorageSyncMatrix isAuthenticated={Boolean(user)} />
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
          </Suspense>
        </main>

        {/* Clean Meridian Footer */}
        {!(activeView === 'discover' && (discoverTab === 'orbital' || discoverTab === 'pulse')) && (
          <footer className="border-t border-[#DCE2DC] bg-[#F2F3ED] py-12 px-6 text-xs text-[#43504C]">
            <div className="max-w-[1200px] mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
              <div className="col-span-2 space-y-3 pr-4">
                <div className="text-base font-bold tracking-tight text-[#172321] font-display">
                  Meridian
                </div>
                <p className="text-xs text-[#68736F] leading-relaxed max-w-sm">
                  67 opportunity briefs, evidence-labeled validation workspaces, 19 execution milestones, and a dated decision journal for founders. Independent tool — not affiliated with Y Combinator.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('validate')}
                    className="btn-shimmer px-3.5 py-2 rounded-lg bg-[#24786A] hover:bg-[#1C6055] text-white font-semibold transition-colors"
                  >
                    Validate an idea
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToOverviewSection('decision-walkthrough')}
                    className="px-3.5 py-2 rounded-lg border border-[#C6CFC7] bg-white hover:bg-[#E4E7DF] text-[#172321] font-medium transition-colors"
                  >
                    How Decisions Work
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="font-semibold text-[#172321]">Workspace</div>
                <ul className="space-y-2">
                  <li>
                    <button type="button" onClick={() => navigate('discover')} className="hover:text-[#172321]">
                      Discover opportunities
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => navigate('founder-fit')} className="hover:text-[#172321]">
                      Founder fit
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => navigate('experiments')} className="hover:text-[#172321]">
                      Experiments
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => navigate('decisions')} className="hover:text-[#172321]">
                      Decision journal
                    </button>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <div className="font-semibold text-[#172321]">Resources</div>
                <ul className="space-y-2">
                  <li>
                    <button type="button" onClick={() => navigate('reports')} className="hover:text-[#172321]">
                      Reports
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => scrollToOverviewSection('evidence-standard')} className="hover:text-[#172321]">
                      Evidence standard
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => navigate('settings')} className="hover:text-[#172321]">
                      Settings and billing
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => scrollToOverviewSection('faq')} className="hover:text-[#172321]">
                      FAQ
                    </button>
                  </li>
                </ul>
              </div>
            </div>
            <div className="max-w-[1200px] mx-auto mt-8 pt-6 border-t border-[#DCE2DC] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#68736F]">
              <span>Meridian · Independent product · Live billing status shown in Settings and billing</span>
              <span>No custom domain included until verified</span>
            </div>
          </footer>
        )}

        <Suspense fallback={null}>
        {/* Global Command Palette (Cmd/Ctrl+K) */}
        <CommandPalette
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          onNavigate={navigate}
          onOpenVenture={(v) => {
            if (isVentureUnlocked(subscriptionTier, v.number, bonusUnlocked)) {
              setSelectedVenture(v);
            } else {
              handleTriggerPaywall('all-ventures', v.number);
            }
          }}
          onExportCsv={handleExportCsv}
          onExportHtml={handleExportHtml}
        />

        {/* Slide-over interactive Venture Drawer */}
        <VentureDrawer
          venture={selectedVenture}
          storedState={selectedVenture ? userStates[selectedVenture.number] : undefined}
          isAuthenticated={Boolean(user)}
          isShortlisted={selectedVenture ? watchlist.includes(selectedVenture.number) : false}
          onToggleWatchlist={handleToggleWatchlist}
          onTrackInCrm={handleTrackInCrm}
          onClose={() => setSelectedVenture(null)}
          onSelectVenture={(num) => {
            const next = VENTURE_BY_NUMBER.get(num);
            if (!next) return;
            if (isVentureUnlocked(subscriptionTier, next.number, bonusUnlocked)) {
              setSelectedVenture(next);
            } else {
              handleTriggerPaywall('all-ventures', next.number);
            }
          }}
          onSaveState={handleSaveVentureState}
          tier={subscriptionTier}
          onTriggerPaywall={handleTriggerPaywall}
        />

        {/* Contextual Upgrade Paywall Modal */}
        <PaywallModal
          feature={paywallFeature}
          onClose={() => setPaywallFeature(null)}
          onSelectPlan={(plan) => handleOpenCheckout(plan, 'annual', plan === 'growth' ? 5 : 3)}
          onShareReferral={async () => {
            await handleShareReferral(paywallVentureNum);
          }}
          referralCopied={referralCopied}
          bonusTrackAvailable={subscriptionTier === 'free' && bonusUnlocked.length === 0}
        />

        {/* Global Plan Configurator & Preview Checkout Modal */}
        <CheckoutModal
          open={checkoutOpen}
          initialPlan={checkoutConfig.plan}
          initialCycle={checkoutConfig.cycle}
          initialSeats={checkoutConfig.seats}
          userEmail={user?.email}
          isAuthenticated={Boolean(user)}
          currentTier={subscriptionTier}
          onClose={() => setCheckoutOpen(false)}
          onConfirmPlan={handleConfirmPlan}
          onRevertToFree={handleRevertToFree}
          onSignIn={async () => {
            setCheckoutOpen(false);
            await handleSignIn();
          }}
        />
        </Suspense>

        {activeView === 'overview' && (
          <a
            href="https://www.sideprojectors.com/project/131988/meridian"
            target="_blank"
            rel="noopener noreferrer"
            title="Meridian project is for sale on SideProjectors"
            aria-label="Meridian is for sale at SideProjectors"
            className="hidden lg:block group fixed -top-[5px] right-5 z-30 border-0 transition-transform hover:translate-y-0.5"
          >
            <img
              src="https://www.sideprojectors.com/img/badges/badge_2_red.png"
              alt="Meridian is for sale at SideProjectors"
              className="block border-0 drop-shadow-sm"
            />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity absolute right-full top-16 mr-2 whitespace-nowrap rounded-lg border border-[#DCE2DC] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#172321] shadow-md">
              Meridian is for sale on SideProjectors &#8599;
            </span>
          </a>
        )}

          </div>
        </div>
      </div>
      </ErrorBoundary>
    </CelebrationProvider>
  );
}
