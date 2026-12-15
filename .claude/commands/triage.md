---
description: Stage 6 · Maintain. Triage an incident or request: small fix as a PR, anything bigger as an intent.md.
argument-hint: [incident, alert or request]
---
Triage: $ARGUMENTS

1. Read `lessons/` for earlier incidents of the same class, then gather evidence with read-only
   tools (logs, `gh run view`, the deploy MCP `status` tool, git log around the last deploy).
2. State the most likely cause and how confident you are, with the evidence.
3. If a rollback is the right move and the last deploy is in the window, say so and **ask** before
   running it. Production rollback needs the release manager's authorization.
4. If the fix is small and well bounded: write the plan, make the fix test-first (/fix-bug), and
   open a PR into the review gate.
5. Otherwise write `changes/<date>-<slug>/intent.md` (capture-intent format, `author:` the person
   who raised it) so it enters Stage 1 like anything else.
6. Once resolved, confirm the metric is back inside its band, write the post-mortem to
   `lessons/<YYYY-MM>-<slug>.md`, and add an eval case to `evals/cases/` for the incident.
