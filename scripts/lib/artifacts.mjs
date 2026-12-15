// The artifact chain: changes/<id>/intent.md -> spec.md -> plan.md.
// Every stage ends by committing one of these and the next stage begins by reading it.
import fs from 'node:fs';
import path from 'node:path';

export const CHANGES_DIR = 'changes';

export const STATUSES = {
  intent: ['draft', 'accepted', 'rejected'],
  spec: ['draft', 'approved', 'rejected'],
  plan: ['draft', 'approved', 'in-progress', 'done'],
};

export const REQUIRED_SECTIONS = {
  intent: ['Problem', 'Proposed outcome', 'Affected users and systems', 'Constraints', 'Open questions'],
  spec: ['Requirements', 'Design', 'Policies applied', 'Areas of concern', 'Open questions'],
  plan: ['Files that change', 'Order of work', 'Risks', 'Proof'],
};

/** Parses `---\nkey: value\n---` front matter. Values are trimmed strings. */
export function parseArtifact(text) {
  const meta = {};
  let body = text;
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (m) {
    for (const line of m[1].split(/\r?\n/)) {
      const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
      if (kv) meta[kv[1].toLowerCase()] = kv[2].trim();
    }
    body = text.slice(m[0].length);
  }
  const sections = new Map();
  let current = null;
  for (const line of body.split(/\r?\n/)) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      current = h[1];
      sections.set(current, []);
    } else if (current) {
      sections.get(current).push(line);
    }
  }
  const sectionText = new Map([...sections].map(([k, v]) => [k, v.join('\n').trim()]));
  return { meta, sections: sectionText, body };
}

/** File paths named in a plan's "Files that change" section (backticked or bare). */
export function plannedFiles(plan) {
  const text = plan.sections.get('Files that change') ?? '';
  const files = new Set();
  for (const token of text.split(/[\s,`]+/)) {
    const t = token.replace(/^[-*(]+|[).;:]+$/g, '');
    if (/[/.]/.test(t) && /^[\w./-]+$/.test(t) && !/^\.+$/.test(t)) files.add(t.replace(/^\.\//, ''));
  }
  return files;
}

export function listChanges(root = process.cwd()) {
  const dir = path.join(root, CHANGES_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
    .map((d) => {
      const folder = path.join(dir, d.name);
      const read = (kind) => {
        const p = path.join(folder, `${kind}.md`);
        return fs.existsSync(p) ? { path: p, ...parseArtifact(fs.readFileSync(p, 'utf8')) } : null;
      };
      return { id: d.name, folder, intent: read('intent'), spec: read('spec'), plan: read('plan') };
    });
}

/** Returns a list of human-readable problems with the artifact chain. Empty = healthy. */
export function validateChange(change) {
  const problems = [];
  const where = (kind) => `${CHANGES_DIR}/${change.id}/${kind}.md`;

  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(change.id)) {
    problems.push(`${CHANGES_DIR}/${change.id}: folder must be named YYYY-MM-DD-short-slug`);
  }
  if (!change.intent) {
    problems.push(`${where('intent')}: missing. Every change starts from an intent.`);
    return problems;
  }
  for (const kind of ['intent', 'spec', 'plan']) {
    const a = change[kind];
    if (!a) continue;
    if (a.meta.id !== change.id) problems.push(`${where(kind)}: front matter id must be "${change.id}"`);
    if (!STATUSES[kind].includes(a.meta.status)) {
      problems.push(`${where(kind)}: status must be one of ${STATUSES[kind].join(', ')}`);
    }
    if (!a.meta.author) problems.push(`${where(kind)}: author is required (the audit trail starts here)`);
    for (const s of REQUIRED_SECTIONS[kind]) {
      if (!a.sections.has(s)) problems.push(`${where(kind)}: missing section "## ${s}"`);
    }
  }
  // The gates between stages.
  if (change.spec && change.intent.meta.status !== 'accepted') {
    problems.push(`${where('spec')}: exists but intent.md is not accepted by the product owner`);
  }
  if (change.plan) {
    if (change.spec && change.spec.meta.status !== 'approved') {
      problems.push(`${where('plan')}: exists but spec.md is not approved`);
    }
    if (!change.spec && change.intent.meta.status !== 'accepted') {
      problems.push(`${where('plan')}: exists but intent.md is not accepted`);
    }
    if (['approved', 'in-progress', 'done'].includes(change.plan.meta.status) && !change.plan.meta['approved-by']) {
      problems.push(`${where('plan')}: an approved plan must name approved-by`);
    }
    if (plannedFiles(change.plan).size === 0) {
      problems.push(`${where('plan')}: "Files that change" names no files`);
    }
  }
  if (change.spec && ['approved'].includes(change.spec.meta.status) && !change.spec.meta['approved-by']) {
    problems.push(`${where('spec')}: an approved spec must name approved-by`);
  }
  return problems;
}
