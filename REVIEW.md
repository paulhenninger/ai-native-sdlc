# Review instructions

Owned by the tech lead. Tuned monthly: rate findings, adjust the caps, exclude what CI enforces.

## Passes
Run three passes and tag each finding with its pass:
- **Bugs**: logic errors, broken edge cases, subtle regressions.
- **Security**: injection risks, authentication gaps, ownership leaks (403 vs 404), PII in
  responses, logs or error messages. Apply `.claude/skills/secure-api-review`.
- **Compliance**: the change matches the change's `spec.md` (every requirement it claims) and
  `plan.md` (files, order, the proof it promised), and our design principles in `CLAUDE.md`.
  Flag any changed `src/` or `test/` file the plan does not list, and any test weakened in the
  same PR that changes the code it tests.

## What Important means here
Reserve **Important** for findings that would break behavior, leak data or breach a policy.
Style and naming are **Nits**.

## Cap the nits
Report at most five nits per review; summarize the rest as a count.

## Do not report
- Generated files under `src/gen/`.
- Anything CI already enforces: lint rules in `scripts/lint.mjs`, the artifact chain checks,
  plan sync, test pass/fail.

## Keep CLAUDE.md current
- If this PR makes a statement in `CLAUDE.md` false, say so (Important).
- If you flag the same mistake a second time across PRs, propose the one-line `CLAUDE.md`
  correction as part of the finding.

## Output
End with a machine-readable tally on its own line: `SEVERITY important=<n> nit=<n>`.
