# lessons/ — post-mortems the next investigation can read

Written at the end of every incident (by the on-call engineer or by Claude in the incident
channel), one file per incident: `lessons/YYYY-MM-<slug>.md`. The `/triage` command and the
monitor agent read this folder first, so an incident of a known class starts from what we learned.

Each lesson also leaves two durable traces:

1. an **eval case** in `evals/cases/` reproducing the failure (Stage 4: continuous evals), so the
   agent configuration can never regress into it again; and
2. if Claude made the mistake twice, a one-line correction in `CLAUDE.md`.

## Template

```markdown
# <YYYY-MM-DD> <service>: <what happened, one line>

- Detected: <how: band breach (metric, tier), channel message, ticket> at <time>
- Impact: <who, how long>
- Cause: <the actual cause, with the evidence>
- Resolution: <rollback / fix PR #> authorized by <name>
- Back inside band: <time, metric value>
- Eval added: evals/cases/<file>.json
- CLAUDE.md change: <line, or "none">
```
