#!/usr/bin/env node
// PreToolUse (Edit|Write|MultiEdit): while a fix task is active, tests are read-only.
// A test that existed before the fix, and that the agent could not rewrite, is proof
// the bug is gone. Fix mode is switched on by /fix-bug after the failing test is committed.
import fs from 'node:fs';
import path from 'node:path';
import { readEvent, relPath, block, allow, projectDir } from './lib.mjs';

export const isTestFile = (f) => /^test\//.test(f) || /\.test\.m?[jt]s$/.test(f) || /^evals\/cases\//.test(f);

if (process.argv[1]?.endsWith('test-file-guard.mjs')) {
  const event = readEvent();
  const file = relPath(event.tool_input?.file_path);
  const marker = path.join(projectDir(), '.claude', 'state', 'fix-task.json');
  if (fs.existsSync(marker) && isTestFile(file)) {
    block(
      `Blocked edit to ${file}: a fix task is active, so tests are read-only. ` +
        'Fix the code, not the test. If the test itself is wrong, stop and tell the engineer ' +
        '(they can run `npm run fix-mode -- off`).',
    );
  }
  allow();
}
