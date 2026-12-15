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

Start a new project from it as a template, or copy the machinery into an existing repo: both
paths are under [Using it on your own project](#using-it-on-your-own-project).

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

## Using it on your own project

The repo is the machinery plus a sample product. Using it means keeping the first, swapping the
second for your code, and pointing a handful of settings at your build. The machinery is plain
Node 20 with no dependencies, so it runs beside a project in any language: in a Java or Python
repo, `npm run verify` simply calls your own build.

### Starting a new project

1. Create your repo from this one: **Use this template** on GitHub, or
   `gh repo create my-service --template paulhenninger/ai-native-sdlc --private --clone`.
2. Remove the sample product and its history:
   `src/`, `test/`, `changes/2026-06-02-claims-status-self-service/`,
   `lessons/2026-06-claims-gen-overwrite.md`, `evals/cases/*` and `evals/hidden/*`. Keep
   `changes/_templates/`, `changes/README.md` and `lessons/README.md`, and leave the demo metric
   in `monitoring/` until you point `bands.json` at your own.
3. Point the settings at your project (the table below), then `npm run setup` and
   `npm run verify`.
4. Rewrite `CLAUDE.md` for your product, keeping it under a page. Write your own organization's
   policies as skills beside `secure-api-review` and `ux-standards`, and delete those two if they
   don't apply.
5. Start the first change at Stage 1: `claude`, then `/intent <the problem in a sentence>`.
   From there the loop runs as described above.
6. Set up the repository settings listed under *Adopting it in your organization* (step 6) before
   relying on the workflows.

### Adding it to an existing project

Adopt it a play at a time, not all at once. Each step below is useful on its own, and the order
follows the playbook's dependency graph ([docs/PLAYBOOK.md](docs/PLAYBOOK.md#adoption-order-the-dependency-graph)).

1. **The artifact chain.** Copy `changes/_templates/`, `changes/README.md`, `scripts/lib/`,
   `scripts/check-artifacts.mjs` and `scripts/next-stage.mjs`, and add the `artifacts` script to
   your `package.json` (create a minimal one if the project has none). Commit the first
   `intent.md` for the next real change rather than back-filling old ones.
2. **Claude Code configuration.** Copy `.claude/`, `REVIEW.md` and `.mcp.json` (only if you'll
   wire the deploy adapter in step 5). Write `CLAUDE.md` from what your team already knows: the
   build command, the "done" bar, the paths nobody may edit by hand. Merge `.claude/settings.json`
   with any you have rather than overwriting it.
3. **Gates.** Copy `scripts/check-plan-sync.mjs`, `scripts/fix-mode.mjs`, `.githooks/` and the
   `ci.yml` workflow; run `npm run setup`. Plan sync only governs paths you list, so a change made
   before the first approved `plan.md` is not blocked.
4. **Review and the stage triggers.** Copy `claude-review.yml`, `claude-mention.yml` and
   `spec-from-intent.yml` once the team is writing intents and specs by hand.
5. **Deploy and monitor.** Copy `scripts/deploy.mjs`, `mcp/`, `deploy.yml`, `monitoring/` and
   `monitor.yml` last. These need the most adapting: a real `applyRelease()` and real metric
   sources. Rehearse a rollback before letting the monitor propose one.
6. **Evals.** Copy `evals/run.mjs` and `evals/config.json`, then write cases from your own merged
   PRs: the task as the prompt, the PR's tests as the hidden tests.

### The settings that name the sample product

Whether the project is new or existing, these are the places that assume `src/` and `test/`, a
Node build, or the sample's generated code:

| File | What to change |
|---|---|
| `package.json` | `build`, `test`, `lint`, `verify` and `start` call your real build. Keep `verify` as the single "is it done" command |
| `scripts/check-plan-sync.mjs` | `GOVERNED`: the source and test directories plan sync enforces |
| `scripts/lint.mjs` | Delete it and call your linter from the `lint` script, or keep its rules and point them at your paths |
| `scripts/build.mjs` | Only for a Node project. Otherwise run `check-artifacts` from your build |
| `.claude/hooks/protect-paths.mjs` | Your generated and protected paths in place of `src/gen/` (and update `scripts/test/hooks.test.mjs`, which tests that rule) |
| `.claude/hooks/verify-before-done.mjs` | The directories whose changes trigger verification |
| `.claude/settings.json` | The commands the agent may run without asking (`npm run verify` and friends) |
| `.github/workflows/*.yml` | The setup steps (Node only today) and the commands in each job and `--allowedTools` list |
| `monitoring/bands.json` | Your metrics and their sources |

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
   review and the `CI` check; `ANTHROPIC_API_KEY` secret (or Bedrock/Vertex/Foundry), and the
   repository variable `ENABLE_SCHEDULED_AGENTS=true` to let the hourly monitor and nightly evals
   run (without it their scheduled runs are skipped); GitHub
   environments `dev`, `staging`, and `production` with required reviewers (the release manager).
   Third-party actions are pinned to commit SHAs (`# v1` beside each); keep new ones pinned the same way.

## What is deterministic and what is advisory

Skills make policy violations rare; hooks, lint, plan sync, hidden-test evals and branch
protection make them close to impossible. Detection in Stage 6 is pure arithmetic, and Claude is
invoked only after a band is breached, at the tier the config allows. The agent may act up to the
production gate and cannot pass it.

## License

MIT. See [LICENSE](LICENSE).
