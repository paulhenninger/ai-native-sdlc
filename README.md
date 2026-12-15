# ai-native-sdlc

A working implementation of Anthropic's **AI-Native SDLC Playbook**: the six stages (Plan, Design,
Build, Test, Deploy, Maintain) rebuilt as one loop, where every stage ends by committing an
artifact the next stage reads, guardrails run as code rather than habits, and humans sit *above*
the loop instructing, directing and governing it.

The repo is two things at once:

1. **The SDLC machinery**: artifact templates and checks, Claude Code configuration (CLAUDE.md,
   REVIEW.md, skills, slash commands, subagents, hooks), an eval suite, a deployment adapter
   exposed over MCP, a deterministic control-band monitor, and the GitHub workflows that let each
   accepted artifact trigger the next stage.
2. **A small product it governs**: the playbook's running example, *claims status
   self-service*, taken all the way from `intent.md` to tested code, so every gate has something
   real to act on.

Copy the machinery into your own repo, or use this one as a template.

## The loop

```
intent.md ──▶ spec.md ──▶ plan.md ──▶ diff + tests ──▶ PR + review findings ──▶ release ──▶ band breach
 (Plan)       (Design)    (Build)      (Test)            (Deploy)                         (Maintain)
    ▲                                                                                          │
    └──────────────────────── the monitor writes the next intent.md ───────────────────────────┘
```

| Stage | Artifact | Agent does | Human gate | Trigger for the next stage |
|---|---|---|---|---|
| 1 Plan | `changes/<id>/intent.md` | Brainstorms with the originator, writes the proto-spec (`/intent`) | Product owner accepts (merge) | `spec-from-intent.yml` |
| 2 Design | `spec.md` | Requirements + design with policy skills applied, concerns flagged (`/spec`) | Product owner approves, concerns resolved with policy owners | Engineer runs `/plan` |
| 3 Build | `plan.md`, the diff | Plans in plan mode, implements (auto mode for routine work) | Engineer accepts the plan | PR |
| 4 Test | tests, eval results | Verifies its own work before "done"; evals guard its configuration | — (evidence attached) | CI green |
| 5 Deploy | PR + findings, release | Reviews and fixes PRs, prepares releases, deploys to dev/staging | Code owner approves; release manager authorizes production | Merge → pipeline |
| 6 Maintain | `intent.md` (new), `lessons/` | Diagnoses breaches read-only; proposes a pre-approved route | Service owner triages | The intent PR |

Every play, its governance and its metrics are mapped to files in **[docs/PLAYBOOK.md](docs/PLAYBOOK.md)**.

## Quick start

Requires Node 20+ and git. No dependencies to install.

```bash
npm run setup     # git hooks: plan sync + artifact chain on every commit
npm run verify    # build + test + lint
npm run artifacts # validate the intent -> spec -> plan chain
node scripts/next-stage.mjs   # which change is waiting on which stage, and who
npm run metrics   # the playbook's git-derived leading/lagging indicators
npm run detect    # the deterministic control-band detector
npm run respond -- --dry-run  # what the monitor agent would do about a breach
npm start         # the sample service on :7070 (Authorization: Bearer dev-token)
```

With Claude Code installed:

```bash
claude                                  # CLAUDE.md, skills, hooks and the deploy MCP load from the repo
> /intent customers keep calling to ask where their claim is
> /spec changes/2026-06-02-claims-status-self-service
claude --permission-mode plan           # then: /plan changes/<id>
claude --worktree feature-x             # parallel sessions, one worktree each
npm run evals                           # run the agent eval suite (uses the API)
```

## What's where

```
CLAUDE.md                 what a new joiner (and the agent) needs on day one; < 1 page
REVIEW.md                 review policy: Bugs / Security / Compliance passes, severity, nit cap
changes/                  the intent home: one folder per change (intent.md, spec.md, plan.md)
  _templates/             the organization's templates
.claude/
  settings.json           permissions + hooks wiring (team-level)
  hooks/                  protect-paths, secret-scan, post-edit-lint, test-file-guard,
                          production-gate, verify-before-done
  skills/                 capture-intent, design-spec, secure-api-review, ux-standards
  commands/               /intent /spec /plan /fix-bug /babysit-pr /triage
  agents/                 verifier, code-simplifier, researcher, confidence-gate
.mcp.json, mcp/           deployment as MCP tools (deploy/status/rollback), dev + staging only
managed-settings.example.json   org-level controls for a regulated enterprise
evals/                    eval cases, hidden tests, runner, pass-rate threshold
monitoring/               detect.mjs (Western Electric), bands.json (tiers), respond.mjs (the loop)
lessons/                  post-mortems the next investigation reads
scripts/                  artifact checks, plan sync, metrics, deploy adapter, fix mode, lint
.github/workflows/        ci, claude-review, claude-mention, spec-from-intent, agent-evals,
                          deploy, monitor
src/, test/               the sample product (claims status self-service)
```

## Adopting it in your organization

1. **Start anywhere without prerequisites**: CLAUDE.md, `intent.md`, skills, the feedback loop,
   hooks. The adoption order is in [docs/PLAYBOOK.md](docs/PLAYBOOK.md#adoption-order-the-dependency-graph).
2. Run each stage by hand first (the slash commands), then let accepted artifacts fire the next
   gate (the workflows). Human attention concentrates at the gates.
3. Replace the stand-ins: `scripts/deploy.mjs`'s `applyRelease()` and state store with your real
   target; `monitoring/bands.json` sources with your metrics store (a Prometheus source is
   included, disabled); the sample `src/` with your product.
4. Decide the source of truth per artifact if Jira/ServiceNow already hold records:
   [docs/source-of-truth.md](docs/source-of-truth.md).
5. Put the non-negotiable hooks and permissions in managed settings
   ([managed-settings.example.json](managed-settings.example.json)); tailor it, don't copy it.
6. Repository settings the workflows assume: branch protection on `main` requiring a code owner's
   review and the `CI` check; `ANTHROPIC_API_KEY` secret (or Bedrock/Vertex/Foundry); GitHub
   environments `dev`, `staging`, and `production` with required reviewers (the release manager).
   Pin third-party actions to commit SHAs before production use.

## What is deterministic and what is advisory

Skills make policy violations rare; hooks, lint, plan sync, hidden-test evals and branch
protection make them close to impossible. Detection in Stage 6 is pure arithmetic, and Claude is
invoked only after a band is breached, at the tier the config allows. The agent may act up to the
production gate and cannot pass it.
