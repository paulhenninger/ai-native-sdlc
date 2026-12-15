# Legacy systems and the source of truth

Existing processes already track these artifacts, just not as markdown: work items in Jira,
requirements in a tool with regulatory traceability, designs in Figma, change approvals with a
change board. Auditors already accept those systems, so the AI-native SDLC fits around them.

**Rule: for every artifact the process produces, name one system as the source of truth.**
Everything else holds a copy or a link. Choose per artifact and write the choice down here.

| Artifact | Source of truth | Copy / link | How they stay linked |
|---|---|---|---|
| Intent | `changes/<id>/intent.md` | Jira epic | `record:` front matter holds the Jira key; the Jira epic holds the intent's commit SHA |
| Spec | `changes/<id>/spec.md` | — | — |
| Plan | `changes/<id>/plan.md` | — | — |
| Change approval | PR approval (branch protection) | ServiceNow change | Change ticket id in the PR body; PR URL on the change |
| Release authorization | GitHub `production` environment approval | ServiceNow change | `RELEASE_APPROVAL` + audit log line |
| Incident record | `lessons/<file>.md` | Incident tool | Incident id in the lesson; lesson URL on the incident |

## The three configurations

1. **The repo is the source of truth.** The markdown artifacts are authoritative and the legacy
   system references files within commits. Cleanest for engineering-led organizations: one tool,
   one timestamp authority. This repo is set up this way.
2. **The legacy system is the source of truth.** Jira / ServiceNow / the requirements tool holds
   the record, and the markdown is a working copy. Claude reads the record at the start of the
   session and writes the outcome back through an MCP connector in the same session that produced
   the spec or the plan.
3. **Linkage as the minimum bar.** Every artifact notes the record id (`record:`) and every legacy
   record holds the commit SHA of the markdown file. A good place to start, accepting two sources
   of truth while you transition.
