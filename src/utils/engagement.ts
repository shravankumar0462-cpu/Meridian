import type { PlanTierId } from './saas';

export type GuideViewId = 'overview' | 'arena' | 'pulse' | 'ventures' | 'orbital' | 'ai' | 'workspace';

export interface TourStop {
  id: string;
  view: GuideViewId;
  sectionId?: string;
  label: string;
  title: string;
  body: string;
  actionLabel: string;
  tierHint?: string;
}

export const TOUR_STOPS: TourStop[] = [
  {
    id: 'welcome',
    view: 'overview',
    label: 'Overview',
    title: 'Welcome to Meridian — founder research & validation workspace',
    body: 'I’m Kip, your tour guide. In under a minute I’ll walk you through browsing 67 opportunity briefs, testing ideas with evidence, and tracking progress across 19 validation milestones.',
    actionLabel: 'Next: Founder Fit',
  },
  {
    id: 'matchmaker',
    view: 'overview',
    sectionId: 'matchmaker',
    label: 'Founder Fit',
    title: 'Score your fit in 60 seconds',
    body: 'Pick your edge, team size, and 90-day goal right here to get a scored opportunity brief match, 30-day validation plan, and downloadable share card.',
    actionLabel: 'Next: Opportunity Directory',
    tierHint: 'Briefs #01–#06 free · 67 total opportunity briefs',
  },
  {
    id: 'ventures',
    view: 'ventures',
    label: 'Directory',
    title: 'Filter, compare, and assess 67 opportunity briefs',
    body: 'Search by division or semantic intent, bookmark your watchlist, and record evidence-labeled notes and assumptions directly inside each brief.',
    actionLabel: 'Next: 3D Ecosystem',
    tierHint: 'Briefs #01–#06 open in Free Preview',
  },
  {
    id: 'orbital',
    view: 'orbital',
    label: '3D Model',
    title: 'Explore how opportunity briefs connect',
    body: 'Inspect Meridian’s interactive 3D spatial model to spot connections across AI, infrastructure, robotics, and workflow briefs.',
    actionLabel: 'Next: Operating Guide & Plans',
  },
  {
    id: 'plans',
    view: 'overview',
    sectionId: 'readiness',
    label: 'Plans & Quotes',
    title: 'Diagnose readiness & review preview quotes',
    body: 'Run the Launch Readiness check and compare planned tiers. Live payments are not connected in this preview release — quotes never charge a card.',
    actionLabel: 'Finish Tour',
    tierHint: 'Preview quotes only · Code LAUNCH10',
  },
];

export const VIEW_GUIDE_HINTS: Record<GuideViewId, { heading: string; tip: string; ctaLabel: string; ctaView?: GuideViewId; ctaSection?: string }> = {
  overview: {
    heading: 'On Overview',
    tip: 'Review the 67 opportunity briefs, Founder Fit, the 19-milestone Operating Guide, and transparent local vs. Firebase storage boundaries. Sample records are marked DEMO DATA.',
    ctaLabel: 'Jump to Preview Pricing',
    ctaSection: 'plans',
  },
  arena: {
    heading: 'Inside the Arena',
    tip: 'Optional experimental workspace module for opportunity-claim simulations. Core research, validation, and decision tracking live in Opportunity Briefs, Validation, and Decision Journal.',
    ctaLabel: 'Browse 67 Briefs',
    ctaView: 'ventures',
  },
  pulse: {
    heading: 'Inside Founder Pulse',
    tip: 'Browse curated reading cards and public startup case notes. Bookmark items locally to reference during validation.',
    ctaLabel: 'Browse 67 Briefs',
    ctaView: 'ventures',
  },
  ventures: {
    heading: 'Inside Directory',
    tip: 'Briefs #01–#06 are open in Free Preview out of 67 total opportunity briefs. Click any brief to inspect assumptions, notes, and validation progress.',
    ctaLabel: 'Open Workspace',
    ctaView: 'workspace',
  },
  orbital: {
    heading: 'Inside 3D Ecosystem',
    tip: 'Drag to orbit and click nodes to jump directly into the corresponding opportunity brief drawer.',
    ctaLabel: 'Ask Strategy Advisor',
    ctaView: 'ai',
  },
  ai: {
    heading: 'Inside Strategy Advisor',
    tip: 'Switch between fast responses, deep reasoning, and web-cited search to pressure-test pricing, moat, and go-to-market.',
    ctaLabel: 'Open Workspace',
    ctaView: 'workspace',
  },
  workspace: {
    heading: 'Inside Workspace',
    tip: 'Manage private single-owner records, Google Forms intake links, and preview plan quotes (live payments are not connected; multi-seat cloud sync is planned).',
    ctaLabel: 'See Plans & Limits',
    ctaView: 'overview',
    ctaSection: 'plans',
  },
};

export interface KipQuickAnswer {
  id: string;
  question: string;
  answer: string;
  ctaLabel?: string;
  ctaView?: GuideViewId;
  ctaSection?: string;
}

export const KIP_QUICK_ANSWERS: KipQuickAnswer[] = [
  {
    id: 'free-vs-paid',
    question: 'What is free vs. paid?',
    answer: 'Free Preview includes starter opportunity briefs (#01–#06), Founder Fit, the 19-milestone Operating Guide, and the Validation workspace. Live payments are not connected in this release; Starter ($39/mo annual preview quote) and Growth ($159/mo annual preview quote) show planned single-owner limits while multi-seat cloud sync is planned.',
    ctaLabel: 'Compare Plans',
    ctaView: 'overview',
    ctaSection: 'plans',
  },
  {
    id: 'team-sync',
    question: 'Is team collaboration live?',
    answer: 'Not yet in the cloud. Today, Team & Mentor review workflows run locally in your browser with Markdown export, while signed-in accounts sync private single-owner workspace data to Firestore.',
    ctaLabel: 'Open Workspace',
    ctaView: 'workspace',
  },
  {
    id: 'cards-charged',
    question: 'Are credit cards charged?',
    answer: 'No. Live payments are not connected in this preview release. Selecting a plan generates an internal configuration quote only (code LAUNCH10 takes 10% off the quote) and never charges a card.',
  },
  {
    id: 'start-fast',
    question: 'Best way to start in 2 mins?',
    answer: 'Run Founder Fit, open one of the 67 opportunity briefs, structure your assumptions in the 8-section Validation workspace, and track progress across the 19-milestone Operating Guide.',
    ctaLabel: 'Open Founder Fit',
    ctaView: 'overview',
    ctaSection: 'matchmaker',
  },
];

export type ReadinessStage = 'exploring' | 'validating' | 'building' | 'scaling';
export type ReadinessDistribution = 'none' | 'warm-network' | 'content-outbound' | 'active-pipeline';
export type ReadinessRunway = 'solo-nights' | '3-6-mo' | '12-mo-plus';
export type ReadinessMonetization = 'free-tool' | 'usage-or-saas' | 'enterprise-acv';

export interface ReadinessInput {
  stage: ReadinessStage;
  distribution: ReadinessDistribution;
  runway: ReadinessRunway;
  monetization: ReadinessMonetization;
}

export interface ReadinessResult {
  score: number;
  band: 'Early Exploration' | 'Validation Ready' | 'Launch Ready' | 'Scale Ready';
  bottleneck: string;
  nextSteps: string[];
  recommendedPlan: PlanTierId;
  planReason: string;
}

export function evaluateLaunchReadiness(input: ReadinessInput): ReadinessResult {
  const stagePts: Record<ReadinessStage, number> = {
    exploring: 14,
    validating: 24,
    building: 30,
    scaling: 36,
  };
  const distPts: Record<ReadinessDistribution, number> = {
    none: 6,
    'warm-network': 14,
    'content-outbound': 20,
    'active-pipeline': 26,
  };
  const runwayPts: Record<ReadinessRunway, number> = {
    'solo-nights': 8,
    '3-6-mo': 14,
    '12-mo-plus': 20,
  };
  const monPts: Record<ReadinessMonetization, number> = {
    'free-tool': 6,
    'usage-or-saas': 13,
    'enterprise-acv': 18,
  };

  const raw =
    stagePts[input.stage] +
    distPts[input.distribution] +
    runwayPts[input.runway] +
    monPts[input.monetization];
  const score = Math.max(10, Math.min(100, Math.round(raw)));

  let band: ReadinessResult['band'] = 'Early Exploration';
  if (score >= 82) band = 'Scale Ready';
  else if (score >= 64) band = 'Launch Ready';
  else if (score >= 44) band = 'Validation Ready';

  let bottleneck = 'Unclear distribution wedge — line up 10 target buyer conversations before writing more code.';
  if (input.distribution === 'none') {
    bottleneck = 'Zero distribution channel yet — prioritize buyer discovery and a live intake form this week.';
  } else if (input.monetization === 'free-tool') {
    bottleneck = 'Weak monetization loop — attach a paid workflow wedge or seat-based pilot offer immediately.';
  } else if (input.stage === 'exploring') {
    bottleneck = 'Uncommitted thesis — narrow down to one focused YC track and commit to a 14-day validation sprint.';
  } else if (input.runway === 'solo-nights') {
    bottleneck = 'Limited execution bandwidth — automate intake, memos, and CRM tracking so hours compound.';
  }

  const nextSteps: string[] = [
    input.stage === 'exploring'
      ? 'Run the 60-second Matchmaker and commit to 1 primary track plus 1 runner-up.'
      : 'Open your top track dossier and generate a crisp 90-day execution memo.',
    input.distribution === 'active-pipeline'
      ? 'Import active prospects into Meridian Workspace CRM and score close probability.'
      : 'Publish a 1-page Google Form intake from Workspace and send it to 15 qualified buyers.',
    input.monetization === 'enterprise-acv'
      ? 'Export an internal configuration quote (code LAUNCH10) and define a 30-day paid pilot scope.'
      : 'Test pricing clarity inside your Google Form intake and track outcomes in Experiments.',
  ];

  let recommendedPlan: PlanTierId = 'starter';
  let planReason = 'Starter ($39/mo annual preview quote) illustrates planned access to all 67 opportunity briefs, 8-section validation briefs, and exports. Live payments are not connected.';
  if (input.stage === 'scaling' || input.distribution === 'active-pipeline' || input.monetization === 'enterprise-acv') {
    recommendedPlan = 'growth';
    planReason = 'Growth ($159/mo annual preview quote) illustrates planned expanded AI quotas, unlimited Google Forms, CRM, and workflow automation (multi-seat cloud sync is planned).';
  }

  return { score, band, bottleneck, nextSteps, recommendedPlan, planReason };
}

export interface BundleFeatureItem {
  id: 'all-tracks' | 'arena-steals' | 'arena-shields' | 'google-forms-crm' | 'weekly-archive' | 'team-seats';
  label: string;
  description: string;
  minTier: PlanTierId;
  monthlyValueUsd: number;
}

export const BUNDLE_FEATURES: BundleFeatureItem[] = [
  {
    id: 'all-tracks',
    label: 'All 67 Opportunity Briefs',
    description: '67 structured briefs, semantic matching & side-by-side compare',
    minTier: 'starter',
    monthlyValueUsd: 49,
  },
  {
    id: 'arena-steals',
    label: 'Validation & Evidence Tracking',
    description: '8-section briefs, source/estimate/assumption labels & experiment logs',
    minTier: 'starter',
    monthlyValueUsd: 29,
  },
  {
    id: 'weekly-archive',
    label: 'Decision Journal & Exports',
    description: 'Locked original assumptions, review dates & Markdown/HTML exports',
    minTier: 'starter',
    monthlyValueUsd: 39,
  },
  {
    id: 'google-forms-crm',
    label: 'Google Forms & CRM Pipeline',
    description: 'Intake form creation, Kanban deals & formula-safe exports',
    minTier: 'starter',
    monthlyValueUsd: 59,
  },
  {
    id: 'arena-shields',
    label: 'Expanded AI Memo Quota',
    description: 'Higher monthly drafting limits for structured validation memos',
    minTier: 'growth',
    monthlyValueUsd: 49,
  },
  {
    id: 'team-seats',
    label: 'Planned Multi-Seat & Rules',
    description: 'Planned shared team sync (local-only preview today) & 50 rules',
    minTier: 'growth',
    monthlyValueUsd: 149,
  },
];

export interface BundleRecommendation {
  recommendedTier: PlanTierId;
  standaloneValueMonthly: number;
  planPriceMonthly: number;
  annualSavingsUsd: number;
  discountPct: number;
  seatsIncluded: number;
  selectedCount: number;
}

export function recommendBundleTier(selectedIds: readonly BundleFeatureItem['id'][]): BundleRecommendation {
  const unique = new Set(selectedIds);
  const picked = BUNDLE_FEATURES.filter((f) => unique.has(f.id));
  const needsGrowth = picked.some((f) => f.minTier === 'growth');
  const recommendedTier: PlanTierId = needsGrowth ? 'growth' : 'starter';
  const planPriceMonthly = recommendedTier === 'growth' ? 159 : 39;
  const seatsIncluded = recommendedTier === 'growth' ? 25 : 3;
  const standaloneValueMonthly = picked.reduce((sum, f) => sum + f.monthlyValueUsd, 0);
  const annualSavingsUsd = Math.max(0, (standaloneValueMonthly - planPriceMonthly) * 12);
  const discountPct =
    standaloneValueMonthly > planPriceMonthly && standaloneValueMonthly > 0
      ? Math.round(((standaloneValueMonthly - planPriceMonthly) / standaloneValueMonthly) * 100)
      : 0;

  return {
    recommendedTier,
    standaloneValueMonthly,
    planPriceMonthly,
    annualSavingsUsd,
    discountPct,
    seatsIncluded,
    selectedCount: picked.length,
  };
}
