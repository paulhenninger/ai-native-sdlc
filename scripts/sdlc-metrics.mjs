#!/usr/bin/env node
// The playbook's leading and lagging indicators that git history can answer by itself.
// Every one comes from commit timestamps on the committed artifacts: no survey, no tracker.
//
//   npm run metrics            # markdown report
//   npm run metrics -- --json  # machine-readable, for a dashboard
//
// Indicators that need other systems (PR review time, first-pass CI success, DORA,
// eval pass rate, hook wait times from OpenTelemetry) are listed in docs/PLAYBOOK.md
// with where to read them.
import { execFileSync } from 'node:child_process';
import { listChanges } from './lib/artifacts.mjs';

function commitTimes(file) {
  try {
    const out = execFileSync('git', ['log', '--follow', '--format=%aI', '--', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\n').filter(Boolean).map((s) => new Date(s)).sort((a, b) => a - b);
  } catch {
    return [];
  }
}

function commitCount(pathspec) {
  try {
    return execFileSync('git', ['log', '--format=%H', '--', pathspec], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean).length;
  } catch {
    return 0;
  }
}

const hours = (a, b) => (a && b ? Math.round(((b - a) / 36e5) * 10) / 10 : null);
const median = (xs) => {
  const v = xs.filter((x) => x !== null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

export function computeMetrics(changes, timesOf = commitTimes) {
  const rows = changes.map((c) => {
    const t = (kind) => (c[kind] ? timesOf(c[kind].path) : []);
    const intentT = t('intent');
    const specT = t('spec');
    const planT = t('plan');
    const firstSpec = specT[0];
    const firstPlan = planT[0];
    return {
      id: c.id,
      intentStatus: c.intent?.meta.status ?? null,
      // Stage 2 leading: intent.md commit -> spec.md commit.
      intentToSpecHours: hours(intentT[0], firstSpec),
      // Stage 3: spec.md -> plan.md.
      specToPlanHours: hours(firstSpec, firstPlan),
      // Stage 1 lagging: intent changes after the first spec commit.
      intentReworkAfterSpec: firstSpec ? intentT.filter((d) => d > firstSpec).length : null,
      // Stage 2 lagging: spec changes after the first plan commit.
      specReworkAfterPlan: firstPlan ? specT.filter((d) => d > firstPlan).length : null,
    };
  });
  const decided = rows.filter((r) => ['accepted', 'rejected'].includes(r.intentStatus));
  return {
    changes: rows,
    summary: {
      changes: rows.length,
      // Stage 1 lagging: share of intents the product owner accepts rather than closes.
      intentSurvivalRate: decided.length ? decided.filter((r) => r.intentStatus === 'accepted').length / decided.length : null,
      medianIntentToSpecHours: median(rows.map((r) => r.intentToSpecHours)),
      medianSpecToPlanHours: median(rows.map((r) => r.specToPlanHours)),
      // CLAUDE.md play leading indicator: corrections land in git history.
      claudeMdRevisions: commitCount('CLAUDE.md'),
      reviewPolicyRevisions: commitCount('REVIEW.md'),
      skillRevisions: commitCount('.claude/skills'),
      hookRevisions: commitCount('.claude/hooks'),
    },
  };
}

if (process.argv[1]?.endsWith('sdlc-metrics.mjs')) {
  const m = computeMetrics(listChanges());
  if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(m, null, 2)}\n`);
  } else {
    const f = (v) => (v === null || v === undefined ? '-' : String(v));
    const lines = [
      '# SDLC metrics (from git history)',
      '',
      '| Change | Intent | Intent->spec (h) | Spec->plan (h) | Intent rework after spec | Spec rework after plan |',
      '|---|---|---|---|---|---|',
      ...m.changes.map((r) => `| ${r.id} | ${f(r.intentStatus)} | ${f(r.intentToSpecHours)} | ${f(r.specToPlanHours)} | ${f(r.intentReworkAfterSpec)} | ${f(r.specReworkAfterPlan)} |`),
      '',
      ...Object.entries(m.summary).map(([k, v]) => `- **${k}**: ${f(v)}`),
      '',
    ];
    process.stdout.write(lines.join('\n'));
  }
}
