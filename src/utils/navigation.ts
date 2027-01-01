export type PrimaryNavId =
  | 'overview'
  | 'discover'
  | 'founder-fit'
  | 'validate'
  | 'experiments'
  | 'decisions'
  | 'reports'
  | 'settings';

export type DiscoverSubTab = 'library' | 'pulse' | 'arena' | 'orbital' | 'advisor';

export type LegacyViewId =
  | 'overview'
  | 'arena'
  | 'pulse'
  | 'ventures'
  | 'orbital'
  | 'ai'
  | 'workspace';

export type AnyRouteId = PrimaryNavId | LegacyViewId;

export interface PrimaryNavItem {
  id: PrimaryNavId;
  label: string;
  description: string;
}

export const PRIMARY_NAV_ITEMS: readonly PrimaryNavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Home, workflow, decision walkthrough, preview pricing, and FAQ',
  },
  {
    id: 'discover',
    label: 'Discover opportunities',
    description: '67 opportunity briefs, Founder Pulse, spatial map, and advisor',
  },
  {
    id: 'founder-fit',
    label: 'Founder fit',
    description: 'Formula-documented Founder Fit Engine and 30-day validation plan',
  },
  {
    id: 'validate',
    label: 'Validate an idea',
    description: '8-section brief, local team review preview, Google Forms, and CRM',
  },
  {
    id: 'experiments',
    label: 'Experiments',
    description: 'Dated test tracker, 19 validation milestones, and workflow rules',
  },
  {
    id: 'decisions',
    label: 'Decision journal',
    description: 'Dated Go, Narrow, and Pause records with activity trail',
  },
  {
    id: 'reports',
    label: 'Reports',
    description: 'Founder progress report, sample decision brief, and exports',
  },
  {
    id: 'settings',
    label: 'Settings and billing',
    description: 'Account privacy, data sync status, and preview plan quotes',
  },
] as const;

export const DISCOVER_SUB_TABS: ReadonlyArray<{ id: DiscoverSubTab; label: string }> = [
  { id: 'library', label: 'Research library' },
  { id: 'pulse', label: 'Founder Pulse' },
  { id: 'arena', label: 'Arena' },
  { id: 'orbital', label: 'Spatial map' },
  { id: 'advisor', label: 'Advisor' },
] as const;

export type ValidateSubTab = 'workspace' | 'team' | 'forms' | 'crm';
export type ExperimentsSubTab = 'tracker' | 'milestones' | 'rules';
export type DecisionsSubTab = 'journal' | 'cloud';
export type SettingsSubTab = 'settings' | 'billing';

export interface ResolvedRoute {
  primary: PrimaryNavId;
  discoverTab?: DiscoverSubTab;
  validateTab?: ValidateSubTab;
  experimentsTab?: ExperimentsSubTab;
  decisionsTab?: DecisionsSubTab;
  settingsTab?: SettingsSubTab;
  workspaceTab?: 'forms' | 'crm' | 'decisions' | 'automations' | 'activity' | 'billing' | 'settings';
}

export function resolveRoute(
  raw: string | null | undefined,
  rawTab?: string | null
): ResolvedRoute {
  switch (raw) {
    case 'discover': {
      const discoverTab =
        rawTab === 'library' ||
        rawTab === 'pulse' ||
        rawTab === 'arena' ||
        rawTab === 'orbital' ||
        rawTab === 'advisor'
          ? rawTab
          : undefined;
      return discoverTab ? { primary: 'discover', discoverTab } : { primary: 'discover' };
    }
    case 'ventures':
      return { primary: 'discover', discoverTab: 'library' };
    case 'pulse':
      return { primary: 'discover', discoverTab: 'pulse' };
    case 'arena':
      return { primary: 'discover', discoverTab: 'arena' };
    case 'orbital':
      return { primary: 'discover', discoverTab: 'orbital' };
    case 'ai':
      return { primary: 'discover', discoverTab: 'advisor' };
    case 'founder-fit':
      return { primary: 'founder-fit' };
    case 'validate': {
      const validateTab =
        rawTab === 'workspace' || rawTab === 'team' || rawTab === 'forms' || rawTab === 'crm'
          ? rawTab
          : undefined;
      return {
        primary: 'validate',
        validateTab,
        workspaceTab: validateTab === 'crm' ? 'crm' : 'forms',
      };
    }
    case 'workspace':
      return { primary: 'validate', validateTab: 'forms', workspaceTab: 'forms' };
    case 'experiments': {
      const experimentsTab =
        rawTab === 'tracker' || rawTab === 'milestones' || rawTab === 'rules'
          ? rawTab
          : undefined;
      return experimentsTab
        ? { primary: 'experiments', experimentsTab }
        : { primary: 'experiments' };
    }
    case 'decisions': {
      const decisionsTab =
        rawTab === 'journal' || rawTab === 'cloud' ? rawTab : undefined;
      return decisionsTab
        ? { primary: 'decisions', decisionsTab, workspaceTab: 'decisions' }
        : { primary: 'decisions', workspaceTab: 'decisions' };
    }
    case 'reports':
      return { primary: 'reports' };
    case 'settings': {
      const settingsTab =
        rawTab === 'billing' || rawTab === 'settings' ? rawTab : undefined;
      return {
        primary: 'settings',
        settingsTab,
        workspaceTab: settingsTab === 'billing' ? 'billing' : 'settings',
      };
    }
    case 'billing':
      return { primary: 'settings', settingsTab: 'billing', workspaceTab: 'billing' };
    case 'overview':
    default:
      return { primary: 'overview' };
  }
}

export interface RouteUrlState {
  primary: PrimaryNavId;
  discoverTab?: DiscoverSubTab;
  validateTab?: ValidateSubTab;
  experimentsTab?: ExperimentsSubTab;
  decisionsTab?: DecisionsSubTab;
  settingsTab?: SettingsSubTab;
  pulseTab?: string;
}

export function buildRouteUrl(state: RouteUrlState, baseSearch = ''): string {
  const params = new URLSearchParams(baseSearch);
  params.delete('checkout');

  if (state.primary === 'overview') {
    params.delete('view');
    params.delete('tab');
  } else {
    params.set('view', state.primary);
    let tab: string | undefined;
    if (state.primary === 'discover') {
      tab = state.discoverTab && state.discoverTab !== 'library' ? state.discoverTab : undefined;
      if (state.discoverTab === 'pulse' && state.pulseTab && state.pulseTab !== 'for-you') {
        params.set('feed', state.pulseTab);
      } else {
        params.delete('feed');
      }
    } else {
      params.delete('feed');
    }
    if (state.primary === 'validate') {
      tab = state.validateTab && state.validateTab !== 'workspace' ? state.validateTab : undefined;
    } else if (state.primary === 'experiments') {
      tab = state.experimentsTab && state.experimentsTab !== 'tracker' ? state.experimentsTab : undefined;
    } else if (state.primary === 'decisions') {
      tab = state.decisionsTab && state.decisionsTab !== 'journal' ? state.decisionsTab : undefined;
    } else if (state.primary === 'settings') {
      tab = state.settingsTab && state.settingsTab !== 'settings' ? state.settingsTab : undefined;
    }

    if (tab) {
      params.set('tab', tab);
    } else {
      params.delete('tab');
    }
  }

  const query = params.toString();
  return query ? `/?${query}` : '/';
}

export function mapPrimaryToGuideView(primary: PrimaryNavId, discoverTab: DiscoverSubTab): LegacyViewId {
  if (primary === 'overview') return 'overview';
  if (primary === 'discover') {
    if (discoverTab === 'pulse') return 'pulse';
    if (discoverTab === 'arena') return 'arena';
    if (discoverTab === 'orbital') return 'orbital';
    if (discoverTab === 'advisor') return 'ai';
    return 'ventures';
  }
  return 'workspace';
}

export function isPrimaryNavId(value: string): value is PrimaryNavId {
  return PRIMARY_NAV_ITEMS.some((item) => item.id === value);
}
