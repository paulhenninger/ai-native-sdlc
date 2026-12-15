#!/usr/bin/env node
// `npm run lint`: zero warnings is the bar. Pass file paths to lint only those
// (the PostToolUse hook does this after each edit); with no arguments, lints the repo.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const RULES = [
  { id: 'no-console-log', applies: (f) => f.startsWith('src/'), re: /\bconsole\.log\(/, msg: 'use process.stdout/stderr or a logger, never console.log in src/' },
  { id: 'eqeqeq', applies: (f) => f.startsWith('src/'), re: /[^=!<>]==[^=]|!=[^=]/, msg: 'use === and !==' },
  { id: 'no-only', applies: (f) => f.startsWith('test/'), re: /\b(it|test|describe)\.only\(/, msg: 'remove .only before committing' },
  { id: 'no-skip', applies: (f) => f.startsWith('test/'), re: /\b(it|test|describe)\.skip\(|\{\s*skip:\s*true/, msg: 'never skip a test; fix the code (CLAUDE.md)' },
  { id: 'no-pii-log', applies: (f) => f.startsWith('src/'), re: /(stderr|stdout)\.write\([^)]*(customerId|email|name)\b/, msg: 'PII must never reach logs (secure-api-review)' },
];

const SKIP_DIRS = new Set(['node_modules', '.git', '.deploy', '.work']);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (SKIP_DIRS.has(e.name)) return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const norm = (f) => path.relative(process.cwd(), path.resolve(f)).replaceAll('\\', '/');
const args = process.argv.slice(2);
const files = (args.length ? args : walk('.')).map(norm).filter((f) => /\.(mjs|js|json)$/.test(f) && fs.existsSync(f));

const findings = [];
for (const f of files) {
  if (f.endsWith('.json')) {
    try {
      JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch (e) {
      findings.push(`${f}: invalid JSON: ${e.message}`);
    }
    continue;
  }
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    findings.push(`${f}: syntax: ${String(e.stderr).split('\n').find(Boolean)}`);
    continue;
  }
  const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*)/.test(line)) return;
    for (const r of RULES) if (r.applies(f) && r.re.test(line)) findings.push(`${f}:${i + 1} ${r.id}: ${r.msg}`);
  });
}

for (const x of findings) process.stderr.write(`${x}\n`);
if (findings.length) {
  process.stderr.write(`Lint: ${findings.length} warning(s)\n`);
  process.exit(1);
}
process.stdout.write(`Lint: 0 warnings (${files.length} files)\n`);
