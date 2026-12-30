import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  SYNC_SCHEMA_VERSION,
  computeSyncFingerprint,
  isValidSyncBucketId,
  mergeKeyedRecords,
  mergeResearchSyncPayload,
  stripUndefinedDeep,
  validateSyncBucketPayload,
  type ResearchSyncPayload,
  type SyncBucketId,
} from '../utils/cloudSync';
import {
  VALIDATION_WORKSPACES_STORAGE_KEY,
  loadValidationWorkspaces,
  type IdeaValidationWorkspace,
} from '../utils/validationWorkspace';
import {
  EXPERIMENT_TRACKER_STORAGE_KEY,
  loadTrackedExperiments,
  type TrackedExperiment,
} from '../utils/experimentTracker';
import {
  DECISION_JOURNAL_STORAGE_KEY,
  loadJournalEntries,
  type JournalDecision,
} from '../utils/decisionJournal';
import {
  FOUNDER_FIT_PROFILE_KEY,
  loadFounderFitProfile,
  type FounderFitProfile,
} from '../utils/founderFit';
import {
  LAST_MATCH_STORAGE_KEY,
  PLAYBOOK_STORAGE_KEY,
  loadLastMatchInput,
  loadSavedPlaybookIds,
  type SavedMatchInput,
} from '../utils/founderReport';
import {
  RESEARCH_CORRECTIONS_STORAGE_KEY,
  RESEARCH_REVIEWS_STORAGE_KEY,
  loadResearchCorrections,
  loadReviewedDateOverrides,
  type ResearchCorrection,
} from '../utils/researchLibrary';
import { safePersistJson } from '../utils/workspaceBackup';

const WATCHLIST_KEY = 'meridian_watchlist_v1';

export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudSyncSummary {
  state: CloudSyncState;
  lastSyncedIso: string | null;
  pendingCount: number;
  error?: string;
}

const lastFingerprints = new Map<string, string>();

function fingerprintKey(uid: string, bucketId: SyncBucketId): string {
  return `${uid}:${bucketId}`;
}

function readLocalWatchlist(): number[] {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 67)
      : [];
  } catch {
    return [];
  }
}

function buildLocalBucket(bucketId: SyncBucketId): {
  payload: Record<string, unknown>;
  itemCount: number;
} {
  switch (bucketId) {
    case 'workspaces': {
      const ws = loadValidationWorkspaces();
      const cleaned = stripUndefinedDeep(ws) as Record<string, unknown>;
      return { payload: cleaned, itemCount: Object.keys(cleaned).length };
    }
    case 'experiments': {
      const items = loadTrackedExperiments();
      return {
        payload: { items: stripUndefinedDeep(items) },
        itemCount: items.length,
      };
    }
    case 'decisions': {
      const items = loadJournalEntries();
      return {
        payload: { items: stripUndefinedDeep(items) },
        itemCount: items.length,
      };
    }
    case 'founderFit': {
      const profile = loadFounderFitProfile();
      const lastMatch = loadLastMatchInput();
      return {
        payload: stripUndefinedDeep({ profile, lastMatch }) as Record<string, unknown>,
        itemCount: (profile.interests?.length ?? 0) + (profile.skills?.length ?? 0) + (lastMatch ? 1 : 0),
      };
    }
    case 'research': {
      const watchlist = readLocalWatchlist();
      const playbookDoneIds = loadSavedPlaybookIds();
      const reviewed = loadReviewedDateOverrides();
      const reviewedStr: Record<string, string> = {};
      for (const [k, v] of Object.entries(reviewed)) {
        if (typeof v === 'string' && v) reviewedStr[String(k)] = v;
      }
      return {
        payload: { watchlist, playbookDoneIds, reviewedDateOverrides: reviewedStr },
        itemCount: watchlist.length + playbookDoneIds.length + Object.keys(reviewedStr).length,
      };
    }
    case 'corrections': {
      const corrections = loadResearchCorrections();
      const cleaned: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(corrections)) {
        cleaned[String(k)] = stripUndefinedDeep(v);
      }
      return { payload: cleaned, itemCount: Object.keys(cleaned).length };
    }
  }
}

export async function pushCloudSyncBucket(
  uid: string,
  bucketId: SyncBucketId,
  force = false
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const { payload, itemCount } = buildLocalBucket(bucketId);
  const check = validateSyncBucketPayload(bucketId, payload, itemCount);
  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  const fp = computeSyncFingerprint(payload);
  const key = fingerprintKey(uid, bucketId);
  if (!force && lastFingerprints.get(key) === fp) {
    return { ok: true, skipped: true };
  }

  const path = `users/${uid}/workspaceSync/${bucketId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'workspaceSync', bucketId), {
      ownerId: uid,
      schemaVersion: SYNC_SCHEMA_VERSION,
      updatedAtIso: new Date().toISOString(),
      itemCount,
      payload,
      updatedAt: serverTimestamp(),
    });
    lastFingerprints.set(key, fp);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('network')) {
      return { ok: false, error: 'Offline — changes are saved locally and will sync when you reconnect.' };
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface PullCloudSyncResult {
  ok: boolean;
  mergedBuckets: SyncBucketId[];
  watchlist?: number[];
  error?: string;
}

/**
 * Pulls all owner-isolated cloud sync buckets on sign-in, merges them safely with any
 * newer local records (never losing work across devices), persists the merged result
 * locally, and pushes any local-only records back to the cloud.
 */
export async function pullAndMergeCloudWorkspace(uid: string): Promise<PullCloudSyncResult> {
  const path = `users/${uid}/workspaceSync`;
  const mergedBuckets: SyncBucketId[] = [];
  let syncedWatchlist: number[] | undefined;

  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(10));
    const snap = await getDocs(q);
    const remoteById = new Map<SyncBucketId, { updatedAtIso: string; payload: Record<string, unknown> }>();

    for (const d of snap.docs) {
      if (!isValidSyncBucketId(d.id)) continue;
      const data = d.data();
      if (data.payload && typeof data.payload === 'object' && !Array.isArray(data.payload)) {
        remoteById.set(d.id, {
          updatedAtIso: typeof data.updatedAtIso === 'string' ? data.updatedAtIso : '',
          payload: data.payload as Record<string, unknown>,
        });
      }
    }

    // 1. Validation Workspaces
    const remoteWs = remoteById.get('workspaces');
    if (remoteWs) {
      const localWs = loadValidationWorkspaces();
      const merged: Record<string, IdeaValidationWorkspace> = { ...localWs };
      for (const [k, v] of Object.entries(remoteWs.payload)) {
        if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
        const candidate = v as IdeaValidationWorkspace;
        const existing = merged[k];
        if (!existing) {
          merged[k] = candidate;
        } else {
          const lTs = Date.parse(existing.updatedAtIso || '') || 0;
          const rTs = Date.parse(candidate.updatedAtIso || '') || 0;
          if (rTs >= lTs) merged[k] = candidate;
        }
      }
      safePersistJson(VALIDATION_WORKSPACES_STORAGE_KEY, merged);
      mergedBuckets.push('workspaces');
    }

    // 2. Experiments
    const remoteExp = remoteById.get('experiments');
    if (remoteExp && Array.isArray(remoteExp.payload.items)) {
      const localItems = loadTrackedExperiments();
      const remoteItems = remoteExp.payload.items.filter(
        (x): x is TrackedExperiment => Boolean(x && typeof x === 'object' && typeof (x as TrackedExperiment).id === 'string')
      );
      const merged = mergeKeyedRecords(
        localItems,
        remoteItems,
        (item) => (item as { updatedAtIso?: string; dueDate?: string }).updatedAtIso || item.dueDate || ''
      );
      safePersistJson(EXPERIMENT_TRACKER_STORAGE_KEY, merged);
      mergedBuckets.push('experiments');
    }

    // 3. Decision Journal
    const remoteDec = remoteById.get('decisions');
    if (remoteDec && Array.isArray(remoteDec.payload.items)) {
      const localItems = loadJournalEntries();
      const remoteItems = remoteDec.payload.items.filter(
        (x): x is JournalDecision => Boolean(x && typeof x === 'object' && typeof (x as JournalDecision).id === 'string')
      );
      const merged = mergeKeyedRecords(localItems, remoteItems, (item) => item.updatedAtIso || item.createdDate || '');
      safePersistJson(DECISION_JOURNAL_STORAGE_KEY, merged);
      mergedBuckets.push('decisions');
    }

    // 4. Founder Fit Profile + Last Match
    const remoteFit = remoteById.get('founderFit');
    if (remoteFit) {
      const localProfile = loadFounderFitProfile();
      const remoteProfile = remoteFit.payload.profile as FounderFitProfile | undefined;
      const localHasData =
        (localProfile.interests?.length ?? 0) > 0 || (localProfile.skills?.length ?? 0) > 0;
      const remoteHasData = Boolean(
        remoteProfile &&
          ((remoteProfile.interests?.length ?? 0) > 0 || (remoteProfile.skills?.length ?? 0) > 0)
      );
      if (remoteProfile && (remoteHasData || !localHasData)) {
        safePersistJson(FOUNDER_FIT_PROFILE_KEY, remoteProfile);
      }
      const remoteMatch = remoteFit.payload.lastMatch as SavedMatchInput | null | undefined;
      if (remoteMatch && typeof remoteMatch === 'object' && !loadLastMatchInput()) {
        safePersistJson(LAST_MATCH_STORAGE_KEY, remoteMatch);
      }
      mergedBuckets.push('founderFit');
    }

    // 5. Research Watchlist, Playbook Done IDs, and Review Overrides
    const remoteRes = remoteById.get('research');
    if (remoteRes) {
      const localReviewed = loadReviewedDateOverrides();
      const localReviewedStr: Record<string, string> = {};
      for (const [k, v] of Object.entries(localReviewed)) {
        if (typeof v === 'string' && v) localReviewedStr[String(k)] = v;
      }
      const mergedRes = mergeResearchSyncPayload(
        {
          watchlist: readLocalWatchlist(),
          playbookDoneIds: loadSavedPlaybookIds(),
          reviewedDateOverrides: localReviewedStr,
        },
        {
          watchlist: Array.isArray(remoteRes.payload.watchlist)
            ? (remoteRes.payload.watchlist as number[])
            : [],
          playbookDoneIds: Array.isArray(remoteRes.payload.playbookDoneIds)
            ? (remoteRes.payload.playbookDoneIds as string[])
            : [],
          reviewedDateOverrides:
            remoteRes.payload.reviewedDateOverrides &&
            typeof remoteRes.payload.reviewedDateOverrides === 'object' &&
            !Array.isArray(remoteRes.payload.reviewedDateOverrides)
              ? (remoteRes.payload.reviewedDateOverrides as Record<string, string>)
              : {},
        }
      );
      syncedWatchlist = mergedRes.watchlist;
      safePersistJson(WATCHLIST_KEY, mergedRes.watchlist);
      safePersistJson(PLAYBOOK_STORAGE_KEY, mergedRes.playbookDoneIds);
      safePersistJson(RESEARCH_REVIEWS_STORAGE_KEY, mergedRes.reviewedDateOverrides);
      mergedBuckets.push('research');
    }

    // 6. Research Corrections
    const remoteCorr = remoteById.get('corrections');
    if (remoteCorr) {
      const localCorr = loadResearchCorrections();
      const merged: Record<number, ResearchCorrection> = { ...localCorr };
      for (const [k, v] of Object.entries(remoteCorr.payload)) {
        const num = Number(k);
        if (!Number.isInteger(num) || num < 1 || num > 67) continue;
        if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
        const candidate = v as ResearchCorrection;
        const existing = merged[num];
        if (!existing || (candidate.updatedDate || '') >= (existing.updatedDate || '')) {
          merged[num] = candidate;
        }
      }
      safePersistJson(RESEARCH_CORRECTIONS_STORAGE_KEY, merged);
      mergedBuckets.push('corrections');
    }

    // Push any local records back to cloud so other devices receive the unified state
    const buckets: SyncBucketId[] = [
      'workspaces',
      'experiments',
      'decisions',
      'founderFit',
      'research',
      'corrections',
    ];
    for (const bucketId of buckets) {
      const { itemCount } = buildLocalBucket(bucketId);
      if (itemCount > 0 || remoteById.has(bucketId)) {
        const fpRemote = remoteById.get(bucketId)
          ? computeSyncFingerprint(remoteById.get(bucketId)!.payload)
          : '';
        if (fpRemote) {
          lastFingerprints.set(fingerprintKey(uid, bucketId), fpRemote);
        }
        await pushCloudSyncBucket(uid, bucketId);
      }
    }

    return { ok: true, mergedBuckets, watchlist: syncedWatchlist };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      mergedBuckets,
      error: msg.toLowerCase().includes('offline')
        ? 'Offline — using saved local copy until connection returns.'
        : 'Could not sync workspace from cloud right now. Your local copy is safe.',
    };
  }
}

export async function pushAllCloudBuckets(uid: string): Promise<{ ok: boolean; error?: string }> {
  const buckets: SyncBucketId[] = [
    'workspaces',
    'experiments',
    'decisions',
    'founderFit',
    'research',
    'corrections',
  ];
  for (const bucketId of buckets) {
    const res = await pushCloudSyncBucket(uid, bucketId);
    if (!res.ok) return { ok: false, error: res.error };
  }
  return { ok: true };
}

export function clearSyncFingerprints() {
  lastFingerprints.clear();
}
