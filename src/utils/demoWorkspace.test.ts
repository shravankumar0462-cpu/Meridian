import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEMO_DATA_LABEL,
  DEMO_PROJECT,
  DEMO_WORKSPACE_DATE,
  DEMO_WORKSPACE_ISO,
  summarizeDemoWorkspace,
} from './demoWorkspace';
import { buildActiveProjects } from './dashboard';
import { buildStarterExperiments, getDueTrackedExperiments } from './experimentTracker';
import { buildStarterJournalEntries, getDecisionsDueForReview, summarizeJournal } from './decisionJournal';

test('DEMO_DATA_LABEL matches required explicit disclaimer verbatim', () => {
  assert.equal(DEMO_DATA_LABEL, 'DEMO DATA — illustrative records, not customer activity');
  assert.equal(DEMO_WORKSPACE_DATE, '2026-12-30');
  assert.equal(DEMO_WORKSPACE_ISO, '2026-12-30T00:00:00.000Z');
});

test('two fresh anonymous demo sessions produce identical deterministic counts and rows', () => {
  const buildSession = () => {
    const experiments = buildStarterExperiments();
    const decisions = buildStarterJournalEntries();
    const projects = buildActiveProjects({
      deals: [],
      formsCount: 0,
      savedOpportunities: [],
      matchedVenture: null,
      includeDemoProject: true,
    });
    const demoState = summarizeDemoWorkspace({
      hasUser: false,
      realProjectsCount: 0,
      experiments,
      decisions,
      cloudDecisionsCount: 0,
      watchlistCount: 0,
    });
    const dueExperiments = getDueTrackedExperiments(experiments, DEMO_WORKSPACE_ISO, 3);
    const dueDecisions = getDecisionsDueForReview(decisions, DEMO_WORKSPACE_ISO, 3);
    const journalSummary = summarizeJournal(decisions, DEMO_WORKSPACE_ISO);
    return {
      projects,
      demoState,
      experiments,
      decisions,
      dueExperimentsCount: dueExperiments.length,
      dueDecisionsCount: dueDecisions.length,
      journalSummary,
    };
  };

  const sessionA = buildSession();
  const sessionB = buildSession();

  assert.deepEqual(sessionA, sessionB);
  assert.equal(sessionA.projects.length, 1);
  assert.equal(sessionA.projects[0].id, DEMO_PROJECT.id);
  assert.equal(sessionA.projects[0].source, 'demo');
  assert.equal(sessionA.dueExperimentsCount, 3);
  assert.equal(sessionA.decisions.length, 2);
  assert.equal(sessionA.dueDecisionsCount, 1);
  assert.equal(sessionA.demoState.hasAnyDemoData, true);
  assert.equal(sessionA.demoState.isPureDemoMode, true);
});

test('real user records disable pure demo mode and replace demo project', () => {
  const projectsWithDeal = buildActiveProjects({
    deals: [
      {
        id: 'deal-1',
        company: 'Solar Co',
        ventureNumber: 1,
        stage: 'prospect',
        valueMillions: 1.2,
        contactName: 'Alex Rivera',
        notes: '',
      },
    ],
    formsCount: 0,
    savedOpportunities: [],
    matchedVenture: null,
    includeDemoProject: true,
  });

  assert.equal(projectsWithDeal.length, 1);
  assert.equal(projectsWithDeal[0].source, 'crm');

  const mixed = summarizeDemoWorkspace({
    hasUser: true,
    realProjectsCount: projectsWithDeal.length,
    experiments: [{ id: 'exp-real-1', isExample: false }, { id: 'exp-seed-interviews', isExample: true }],
    decisions: [{ id: 'dec-real-1', isExample: false }],
    cloudDecisionsCount: 1,
    watchlistCount: 1,
  });

  assert.equal(mixed.showingDemoProject, false);
  assert.equal(mixed.isPureDemoMode, false);
  assert.equal(mixed.hasAnyDemoData, true);
  assert.equal(mixed.realExperimentsCount, 1);
  assert.equal(mixed.exampleExperimentsCount, 1);
  assert.equal(mixed.realDecisionsCount, 2);
});

test('starter journal entries clearly mark interview references as demo scenarios', () => {
  const entries = buildStarterJournalEntries();
  for (const entry of entries) {
    assert.equal(entry.isExample, true);
    assert.ok(
      entry.whatChanged.includes('Demo scenario'),
      `Expected demo scenario framing in ${entry.id}: ${entry.whatChanged}`
    );
  }
});
