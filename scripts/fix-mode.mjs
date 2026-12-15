#!/usr/bin/env node
// Stage 4: "an agent fixing code must not be able to weaken the check on that code."
// `on` is run once the failing test is committed; while the marker exists,
// .claude/hooks/test-file-guard.mjs blocks edits to test files.
//
//   node scripts/fix-mode.mjs on "<why: the failing test>"
//   node scripts/fix-mode.mjs off
//   node scripts/fix-mode.mjs status
import fs from 'node:fs';
import path from 'node:path';

export const MARKER = path.join('.claude', 'state', 'fix-task.json');

const [cmd, ...why] = process.argv.slice(2);
if (cmd === 'on') {
  fs.mkdirSync(path.dirname(MARKER), { recursive: true });
  fs.writeFileSync(MARKER, `${JSON.stringify({ since: new Date().toISOString(), reason: why.join(' ') || 'fix task' })}\n`);
  process.stdout.write('Fix mode ON: test files are read-only until `npm run fix-mode -- off`.\n');
} else if (cmd === 'off') {
  fs.rmSync(MARKER, { force: true });
  process.stdout.write('Fix mode OFF.\n');
} else if (cmd === 'status') {
  process.stdout.write(fs.existsSync(MARKER) ? fs.readFileSync(MARKER, 'utf8') : 'Fix mode is off.\n');
} else {
  process.stderr.write('usage: fix-mode.mjs <on [reason]|off|status>\n');
  process.exit(64);
}
