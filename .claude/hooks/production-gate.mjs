#!/usr/bin/env node
// PreToolUse (Bash|mcp__deploy__.*): the approval gate. The agent may act up to the
// production gate and cannot pass it.
//   - production deploy/rollback: blocked unless RELEASE_APPROVAL names the release manager
//   - staging deploy: allowed (rollback is rehearsed there)
//   - pushing to main: blocked; everything the agent writes arrives as a PR
import { readEvent, block, allow } from './lib.mjs';

export function decide(event, env = process.env) {
  const tool = event.tool_name ?? '';
  const input = event.tool_input ?? {};

  if (tool.startsWith('mcp__deploy__')) {
    if (input.env === 'production' && !env.RELEASE_APPROVAL) {
      return { verdict: 'block', why: 'Production deploys need a release authorization. Prepare the release and ask the release manager to authorize it (RELEASE_APPROVAL).' };
    }
    return { verdict: 'allow' };
  }

  if (tool !== 'Bash') return { verdict: 'allow' };
  const cmd = String(input.command ?? '');

  const touchesProd = /\b(deploy|rollback|release|kubectl|helm|terraform\s+apply)\b/.test(cmd) && /\b(prod|production)\b/.test(cmd);
  if (touchesProd && !env.RELEASE_APPROVAL) {
    return { verdict: 'block', why: 'Production deploys need a release authorization. Prepare the release and ask the release manager to authorize it (RELEASE_APPROVAL).' };
  }
  if (/\bgit\s+push\b/.test(cmd) && /\b(main|master)\b/.test(cmd)) {
    return { verdict: 'block', why: 'The agent has no route to push to main. Push a branch and open a PR; branch protection and a code owner decide.' };
  }
  if (/\bgit\s+push\b.*(--force|-f\b)/.test(cmd)) {
    return { verdict: 'block', why: 'Force-push rewrites shared history. Ask the engineer to do it if it is really needed.' };
  }
  return { verdict: 'allow' };
}

if (process.argv[1]?.endsWith('production-gate.mjs')) {
  const d = decide(readEvent());
  if (d.verdict === 'block') block(d.why);
  allow();
}
