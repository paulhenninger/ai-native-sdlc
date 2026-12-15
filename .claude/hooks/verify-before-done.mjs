#!/usr/bin/env node
// Stop hook: verification is part of "done". If the session changed src/ or test/,
// the build, tests and lint must pass before Claude may report the task complete.
// On failure, exit 2 hands the output back to Claude to fix the code.
import { execFileSync, spawnSync } from 'node:child_process';
import { readEvent, projectDir } from './lib.mjs';

const event = readEvent();
if (event.stop_hook_active) process.exit(0); // already continuing because of this hook

let changed = '';
try {
  changed = execFileSync('git', ['status', '--porcelain', '--', 'src', 'test'], { cwd: projectDir(), encoding: 'utf8' });
} catch {
  process.exit(0);
}
if (!changed.trim()) process.exit(0);

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const r = spawnSync(npm, ['run', 'verify', '--silent'], { cwd: projectDir(), encoding: 'utf8', shell: process.platform === 'win32' });
if (r.status !== 0) {
  process.stderr.write(
    'Not done yet: `npm run verify` (build + test + lint) fails on your changes. ' +
      'Fix the code, not the tests, then report with the passing output.\n' +
      `${(r.stdout ?? '').slice(-3000)}${(r.stderr ?? '').slice(-3000)}`,
  );
  process.exit(2);
}
process.exit(0);
