#!/usr/bin/env node
// Stage 5 deployment adapter: deploy, status and rollback, per environment.
// The agent may act up to the production gate and cannot pass it.
//
//   node scripts/deploy.mjs deploy   --env staging --version <sha>
//   node scripts/deploy.mjs status   --env staging
//   node scripts/deploy.mjs rollback --env staging          # the most-rehearsed path
//
// This file records releases in .deploy/<env>.json so the whole loop runs locally.
// Replace `applyRelease` with your real target (Kubernetes, ECS, a PaaS...) and keep
// everything else: the tiers, the audit log and the single-command rollback.
import fs from 'node:fs';
import path from 'node:path';

export const ENVIRONMENTS = {
  dev: { autonomy: 'free' },
  staging: { autonomy: 'free', note: 'rollback is rehearsed here' },
  production: { autonomy: 'gated', note: 'needs RELEASE_APPROVAL naming the release manager' },
};

const STATE_DIR = process.env.DEPLOY_STATE_DIR ?? '.deploy';

function load(env) {
  const p = path.join(STATE_DIR, `${env}.json`);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : { history: [] };
}

function save(env, state) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(path.join(STATE_DIR, `${env}.json`), `${JSON.stringify(state, null, 2)}\n`);
}

function audit(entry) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.appendFileSync(path.join(STATE_DIR, 'audit.log'), `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
}

function gate(env, action, approval) {
  if (!ENVIRONMENTS[env]) throw new Error(`Unknown environment "${env}". Known: ${Object.keys(ENVIRONMENTS).join(', ')}`);
  if (ENVIRONMENTS[env].autonomy === 'gated' && !approval) {
    audit({ env, action, verdict: 'blocked', reason: 'no release authorization' });
    throw new Error(`Production ${action} needs a release authorization: set RELEASE_APPROVAL to the approving release manager.`);
  }
}

// The seam: the one function to replace with a real deployment target.
async function applyRelease(_env, _version) {
  // Stand-in: the state file written by deploy() is the whole "deployment" here.
  // Replace this body with the call that ships `_version` to `_env`.
}

export async function deploy({ env, version, actor = process.env.DEPLOY_ACTOR ?? 'unknown', approval = process.env.RELEASE_APPROVAL }) {
  if (!version) throw new Error('deploy needs --version');
  gate(env, 'deploy', approval);
  await applyRelease(env, version);
  const state = load(env);
  state.history.push({ version, at: new Date().toISOString(), actor, approval: approval ?? null });
  save(env, state);
  audit({ env, action: 'deploy', version, actor, approval: approval ?? null, verdict: 'allowed' });
  return { env, current: version };
}

export function status({ env }) {
  if (!ENVIRONMENTS[env]) throw new Error(`Unknown environment "${env}"`);
  const { history } = load(env);
  return { env, current: history.at(-1)?.version ?? null, previous: history.at(-2)?.version ?? null, releases: history.length };
}

export async function rollback({ env, actor = process.env.DEPLOY_ACTOR ?? 'unknown', approval = process.env.RELEASE_APPROVAL }) {
  gate(env, 'rollback', approval);
  const state = load(env);
  if (state.history.length < 2) throw new Error(`Nothing to roll back to in ${env}`);
  const from = state.history.pop().version;
  const to = state.history.at(-1).version;
  await applyRelease(env, to);
  save(env, state);
  audit({ env, action: 'rollback', from, to, actor, approval: approval ?? null, verdict: 'allowed' });
  return { env, from, current: to };
}

if (process.argv[1]?.endsWith('deploy.mjs')) {
  const [cmd, ...rest] = process.argv.slice(2);
  const opt = (name) => {
    const i = rest.indexOf(`--${name}`);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  const env = opt('env');
  const actions = { deploy: () => deploy({ env, version: opt('version') }), status: () => status({ env }), rollback: () => rollback({ env }) };
  if (!actions[cmd] || !env) {
    process.stderr.write('usage: deploy.mjs <deploy|status|rollback> --env <dev|staging|production> [--version <sha>]\n');
    process.exit(64);
  }
  try {
    process.stdout.write(`${JSON.stringify(await actions[cmd]())}\n`);
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
  }
}
