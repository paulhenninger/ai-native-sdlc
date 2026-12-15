---
description: Stage 5 · Deploy. Drive a PR Claude opened to green; it then waits only on code owner approval.
argument-hint: [PR number]
---
For PR $ARGUMENTS (or the current branch's PR):

1. `gh pr view --json reviewDecision,statusCheckRollup,reviewThreads` and `gh pr checks`.
2. For each failing check: read the log (`gh run view --log-failed`), fix the cause (not the
   check), run `npm run verify` locally.
3. For each unresolved review comment: address it, or reply explaining why not. Findings the PR
   review flagged twice go into CLAUDE.md as part of the fix.
4. Keep plan.md in sync with any change of course, in the same commit.
5. Push the branch (never main, never force) and repeat until every check is green and every
   thread is resolved.

Stop there. Approval and merge belong to a human code owner; never approve or merge.
