import test from 'node:test';
import assert from 'node:assert/strict';
import {
  selectKeysToClearOnSignOut,
  shouldClearWorkspaceOnAccountChange,
} from './sessionIsolation';

test('shouldClearWorkspaceOnAccountChange clears cache when switching from account A to account B', () => {
  assert.equal(shouldClearWorkspaceOnAccountChange('uid-account-a', 'uid-account-b'), true);
});

test('shouldClearWorkspaceOnAccountChange preserves anonymous drafts on first sign-in', () => {
  assert.equal(shouldClearWorkspaceOnAccountChange(null, 'uid-account-a'), false);
  assert.equal(shouldClearWorkspaceOnAccountChange('', 'uid-account-a'), false);
});

test('shouldClearWorkspaceOnAccountChange preserves cache for same authenticated user', () => {
  assert.equal(shouldClearWorkspaceOnAccountChange('uid-account-a', 'uid-account-a'), false);
});

test('selectKeysToClearOnSignOut removes all meridian_ workspace data while preserving theme', () => {
  const keys = [
    'meridian_theme_v1',
    'meridian_watchlist_v1',
    'meridian_experiment_tracker_v1',
    'meridian_decision_journal_v1',
    'meridian_validation_workspaces_v1',
    'meridian_team_collab_v1',
    'meridian_venture_states_v1',
    'meridian_last_owner_uid_v1',
    'unrelated_app_key',
  ];
  assert.deepEqual(selectKeysToClearOnSignOut(keys), [
    'meridian_watchlist_v1',
    'meridian_experiment_tracker_v1',
    'meridian_decision_journal_v1',
    'meridian_validation_workspaces_v1',
    'meridian_team_collab_v1',
    'meridian_venture_states_v1',
    'meridian_last_owner_uid_v1',
  ]);
});
