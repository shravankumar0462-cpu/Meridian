export const DEMO_DATA_LABEL =
  'DEMO DATA — illustrative records, not customer activity';

export const DEMO_DATA_SHORT_TAG = 'DEMO DATA';

/**
 * Fixed reference timestamp for deterministic seeded demo records so dates,
 * "due soon" badges, and overview counts never drift across fresh anonymous
 * sessions or calendar days. Real user-created records always use live dates.
 */
export const DEMO_WORKSPACE_DATE = '2026-12-30';
export const DEMO_WORKSPACE_ISO = `${DEMO_WORKSPACE_DATE}T00:00:00.000Z`;

export const DEMO_PROJECT_ID = 'demo-project-collaborative-ai';

export interface DemoProjectDefinition {
  id: string;
  title: string;
  source: 'demo';
  statusLabel: string;
  nextAction: string;
  targetNav: 'discover';
}

export const DEMO_PROJECT: DemoProjectDefinition = {
  id: DEMO_PROJECT_ID,
  title: 'Collaborative AI Workspaces',
  source: 'demo',
  statusLabel: 'Demo · Illustrative',
  nextAction:
    'Sample scenario linked to the 3 starter tests below. Save an opportunity or run Founder fit to replace it with your own project.',
  targetNav: 'discover',
};

export interface DemoWorkspaceSummary {
  showingDemoProject: boolean;
  exampleExperimentsCount: number;
  realExperimentsCount: number;
  exampleDecisionsCount: number;
  realDecisionsCount: number;
  hasAnyDemoData: boolean;
  isPureDemoMode: boolean;
}

export function summarizeDemoWorkspace(input: {
  hasUser: boolean;
  realProjectsCount: number;
  experiments: ReadonlyArray<{ id: string; isExample?: boolean }>;
  decisions: ReadonlyArray<{ id: string; isExample?: boolean }>;
  cloudDecisionsCount?: number;
  watchlistCount?: number;
}): DemoWorkspaceSummary {
  const exampleExperimentsCount = input.experiments.filter((item) =>
    Boolean(item.isExample || item.id.startsWith('exp-seed-'))
  ).length;
  const realExperimentsCount = input.experiments.length - exampleExperimentsCount;

  const exampleDecisionsCount = input.decisions.filter((item) =>
    Boolean(item.isExample || item.id.startsWith('dec-example-'))
  ).length;
  const realDecisionsCount =
    input.decisions.length - exampleDecisionsCount + (input.cloudDecisionsCount ?? 0);

  const showingDemoProject = !input.hasUser && input.realProjectsCount === 0;
  const hasAnyDemoData =
    showingDemoProject || exampleExperimentsCount > 0 || exampleDecisionsCount > 0;
  const isPureDemoMode =
    !input.hasUser &&
    input.realProjectsCount === 0 &&
    (input.watchlistCount ?? 0) === 0 &&
    realExperimentsCount === 0 &&
    realDecisionsCount === 0;

  return {
    showingDemoProject,
    exampleExperimentsCount,
    realExperimentsCount,
    exampleDecisionsCount,
    realDecisionsCount,
    hasAnyDemoData,
    isPureDemoMode,
  };
}
