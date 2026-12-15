// Stage 5 and 6 machinery: deploy tiers, the MCP surface, detection and the confidence gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detect } from '../../monitoring/detect.mjs';
import { renderIntent, confidenceGate, extractJson } from '../../monitoring/respond.mjs';

const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-'));
process.env.DEPLOY_STATE_DIR = stateDir;
const { deploy, status, rollback } = await import('../deploy.mjs');
const { handle } = await import('../../mcp/deploy-server.mjs');

test('staging deploys freely and rolls back in one command', async () => {
  await deploy({ env: 'staging', version: 'v1', approval: '' });
  await deploy({ env: 'staging', version: 'v2', approval: '' });
  assert.equal(status({ env: 'staging' }).current, 'v2');
  const r = await rollback({ env: 'staging', approval: '' });
  assert.deepEqual([r.from, r.current], ['v2', 'v1']);
});

test('production refuses without a release authorization and audits the refusal', async () => {
  await assert.rejects(deploy({ env: 'production', version: 'v1', approval: '' }), /release authorization/);
  await deploy({ env: 'production', version: 'v1', approval: 'r.mehta' });
  const audit = fs.readFileSync(path.join(stateDir, 'audit.log'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(audit.some((a) => a.env === 'production' && a.verdict === 'blocked'));
  assert.ok(audit.some((a) => a.env === 'production' && a.verdict === 'allowed' && a.approval === 'r.mehta'));
});

test('MCP: production is not a tool the agent can reach', async () => {
  const list = await handle({ method: 'tools/list' });
  assert.deepEqual(list.tools.map((t) => t.name).sort(), ['deploy', 'rollback', 'status']);
  assert.ok(!list.tools[0].inputSchema.properties.env.enum.includes('production'));
  const r = await handle({ method: 'tools/call', params: { name: 'rollback', arguments: { env: 'production' } } });
  assert.equal(r.isError, true);
});

const flat = (n, v = 10) => Array.from({ length: n }, (_, i) => v + (i % 2 ? 0.5 : -0.5));

test('detection: a spike is 3 sigma (WE1)', () => {
  const r = detect([...flat(40), 30], { window: 30, direction: 'up' });
  assert.equal(r.tier, '3sigma');
  assert.ok(r.rules.includes('WE1'));
});

test('detection: slow drift is caught without any spike (WE4)', () => {
  const r = detect([...flat(40), ...Array(8).fill(10.6)], { window: 30, direction: 'up' });
  assert.equal(r.breached, true);
  assert.ok(r.rules.includes('WE4'));
  assert.ok(!r.rules.includes('WE1'));
});

test('detection: an improvement is not an incident when only "up" is bad', () => {
  assert.equal(detect([...flat(40), 0], { window: 30, direction: 'up' }).breached, false);
});

test('detection: a quiet series breaches nothing', () => {
  assert.equal(detect(flat(50), { window: 30 }).breached, false);
});

test('the agent finding is rendered as a valid Stage 1 intent, and unapproved routes escalate', () => {
  const id = '2026-06-12-ci-test-failure-rate-anomaly';
  const breach = { tier: '3sigma', rules: ['WE1'], latest: 0.14, mean: 0.04, sd: 0.005, z: 19.3 };
  const finding = extractJson('Here you go:\n```json\n{"title":"Flaky payments test","problem":"Failures doubled after a fixture change.","evidence":["run 123"],"proposedOutcome":"Quarantine and fix.","affected":["CI"],"constraints":["No test deletion"],"openQuestions":["Is it the fixture?"],"route":"pull_request"}\n```');
  const intentText = renderIntent({ id, metric: 'ci_test_failure_rate', breach, finding, route: 'pull_request' });
  assert.deepEqual(confidenceGate({ id, intentText, route: 'pull_request', allowedRoutes: ['pull_request'] }), []);
  assert.ok(confidenceGate({ id, intentText, route: 'runbook:drop-db', allowedRoutes: ['pull_request'] }).some((p) => /not pre-approved/.test(p)));
});
