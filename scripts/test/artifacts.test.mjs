import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArtifact, plannedFiles, validateChange, listChanges } from '../lib/artifacts.mjs';
import { unplannedFiles } from '../check-plan-sync.mjs';
import { computeMetrics } from '../sdlc-metrics.mjs';

const doc = (meta, sections) =>
  parseArtifact(`---\n${Object.entries(meta).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n# T\n${sections.map((s) => `\n## ${s}\nx\n`).join('')}`);

const INTENT = ['Problem', 'Proposed outcome', 'Affected users and systems', 'Constraints', 'Open questions'];
const SPEC = ['Requirements', 'Design', 'Policies applied', 'Areas of concern', 'Open questions'];
const id = '2026-06-02-x';

// A project started from the template has no changes yet; that is valid.
test('every committed change is a valid chain', () => {
  const changes = listChanges();
  for (const c of changes) assert.deepEqual(validateChange(c), [], c.id);
});

test('a spec cannot exist before the intent is accepted', () => {
  const problems = validateChange({
    id,
    intent: doc({ id, status: 'draft', author: 'a' }, INTENT),
    spec: doc({ id, status: 'draft', author: 'claude' }, SPEC),
  });
  assert.ok(problems.some((p) => /intent.md is not accepted/.test(p)));
});

test('a plan cannot exist before the spec is approved, and must name its approver', () => {
  const problems = validateChange({
    id,
    intent: doc({ id, status: 'accepted', author: 'a' }, INTENT),
    spec: doc({ id, status: 'draft', author: 'claude' }, SPEC),
    plan: { ...parseArtifact(`---\nid: ${id}\nstatus: approved\nauthor: e\n---\n## Files that change\n- src/a.mjs\n## Order of work\n## Risks\n## Proof\n`) },
  });
  assert.ok(problems.some((p) => /spec.md is not approved/.test(p)));
  assert.ok(problems.some((p) => /approved-by/.test(p)));
});

test('missing sections are named', () => {
  const problems = validateChange({ id, intent: doc({ id, status: 'draft', author: 'a' }, ['Problem']) });
  assert.ok(problems.some((p) => /## Constraints/.test(p)));
});

test('plannedFiles reads backticked and bare paths', () => {
  const plan = parseArtifact('## Files that change\n- `src/a.mjs` (new), src/b.mjs\n- test/a.test.mjs\n## Order of work\n');
  assert.deepEqual([...plannedFiles(plan)].sort(), ['src/a.mjs', 'src/b.mjs', 'test/a.test.mjs']);
});

test('plan sync flags governed files no active plan names', () => {
  const plan = parseArtifact('---\nstatus: in-progress\n---\n## Files that change\n- src/a.mjs\n');
  const changes = [{ plan }];
  assert.deepEqual(unplannedFiles(['src/a.mjs', 'src/b.mjs', 'README.md'], changes), ['src/b.mjs']);
  const done = [{ plan: parseArtifact('---\nstatus: done\n---\n## Files that change\n- src/a.mjs\n') }];
  assert.deepEqual(unplannedFiles(['src/a.mjs'], done), ['src/a.mjs']);
});

test('metrics: lead times and rework come from commit timestamps', () => {
  const t = (iso) => new Date(iso);
  const times = {
    i: [t('2026-06-02T09:00Z'), t('2026-06-02T12:00Z')],
    s: [t('2026-06-02T11:00Z'), t('2026-06-03T10:00Z')],
    p: [t('2026-06-03T09:00Z')],
  };
  const m = computeMetrics(
    [{ id, intent: { path: 'i', meta: { status: 'accepted' } }, spec: { path: 's' }, plan: { path: 'p' } }],
    (p) => times[p],
  );
  assert.equal(m.changes[0].intentToSpecHours, 2);
  assert.equal(m.changes[0].intentReworkAfterSpec, 1);
  assert.equal(m.changes[0].specReworkAfterPlan, 1);
  assert.equal(m.summary.intentSurvivalRate, 1);
});
