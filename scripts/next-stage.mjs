#!/usr/bin/env node
// "Each accepted artifact fires the next gate." Lists which changes are waiting on which stage,
// so a trigger (or a person) knows what to run next.
//
//   node scripts/next-stage.mjs                 # human-readable
//   node scripts/next-stage.mjs --needs spec    # ids only, one per line (for CI loops)
import { listChanges } from './lib/artifacts.mjs';

export function nextStage(c) {
  const intent = c.intent?.meta.status;
  if (!c.intent) return { needs: 'intent', who: 'originator' };
  if (intent === 'draft') return { needs: 'intent-review', who: 'product owner' };
  if (intent === 'rejected') return { needs: 'none', who: '-' };
  if (!c.spec) return { needs: 'spec', who: 'agent (spec-from-intent.yml)' };
  if (c.spec.meta.status === 'draft') return { needs: 'spec-review', who: 'product owner + policy owners' };
  if (c.spec.meta.status === 'rejected') return { needs: 'none', who: '-' };
  if (!c.plan) return { needs: 'plan', who: 'engineer in plan mode (/plan)' };
  const plan = c.plan.meta.status;
  if (plan === 'draft') return { needs: 'plan-review', who: 'engineer / tech lead' };
  if (plan === 'approved' || plan === 'in-progress') return { needs: 'build', who: 'engineer + agent' };
  return { needs: 'none', who: '-' };
}

if (process.argv[1]?.endsWith('next-stage.mjs')) {
  const i = process.argv.indexOf('--needs');
  const rows = listChanges().map((c) => ({ id: c.id, ...nextStage(c) }));
  if (i >= 0) {
    const want = process.argv[i + 1];
    process.stdout.write(rows.filter((r) => r.needs === want).map((r) => `${r.id}\n`).join(''));
  } else {
    for (const r of rows) process.stdout.write(`${r.id.padEnd(50)} ${r.needs.padEnd(14)} ${r.who}\n`);
  }
}
