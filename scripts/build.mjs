#!/usr/bin/env node
// `npm run build`: load every module (catches syntax and import errors) and
// validate the artifact chain. Ends with "Build succeeded" (CLAUDE.md names that line).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkAll } from './check-artifacts.mjs';

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return p.endsWith('.mjs') ? [p] : [];
  });
}

let failed = false;
for (const file of walk('src')) {
  try {
    await import(pathToFileURL(path.resolve(file)).href);
  } catch (err) {
    failed = true;
    process.stderr.write(`build: ${file}: ${err.message}\n`);
  }
}
const problems = checkAll(process.cwd());
for (const p of problems) process.stderr.write(`build: artifact: ${p}\n`);

if (failed || problems.length) {
  process.stderr.write('Build failed\n');
  process.exit(1);
}
process.stdout.write('Build succeeded\n');
