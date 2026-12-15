#!/usr/bin/env node
// PreToolUse (Edit|Write|MultiEdit): keep credentials out of the diff.
import { readEvent, relPath, incomingText, block, allow } from './lib.mjs';

export const PATTERNS = [
  { name: 'AWS access key id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'private key', re: /-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { name: 'GitHub token', re: /\b(ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{20,}\b/ },
  { name: 'Anthropic API key', re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { name: 'Slack token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'hard-coded secret', re: /\b(api[_-]?key|secret|password|passwd|token)\s*[:=]\s*['"][^'"\s]{12,}['"]/i },
];

export function findSecrets(text) {
  return PATTERNS.filter((p) => p.re.test(text)).map((p) => p.name);
}

if (process.argv[1]?.endsWith('secret-scan.mjs')) {
  const event = readEvent();
  const hits = findSecrets(incomingText(event.tool_input));
  if (hits.length) {
    block(
      `Blocked write to ${relPath(event.tool_input?.file_path)}: it looks like it contains a ${hits.join(', ')}. ` +
        'Read credentials from the environment or the secret store; never commit them.',
    );
  }
  allow();
}
