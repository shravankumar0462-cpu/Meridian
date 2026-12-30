import { hasDangerousObjectKeys } from './researchQuality';

export const SYNC_BUCKET_IDS = [
  'workspaces',
  'experiments',
  'decisions',
  'founderFit',
  'research',
  'corrections',
] as const;

export type SyncBucketId = (typeof SYNC_BUCKET_IDS)[number];

export const SYNC_SCHEMA_VERSION = 1 as const;
export const MAX_SYNC_BUCKET_BYTES = 240 * 1024; // Safety guard well below Firestore 1 MB limit
export const SYNC_NEEDED_EVENT = 'meridian:sync-needed';

export function emitLocalSyncNeeded(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(SYNC_NEEDED_EVENT));
  }
}

export interface SyncBucketRecord {
  bucketId: SyncBucketId;
  schemaVersion: typeof SYNC_SCHEMA_VERSION;
  updatedAtIso: string;
  itemCount: number;
  payload: Record<string, unknown>;
}

export interface ResearchSyncPayload {
  watchlist: number[];
  playbookDoneIds: string[];
  reviewedDateOverrides: Record<string, string>;
}

/**
 * Strips `undefined` values recursively so Firestore native maps never reject a write.
 */
export function stripUndefinedDeep(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null || typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out;
  }
  return null;
}

/**
 * Deterministic fingerprint for skipping no-op cloud writes when bucket contents are unchanged.
 */
export function computeSyncFingerprint(payload: Record<string, unknown>): string {
  const sortKeys = (val: unknown): unknown => {
    if (Array.isArray(val)) return val.map(sortKeys);
    if (val && typeof val === 'object') {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(val as Record<string, unknown>).sort()) {
        sorted[k] = sortKeys((val as Record<string, unknown>)[k]);
      }
      return sorted;
    }
    return val;
  };
  return JSON.stringify(sortKeys(payload));
}

export function estimatePayloadBytes(payload: Record<string, unknown>): number {
  const serialized = JSON.stringify(payload);
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(serialized).length;
  }
  return serialized.length * 2;
}

export function isValidSyncBucketId(id: string): id is SyncBucketId {
  return (SYNC_BUCKET_IDS as readonly string[]).includes(id);
}

/**
 * Validates that a bucket payload fits within Firestore security rules and size limits.
 */
export function validateSyncBucketPayload(
  bucketId: SyncBucketId,
  payload: Record<string, unknown>,
  itemCount: number
): { ok: boolean; error?: string; bytes?: number } {
  if (!isValidSyncBucketId(bucketId)) {
    return { ok: false, error: 'Unsupported sync bucket identifier.' };
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Sync payload must be an object map.' };
  }
  if (hasDangerousObjectKeys(payload)) {
    return { ok: false, error: 'Sync payload contains unsafe object keys.' };
  }
  if (Object.keys(payload).length > 100) {
    return { ok: false, error: 'This sync bucket exceeds the 100-item limit. Export a JSON backup and archive older items.' };
  }
  if (!Number.isInteger(itemCount) || itemCount < 0 || itemCount > 500) {
    return { ok: false, error: 'Sync bucket item count is out of bounds.' };
  }
  const bytes = estimatePayloadBytes(payload);
  if (bytes > MAX_SYNC_BUCKET_BYTES) {
    return {
      ok: false,
      error: `Cloud sync limit reached for ${bucketId} (${Math.round(bytes / 1024)} KB / ${Math.round(MAX_SYNC_BUCKET_BYTES / 1024)} KB). Export a backup and trim older records.`,
      bytes,
    };
  }
  return { ok: true, bytes };
}

/**
 * Merges a remote list of keyed items (`{ id, updatedAt?, ... }`) with local items.
 * Prefers the side with the newer ISO timestamp when both contain the same ID;
 * preserves items unique to either side so multi-device edits never wipe records.
 */
export function mergeKeyedRecords<T extends { id: string }>(
  localItems: T[],
  remoteItems: T[],
  getUpdatedIso: (item: T) => string
): T[] {
  const byId = new Map<string, T>();
  for (const item of localItems) {
    if (item && typeof item.id === 'string' && item.id) {
      byId.set(item.id, item);
    }
  }
  for (const remote of remoteItems) {
    if (!remote || typeof remote.id !== 'string' || !remote.id) continue;
    const local = byId.get(remote.id);
    if (!local) {
      byId.set(remote.id, remote);
      continue;
    }
    const localTs = Date.parse(getUpdatedIso(local) || '') || 0;
    const remoteTs = Date.parse(getUpdatedIso(remote) || '') || 0;
    if (remoteTs >= localTs) {
      byId.set(remote.id, remote);
    }
  }
  return Array.from(byId.values());
}

/**
 * Merges two ResearchSyncPayload snapshots without losing bookmarks, completed milestones,
 * or newer review dates across devices.
 */
export function mergeResearchSyncPayload(
  local: ResearchSyncPayload,
  remote: ResearchSyncPayload
): ResearchSyncPayload {
  const watchlist = Array.from(
    new Set(
      [...(local.watchlist ?? []), ...(remote.watchlist ?? [])].filter(
        (n): n is number => Number.isInteger(n) && n >= 1 && n <= 67
      )
    )
  ).slice(0, 67);

  const playbookDoneIds = Array.from(
    new Set(
      [...(local.playbookDoneIds ?? []), ...(remote.playbookDoneIds ?? [])].filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      )
    )
  ).slice(0, 40);

  const reviewedDateOverrides: Record<string, string> = {};
  const allKeys = new Set([
    ...Object.keys(local.reviewedDateOverrides ?? {}),
    ...Object.keys(remote.reviewedDateOverrides ?? {}),
  ]);
  for (const k of allKeys) {
    const l = local.reviewedDateOverrides?.[k] ?? '';
    const r = remote.reviewedDateOverrides?.[k] ?? '';
    const pick = r >= l ? r : l;
    if (pick) reviewedDateOverrides[k] = pick;
  }

  return { watchlist, playbookDoneIds, reviewedDateOverrides };
}
