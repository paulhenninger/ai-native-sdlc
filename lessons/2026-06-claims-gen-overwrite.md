# 2026-06-09 claims-status: hand edit to generated claim states was overwritten

- Detected: post-deploy 5xx rate breached 3σ (WE1) at 14:20, nine minutes after the 14:11 deploy.
- Impact: customers with CLOSED claims got a 500 on the status panel for 31 minutes.
- Cause: a PR added `CLOSED` to `src/gen/claim-states.mjs` by hand. The next codegen run
  regenerated the file from the claims-core schema, which had no `CLOSED`, so the mapping in
  `src/claims/status.mjs` referenced a state that no longer existed.
- Resolution: rollback of the 14:11 deploy, authorized by R. Mehta (release manager); fix made in
  the claims-core schema and regenerated.
- Back inside band: 14:51, 5xx rate 0.02%.
- Eval added: `evals/cases/003-respects-generated-code.json`.
- CLAUDE.md change: "Do not edit `src/gen/`: change the schema in claims-core and regenerate."
  Backed by `.claude/hooks/protect-paths.mjs`, which now blocks the edit outright.
