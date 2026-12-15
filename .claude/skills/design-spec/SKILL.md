---
name: design-spec
description: Produce a requirements and design spec.md from an accepted intent.md, applying the organization's policy skills as constraints and flagging areas of concern. Use when asked to spec, design, write requirements for, or plan the product side of an accepted intent.
---
# Requirements and design (Stage 2 · Design)

Input: `changes/<id>/intent.md` with `status: accepted`. If it is not accepted, stop and say so.

1. Read the intent, `CLAUDE.md`, and the parts of the codebase the change touches.
2. Load and apply every relevant policy skill (at least `secure-api-review` and `ux-standards`;
   add brand, compliance or data skills where they apply). Record which ones in the front matter
   `skills:` and in **Policies applied**, naming the decision each one shaped.
3. Write `changes/<id>/spec.md` from `changes/_templates/spec.md`:
   - **Requirements**: numbered (R1, R2...), each testable, each traceable to the intent.
   - **Design**: how it fits the existing codebase: interfaces, data, UX flow.
   - **Areas of concern**: everything an analyst would have escalated, especially where two
     policies contradict or a requirement can't satisfy a constraint. Name the policy owner for each.
     Do not resolve a contradiction yourself by quietly picking one policy.
   - **Open questions**: every open question from the intent, answered or explicitly carried forward.
4. `status: draft`, `author: claude (design pass)`, leave `approved-by` empty: the product owner
   approves after resolving the concerns with their owners.

The spec must be implementable by an engineer who never saw the intent conversation.
