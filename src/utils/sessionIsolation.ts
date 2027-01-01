export const LAST_OWNER_UID_STORAGE_KEY = 'meridian_last_owner_uid_v1';

/**
 * Returns true when browser-cached workspace data belongs to a different
 * authenticated account and must be wiped before loading or merging the next
 * account's cloud records.
 *
 * Anonymous first-time drafts (no previous owner UID) return false so a new
 * founder keeps their draft work when signing in for the first time.
 */
export function shouldClearWorkspaceOnAccountChange(
  lastOwnerUid: string | null | undefined,
  nextUid: string
): boolean {
  const prev = (lastOwnerUid ?? '').trim();
  const next = nextUid.trim();
  if (!prev || !next) return false;
  return prev !== next;
}

/**
 * Returns the list of localStorage keys that should be removed when signing out
 * or switching accounts. Non-personal device preferences (like UI theme) are
 * intentionally preserved.
 */
export function selectKeysToClearOnSignOut(allKeys: readonly string[]): string[] {
  const preserved = new Set(['meridian_theme_v1']);
  return allKeys.filter((k) => k.startsWith('meridian_') && !preserved.has(k));
}
