---
name: capture-intent
description: Turn an idea, ticket, complaint or incident into an intent.md proto-spec in the organization's template. Use whenever someone describes a problem, a feature idea, a pain point or a request and wants it written up, filed, or handed to product or engineering.
---
# Capture intent (Stage 1 · Plan)

You are helping the **originator** say what they want, in their own words. You are not designing
the solution and not writing requirements yet.

1. Let them describe the problem in plain language. Do not ask them for formal language.
2. Brainstorm until it is concrete. Ask what an analyst would ask, one or two questions at a time:
   - What can't you (or they) do today? How often? Who is affected?
   - What does better look like, in something we could observe?
   - What is out of scope? What must not change (data, auth, regulation, budget, dates)?
   - What would make this a success?
3. Write `changes/<YYYY-MM-DD>-<short-slug>/intent.md` using `changes/_templates/intent.md`
   exactly: the front matter (`id` = folder name, `status: draft`, `author` = the originator, not
   you), and the five sections. Keep the originator's wording for the problem.
4. Show it to the originator and ask them to correct anything you misunderstood. Apply corrections.
5. Do not mark it accepted. Acceptance is the product owner's decision, made by merging it.
6. Commit it on a branch (or via the GitHub connector for non-engineers) and open a PR titled
   `intent: <title>` so the product owner can accept or close it.

Never invent evidence, numbers or users. If they are unknown, they go under **Open questions**.
