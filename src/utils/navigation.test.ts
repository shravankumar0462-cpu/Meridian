import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISCOVER_SUB_TABS,
  PRIMARY_NAV_ITEMS,
  buildRouteUrl,
  isPrimaryNavId,
  mapPrimaryToGuideView,
  resolveRoute,
} from './navigation';

test('PRIMARY_NAV_ITEMS matches exact 8 Meridian navigation destinations in order', () => {
  assert.deepEqual(
    PRIMARY_NAV_ITEMS.map((item) => item.label),
    [
      'Overview',
      'Discover opportunities',
      'Founder fit',
      'Validate an idea',
      'Experiments',
      'Decision journal',
      'Reports',
      'Settings and billing',
    ]
  );
  assert.equal(new Set(PRIMARY_NAV_ITEMS.map((item) => item.id)).size, 8);
});

test('resolveRoute maps primary, sub-tab, and legacy URL views cleanly', () => {
  assert.deepEqual(resolveRoute('overview'), { primary: 'overview' });
  assert.deepEqual(resolveRoute('ventures'), { primary: 'discover', discoverTab: 'library' });
  assert.deepEqual(resolveRoute('discover', 'arena'), { primary: 'discover', discoverTab: 'arena' });
  assert.deepEqual(resolveRoute('pulse'), { primary: 'discover', discoverTab: 'pulse' });
  assert.deepEqual(resolveRoute('arena'), { primary: 'discover', discoverTab: 'arena' });
  assert.deepEqual(resolveRoute('orbital'), { primary: 'discover', discoverTab: 'orbital' });
  assert.deepEqual(resolveRoute('ai'), { primary: 'discover', discoverTab: 'advisor' });
  assert.deepEqual(resolveRoute('workspace'), {
    primary: 'validate',
    validateTab: 'forms',
    workspaceTab: 'forms',
  });
  assert.deepEqual(resolveRoute('validate', 'team'), {
    primary: 'validate',
    validateTab: 'team',
    workspaceTab: 'forms',
  });
  assert.deepEqual(resolveRoute('validate', 'crm'), {
    primary: 'validate',
    validateTab: 'crm',
    workspaceTab: 'crm',
  });
  assert.deepEqual(resolveRoute('founder-fit'), { primary: 'founder-fit' });
  assert.deepEqual(resolveRoute('experiments', 'milestones'), {
    primary: 'experiments',
    experimentsTab: 'milestones',
  });
  assert.deepEqual(resolveRoute('decisions', 'cloud'), {
    primary: 'decisions',
    decisionsTab: 'cloud',
    workspaceTab: 'decisions',
  });
  assert.deepEqual(resolveRoute('reports'), { primary: 'reports' });
  assert.deepEqual(resolveRoute('billing'), {
    primary: 'settings',
    settingsTab: 'billing',
    workspaceTab: 'billing',
  });
  assert.deepEqual(resolveRoute('settings', 'billing'), {
    primary: 'settings',
    settingsTab: 'billing',
    workspaceTab: 'billing',
  });
  assert.deepEqual(resolveRoute('unknown-value'), { primary: 'overview' });
  assert.deepEqual(resolveRoute(null), { primary: 'overview' });
});

test('buildRouteUrl produces bookmarkable URLs for views and sub-tabs', () => {
  assert.equal(buildRouteUrl({ primary: 'overview' }), '/');
  assert.equal(buildRouteUrl({ primary: 'discover', discoverTab: 'library' }), '/?view=discover');
  assert.equal(buildRouteUrl({ primary: 'discover', discoverTab: 'arena' }), '/?view=discover&tab=arena');
  assert.equal(
    buildRouteUrl({ primary: 'validate', validateTab: 'team' }),
    '/?view=validate&tab=team'
  );
  assert.equal(
    buildRouteUrl({ primary: 'experiments', experimentsTab: 'rules' }),
    '/?view=experiments&tab=rules'
  );
  assert.equal(
    buildRouteUrl({ primary: 'decisions', decisionsTab: 'cloud' }),
    '/?view=decisions&tab=cloud'
  );
  assert.equal(
    buildRouteUrl({ primary: 'settings', settingsTab: 'billing' }),
    '/?view=settings&tab=billing'
  );
  // Default sub-tab omits redundant ?tab param
  assert.equal(buildRouteUrl({ primary: 'decisions', decisionsTab: 'journal' }), '/?view=decisions');
});

test('mapPrimaryToGuideView maps Meridian sections back to valid guide view IDs', () => {
  assert.equal(mapPrimaryToGuideView('overview', 'library'), 'overview');
  assert.equal(mapPrimaryToGuideView('discover', 'pulse'), 'pulse');
  assert.equal(mapPrimaryToGuideView('discover', 'arena'), 'arena');
  assert.equal(mapPrimaryToGuideView('discover', 'library'), 'ventures');
  assert.equal(mapPrimaryToGuideView('discover', 'orbital'), 'orbital');
  assert.equal(mapPrimaryToGuideView('discover', 'advisor'), 'ai');
  assert.equal(mapPrimaryToGuideView('reports', 'library'), 'workspace');
});

test('isPrimaryNavId and DISCOVER_SUB_TABS remain valid', () => {
  assert.equal(isPrimaryNavId('founder-fit'), true);
  assert.equal(isPrimaryNavId('decisions'), true);
  assert.equal(isPrimaryNavId('ventures'), false);
  assert.equal(DISCOVER_SUB_TABS.length, 5);
});
