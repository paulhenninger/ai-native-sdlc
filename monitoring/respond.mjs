#!/usr/bin/env node
// Stage 6 response: closing the loop. Runs headless with no person in the invocation path.
//
//   tier 1sigma -> log only (monitoring/log/<date>.jsonl)
//   tier 2sigma -> Claude diagnoses READ-ONLY; its finding is written as intent.md
//   tier 3sigma -> as 2sigma, and Claude may choose ONE pre-approved route:
//                  a PR into the review gate, or a runbook listed in bands.json
//
// Claude never writes the artifact itself: it returns structured findings and this script
// renders intent.md in the Stage 1 format, so the output always has the shape the next stage
// reads. A confidence gate (deterministic checks, optionally an adversarial reviewer agent)
// decides whether the result continues or is escalated to a human.
//
//   node monitoring/respond.mjs                 # live
//   node monitoring/respond.mjs --dry-run       # print what would happen, write nothing
//   node monitoring/respond.mjs --adversarial   # add the confidence-gate agent pass
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { detectAll, loadBands, readSeries } from './detect.mjs';
import { parseArtifact, validateChange } from '../scripts/lib/artifacts.mjs';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const ADVERSARIAL = args.includes('--adversarial');
const today = new Date().toISOString().slice(0, 10);

function log(entry) {
  if (DRY) return;
  fs.mkdirSync('monitoring/log', { recursive: true });
  fs.appendFileSync(`monitoring/log/${today}.jsonl`, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
}

function claude(prompt, allowedTools) {
  const r = spawnSync('claude', ['-p', prompt, '--allowedTools', allowedTools, '--output-format', 'json'], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) throw new Error(`claude exited ${r.status}: ${r.stderr?.slice(0, 500)}`);
  const envelope = JSON.parse(r.stdout);
  return envelope.result ?? '';
}

/** Pulls the first JSON object out of a model reply (fenced or bare). */
export function extractJson(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const candidate = fenced ? fenced[1] : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  return JSON.parse(candidate);
}

export function renderIntent({ id, metric, breach, finding, route }) {
  const list = (v) => (Array.isArray(v) ? v.map((x) => `- ${x}`).join('\n') : String(v ?? '').trim() || '- None');
  return `---
id: ${id}
status: draft
author: monitor-agent (on behalf of ${finding.owner ?? 'the service owner'})
source: control-band breach
metric: ${metric}
tier: ${breach.tier}
rules: ${breach.rules.join(', ')}
route: ${route ?? 'none'}
---
# Intent: ${finding.title ?? `${metric} breached its ${breach.tier} band`}

## Problem
${String(finding.problem ?? '').trim()}

Evidence: latest ${breach.latest} against a baseline mean of ${breach.mean.toFixed(4)} (sd ${breach.sd.toFixed(4)}, z = ${breach.z}); rules fired: ${breach.rules.join(', ')}.
${list(finding.evidence)}

## Proposed outcome
${String(finding.proposedOutcome ?? '').trim()}

## Affected users and systems
${list(finding.affected)}

## Constraints
${list(finding.constraints)}

## Open questions
${list(finding.openQuestions)}
`;
}

/** Deterministic confidence gate. Returns problems; any problem escalates to a human. */
export function confidenceGate({ id, intentText, route, allowedRoutes }) {
  const problems = validateChange({ id, intent: { path: 'intent.md', ...parseArtifact(intentText) } });
  if (route && route !== 'none' && !allowedRoutes.includes(route)) problems.push(`route "${route}" is not pre-approved for this tier`);
  if (/\bTODO\b|\bTBD\b/.test(intentText)) problems.push('finding contains placeholders');
  return problems;
}

function diagnosisPrompt(metric, cfg, breach, series, routes) {
  return [
    `You are the on-call diagnosis agent. The deterministic monitor says "${metric}" breached its ${breach.tier} control band.`,
    `Rules fired: ${breach.rules.join(', ')}. Latest value ${breach.latest}; baseline mean ${breach.mean}, sd ${breach.sd}.`,
    `Recent series (oldest first): ${JSON.stringify(series.slice(-20))}`,
    `Service owner: ${cfg.owner}. Read CLAUDE.md and lessons/ first; earlier incidents may explain this one.`,
    'Investigate with the read-only tools you have. Do not change anything.',
    routes.length
      ? `You may recommend exactly one route from this list, or "none": ${JSON.stringify(routes)}. Recommend a runbook only if the evidence clearly points at the last deploy.`
      : 'You may not recommend any action; diagnose only (route must be "none").',
    'Reply with ONLY a JSON object with these keys:',
    '{"title": string, "problem": string, "evidence": string[], "proposedOutcome": string, "affected": string[],',
    ' "constraints": string[], "openQuestions": string[], "route": string, "routeReason": string, "confidence": "low"|"medium"|"high"}',
  ].join('\n');
}

async function main() {
  const bands = loadBands();
  const results = await detectAll(bands);
  const actions = [];

  for (const breach of results) {
    if (!breach.breached) continue;
    const cfg = bands.metrics.find((m) => m.metric === breach.metric);
    const tier = cfg.tiers[breach.tier] ?? { action: 'log' };
    log({ metric: breach.metric, tier: breach.tier, rules: breach.rules, latest: breach.latest, action: tier.action });

    if (tier.action === 'log') {
      actions.push({ metric: breach.metric, action: 'log' });
      continue;
    }

    const routes = tier.action === 'propose' ? tier.routes ?? [] : [];
    const series = await readSeries(cfg.source);
    const prompt = diagnosisPrompt(breach.metric, cfg, breach, series, routes);
    const id = `${today}-${breach.metric.replace(/_/g, '-')}-anomaly`;

    if (DRY) {
      actions.push({ metric: breach.metric, action: tier.action, wouldRun: `claude -p <prompt> --allowedTools "${tier.tools}"`, wouldWrite: `changes/${id}/intent.md`, routes });
      continue;
    }

    const finding = { owner: cfg.owner, ...extractJson(claude(prompt, tier.tools)) };
    let route = routes.length ? finding.route ?? 'none' : 'none';
    let intentText = renderIntent({ id, metric: breach.metric, breach, finding, route });
    const problems = confidenceGate({ id, intentText, route, allowedRoutes: routes });

    if (ADVERSARIAL && !problems.length && route !== 'none') {
      const verdict = extractJson(
        claude(
          `Act as the confidence-gate agent defined in .claude/agents/confidence-gate.md. Review this proposed finding and route adversarially:\n\n${intentText}\n\nReply with ONLY {"verdict": "continue"|"escalate", "reason": string}.`,
          'Read,Grep,Glob',
        ),
      );
      if (verdict.verdict !== 'continue') problems.push(`adversarial reviewer escalated: ${verdict.reason}`);
    }
    if (problems.length || finding.confidence === 'low') {
      route = 'none';
      intentText = renderIntent({ id, metric: breach.metric, breach, finding: { ...finding, openQuestions: [...(finding.openQuestions ?? []), ...problems.map((p) => `Escalated: ${p}`)] }, route });
    }

    fs.mkdirSync(path.join('changes', id), { recursive: true });
    fs.writeFileSync(path.join('changes', id, 'intent.md'), intentText);
    const action = { metric: breach.metric, action: tier.action, intent: `changes/${id}/intent.md`, route, escalated: problems.length > 0 };

    if (route.startsWith('runbook:')) {
      const rb = bands.runbooks[route.slice('runbook:'.length)];
      const r = spawnSync(rb.command[0], rb.command.slice(1), { encoding: 'utf8' });
      action.runbook = { command: rb.command.join(' '), status: r.status, output: (r.stdout || r.stderr).trim() };
    }
    log({ metric: breach.metric, ...action });
    actions.push(action);
  }

  const summary = JSON.stringify({ at: new Date().toISOString(), dryRun: DRY, actions }, null, 2);
  process.stdout.write(`${summary}\n`);
  if (process.env.GITHUB_OUTPUT && !DRY) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `intents=${actions.filter((a) => a.intent).map((a) => a.intent).join(' ')}\n`);
  }
}

if (process.argv[1]?.endsWith('respond.mjs')) {
  main().catch((e) => {
    process.stderr.write(`${e.stack ?? e.message}\n`);
    process.exit(1);
  });
}
