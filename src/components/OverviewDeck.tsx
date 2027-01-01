import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { type DivisionId, type VentureIdea } from '../data/ventures';
import {
  SAAS_PLANS,
  computeCheckoutQuote,
  type BillingCycle,
  type DemoRequestInput,
  type PlanTierId,
} from '../utils/saas';
import type { StoredVentureState } from '../lib/firebase';
import type { FeatureKey, SubscriptionTier } from '../utils/entitlements';
import type { ArenaCompetitor, ArenaTrackLot } from '../utils/arena';
import type { CommunityPost } from '../utils/community';
import type { FounderFeedTab } from '../utils/founderFeed';
import { EVIDENCE_STANDARD_RULES } from '../utils/decisionWalkthrough';
import { DecisionWalkthroughSection } from './DecisionWalkthroughSection';
import { ProductPreviewSection } from './ProductPreviewSection';
import { FreeResourcesJourneySection } from './FreeResourcesJourneySection';
import { EditorialFigure } from './EditorialFigure';
import { EDITORIAL_MEDIA } from '../utils/editorialMedia';
import {
  PRODUCT_SCREENSHOTS,
  PRODUCT_SCREENSHOT_LIST,
  type ProductScreenshotId,
} from '../utils/productScreenshots';
import { EASE_FLUID, RevealSection } from './MotionPrimitives';

const PROBLEM_POINTS = [
  {
    index: '01',
    title: 'Research spreads across disconnected tools',
    body: 'Market links sit in browser tabs, interview quotes hide in docs, and pricing math breaks inside copied spreadsheets.',
  },
  {
    index: '02',
    title: 'Estimates disguise themselves as facts',
    body: 'Without clear labels, a rough top-down market guess carries the same visual weight as a direct customer observation.',
  },
  {
    index: '03',
    title: 'Assumptions stay untested until after the build',
    body: 'Teams ship features for weeks before checking whether buyers actually feel the problem or trust the workflow.',
  },
  {
    index: '04',
    title: 'Decisions lose their reasoning over time',
    body: 'Months later, nobody remembers why an idea was prioritized, narrowed, or shelved — so the same debate starts over.',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Find & organise',
    summary: 'Browse 67 opportunity briefs, inspect source dates and evidence strength, and keep a focused shortlist.',
    target: 'discover' as const,
    cta: 'Open Research library',
    image: PRODUCT_SCREENSHOTS.discover,
  },
  {
    step: '02',
    title: 'Test & validate',
    summary: 'Separate sourced facts from assumptions, collect buyer input with Google Forms, and run dated experiments.',
    target: 'validate' as const,
    cta: 'Validate an idea',
    image: PRODUCT_SCREENSHOTS.validate,
  },
  {
    step: '03',
    title: 'Learn & decide',
    summary: 'Follow the 19-milestone Operating Guide, log what changed with review dates, and export shareable HTML briefs.',
    target: 'decisions' as const,
    cta: 'Open Decision journal',
    image: PRODUCT_SCREENSHOTS.decisions,
  },
] as const;

const FAQ_ITEMS = [
  {
    q: 'How is my workspace data kept private?',
    a: 'Signed-in workspace records — CRM deals, decision logs, saved Google Forms references, workflow rules, and organization settings — are isolated per authenticated account under strict server-enforced ownership rules. Browser-only notes (such as bookmarks and draft checklists) stay local to your device unless synced.',
  },
  {
    q: 'Where do the startup ideas, market figures, and news come from?',
    a: 'Live news pulls from the public Hacker News Algolia API with caching and safe fallback links. Historical case studies cite public company and encyclopedia references. Track market sizes and capital sliders inside the library are illustrative planning estimates — not audited forecasts — and Meridian is an independent workspace not affiliated with Y Combinator.',
  },
  {
    q: 'What are the current limitations of this release?',
    a: 'Multi-seat shared cloud teams are planned — Team & Mentor workflows currently run locally with Markdown export. Browser drafts such as bookmarks, Operating Guide checkmarks, validation briefs, experiment tracker, and decision journal stay local to your device unless exported. No custom domain (such as meridian.com) is claimed or included until ownership and DNS verification are confirmed.',
  },
  {
    q: 'How does cancellation work?',
    a: 'Live payments are not connected in this preview release, so no cards are charged and there is nothing to cancel today. When Stripe keys are enabled later, cancelling stops future renewals while keeping paid access through the end of the current period, and refunds revoke access immediately.',
  },
  {
    q: 'How does billing work right now?',
    a: 'This preview release runs free without a connected payment processor. The pricing cards illustrate planned tiers and generate internal configuration quotes only. Check Settings and billing anytime for live processor status.',
  },
] as const;

const FREE_ITEMS = [
  'Starter opportunity briefs (#01–#06)',
  'Interactive Founder Fit Engine & 30-day plan',
  '19-milestone Operating Guide checklist',
  'Founder Pulse feed & live Hacker News updates',
  'Sample research report viewer & HTML download',
  '2 strategy advisor prompts in preview',
] as const;

interface Props {
  userStates: Record<number, StoredVentureState>;
  isAuthenticated?: boolean;
  tier?: SubscriptionTier;
  arenaLots?: ArenaTrackLot[];
  arenaProfiles?: ArenaCompetitor[];
  streakDays?: number;
  lastCheckInDay?: string | null;
  savedOpportunitiesCount?: number;
  communityPosts?: CommunityPost[];
  onNavigate: (
    view:
      | 'overview'
      | 'arena'
      | 'pulse'
      | 'discover'
      | 'ventures'
      | 'orbital'
      | 'ai'
      | 'workspace'
      | 'validate'
      | 'experiments'
      | 'decisions'
      | 'reports'
      | 'settings'
  ) => void;
  onOpenArenaTab?: (tab: 'auctions' | 'drops' | 'leaderboard' | 'community') => void;
  onOpenPulseTab?: (tab: FounderFeedTab) => void;
  onOpenTeamMentor?: () => void;
  onOpenExampleReport?: () => void;
  onJumpToDivision: (div: DivisionId) => void;
  onOpenVenture?: (venture: VentureIdea) => void;
  onOpenCheckout?: (plan: PlanTierId, cycle: BillingCycle, seats: number) => void;
  onTriggerPaywall?: (feature: FeatureKey, ventureNumber?: number) => void;
  onShareReferral?: (ventureNumber?: number) => Promise<void>;
  referralCopied?: boolean;
  onSubmitDemoRequest?: (req: DemoRequestInput) => void;
  onOpenCommandPalette?: () => void;
  onExportCsv?: () => void;
}

export function OverviewDeck({
  tier = 'free',
  savedOpportunitiesCount = 0,
  onNavigate,
  onOpenTeamMentor,
  onOpenExampleReport,
  onOpenVenture,
  onOpenCheckout,
  onTriggerPaywall,
  onShareReferral,
  referralCopied = false,
}: Props) {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [heroShotId, setHeroShotId] = useState<ProductScreenshotId>('dashboard');
  const activeHeroShot = PRODUCT_SCREENSHOTS[heroShotId];

  const handleWorkflowClick = (target: (typeof WORKFLOW_STEPS)[number]['target']) => {
    onNavigate(target);
  };

  return (
    <div className="space-y-16 sm:space-y-20 pb-16 bg-transparent">
      {/* 1. Hero — Warm-Ivory Editorial Header + Real Application Product Showcase */}
      <section id="hero" className="max-w-[1200px] mx-auto px-5 sm:px-6 pt-2 space-y-5">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: EASE_FLUID }}
          className="rounded-2xl border border-[#DCE2DC] bg-white p-7 sm:p-10"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-end">
            <div className="lg:col-span-7 space-y-3.5">
              <p className="text-xs font-medium tracking-wide text-[#8A562B]">
                Research, evidence and execution for founders
              </p>
              <h2 className="font-display text-[32px] sm:text-[44px] leading-[1.08] text-[#172321] [text-wrap:balance]">
                Make better business decisions by connecting research, evidence and execution
              </h2>
            </div>

            <div className="lg:col-span-5 space-y-5">
              <p className="text-[15px] text-[#43504C] leading-relaxed">
                One calm, structured workspace to find and organise promising opportunities, test whether an opportunity is real, and preserve what you learned and what you decided to do next.
              </p>
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('validate')}
                    className="btn-shimmer h-11 px-6 rounded-xl bg-[#24786A] hover:bg-[#1C6055] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    Validate an Idea
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      document
                        .getElementById('decision-walkthrough')
                        ?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="h-11 px-5 rounded-xl border border-[#C6CFC7] bg-white hover:bg-[#F2F3ED] text-[#172321] text-sm font-semibold inline-flex items-center justify-center transition-colors whitespace-nowrap"
                  >
                    See How a Decision Is Made
                  </button>
                </div>
                <p className="text-xs text-[#68736F]">
                  Free preview included · No credit card collected · Independent tool, not affiliated with Y Combinator
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Main Visual Asset — Actual Running Application Screenshot */}
        <figure className="rounded-2xl border border-[#DCE2DC] bg-white overflow-hidden shadow-[0_18px_48px_-28px_rgba(23,35,33,0.22)]">
          <div className="px-4 sm:px-5 py-3 border-b border-[#DCE2DC] bg-[#F2F3ED] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Actual application views"
              className="flex items-center gap-1 overflow-x-auto max-w-full"
            >
              {PRODUCT_SCREENSHOT_LIST.map((shot) => {
                const selected = shot.id === heroShotId;
                return (
                  <button
                    key={shot.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setHeroShotId(shot.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      selected
                        ? 'bg-white text-[#172321] border border-[#DCE2DC] shadow-2xs'
                        : 'text-[#43504C] hover:text-[#172321] border border-transparent'
                    }`}
                  >
                    {shot.tabLabel}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                if (activeHeroShot.target === 'overview') {
                  document.getElementById('next-actions')?.scrollIntoView({ behavior: 'smooth' });
                } else {
                  onNavigate(activeHeroShot.target);
                }
              }}
              className="text-xs font-semibold text-[#24786A] hover:text-[#1C6055] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
            >
              {activeHeroShot.ctaLabel}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-[#F7F6F1] border-b border-[#DCE2DC] overflow-hidden">
            <img
              key={activeHeroShot.id}
              src={activeHeroShot.src}
              alt={activeHeroShot.alt}
              className="w-full h-auto block aspect-[16/10] object-cover object-top"
            />
          </div>

          <figcaption className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#68736F] bg-white">
            <span>
              <strong className="font-medium text-[#172321]">{activeHeroShot.title}:</strong>{' '}
              {activeHeroShot.caption}
            </span>
            <span className="font-mono text-[11px] text-[#68736F] whitespace-nowrap shrink-0">
              Actual app capture · Local preview
            </span>
          </figcaption>
        </figure>

        {/* Three Core Release Promises */}
        <div
          aria-label="Meridian core release focus"
          className="mt-4 grid grid-cols-1 md:grid-cols-3 rounded-2xl border border-[#DCE2DC] bg-white divide-y md:divide-y-0 md:divide-x divide-[#DCE2DC] overflow-hidden"
        >
          {[
            {
              index: '01 · Opportunities',
              title: 'Find and organise opportunities',
              body: 'Shortlist promising ideas, inspect source dates, and spot stale briefs before committing time.',
              action: 'Open Research library',
              target: 'discover' as const,
            },
            {
              index: '02 · Validation',
              title: 'Test whether an opportunity is real',
              body: 'Separate sourced facts from assumptions and convert risky bets into dated buyer tests.',
              action: 'Validate an idea',
              target: 'validate' as const,
            },
            {
              index: '03 · Decisions',
              title: 'Preserve what you learned and decided',
              body: 'Record what changed, the evidence available, review dates, and the rationale behind each call.',
              action: 'Open Decision journal',
              target: 'decisions' as const,
            },
          ].map((pillar) => (
            <button
              key={pillar.index}
              type="button"
              onClick={() => onNavigate(pillar.target)}
              className="group text-left p-5 sm:p-6 hover:bg-[#FAFAF7] transition-colors flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono text-[#8A562B]">
                  {pillar.index}
                </div>
                <h3 className="text-lg font-medium text-[#172321]">{pillar.title}</h3>
                <p className="text-xs sm:text-[13px] text-[#43504C] leading-relaxed">
                  {pillar.body}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#24786A] group-hover:text-[#1C6055]">
                {pillar.action}
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 2. The Problem */}
      <RevealSection>
        <section
          id="problem"
          aria-labelledby="problem-heading"
          className="scroll-mt-24 max-w-[1200px] mx-auto px-5 sm:px-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#8A562B]">The problem</p>
                <h2
                  id="problem-heading"
                  className="text-3xl sm:text-4xl text-[#172321] leading-[1.15] [text-wrap:balance]"
                >
                  Scattered research and untested assumptions produce fragile decisions
                </h2>
                <p className="text-sm sm:text-[15px] text-[#43504C] leading-relaxed">
                  Most startup mistakes happen before the first release: mistaking an optimistic market number for buyer urgency, or burying warning signs across five disconnected tools.
                </p>
              </div>
              <EditorialFigure
                src={EDITORIAL_MEDIA.problemDesk.src}
                alt={EDITORIAL_MEDIA.problemDesk.alt}
                caption={EDITORIAL_MEDIA.problemDesk.caption}
                aspectClass="aspect-[4/3]"
                roundedClass="rounded-2xl"
              />
            </div>

            <div className="lg:col-span-7 divide-y divide-[#DCE2DC] border-y border-[#DCE2DC]">
              {PROBLEM_POINTS.map((item) => (
                <div
                  key={item.index}
                  className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4"
                >
                  <div className="sm:col-span-1 text-xs font-mono tabular-nums text-[#68736F] pt-0.5">
                    {item.index}
                  </div>
                  <div className="sm:col-span-11 space-y-1">
                    <h3 className="text-base font-semibold text-[#172321]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#43504C] leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </RevealSection>

      {/* 3. The Three-Part Loop: Find -> Test -> Decide */}
      <RevealSection>
        <section
          id="workflow"
          aria-labelledby="workflow-heading"
          className="scroll-mt-24 max-w-[1200px] mx-auto px-5 sm:px-6 space-y-8"
        >
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-[#24786A]">Three core jobs</p>
            <h2
              id="workflow-heading"
              className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#172321] [text-wrap:balance]"
            >
              Find. Test. Decide.
            </h2>
            <p className="text-sm sm:text-[15px] text-[#43504C] leading-relaxed">
              The first public release focuses on three connected workflows so every idea you pursue stays tied to evidence and clear reasoning.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {WORKFLOW_STEPS.map((item) => (
              <article
                key={item.step}
                className="rounded-2xl border border-[#DCE2DC] bg-white overflow-hidden flex flex-col justify-between card-lift"
              >
                <div>
                  <div className="relative aspect-[16/10] bg-[#F7F6F1] border-b border-[#DCE2DC] overflow-hidden">
                    <img
                      src={item.image.src}
                      alt={item.image.alt}
                      loading="lazy"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="p-6 space-y-2">
                    <div className="text-xs font-mono tabular-nums font-semibold text-[#8A562B]">
                      {item.step}
                    </div>
                    <h3 className="text-xl text-[#172321]">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-[#43504C] leading-relaxed">
                      {item.summary}
                    </p>
                  </div>
                </div>
                <div className="px-6 pb-6">
                  <button
                    type="button"
                    onClick={() => handleWorkflowClick(item.target)}
                    className="text-xs font-semibold text-[#24786A] hover:text-[#1C6055] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    {item.cta}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </RevealSection>

      {/* 4. Centerpiece: See How a Decision Is Made */}
      <RevealSection>
        <DecisionWalkthroughSection />
      </RevealSection>

      {/* 5. Product Preview: Real Screens & Example Research Report */}
      <RevealSection>
        <ProductPreviewSection
          tier={tier}
          onNavigate={onNavigate}
          onOpenVenture={onOpenVenture}
          onTriggerPaywall={onTriggerPaywall}
          onShareReferral={onShareReferral}
          referralCopied={referralCopied}
        />
      </RevealSection>

      {/* 6. Evidence Standard */}
      <RevealSection>
        <section
          id="evidence-standard"
          aria-labelledby="evidence-standard-heading"
          className="scroll-mt-24 max-w-[1200px] mx-auto px-6 space-y-8"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-3">
              <p className="text-xs font-medium text-[#24786A]">Evidence standard</p>
              <h2
                id="evidence-standard-heading"
                className="text-3xl sm:text-4xl text-[#172321] [text-wrap:balance]"
              >
                Four labels keep facts and guesses visibly separate
              </h2>
              <p className="text-sm sm:text-[15px] text-[#43504C] leading-relaxed">
                Every research brief distinguishes primary evidence from calculations, hypotheses, and unanswered questions so reviewers know exactly what still needs verification.
              </p>
            </div>
            <div className="lg:col-span-6">
              <EditorialFigure
                src={EDITORIAL_MEDIA.evidenceArchive.src}
                alt={EDITORIAL_MEDIA.evidenceArchive.alt}
                caption={EDITORIAL_MEDIA.evidenceArchive.caption}
                aspectClass="aspect-[16/9]"
                roundedClass="rounded-2xl"
              />
            </div>
          </div>

          <div className="border-y border-[#DCE2DC] divide-y divide-[#DCE2DC] bg-white rounded-2xl border px-6">
            {EVIDENCE_STANDARD_RULES.map((rule) => (
              <div
                key={rule.kind}
                className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
              >
                <div className="md:col-span-2 flex items-center">
                  <span className={`text-sm font-mono font-semibold ${rule.textColorClass}`}>
                    {rule.label}
                  </span>
                </div>
                <div className="md:col-span-4 space-y-1">
                  <div className="text-sm font-semibold text-[#172321]">
                    {rule.shortRule}
                  </div>
                  <p className="text-xs text-[#68736F] leading-relaxed">
                    {rule.howToHandle}
                  </p>
                </div>
                <div className="md:col-span-6 text-xs sm:text-[13px] text-[#364440] leading-relaxed bg-[#F2F3ED] border border-[#DCE2DC] rounded-lg px-4 py-3">
                  <span className="text-[#68736F] font-medium">Example: </span>
                  {rule.example}
                </div>
              </div>
            ))}
          </div>
        </section>
      </RevealSection>

      {/* 7. Use Cases: Solo Founders & Small Teams */}
      <RevealSection>
        <section
          id="use-cases"
          aria-labelledby="use-cases-heading"
          className="scroll-mt-24 max-w-[1200px] mx-auto px-6 space-y-8"
        >
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-[#24786A]">Use cases</p>
            <h2
              id="use-cases-heading"
              className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#172321] [text-wrap:balance]"
            >
              Built for solo founders and small evaluating teams
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            <article className="border border-[#DCE2DC] rounded-2xl bg-white overflow-hidden flex flex-col justify-between card-lift">
              <div>
                <div className="relative aspect-[16/9] bg-[#EAECE5] border-b border-[#DCE2DC] overflow-hidden">
                  <img
                    src={EDITORIAL_MEDIA.soloFounder.src}
                    alt={EDITORIAL_MEDIA.soloFounder.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="p-6 sm:p-8 space-y-4">
                  <div className="text-xs font-mono text-[#8A562B]">Solo founders</div>
                  <h3 className="text-2xl text-[#172321]">
                    Test one narrow wedge before writing months of code
                  </h3>
                  <p className="text-sm text-[#43504C] leading-relaxed">
                    Replace scattered idea lists with a single validation loop. Shortlist a promising opportunity brief, list your riskiest assumptions, collect interview responses via Google Forms, and check off the 19 execution milestones step by step.
                  </p>
                  <ul className="space-y-2.5 pt-2 text-xs sm:text-[13px] text-[#364440]">
                    {[
                      'Score idea fit with a transparent, documented formula',
                      'Track buyer calls and pilot objections in one lightweight pipeline',
                      'Export a clean progress report to share with mentors or advisors',
                    ].map((point) => (
                      <li key={point} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#24786A] shrink-0 mt-0.5" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="px-6 sm:px-8 pb-6 sm:pb-8">
                <button
                  type="button"
                  onClick={() => onNavigate('ventures')}
                  className="h-10 px-4 rounded-xl border border-[#C6CFC7] bg-white hover:bg-[#F2F3ED] text-xs font-semibold text-[#172321] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  Browse Startup Library
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>

            <article className="border border-[#DCE2DC] rounded-2xl bg-white overflow-hidden flex flex-col justify-between card-lift">
              <div>
                <div className="relative aspect-[16/9] bg-[#EAECE5] border-b border-[#DCE2DC] overflow-hidden">
                  <img
                    src={EDITORIAL_MEDIA.smallTeams.src}
                    alt={EDITORIAL_MEDIA.smallTeams.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 sm:p-8 space-y-4">
                  <div className="text-xs font-mono text-[#8A562B]">
                    Small teams &amp; mentors · Local-first preview
                  </div>
                  <h3 className="text-2xl text-[#172321]">
                    Prepare structured review packets today (cloud sync planned)
                  </h3>
                  <p className="text-sm text-[#43504C] leading-relaxed">
                    Draft collaborator roles, leave review notes directly on research claims, experiments, and decisions, and score work on a 12-point rubric for Markdown export. All Team &amp; Mentor records stay local to your browser today — multi-seat shared cloud collaboration is planned and not yet live.
                  </p>
                  <ul className="space-y-2.5 pt-2 text-xs sm:text-[13px] text-[#364440]">
                    {[
                      'Record Owner, Editor, Reviewer, and Mentor labels locally (no cloud RBAC enforced yet)',
                      'Score research, experiments, and decision rigor on a transparent 12-point rubric',
                      'Export portable team & cohort review packets as Markdown for office hours',
                    ].map((point) => (
                      <li key={point} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#24786A] shrink-0 mt-0.5" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="px-6 sm:px-8 pb-6 sm:pb-8">
                <button
                  type="button"
                  onClick={() => (onOpenTeamMentor ? onOpenTeamMentor() : onNavigate('validate'))}
                  className="h-10 px-4 rounded-xl bg-[#24786A] hover:bg-[#1C6055] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  Open Local Team Preview
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          </div>
        </section>
      </RevealSection>

      {/* 7.5. Free Resources & 5-Stage Value Journey */}
      <RevealSection>
        <FreeResourcesJourneySection
          savedOpportunities={savedOpportunitiesCount}
          onNavigate={(view) => onNavigate(view)}
          onOpenExampleReport={onOpenExampleReport}
        />
      </RevealSection>

      {/* 8. Pricing: Free vs Paid */}
      <RevealSection>
        <section
          id="plans"
          aria-labelledby="pricing-heading"
          className="scroll-mt-24 max-w-[1200px] mx-auto px-6 space-y-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-[#24786A]">Preview pricing blueprint</p>
              <h2
                id="pricing-heading"
                className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#172321] [text-wrap:balance]"
              >
                Planned tiers — live payments are not connected
              </h2>
              <p className="text-sm text-[#43504C] leading-relaxed">
                Start free with zero card required. No payment processor is connected on this preview deployment — the cards below illustrate proposed pricing and export internal configuration quotes only.
              </p>
            </div>

            <div
              role="group"
              aria-label="Billing cycle"
              className="inline-flex items-center rounded-lg border border-[#DCE2DC] bg-[#F2F3ED] p-1 self-start lg:self-auto"
            >
              {(['monthly', 'annual'] as const).map((option) => {
                const active = billingCycle === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setBillingCycle(option)}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#172321] shadow-xs'
                        : 'text-[#43504C] hover:text-[#172321]'
                    }`}
                  >
                    {option === 'monthly' ? 'Monthly' : 'Annual · Save 20%'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {/* Free Preview Column */}
            <article className="border border-[#DCE2DC] rounded-xl bg-[#F2F3ED] dark:bg-[#111A17] p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-[#172321]">Free Preview</h3>
                  <p className="text-xs text-[#68736F] mt-0.5">Available immediately</p>
                </div>
                <div className="border-b border-[#DCE2DC] pb-4">
                  <div className="text-3xl font-semibold font-mono tabular-nums text-[#172321]">
                    $0
                  </div>
                  <div className="text-xs text-[#68736F] mt-1">No credit card required</div>
                </div>
                <ul className="space-y-2.5 text-xs text-[#364440]">
                  {FREE_ITEMS.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('workspace')}
                className="w-full h-10 rounded-lg border border-[#C6CFC7] bg-white hover:bg-[#EAECE5] text-xs font-semibold text-[#172321] transition-colors whitespace-nowrap"
              >
                Start Free
              </button>
            </article>

            {/* Paid Blueprint Columns */}
            {SAAS_PLANS.map((plan) => {
              const seats = plan.id === 'starter' ? 3 : plan.id === 'growth' ? 5 : 25;
              const quote = computeCheckoutQuote({
                planId: plan.id,
                cycle: billingCycle,
                seats,
              });
              const featured = plan.id === 'growth';
              return (
                <article
                  key={plan.id}
                  className={`border rounded-xl bg-white p-6 flex flex-col justify-between gap-6 ${
                    featured ? 'border-[#24786A]' : 'border-[#DCE2DC]'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-[#172321]">{plan.name}</h3>
                        <p className="text-xs text-[#68736F] mt-0.5">{plan.audience}</p>
                      </div>
                      {featured && (
                        <span className="text-[11px] font-mono font-semibold text-[#24786A] shrink-0">
                          Planned tier
                        </span>
                      )}
                    </div>
                    <div className="border-b border-[#DCE2DC] pb-4">
                      {quote.isCustom ? (
                        <div className="text-3xl font-semibold font-mono text-[#172321]">
                          Custom
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-1">
                          <span className="text-3xl font-semibold font-mono tabular-nums text-[#172321]">
                            ${quote.effectiveMonthlyUsd.toFixed(0)}
                          </span>
                          <span className="text-xs text-[#68736F]">/mo</span>
                        </div>
                      )}
                      <div className="text-xs text-[#68736F] mt-1 font-mono tabular-nums">
                        {quote.isCustom
                          ? 'Annual quote · No charge'
                          : `Planned · ${seats} seats · ${billingCycle === 'annual' ? 'annual' : 'monthly'} quote`}
                      </div>
                    </div>
                    <ul className="space-y-2.5 text-xs text-[#364440]">
                      {[
                        'All 67 opportunity briefs & comparisons',
                        plan.seatsIncluded,
                        plan.formsLimit,
                        plan.aiQuota,
                        plan.storageAndSync,
                      ].map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#24786A] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenCheckout) onOpenCheckout(plan.id, billingCycle, seats);
                      else onNavigate('workspace');
                    }}
                    className={`w-full h-10 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      featured
                        ? 'btn-shimmer bg-[#24786A] hover:bg-[#1C6055] text-white'
                        : 'border border-[#C6CFC7] bg-white hover:bg-[#EAECE5] text-[#172321]'
                    }`}
                  >
                    {plan.id === 'enterprise' ? 'Build Custom Quote' : `Configure ${plan.name} Quote`}
                  </button>
                </article>
              );
            })}
          </div>
          <div className="rounded-2xl border border-[#DCE2DC] bg-white overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-4 relative min-h-[140px] bg-[#EAECE5]">
              <img
                src={EDITORIAL_MEDIA.pricingBackdrop.src}
                alt={EDITORIAL_MEDIA.pricingBackdrop.alt}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-8 p-6 flex items-center">
              <p className="text-xs sm:text-[13px] text-[#43504C] leading-relaxed">
                <strong className="text-[#172321] font-semibold">Transparent billing note:</strong>{' '}
                Live payment processing is not connected in this preview release — no cards are charged and the cards above generate internal configuration quotes only. Check processor status anytime inside{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="font-semibold text-[#24786A] underline underline-offset-2 hover:text-[#1C6055]"
                >
                  Settings and billing
                </button>
                . No custom domain is included unless ownership is separately verified.
              </p>
            </div>
          </div>
        </section>
      </RevealSection>

      {/* 9. FAQ */}
      <RevealSection>
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="scroll-mt-24 max-w-[1200px] mx-auto px-5 sm:px-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#24786A]">FAQ</p>
                <h2
                  id="faq-heading"
                  className="text-3xl sm:text-4xl text-[#172321] leading-[1.15]"
                >
                  Data privacy, sources, limitations, cancellation &amp; billing
                </h2>
              </div>
              <EditorialFigure
                src={EDITORIAL_MEDIA.faqCampus.src}
                alt={EDITORIAL_MEDIA.faqCampus.alt}
                caption={EDITORIAL_MEDIA.faqCampus.caption}
                aspectClass="aspect-[4/3]"
                roundedClass="rounded-2xl"
              />
            </div>

            <div className="lg:col-span-7 divide-y divide-[#DCE2DC] border border-[#DCE2DC] rounded-2xl bg-white px-6">
              {FAQ_ITEMS.map((item, idx) => {
                const expanded = openFaqIdx === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setOpenFaqIdx(expanded ? null : idx)}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left"
                    >
                      <span className="text-sm sm:text-[15px] font-semibold text-[#172321]">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#68736F] shrink-0 transition-transform duration-150 ${
                          expanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.22, ease: EASE_FLUID }}
                          className="overflow-hidden"
                        >
                          <p className="pb-5 text-sm text-[#43504C] leading-relaxed max-w-2xl">
                            {item.a}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </RevealSection>

      {/* 10. Final CTA */}
      <RevealSection>
        <section id="start-workspace" className="max-w-[1200px] mx-auto px-5 sm:px-6">
          <div className="rounded-2xl border border-[#283833] bg-[#172321] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-8 sm:p-10 lg:p-12 flex flex-col justify-center gap-6">
              <div className="space-y-2.5 max-w-xl">
                <p className="text-xs font-medium text-[#E2B184]">
                  Ready to evaluate your next idea
                </p>
                <h2 className="text-3xl sm:text-4xl text-white leading-[1.15] [text-wrap:balance]">
                  Start your first workspace
                </h2>
                <p className="text-sm sm:text-[15px] text-[#DCE2DC] leading-relaxed">
                  Pick one startup idea, label what is proven versus assumed, run a real intake form, and leave with a documented decision you can defend.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('workspace')}
                  className="btn-shimmer h-11 px-6 rounded-xl bg-[#24786A] hover:bg-[#1C6055] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  Start Your First Workspace
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('ventures')}
                  className="h-11 px-5 rounded-xl border border-[#3E544D] bg-[#213430] hover:bg-[#2B423D] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Explore Library
                </button>
              </div>
            </div>
            <div className="lg:col-span-5 relative h-[220px] lg:h-auto lg:min-h-[280px] border-t lg:border-t-0 lg:border-l border-[#283833] bg-[#0E1513] overflow-hidden">
              <img
                src={EDITORIAL_MEDIA.finalCta.src}
                alt={EDITORIAL_MEDIA.finalCta.alt}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="lg:absolute lg:inset-0 w-full h-full object-cover object-center"
              />
            </div>
          </div>
        </section>
      </RevealSection>
    </div>
  );
}
