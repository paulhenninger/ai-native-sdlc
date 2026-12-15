# Play-by-play: where each play of the playbook lives in this repo

Source: *The AI-Native SDLC Playbook* (Anthropic, Louis Claxton). Six non-linear stages; each play
says what changes, how to start, the steps, the governance and how to measure it. This file maps
every play to the files that implement it here.

The thread through all of it: **each stage ends by committing an artifact, and the commit starts
the next stage.** An accepted `intent.md` triggers the design pass, an approved `spec.md` starts
plan mode, a merged PR triggers the pipeline, and a breached control band writes the next
`intent.md`. The chain of commits is the audit trail.

```
            ┌────────── breached band writes the next intent.md ───────────┐
            ▼                                                               │
 1 Plan ──intent.md──▶ 2 Design ──spec.md──▶ 3 Build ──plan.md + diff──▶ 4 Test ──▶ 5 Deploy ──▶ 6 Maintain
  /intent             /spec (CI on merge)    /plan, auto mode,          feedback    review,      detect.mjs →
  capture-intent      design-spec + policy   hooks, worktrees,          loop,       hooks as     respond.mjs →
                      skills                 subagents                  evals       gates, CI/CD intent.md PR
```

## Adoption order (the dependency graph)

Start with any play that has no prerequisites; adopt the others after the plays they depend on.

| Play | Prerequisites |
|---|---|
| Capture as intent.md | — |
| CLAUDE.md | — |
| Skills | — (CLAUDE.md helps) |
| Give Claude a feedback loop | — |
| Hooks (guardrails and approval gates) | — |
| Requirements and design | intent.md; policies written as skills |
| Plan mode | intent/spec if one exists; CLAUDE.md helps |
| Parallel sessions and subagents | CLAUDE.md; feedback loop helps |
| Continuous evals in CI | CLAUDE.md; feedback loop |
| AI in the PR review loop | CLAUDE.md; skills; subagents |
| CI/CD integration | PR review loop; hooks as approval gates |
| Closing the loop | intent.md; PR review; hooks; a rehearsed rollback |

---

## Stage 1 · Plan — Capture as intent.md

| | |
|---|---|
| Implemented by | `changes/_templates/intent.md`, `.claude/skills/capture-intent/`, `/intent`, `changes/README.md` |
| Enforced | `npm run artifacts`: required sections, `status`, `author`; no spec before acceptance |
| Evidence / logged | The committed `intent.md`: author, timestamp, revision history in git |
| Approves | Product owner, by merging (`status: accepted`) or closing the PR |
| Non-engineers | claude.ai / Cowork with a GitHub connector commits the markdown on their behalf |
| Leading | Time from first conversation to committed intent.md (git history) |
| Lagging | Survival rate (`npm run metrics` → `intentSurvivalRate`); intent edits after the first spec commit (`intentReworkAfterSpec`) |

## Stage 2 · Design — Requirements and design

| | |
|---|---|
| Implemented by | `.claude/skills/design-spec/` + policy skills (`secure-api-review`, `ux-standards`), `/spec`, `.github/workflows/spec-from-intent.yml` (fires on merge of an accepted intent and opens `spec.md` as a PR) |
| Enforced | Policies applied while the spec is written; `Areas of concern` must be resolved with named policy owners; `approved-by` required |
| Evidence / logged | spec.md, the prompt (`/spec`), the skill versions (front matter `skills:` + the commit SHA in the commit message) |
| Approves | Product owner; a technical lead for anything classed higher risk. Approval starts plan mode |
| Leading | intent.md commit → spec.md commit (`intentToSpecHours`) |
| Lagging | spec.md commits after the first plan.md commit (`specReworkAfterPlan`) |

## Stage 3 · Build

### Plan mode as the default starting point
| | |
|---|---|
| Implemented by | `/plan` (start Claude Code with `claude --permission-mode plan`), `changes/_templates/plan.md` |
| Enforced | Plan mode cannot edit files until the plan is accepted; `scripts/check-plan-sync.mjs` (pre-commit via `npm run setup`, and CI) fails any commit touching a `src/`/`test/` file no active plan lists — the "update plan.md in the same commit" hook |
| Approves | The engineer; tech lead/architect for higher-risk changes (`approved-by`) |
| Leading | Share of changes merged from the first implementation pass; plan approval → merged PR (PR metadata) |
| Lagging | Rework cycles per change; how often the merged diff still matches plan.md (plan-sync passes) |

### Auto mode
Once the guardrails below are in place (tuned CLAUDE.md, policy skills, blocking hooks, a test
suite Claude runs), routine work with a tight spec and a small blast radius runs with auto-accept.
`.claude/settings.json` pre-approves the safe inner loop so sessions do not wait on prompts.

### CLAUDE.md
| | |
|---|---|
| Implemented by | `CLAUDE.md` (under a page: commands with healthy output, conventions, architecture, "Things Claude gets wrong") |
| Rule | When Claude makes a mistake twice, the correction goes into CLAUDE.md (REVIEW.md asks the reviewer to propose it) |
| Approves | Code owners, in PR review |
| Leading | Repeat mistakes; corrections tracked in git (`claudeMdRevisions`) |
| Lagging | Time to first merged PR for a new team member |

### Skills as institutional knowledge
| | |
|---|---|
| Implemented by | `.claude/skills/*/SKILL.md` (shipped with the code; distribute org-wide via a plugin marketplace) |
| Note | A skill is advisory. Policies that must always hold have a deterministic backstop: a hook, a lint rule, a hidden-test eval, a review pass |
| Approves | The policy owner named in the skill's front matter |
| Leading | Policy change approved → skill change merged (PR on the skill folder; `skillRevisions`) |
| Lagging | PR findings citing the policy, trending to zero |

### Hooks as build-time guardrails
`.claude/hooks/protect-paths.mjs` (generated code, release state, migrations/infra need a
`CHANGE_TICKET`, guardrail edits *ask*), `secret-scan.mjs` (credentials out of the diff),
`post-edit-lint.mjs` (lint the file just edited, fast and scoped). Heavier checks run at the
commit (`.githooks/pre-commit`) and the PR (`ci.yml`). Tested in `scripts/test/hooks.test.mjs`.

### Parallel sessions and subagents
- Parallel: `claude --worktree feature-auth` and `claude --worktree fix-rate-limit` in two
  terminals; split work along the plan's file boundaries; start with 2–3 sessions and add more
  only while review keeps up.
- Subagents (`.claude/agents/`): `verifier` (runs the app, checks plan.md's Proof, reports only),
  `code-simplifier`, `researcher`, `confidence-gate` (Stage 6).
- Leading: concurrent sessions per engineer from the OpenTelemetry export. Lagging: changes merged
  per engineer per week alongside the rework rate.

## Stage 4 · Test

### Give Claude a feedback loop
| | |
|---|---|
| Implemented by | One command each: `npm run build` / `npm test` / `npm run lint`, and `npm run verify` for all three; listed in CLAUDE.md with healthy output; `/fix-bug` (failing test first) |
| Enforced | `verify-before-done.mjs` (Stop hook: changed src/test ⇒ verify must pass before "done"); `test-file-guard.mjs` + `npm run fix-mode` (tests read-only during a fix); lint's `no-skip`/`no-only` |
| Evidence | The literal output Claude pastes; the PR's check run |
| Logged | Session transcript (OpenTelemetry export) and the CI check run |
| Approves | The code owner, who can focus on intent and risk because the mechanical evidence is attached |
| Leading | First-pass CI success rate for agent-written changes |
| Lagging | Review time per PR; change failure rate |

### Continuous evals in CI
| | |
|---|---|
| Implemented by | `evals/cases/*.json` (real tasks + checks), `evals/hidden/` (tests the agent never sees), `evals/run.mjs`, `.github/workflows/agent-evals.yml` (on any change to CLAUDE.md, REVIEW.md, `.claude/**`, nightly) |
| Enforced | Pass rate ≥ `evals/config.json` `minPassRate` as a merge check |
| Rule | Every production incident gets an eval, written by the team that owned it (see `lessons/`) |
| Leading | Pass rate over time (`evals/results.json`, job summary); incident → eval time |
| Lagging | Regressions caught in CI vs found in production |

## Stage 5 · Deploy

### AI in the PR review loop
| | |
|---|---|
| Implemented by | `REVIEW.md` (three passes, what Important means, nit cap, exclusions, `SEVERITY` tally), `.github/workflows/claude-review.yml` (or the managed Code Review service), `.github/workflows/claude-mention.yml` (@claude fix loop), `/babysit-pr` |
| Enforced | Separation of duties: the agent that wrote the code cannot approve it; branch protection requires a code owner |
| Logged | Findings, fixes, ratings and approvals in the PR history |
| Leading | Time to first review; share of comments resolved without a human touching the branch |
| Lagging | Defects/vulnerabilities caught before merge vs escaping to production |

### Hooks as approval gates
`.claude/hooks/production-gate.mjs` (production deploy/rollback blocked without
`RELEASE_APPROVAL`; no push to main; no force-push), wired in `.claude/settings.json`. Team hooks
live in the repo; non-negotiable ones go in managed settings (below). A block explains itself and
the route to approval. Leading: wait time per gate (each hook decision is in the OpenTelemetry
export). Lagging: gate violations reaching production.

### Managed settings
`managed-settings.example.json` is the playbook's regulated-enterprise example:
`permissions.deny` keeps secrets out of context and blocks tool egress; `allow` pre-approves the
safe inner loop; `disableBypassPermissionsMode` + `allowManagedPermissionRulesOnly` stop anyone
widening the rules; `sandbox` blocks network egress at the OS level (with `failIfUnavailable` and
no unsandboxed retries) and `credentials` hides `~/.ssh`, `~/.aws/credentials` and `GITHUB_TOKEN`
from sandboxed commands; `allowManagedHooksOnly` makes the approval gates the only hooks;
`disableSideloadFlags` + `strictKnownMarketplaces` + `allowManagedMcpServersOnly` make the tool
surface an allowlist; `requiredMinimumVersion` pins an assessed build. The `env` block turns on the
OpenTelemetry export most metrics here are read from.

### CI/CD integration and deployment
| | |
|---|---|
| Implemented by | Read-only judgment steps (`ci.yml` triage, `deploy.yml` release notes); write steps only as PRs (`claude-mention.yml`, `spec-from-intent.yml`); `scripts/deploy.mjs` (deploy/status/rollback, audit log); `mcp/deploy-server.mjs` + `.mcp.json` (deployment as MCP tools, scoped to dev/staging); `.github/workflows/deploy.yml` (dev/staging automatic, production via the `production` environment's required reviewers, weekly rollback rehearsal) |
| Principle | The agent may act up to the production gate and cannot pass it |
| Model access | `anthropic_api_key`, or Bedrock / Vertex / Foundry where traffic must stay on your cloud agreement |
| Leading | Share of pipeline failures triaged without paging a human |
| Lagging | DORA metrics |

## Stage 6 · Maintain

### Closing the loop
| | |
|---|---|
| Implemented by | `monitoring/detect.mjs` (rolling mean/sd + Western Electric WE1–WE4; deterministic, unit-tested), `monitoring/bands.json` (tiers: log / diagnose read-only / propose a pre-approved route), `monitoring/respond.mjs` (Claude returns structured findings; the script renders `intent.md` and runs the confidence gate, optionally with the adversarial `confidence-gate` agent), `.github/workflows/monitor.yml` (scheduled, opens the intent as a PR labelled `triage`) |
| Enforced | Tier boundaries from version-controlled config; read-only tools below 3σ; only listed routes/runbooks; low confidence or any gate problem ⇒ escalate, no action |
| Approves | Service owner triages (fix now / schedule / dismiss — dismissals tune the bands); fixes go through the PR review gate; runbooks were approved in advance (`bands.json` → `runbooks`) |
| After a fix | Add an eval for the incident and a `lessons/` entry |
| Leading | Band breach → intent.md in the triage queue (`monitoring/log/` timestamps) |
| Lagging | Findings that become merged fixes; repeat incidents of the same class |

### Claude on call with Claude Tag
Add Claude to the incident channel (Slack, `/install-slack-app`). It responds under its own
identity; `/triage` describes the same behaviour for a terminal session: read `lessons/`, diagnose,
ask before rolling back, write the post-mortem to `lessons/`, and turn anything bigger than a small
fix into an `intent.md`. The channel is the audit trail.

---

## Metrics that need other systems

`npm run metrics` covers everything git can answer. The rest:

| Indicator | Read it from |
|---|---|
| Time to first review, comments resolved without a human, review time per PR, rework cycles | PR metadata (`gh pr list --json ...`) |
| First-pass CI success, pipeline failures triaged without a page | CI run history |
| Concurrent sessions per engineer, hook wait time per gate | Claude Code OpenTelemetry export (`managed-settings.example.json` → `env`) |
| Eval pass rate | `evals/results.json` / the Agent evals job summary |
| Change failure rate, escapes, repeat incidents, DORA | Incident tracker and deployment tooling |
