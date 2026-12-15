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

// Parsing is done with string scans rather than regexes over whole lines or documents:
// artifacts are free text, and an unanchored repetition over free text is the shape that
// backtracks super-linearly.
const KEY = /^[A-Za-z_-]+$/;

/** Splits `---\n...\n---\n` front matter from the body; no front matter gives null. */
function splitFrontMatter(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0] !== '---') return null;
  const end = lines.indexOf('---', 1);
  if (end === -1) return null;
  return { header: lines.slice(1, end), body: lines.slice(end + 1).join('\n') };
}

/** A `## Heading` line's title, or null. `###` and deeper are not section headings. */
function headingTitle(line) {
  if (!line.startsWith('##') || !/\s/.test(line[2] ?? '')) return null;
  return line.slice(2).trim() || null;
}

/** Parses `---\nkey: value\n---` front matter and `## ` sections. Values are trimmed strings. */
export function parseArtifact(text) {
  const meta = {};
  let body = text;
  const fm = splitFrontMatter(text);
  if (fm) {
    for (const line of fm.header) {
      const colon = line.indexOf(':');
      const key = line.slice(0, colon);
      if (colon > 0 && KEY.test(key)) meta[key.toLowerCase()] = line.slice(colon + 1).trim();
    }
    body = fm.body;
  }
  const sections = new Map();
  let current = null;
  for (const line of body.split(/\r?\n/)) {
    const title = headingTitle(line);
    if (title) {
      current = title;
      sections.set(current, []);
    } else if (current) {
      sections.get(current).push(line);
    }
  }
  const sectionText = new Map([...sections].map(([k, v]) => [k, v.join('\n').trim()]));
  return { meta, sections: sectionText, body };
}

/** Drops list markers and brackets before a path, and punctuation after it. */
function trimToken(token) {
  let start = 0;
  let end = token.length;
  while (start < end && '-*('.includes(token[start])) start += 1;
  while (end > start && ').;:'.includes(token[end - 1])) end -= 1;
  return token.slice(start, end);
}

/** File paths named in a plan's "Files that change" section (backticked or bare). */
export function plannedFiles(plan) {
  const text = plan.sections.get('Files that change') ?? '';
  const files = new Set();
  for (const token of text.split(/[\s,`]+/)) {
    const t = trimToken(token);
    if (/[/.]/.test(t) && /^[\w./-]+$/.test(t) && !/^\.+$/.test(t)) files.add(t.startsWith('./') ? t.slice(2) : t);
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

const where = (change, kind) => `${CHANGES_DIR}/${change.id}/${kind}.md`;
const APPROVED_PLAN = new Set(['approved', 'in-progress', 'done']);

/** Problems with one artifact's own front matter and sections. */
function artifactProblems(change, kind) {
  const a = change[kind];
  const problems = [];
  if (a.meta.id !== change.id) problems.push(`${where(change, kind)}: front matter id must be "${change.id}"`);
  if (!STATUSES[kind].includes(a.meta.status)) {
    problems.push(`${where(change, kind)}: status must be one of ${STATUSES[kind].join(', ')}`);
  }
  if (!a.meta.author) problems.push(`${where(change, kind)}: author is required (the audit trail starts here)`);
  for (const s of REQUIRED_SECTIONS[kind]) {
    if (!a.sections.has(s)) problems.push(`${where(change, kind)}: missing section "## ${s}"`);
  }
  return problems;
}

/** The gates on a plan: what it follows from must be approved, and so must it. */
function planProblems(change) {
  const { intent, spec, plan } = change;
  const problems = [];
  if (spec && spec.meta.status !== 'approved') problems.push(`${where(change, 'plan')}: exists but spec.md is not approved`);
  if (!spec && intent.meta.status !== 'accepted') problems.push(`${where(change, 'plan')}: exists but intent.md is not accepted`);
  if (APPROVED_PLAN.has(plan.meta.status) && !plan.meta['approved-by']) {
    problems.push(`${where(change, 'plan')}: an approved plan must name approved-by`);
  }
  if (plannedFiles(plan).size === 0) problems.push(`${where(change, 'plan')}: "Files that change" names no files`);
  return problems;
}

/** Returns a list of human-readable problems with the artifact chain. Empty = healthy. */
export function validateChange(change) {
  const problems = [];
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(change.id)) {
    problems.push(`${CHANGES_DIR}/${change.id}: folder must be named YYYY-MM-DD-short-slug`);
  }
  if (!change.intent) {
    problems.push(`${where(change, 'intent')}: missing. Every change starts from an intent.`);
    return problems;
  }
  for (const kind of ['intent', 'spec', 'plan']) {
    if (change[kind]) problems.push(...artifactProblems(change, kind));
  }
  // The gates between stages.
  if (change.spec && change.intent.meta.status !== 'accepted') {
    problems.push(`${where(change, 'spec')}: exists but intent.md is not accepted by the product owner`);
  }
  if (change.plan) problems.push(...planProblems(change));
  if (change.spec?.meta.status === 'approved' && !change.spec.meta['approved-by']) {
    problems.push(`${where(change, 'spec')}: an approved spec must name approved-by`);
  }
  return problems;
}
