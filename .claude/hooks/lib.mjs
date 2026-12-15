// Shared helpers for hooks. A hook reads one JSON event on stdin and either:
//   allows  -> exit 0, no output
//   asks    -> prints a PreToolUse "ask" decision (a named person approves)
//   blocks  -> exit 2; stderr goes back to Claude, so a block explains itself
import fs from 'node:fs';
import path from 'node:path';

export function readEvent() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return {};
  }
}

export const projectDir = () => process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

/** Repo-relative, forward-slashed path for a tool's file_path. */
export function relPath(filePath) {
  if (!filePath) return '';
  return path.relative(projectDir(), path.resolve(projectDir(), filePath)).replace(/\\/g, '/');
}

export function block(reason) {
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}

export function ask(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: reason },
    }),
  );
  process.exit(0);
}

export function allow() {
  process.exit(0);
}

/** Text a write/edit tool is about to put into a file. */
export function incomingText(input = {}) {
  if (typeof input.content === 'string') return input.content;
  if (typeof input.new_string === 'string') return input.new_string;
  if (Array.isArray(input.edits)) return input.edits.map((e) => e.new_string ?? '').join('\n');
  return '';
}
