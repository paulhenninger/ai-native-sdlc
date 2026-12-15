# changes/ — the intent home

One folder per change, named `YYYY-MM-DD-short-slug`. Each stage commits one artifact here and the
next stage starts by reading it. Together with the PR and its review findings, these files are the
audit trail: who asked for what, what the agent produced, and who approved it.

| File | Stage | Written by | Accepted by | Acceptance triggers |
|---|---|---|---|---|
| `intent.md` | 1 · Plan | Originator with Claude (`/intent`), or the monitor agent | Product owner (merge, `status: accepted`) | Stage 2 design pass (`spec-from-intent.yml`) |
| `spec.md` | 2 · Design | Claude, with policy skills loaded (`/spec`) | Product owner, flagged concerns resolved with policy owners (`approved-by`) | Engineer opens plan mode (`/plan`) |
| `plan.md` | 3 · Build | Engineer + Claude in plan mode | Engineer; tech lead/architect for higher-risk changes (`approved-by`) | Implementation; the PR review checks the diff against it |

Rules enforced by `npm run artifacts` (and `npm run build`, the pre-commit hook and CI):

- front matter `id` equals the folder name; `status` and `author` are present;
- every required `##` section exists (see `_templates/`);
- no `spec.md` until the intent is `accepted`; no `plan.md` until the spec is `approved`;
- an approved spec or plan names `approved-by`;
- every `src/` and `test/` file a commit touches is listed in an active plan's
  **Files that change** (`npm run plan-sync`).

**Linkage to a legacy system of record.** If Jira, ServiceNow or a requirements tool holds the
authoritative record, put its id in `record:` and write the commit SHA of the artifact back to the
record (Claude can do this over an MCP connector in the same session). See
[docs/source-of-truth.md](../docs/source-of-truth.md).
