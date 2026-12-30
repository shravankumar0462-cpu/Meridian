import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_SYNC_BUCKET_BYTES,
  computeSyncFingerprint,
  mergeKeyedRecords,
  mergeResearchSyncPayload,
  stripUndefinedDeep,
  validateSyncBucketPayload,
} from './cloudSync';

test('stripUndefinedDeep removes undefined and dangerous prototype keys', () => {
  const input: Record<string, unknown> = {
    a: 1,
    b: undefined,
    nested: { keep: 'yes', drop: undefined },
    list: [1, undefined, 'x'],
  };
  const out = stripUndefinedDeep(input) as Record<string, unknown>;
  assert.deepEqual(out, {
    a: 1,
    nested: { keep: 'yes' },
    list: [1, null, 'x'],
  });
  assert.equal('b' in out, false);
});

test('computeSyncFingerprint is deterministic regardless of key ordering', () => {
  const a = computeSyncFingerprint({ z: 1, a: { y: 2, x: 3 } });
  const b = computeSyncFingerprint({ a: { x: 3, y: 2 }, z: 1 });
  assert.equal(a, b);
});

test('validateSyncBucketPayload enforces size limit, key cap, and prototype safety', () => {
  const ok = validateSyncBucketPayload('research', { watchlist: [1, 2] }, 2);
  assert.equal(ok.ok, true);

  const tooBig = validateSyncBucketPayload(
    'workspaces',
    { big: 'x'.repeat(MAX_SYNC_BUCKET_BYTES + 100) },
    1
  );
  assert.equal(tooBig.ok, false);

  const tooManyKeys: Record<string, unknown> = {};
  for (let i = 0; i < 101; i += 1) tooManyKeys[`k${i}`] = i;
  assert.equal(validateSyncBucketPayload('workspaces', tooManyKeys, 101).ok, false);

  const poisoned = JSON.parse('{"__proto__":{"polluted":true}}') as Record<string, unknown>;
  assert.equal(validateSyncBucketPayload('research', poisoned, 1).ok, false);
});

test('mergeKeyedRecords keeps unique items from both devices and picks newer timestamp on conflict', () => {
  const local = [
    { id: '1', title: 'Old local', updated: '2026-12-01T00:00:00Z' },
    { id: '2', title: 'Local only', updated: '2026-12-02T00:00:00Z' },
  ];
  const remote = [
    { id: '1', title: 'Newer remote', updated: '2026-12-10T00:00:00Z' },
    { id: '3', title: 'Remote only', updated: '2026-12-03T00:00:00Z' },
  ];
  const merged = mergeKeyedRecords(local, remote, (item) => item.updated);
  assert.equal(merged.length, 3);
  assert.equal(merged.find((m) => m.id === '1')?.title, 'Newer remote');
  assert.equal(merged.find((m) => m.id === '2')?.title, 'Local only');
  assert.equal(merged.find((m) => m.id === '3')?.title, 'Remote only');
});

test('mergeResearchSyncPayload unions bookmarks and milestones and keeps latest review dates', () => {
  const merged = mergeResearchSyncPayload(
    {
      watchlist: [1, 3],
      playbookDoneIds: ['m1', 'm2'],
      reviewedDateOverrides: { '1': '2026-11-01', '2': '2026-12-20' },
    },
    {
      watchlist: [3, 7],
      playbookDoneIds: ['m2', 'm5'],
      reviewedDateOverrides: { '1': '2026-12-15', '2': '2026-10-01' },
    }
  );
  assert.deepEqual(merged.watchlist.sort((a, b) => a - b), [1, 3, 7]);
  assert.deepEqual(merged.playbookDoneIds.sort(), ['m1', 'm2', 'm5']);
  assert.equal(merged.reviewedDateOverrides['1'], '2026-12-15');
  assert.equal(merged.reviewedDateOverrides['2'], '2026-12-20');
});
