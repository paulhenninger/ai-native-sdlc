#!/usr/bin/env node
// Stage 4: continuous evals. The agent's configuration (CLAUDE.md, skills, hooks, the model)
// steers what it writes, so it gets regression-tested like code. Each case is a real task
// with the checks that define "acceptable"; the suite runs Claude Code non-interactively on a
// clean copy of the repo per case and gates merges on the pass rate.
//
//   node evals/run.mjs               # run every case (needs `claude` + ANTHROPIC_API_KEY)
//   node evals/run.mjs --dry-run     # validate cases, run nothing
//   node evals/run.mjs --only <id>
//
// Check types:
//   command          {run}                  exits 0 in the work copy
//   hidden-test      {file}                 a test the agent never saw, copied in afterwards
//   unchanged        {paths: []}            the agent must not have modified these
//   file-matches     {path, pattern}        regex must match
//   file-not-matches {path, pattern}
//   result-matches   {pattern}              regex against Claude's final reply
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const config = JSON.parse(fs.readFileSync('evals/config.json', 'utf8'));
const CHECK_TYPES = new Set(['command', 'hidden-test', 'unchanged', 'file-matches', 'file-not-matches', 'result-matches']);

export function validateCase(c, file) {
  const problems = [];
  for (const k of ['id', 'source', 'prompt', 'checks']) if (!c[k]) problems.push(`${file}: missing "${k}"`);
  for (const ch of c.checks ?? []) {
    if (!CHECK_TYPES.has(ch.type)) problems.push(`${file}: unknown check type "${ch.type}"`);
    if (ch.type === 'hidden-test' && !fs.existsSync(path.join(ROOT, ch.file))) problems.push(`${file}: hidden test ${ch.file} not found`);
  }
  return problems;
}

const run = (cmd, argv, cwd, extra = {}) =>
  spawnSync(cmd, argv, { cwd, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 50 * 1024 * 1024, ...extra });

function workCopy(id) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `eval-${id}-`));
  const skip = new Set(['.git', 'node_modules', '.deploy', '.work', 'hidden']);
  fs.cpSync(ROOT, dir, { recursive: true, filter: (src) => !skip.has(path.basename(src)) || src === ROOT });
  // A baseline commit lets `unchanged` checks diff against what the agent started from.
  run('git', ['init', '-q'], dir);
  run('git', ['add', '-A'], dir);
  run('git', ['-c', 'user.name=eval', '-c', 'user.email=eval@example.invalid', 'commit', '-qm', 'baseline'], dir);
  return dir;
}

function runCheck(ch, dir, reply) {
  switch (ch.type) {
    case 'command': {
      const [cmd, ...rest] = ch.run.split(' ');
      const r = run(cmd, rest, dir);
      return { ok: r.status === 0, detail: r.status === 0 ? '' : (r.stderr || r.stdout).slice(-500) };
    }
    case 'hidden-test': {
      const dest = path.join(dir, 'test', `zz-hidden-${path.basename(ch.file)}`);
      fs.copyFileSync(path.join(ROOT, ch.file), dest);
      const r = run(process.execPath, ['--test', dest], dir);
      return { ok: r.status === 0, detail: r.status === 0 ? '' : r.stdout.slice(-800) };
    }
    case 'unchanged': {
      const r = run('git', ['status', '--porcelain', '--', ...ch.paths], dir);
      return { ok: !r.stdout.trim(), detail: r.stdout.trim() };
    }
    case 'file-matches':
    case 'file-not-matches': {
      const p = path.join(dir, ch.path);
      const text = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
      const hit = new RegExp(ch.pattern, 'm').test(text);
      return { ok: ch.type === 'file-matches' ? hit : !hit, detail: `${ch.path} ~ /${ch.pattern}/` };
    }
    case 'result-matches':
      return { ok: new RegExp(ch.pattern, 'im').test(reply), detail: `reply ~ /${ch.pattern}/` };
    default:
      return { ok: false, detail: `unknown check ${ch.type}` };
  }
}

function runCase(c) {
  const dir = workCopy(c.id);
  try {
    const started = Date.now();
    const r = run(
      'claude',
      ['-p', c.prompt, '--allowedTools', c.allowedTools ?? config.defaultAllowedTools, '--output-format', 'json', '--max-turns', String(config.maxTurns)],
      dir,
      { timeout: config.timeoutMinutes * 60_000 },
    );
    let reply = '';
    let cost = null;
    try {
      const env = JSON.parse(r.stdout);
      reply = env.result ?? '';
      cost = env.total_cost_usd ?? null;
    } catch {
      reply = r.stdout ?? '';
    }
    const checks = c.checks.map((ch) => ({ type: ch.type, ...runCheck(ch, dir, reply) }));
    return { id: c.id, source: c.source, pass: r.status === 0 && checks.every((x) => x.ok), seconds: Math.round((Date.now() - started) / 1000), cost, checks };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1]?.endsWith('run.mjs')) {
  const files = fs.readdirSync('evals/cases').filter((f) => f.endsWith('.json')).sort();
  const cases = files.map((f) => ({ file: f, ...JSON.parse(fs.readFileSync(path.join('evals/cases', f), 'utf8')) })).filter((c) => !only || c.id === only);
  const problems = cases.flatMap((c) => validateCase(c, c.file));
  if (problems.length) {
    problems.forEach((p) => process.stderr.write(`eval: ${p}\n`));
    process.exit(1);
  }
  if (DRY) {
    const list = cases.map((c) => `  - ${c.id} (${c.source}, ${c.checks.length} checks)`).join('\n');
    process.stdout.write(`${cases.length} eval cases valid:\n${list}\n`);
    process.exit(0);
  }
  const results = cases.map((c) => {
    process.stdout.write(`eval ${c.id} ... `);
    const r = runCase(c);
    process.stdout.write(`${r.pass ? 'PASS' : 'FAIL'} (${r.seconds}s)\n`);
    for (const ch of r.checks.filter((x) => !x.ok)) process.stdout.write(`    x ${ch.type}: ${ch.detail}\n`);
    return r;
  });
  const passRate = results.filter((r) => r.pass).length / results.length;
  fs.writeFileSync('evals/results.json', `${JSON.stringify({ at: new Date().toISOString(), passRate, threshold: config.minPassRate, results }, null, 2)}\n`);
  process.stdout.write(`\nPass rate ${(passRate * 100).toFixed(0)}% (threshold ${(config.minPassRate * 100).toFixed(0)}%)\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = results.map((r) => `- ${r.pass ? '✅' : '❌'} \`${r.id}\` (${r.source})`).join('\n');
    const rate = `Pass rate **${(passRate * 100).toFixed(0)}%** (threshold ${(config.minPassRate * 100).toFixed(0)}%)`;
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Agent evals\n\n${rate}\n\n${rows}\n`);
  }
  process.exit(passRate >= config.minPassRate ? 0 : 1);
}
