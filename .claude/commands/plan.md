---
description: Stage 3 · Build. Run in plan mode. Turn an approved spec into plan.md.
argument-hint: <changes/<id> folder>
---
We are in plan mode: read, do not change anything yet.

Read `$ARGUMENTS/intent.md` and `$ARGUMENTS/spec.md` (the spec must be `status: approved`; if not,
stop and say so), then CLAUDE.md and the code the change touches. Produce an implementation plan
in the shape of `changes/_templates/plan.md`:

- **Files that change**: every src/ and test/ file, new or changed, and why.
- **Order of work**: small steps, each leaving the build green.
- **Risks**: what this could break, which step is riskiest, and the options you chose not to take.
- **Proof**: the named tests and commands (and screenshots for UI) that show each requirement holds.

Then let me interrogate it. Expect me to ask what could break and what you didn't do. Iterate until
an engineer who never saw this conversation could implement the change from the plan alone. When I
accept, write it to `$ARGUMENTS/plan.md` with `status: approved` and `approved-by` set to me, commit
it, and only then implement.
