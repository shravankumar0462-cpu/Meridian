import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  ClipboardCheck,
  Clock,
  FileSearch,
  FlaskConical,
  Scale,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ALL_VENTURES, type VentureIdea } from '../data/ventures';
import {
  countUserForms,
  fetchUserDeals,
  fetchUserDecisions,
  type StoredDeal,
  type StoredDecision,
} from '../lib/firebase';
import { computeStartupMatch } from '../utils/entitlements';
import {
  PLAYBOOK_STORAGE_KEY,
  deduplicateTaskIds,
  loadLastMatchInput,
  loadSavedPlaybookIds,
} from '../utils/founderReport';
import { emitLocalSyncNeeded } from '../utils/cloudSync';
import {
  buildActiveProjects,
  getPendingDecisions,
  getUpcomingExperiments,
} from '../utils/dashboard';
import {
  EVIDENCE_STRENGTH_STYLES,
  buildResearchOpportunityRecords,
  getOpportunitiesNeedingReview,
  loadReviewedDateOverrides,
  saveReviewedDateOverride,
} from '../utils/researchLibrary';
import type { PrimaryNavId } from '../utils/navigation';
import {
  EXPERIMENT_RESULT_META,
  EXPERIMENT_STATUS_META,
  getDueState,
  getDueTrackedExperiments,
  isExampleExperiment,
  loadTrackedExperiments,
} from '../utils/experimentTracker';
import {
  DECISION_OUTCOME_META,
  getDecisionsDueForReview,
  getReviewDueState,
  isExampleDecision,
  loadJournalEntries,
} from '../utils/decisionJournal';
import {
  DEMO_DATA_SHORT_TAG,
  DEMO_WORKSPACE_ISO,
  summarizeDemoWorkspace,
} from '../utils/demoWorkspace';
import { DemoDataBanner } from './DemoDataBanner';
import { EditorialFigure } from './EditorialFigure';
import { EDITORIAL_MEDIA, getOpportunityImage } from '../utils/editorialMedia';

interface Props {
  user: User | null;
  watchlist: number[];
  onToggleWatchlist: (ventureNumber: number) => void;
  onOpenVenture: (venture: VentureIdea) => void;
  onNavigate: (view: PrimaryNavId) => void;
  onSignIn: () => Promise<void>;
}

export function ActionDashboard({
  user,
  watchlist,
  onToggleWatchlist,
  onOpenVenture,
  onNavigate,
  onSignIn,
}: Props) {
  const [deals, setDeals] = useState<StoredDeal[]>([]);
  const [decisions, setDecisions] = useState<StoredDecision[]>([]);
  const [formsCount, setFormsCount] = useState(0);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [completedTaskIds, setCompletedTaskIds] = useState<string[]>(() =>
    loadSavedPlaybookIds()
  );
  const [reviewedOverrides, setReviewedOverrides] = useState<Record<number, string>>(() =>
    loadReviewedDateOverrides()
  );

  useEffect(() => {
    if (!user) {
      setDeals([]);
      setDecisions([]);
      setFormsCount(0);
      return;
    }
    let active = true;
    setLoadingCloud(true);
    Promise.all([
      fetchUserDeals(user.uid).catch(() => [] as StoredDeal[]),
      fetchUserDecisions(user.uid).catch(() => [] as StoredDecision[]),
      countUserForms(user.uid).catch(() => 0),
    ])
      .then(([loadedDeals, loadedDecisions, totalForms]) => {
        if (!active) return;
        setDeals(loadedDeals);
        setDecisions(loadedDecisions);
        setFormsCount(totalForms);
      })
      .finally(() => {
        if (active) setLoadingCloud(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const records = useMemo(
    () => buildResearchOpportunityRecords(ALL_VENTURES, reviewedOverrides),
    [reviewedOverrides]
  );

  const savedOpportunities = useMemo(
    () => records.filter((rec) => watchlist.includes(rec.id)),
    [records, watchlist]
  );

  const matchedVenture = useMemo(() => {
    const savedInput = loadLastMatchInput();
    if (!savedInput) return null;
    const match = computeStartupMatch(ALL_VENTURES, savedInput);
    return { number: match.topMatch.venture.number, title: match.topMatch.venture.title };
  }, []);

  const realProjects = useMemo(
    () =>
      buildActiveProjects({
        deals,
        formsCount,
        savedOpportunities,
        matchedVenture,
      }),
    [deals, formsCount, savedOpportunities, matchedVenture]
  );

  const activeProjects = useMemo(
    () =>
      buildActiveProjects({
        deals,
        formsCount,
        savedOpportunities,
        matchedVenture,
        includeDemoProject: !user,
      }),
    [deals, formsCount, savedOpportunities, matchedVenture, user]
  );

  const needsReview = useMemo(
    () => getOpportunitiesNeedingReview(records, watchlist, undefined, 4),
    [records, watchlist]
  );

  const dueExperiments = useMemo(
    () => getUpcomingExperiments(completedTaskIds, 3),
    [completedTaskIds]
  );

  const allTrackedExperiments = useMemo(() => loadTrackedExperiments(), []);

  const trackedDue = useMemo(
    () => getDueTrackedExperiments(allTrackedExperiments, DEMO_WORKSPACE_ISO, 3),
    [allTrackedExperiments]
  );

  const exampleExperimentsCount = useMemo(
    () => trackedDue.filter((exp) => isExampleExperiment(exp)).length,
    [trackedDue]
  );

  const pendingDecisions = useMemo(
    () => getPendingDecisions(decisions, 4),
    [decisions]
  );

  const journalEntries = useMemo(() => loadJournalEntries(), []);

  const exampleDecisionsCount = useMemo(
    () => journalEntries.filter((entry) => isExampleDecision(entry)).length,
    [journalEntries]
  );

  const journalDue = useMemo(() => {
    const refIso =
      journalEntries.length > 0 && journalEntries.every((e) => isExampleDecision(e))
        ? DEMO_WORKSPACE_ISO
        : undefined;
    return getDecisionsDueForReview(journalEntries, refIso, 3);
  }, [journalEntries]);

  const demoState = useMemo(
    () =>
      summarizeDemoWorkspace({
        hasUser: Boolean(user),
        realProjectsCount: realProjects.length,
        experiments: allTrackedExperiments,
        decisions: journalEntries,
        cloudDecisionsCount: decisions.length,
        watchlistCount: watchlist.length,
      }),
    [user, realProjects.length, allTrackedExperiments, journalEntries, decisions.length, watchlist.length]
  );

  const handleToggleExperiment = (taskId: string) => {
    setCompletedTaskIds((prev) => {
      const next = prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : deduplicateTaskIds([...prev, taskId]);
      try {
        window.localStorage.setItem(PLAYBOOK_STORAGE_KEY, JSON.stringify(next));
        emitLocalSyncNeeded();
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const handleMarkReviewed = (id: number) => {
    setReviewedOverrides(saveReviewedDateOverride(id));
  };

  return (
    <section
      id="next-actions"
      aria-labelledby="dashboard-heading"
      className="max-w-[1200px] mx-auto px-5 sm:px-6 pt-8 sm:pt-10 pb-6 space-y-6"
    >
      {/* Clean 12-column Header answering ONE question with editorial photo */}
      <div className="rounded-2xl border border-[#DCE2DC] bg-white overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#24786A]">
                {user ? `Signed in · ${user.email}` : 'Workspace overview · Local preview'}
              </p>
              <h1
                id="dashboard-heading"
                className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.12] text-[#172321]"
              >
                What should I work on next?
              </h1>
              <p className="text-sm text-[#68736F] max-w-xl leading-relaxed">
                Live work queue across your active projects, saved research, upcoming validation milestones, and open decisions. No vanity estimates or fabricated probabilities.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('validate')}
                className="btn-shimmer h-10 px-5 rounded-xl bg-[#24786A] hover:bg-[#1C6055] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                Validate an idea
              </button>
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="h-10 px-4 rounded-xl border border-[#C6CFC7] bg-white hover:bg-[#F2F3ED] text-xs font-semibold text-[#172321] transition-colors whitespace-nowrap"
              >
                Research library
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[200px] lg:min-h-full bg-[#EAECE5] border-t lg:border-t-0 lg:border-l border-[#DCE2DC]">
            <img
              src={EDITORIAL_MEDIA.heroStudio.src}
              alt={EDITORIAL_MEDIA.heroStudio.alt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
          </div>
        </div>
      </div>

      {demoState.hasAnyDemoData && (
        <DemoDataBanner
          detail={
            demoState.isPureDemoMode
              ? 'This anonymous preview displays one fixed demo workspace (1 sample project, 3 starter tests, 2 starter decisions with 1 due for review). Counts stay identical across fresh sessions until you save your own records or sign in.'
              : 'Your workspace still includes illustrative starter records labelled DEMO DATA. Save or delete starter entries anytime so only your real work appears.'
          }
        />
      )}

      {/* Three Core Release Pillars — Consistent Demo / Live Counts */}
      <div
        aria-label="Three core workflows"
        className="grid grid-cols-1 md:grid-cols-3 rounded-2xl border border-[#DCE2DC] bg-white divide-y md:divide-y-0 md:divide-x divide-[#DCE2DC] overflow-hidden"
      >
        {[
          {
            label: '01 · Opportunities',
            value:
              watchlist.length > 0
                ? `${watchlist.length} saved`
                : demoState.showingDemoProject
                  ? '1 demo project'
                  : '0 saved',
            detail:
              watchlist.length > 0
                ? `${needsReview.length} due for review`
                : demoState.showingDemoProject
                  ? '0 real saved · illustrative'
                  : `${needsReview.length} due for review`,
            cta: 'Open library',
            target: 'discover' as const,
          },
          {
            label: '02 · Validation',
            value:
              trackedDue.length > 0 && exampleExperimentsCount === trackedDue.length
                ? `${trackedDue.length} demo tests`
                : `${trackedDue.length} tests due`,
            detail:
              exampleExperimentsCount > 0 && exampleExperimentsCount === trackedDue.length
                ? `Illustrative · ${completedTaskIds.length}/19 steps`
                : exampleExperimentsCount > 0
                  ? `${exampleExperimentsCount} demo · ${completedTaskIds.length}/19 steps`
                  : `${completedTaskIds.length}/19 steps complete · local`,
            cta: 'Open experiments',
            target: 'experiments' as const,
          },
          {
            label: '03 · Decisions',
            value:
              decisions.length === 0 &&
              journalEntries.length > 0 &&
              exampleDecisionsCount === journalEntries.length
                ? `${journalEntries.length} demo entries`
                : `${decisions.length + journalEntries.length} logged`,
            detail:
              decisions.length === 0 &&
              exampleDecisionsCount > 0 &&
              exampleDecisionsCount === journalEntries.length
                ? `${journalDue.length} review due · illustrative`
                : exampleDecisionsCount > 0
                  ? `${exampleDecisionsCount} demo · ${journalDue.length} due`
                  : `${journalDue.length} due for review · local`,
            cta: 'Open journal',
            target: 'decisions' as const,
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.target)}
            className="group text-left px-5 py-4 hover:bg-[#FAFAF7] transition-colors flex items-center justify-between gap-4"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-mono text-[#8A562B]">{item.label}</div>
              <div className="text-base font-semibold font-mono tabular-nums text-[#172321]">
                {item.value}
              </div>
              <div className="text-[11px] text-[#68736F] font-mono tabular-nums">
                {item.detail}
              </div>
            </div>
            <span className="text-xs font-semibold text-[#24786A] group-hover:text-[#1C6055] inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
              {item.cta}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        ))}
      </div>

      {/* 1. Current projects & real status + clear next action */}
      <div className="border border-[#DCE2DC] rounded-2xl bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DCE2DC] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#24786A]" />
            <h2 className="text-sm font-semibold text-[#172321]">
              Current projects &amp; next actions
            </h2>
          </div>
          {loadingCloud && (
            <span className="text-xs text-[#68736F]">Syncing account…</span>
          )}
        </div>

        {activeProjects.length === 0 ? (
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-medium text-[#172321]">No active projects yet</div>
              <p className="text-xs text-[#68736F]">
                Save an opportunity from the Research library or run Founder fit to establish your first validation project.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('founder-fit')}
                className="h-9 px-3.5 rounded-lg border border-[#C6CFC7] bg-white hover:bg-[#EAECE5] text-xs font-semibold text-[#172321] whitespace-nowrap"
              >
                Run Founder fit
              </button>
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="h-9 px-3.5 rounded-lg bg-[#172321] hover:bg-[#233330] text-white text-xs font-semibold whitespace-nowrap"
              >
                Save an opportunity
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px] text-xs">
              <thead>
                <tr className="border-b border-[#DCE2DC] bg-[#F2F3ED] dark:bg-[#111A17] text-[#68736F]">
                  <th className="py-2.5 px-5 font-medium">Project</th>
                  <th className="py-2.5 px-4 font-medium">Real status</th>
                  <th className="py-2.5 px-4 font-medium">Next action</th>
                  <th className="py-2.5 px-5 font-medium text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECE5]">
                {activeProjects.map((project) => (
                  <tr key={project.id} className="hover:bg-[#F2F3ED] dark:hover:bg-[#141925]">
                    <td className="py-3.5 px-5 font-semibold text-[#172321]">
                      <span>{project.title}</span>{' '}
                      <span
                        className={`ml-1.5 font-mono text-[11px] whitespace-nowrap ${
                          project.source === 'demo'
                            ? 'text-[#8A562B] dark:text-amber-300 font-semibold'
                            : 'text-[#68736F] font-normal'
                        }`}
                      >
                        {project.source === 'crm'
                          ? 'CRM'
                          : project.source === 'saved'
                            ? 'Saved'
                            : project.source === 'demo'
                              ? DEMO_DATA_SHORT_TAG
                              : 'Match'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[#364440] whitespace-nowrap">
                      {project.statusLabel}
                    </td>
                    <td className="py-3.5 px-4 text-[#43504C] leading-relaxed">
                      {project.nextAction}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onNavigate(project.targetNav)}
                        className="text-xs font-semibold text-[#24786A] hover:underline inline-flex items-center gap-1"
                      >
                        Go
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2-Column Operational Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Experiments due soon */}
        <div className="border border-[#DCE2DC] rounded-xl bg-white p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-[#24786A]" />
                <h2 className="text-sm font-semibold text-[#172321]">Experiments due soon</h2>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#68736F]">
                {trackedDue.length > 0
                  ? `${trackedDue.length} active`
                  : `${completedTaskIds.length}/19 done`}
              </span>
            </div>

            {trackedDue.length > 0 ? (
              <ul className="divide-y divide-[#EAECE5]">
                {trackedDue.map((exp) => {
                  const dueState = getDueState(
                    exp.dueDate,
                    exp.status,
                    isExampleExperiment(exp) ? DEMO_WORKSPACE_ISO : undefined
                  );
                  return (
                    <li key={exp.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[#172321] leading-snug">
                          {exp.title}
                          {isExampleExperiment(exp) && (
                            <span className="ml-1.5 text-[10px] font-mono font-semibold text-[#8A562B] dark:text-amber-300">
                              ({DEMO_DATA_SHORT_TAG})
                            </span>
                          )}
                        </span>
                        <span
                          className={`text-[11px] font-mono shrink-0 ${
                            dueState === 'overdue'
                              ? 'text-red-600 font-semibold'
                              : dueState === 'due-soon'
                                ? 'text-[#8A562B]'
                                : 'text-[#68736F]'
                          }`}
                        >
                          {exp.dueDate || 'No date'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#68736F]">
                        {EXPERIMENT_STATUS_META[exp.status].label} ·{' '}
                        <span className={EXPERIMENT_RESULT_META[exp.result].className}>
                          {exp.resultSummary || EXPERIMENT_RESULT_META[exp.result].label}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : dueExperiments.length === 0 ? (
              <p className="text-xs text-[#68736F]">
                All 19 validation milestones are checked off. Export your summary inside Reports.
              </p>
            ) : (
              <ul className="divide-y divide-[#EAECE5]">
                {dueExperiments.map((exp) => (
                  <li key={exp.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleExperiment(exp.id)}
                      aria-label={`Mark milestone complete: ${exp.label}`}
                      className="mt-0.5 w-4 h-4 rounded border border-[#C6CFC7] hover:border-[#24786A] bg-white shrink-0 inline-flex items-center justify-center transition-colors"
                    >
                      {completedTaskIds.includes(exp.id) && (
                        <Check className="w-3 h-3 text-[#24786A]" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-xs font-medium text-[#172321] leading-snug">
                        {exp.label}
                      </div>
                      <div className="text-[11px] font-mono text-[#68736F]">
                        {exp.timeframe} · {exp.stageTitle}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('experiments')}
            className="min-h-[32px] py-1.5 text-xs font-semibold text-[#172321] hover:text-[#24786A] inline-flex items-center gap-1 self-start transition-colors"
          >
            Open experiment tracker
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Decisions awaiting evidence */}
        <div className="border border-[#DCE2DC] rounded-xl bg-white p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#24786A]" />
                <h2 className="text-sm font-semibold text-[#172321]">
                  Decisions awaiting evidence
                </h2>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#68736F]">
                {journalDue.length + pendingDecisions.length} open
              </span>
            </div>

            {journalDue.length > 0 ? (
              <ul className="divide-y divide-[#EAECE5]">
                {journalDue.map((dec) => {
                  const due = getReviewDueState(
                    dec.nextReviewDate,
                    dec.decisionMade,
                    isExampleDecision(dec) ? DEMO_WORKSPACE_ISO : undefined
                  );
                  return (
                    <li key={dec.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[#172321] leading-snug">
                          {dec.title}
                          {isExampleDecision(dec) && (
                            <span className="ml-1.5 text-[10px] font-mono font-semibold text-[#8A562B] dark:text-amber-300">
                              ({DEMO_DATA_SHORT_TAG})
                            </span>
                          )}
                        </span>
                        <span
                          className={`text-[11px] font-mono shrink-0 ${
                            due === 'overdue'
                              ? 'text-red-600 font-semibold'
                              : due === 'due-soon'
                                ? 'text-[#8A562B]'
                                : 'text-[#68736F]'
                          }`}
                        >
                          {dec.nextReviewDate || 'Unscheduled'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#43504C] line-clamp-1">
                        {DECISION_OUTCOME_META[dec.decisionMade].shortLabel} · {dec.reason}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : !user ? (
              <div className="space-y-3">
                <p className="text-xs text-[#43504C] leading-relaxed">
                  No decisions are awaiting review right now. Log a decision with a review date inside your Decision journal.
                </p>
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="h-9 px-3.5 rounded-lg border border-[#C6CFC7] bg-white hover:bg-[#EAECE5] text-xs font-semibold text-[#172321]"
                >
                  Sign in with Google
                </button>
              </div>
            ) : pendingDecisions.length === 0 ? (
              <p className="text-xs text-[#68736F] leading-relaxed">
                No pending decisions recorded right now. Log an open question or verdict inside the Decision journal.
              </p>
            ) : (
              <ul className="divide-y divide-[#EAECE5]">
                {pendingDecisions.map((dec) => (
                  <li key={dec.id} className="py-3 first:pt-0 last:pb-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#172321]">{dec.title}</span>
                      <span className="text-[11px] font-mono text-[#8A562B] dark:text-[#FBBF24]">
                        Pending
                      </span>
                    </div>
                    <p className="text-xs text-[#43504C] line-clamp-2">{dec.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('decisions')}
            className="min-h-[32px] py-1.5 text-xs font-semibold text-[#172321] hover:text-[#24786A] inline-flex items-center gap-1 self-start transition-colors"
          >
            Open Decision journal
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Recently saved opportunities */}
        <div className="border border-[#DCE2DC] rounded-xl bg-white p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-[#24786A]" />
                <h2 className="text-sm font-semibold text-[#172321]">
                  Recently saved opportunities
                </h2>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#68736F]">
                {savedOpportunities.length} saved
              </span>
            </div>

            {savedOpportunities.length === 0 ? (
              <p className="text-xs text-[#68736F] leading-relaxed">
                No opportunities saved yet. Bookmark entries in the Research library to track their unknowns and review dates here.
              </p>
            ) : (
              <ul className="divide-y divide-[#EAECE5]">
                {savedOpportunities.slice(0, 4).map((opp) => {
                  const thumb = getOpportunityImage(opp.venture.divisionId, opp.id);
                  return (
                    <li key={opp.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <EditorialFigure
                          src={thumb.src}
                          alt={thumb.alt}
                          aspectClass="aspect-[4/3]"
                          roundedClass="rounded-lg"
                          className="w-14 shrink-0"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <button
                            type="button"
                            onClick={() => onOpenVenture(opp.venture)}
                            className="text-xs font-semibold text-[#172321] hover:text-[#24786A] text-left line-clamp-1"
                          >
                            {opp.title}
                          </button>
                          <div className="text-[11px] text-[#68736F]">
                            {opp.industry} · <span className={EVIDENCE_STRENGTH_STYLES[opp.evidenceStrength]}>{opp.evidenceStrength} evidence</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(opp.id)}
                        className="min-h-[32px] px-2 py-1 text-[11px] text-[#68736F] hover:text-[#172321] shrink-0"
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="min-h-[32px] py-1.5 text-xs font-semibold text-[#172321] hover:text-[#24786A] inline-flex items-center gap-1 self-start transition-colors"
          >
            Browse Research library
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Research that needs reviewing */}
        <div className="border border-[#DCE2DC] rounded-xl bg-white p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSearch className="w-4 h-4 text-[#24786A]" />
                <h2 className="text-sm font-semibold text-[#172321]">
                  Research that needs reviewing
                </h2>
              </div>
              <span className="text-[11px] font-mono text-[#68736F] inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                &gt;60d or limited
              </span>
            </div>

            {needsReview.length === 0 ? (
              <p className="text-xs text-[#68736F]">
                Every opportunity in the library has been reviewed within the last 60 days with moderate or stronger evidence.
              </p>
            ) : (
              <ul className="divide-y divide-[#EAECE5]">
                {needsReview.map((rec) => (
                  <li key={rec.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenVenture(rec.venture)}
                        className="text-xs font-semibold text-[#172321] hover:text-[#24786A] text-left"
                      >
                        {rec.title}
                      </button>
                      <div className="text-[11px] text-[#68736F] font-mono">{rec.reviewReason}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleMarkReviewed(rec.id)}
                      className="min-h-[32px] px-1.5 py-1 text-[11px] font-medium text-[#172321] hover:text-[#24786A] underline underline-offset-2 shrink-0"
                    >
                      Mark reviewed
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="min-h-[32px] py-1.5 text-xs font-semibold text-[#172321] hover:text-[#24786A] inline-flex items-center gap-1 self-start transition-colors"
          >
            Inspect stale briefs
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle anchor link down to How Meridian Works */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[#68736F]">
        <span>
          {demoState.hasAnyDemoData
            ? 'Illustrative starter records are visibly tagged DEMO DATA and anchored to a fixed reference date so anonymous previews never drift.'
            : 'Counts reflect your real local browser drafts and synced Firebase records.'}
        </span>
        <button
          type="button"
          onClick={() =>
            document.getElementById('decision-walkthrough')?.scrollIntoView({ behavior: 'smooth' })
          }
          className="font-semibold text-[#172321] hover:text-[#24786A] inline-flex items-center gap-1 transition-colors"
        >
          See how a decision is made
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </section>
  );
}
