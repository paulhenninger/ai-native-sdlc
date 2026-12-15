#!/usr/bin/env node
// Stage 3: "When implementation departs from the plan, update plan.md in the same commit."
// Every changed source/test file must be named in the "Files that change" section of a plan
// whose status is approved or in-progress. Used by .githooks/pre-commit (staged files) and
// CI (files changed against the base branch).
//
//   node scripts/check-plan-sync.mjs --staged
//   node scripts/check-plan-sync.mjs --base origin/main
import { execFileSync } from 'node:child_process';
import { listChanges, plannedFiles } from './lib/artifacts.mjs';

// Paths that are part of the product and therefore need a plan.
const GOVERNED = [/^src\//, /^test\//];

export function unplannedFiles(changedFiles, changes) {
  const planned = new Set();
  for (const c of changes) {
    if (c.plan && ['approved', 'in-progress'].includes(c.plan.meta.status)) {
      for (const f of plannedFiles(c.plan)) planned.add(f);
    }
  }
  return changedFiles.filter((f) => GOVERNED.some((re) => re.test(f)) && !planned.has(f));
}

function changedFiles(args) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).split('\n').filter(Boolean);
  if (args.includes('--staged')) return git('diff', '--cached', '--name-only', '--diff-filter=ACMR');
  const i = args.indexOf('--base');
  const base = i >= 0 ? args[i + 1] : 'origin/main';
  return git('diff', '--name-only', '--diff-filter=ACMR', `${base}...HEAD`);
}

if (process.argv[1]?.endsWith('check-plan-sync.mjs')) {
  const files = changedFiles(process.argv.slice(2));
  const missing = unplannedFiles(files, listChanges());
  if (missing.length) {
    process.stderr.write(
      'plan-sync: these files changed but no approved/in-progress plan.md names them:\n' +
        missing.map((f) => `  - ${f}\n`).join('') +
        'Update "## Files that change" in the change\'s plan.md in this same commit,\n' +
        'or start a change with /intent if this work has no plan yet.\n',
    );
    process.exit(1);
  }
  process.stdout.write(`plan-sync OK (${files.length} changed files checked)\n`);
}
