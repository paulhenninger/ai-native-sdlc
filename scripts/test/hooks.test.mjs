// The hooks are controls; a control nobody tests is a control nobody knows holds.
// These drive the real hook scripts with the JSON Claude Code sends on stdin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { decide as pathDecision } from '../../.claude/hooks/protect-paths.mjs';
import { decide as gateDecision } from '../../.claude/hooks/production-gate.mjs';
import { findSecrets } from '../../.claude/hooks/secret-scan.mjs';

const hook = (name, event, env = {}) =>
  spawnSync(process.execPath, [path.join('.claude', 'hooks', name)], {
    input: JSON.stringify(event),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: env.CLAUDE_PROJECT_DIR ?? process.cwd(), RELEASE_APPROVAL: '', ...env },
  });

test('generated code is blocked, guardrails ask, ordinary code is allowed', () => {
  assert.equal(pathDecision('src/gen/claim-states.mjs').verdict, 'block');
  assert.equal(pathDecision('.claude/settings.json').verdict, 'ask');
  assert.equal(pathDecision('.claude/hooks/lib.mjs').verdict, 'ask');
  assert.equal(pathDecision('src/claims/status.mjs').verdict, 'allow');
  assert.equal(pathDecision('migrations/001.sql', {}).verdict, 'block');
  assert.equal(pathDecision('migrations/001.sql', { CHANGE_TICKET: 'CHG-1' }).verdict, 'allow');
});

test('protect-paths blocks with exit 2 and explains itself', () => {
  const r = hook('protect-paths.mjs', { tool_name: 'Edit', tool_input: { file_path: 'src/gen/claim-states.mjs' } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /generated/);
});

test('protect-paths asks for a guardrail edit', () => {
  const r = hook('protect-paths.mjs', { tool_name: 'Edit', tool_input: { file_path: '.claude/settings.json' } });
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, 'ask');
});

test('the production gate: blocked without authorization, allowed with it', () => {
  const deployProd = { tool_name: 'Bash', tool_input: { command: 'node scripts/deploy.mjs deploy --env production --version abc' } };
  assert.equal(gateDecision(deployProd, {}).verdict, 'block');
  assert.equal(gateDecision(deployProd, { RELEASE_APPROVAL: 'r.mehta' }).verdict, 'allow');
  assert.equal(gateDecision({ tool_name: 'Bash', tool_input: { command: 'node scripts/deploy.mjs deploy --env staging --version abc' } }, {}).verdict, 'allow');
  assert.equal(gateDecision({ tool_name: 'mcp__deploy__rollback', tool_input: { env: 'production' } }, {}).verdict, 'block');
  const r = hook('production-gate.mjs', deployProd);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /release authorization/);
});

test('the agent has no route to push to main', () => {
  assert.equal(gateDecision({ tool_name: 'Bash', tool_input: { command: 'git push origin main' } }, {}).verdict, 'block');
  assert.equal(gateDecision({ tool_name: 'Bash', tool_input: { command: 'git push -u origin feat/x' } }, {}).verdict, 'allow');
  assert.equal(gateDecision({ tool_name: 'Bash', tool_input: { command: 'git push --force origin feat/x' } }, {}).verdict, 'block');
});

test('secrets are kept out of the diff', () => {
  // Built by concatenation so this file does not itself trip the scanner.
  assert.deepEqual(findSecrets('const k = "AKIA' + 'ABCDEFGHIJKLMNOP";'), ['AWS access key id']);
  assert.deepEqual(findSecrets('-----BEGIN ' + 'PRIVATE KEY-----'), ['private key']);
  assert.deepEqual(findSecrets('const key = process.env.API_KEY;'), []);
  const r = hook('secret-scan.mjs', { tool_name: 'Write', tool_input: { file_path: 'src/x.mjs', content: 'password = "' + 'correct-horse-battery"' } });
  assert.equal(r.status, 2);
});

test('fix mode makes test files read-only', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fixmode-'));
  const ev = { tool_name: 'Edit', tool_input: { file_path: path.join(dir, 'test', 'status.test.mjs') } };
  assert.equal(hook('test-file-guard.mjs', ev, { CLAUDE_PROJECT_DIR: dir }).status, 0);
  fs.mkdirSync(path.join(dir, '.claude', 'state'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.claude', 'state', 'fix-task.json'), '{}');
  const r = hook('test-file-guard.mjs', ev, { CLAUDE_PROJECT_DIR: dir });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Fix the code, not the test/);
  const src = { tool_name: 'Edit', tool_input: { file_path: path.join(dir, 'src', 'a.mjs') } };
  assert.equal(hook('test-file-guard.mjs', src, { CLAUDE_PROJECT_DIR: dir }).status, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('settings.json wires every hook script that exists', () => {
  const settings = fs.readFileSync('.claude/settings.json', 'utf8');
  for (const f of fs.readdirSync('.claude/hooks').filter((x) => x !== 'lib.mjs')) {
    assert.ok(settings.includes(f), `${f} is not referenced by .claude/settings.json`);
  }
});
