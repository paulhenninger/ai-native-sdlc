#!/usr/bin/env node
// Validates the artifact chain for every change: required sections, statuses,
// and the gates (no spec without an accepted intent, no plan without an approved spec).
import { listChanges, validateChange } from './lib/artifacts.mjs';

export function checkAll(root) {
  const changes = listChanges(root);
  return changes.flatMap(validateChange);
}

if (process.argv[1]?.endsWith('check-artifacts.mjs')) {
  const problems = checkAll(process.cwd());
  if (problems.length) {
    for (const p of problems) process.stderr.write(`artifact: ${p}\n`);
    process.exit(1);
  }
  process.stdout.write(`Artifact chain OK (${listChanges().length} changes)\n`);
}
