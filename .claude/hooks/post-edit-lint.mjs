#!/usr/bin/env node
// PostToolUse (Edit|Write|MultiEdit): lint only the file that changed, so drift never
// accumulates. Fast and scoped by design; the full suite belongs at commit and PR.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { readEvent, relPath, projectDir } from './lib.mjs';

const event = readEvent();
const file = relPath(event.tool_input?.file_path);
if (/\.(mjs|js|json)$/.test(file)) {
  try {
    execFileSync(process.execPath, [path.join(projectDir(), 'scripts', 'lint.mjs'), file], { cwd: projectDir(), stdio: 'pipe' });
  } catch (e) {
    // exit 2 from PostToolUse feeds stderr back to Claude so it fixes the finding now.
    process.stderr.write(`Lint findings in ${file} (fix before continuing):\n${e.stderr}`);
    process.exit(2);
  }
}
process.exit(0);
