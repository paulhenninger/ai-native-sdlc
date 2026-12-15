#!/usr/bin/env node
// Stage 6 detection. Deterministic, unit-tested, and no model involved: Claude is
// invoked only once a band is breached, and the tier sets what it may do.
//
// Baseline: mean and standard deviation over a rolling window of the points before the
// ones being judged. Rules (Western Electric), so the bands catch slow drift as well as spikes:
//   WE1  1 point beyond 3 sigma                         -> tier 3sigma
//   WE2  2 of the last 3 beyond 2 sigma, same side      -> tier 2sigma
//   WE3  4 of the last 5 beyond 1 sigma, same side      -> tier 1sigma
//   WE4  8 in a row on the same side of the mean        -> tier 1sigma (drift)
//
//   node monitoring/detect.mjs                 # every metric in bands.json, JSON out
import fs from 'node:fs';

export const TIER_ORDER = ['1sigma', '2sigma', '3sigma'];
const JUDGED = 8; // points examined by the rules; the baseline is the window before them

export function stats(values) {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n > 1 ? n - 1 : 1);
  return { mean, sd: Math.sqrt(variance), n };
}

/**
 * @param {number[]} series oldest first
 * @param {{window?: number, direction?: 'up'|'down'|'both'}} opts
 */
export function detect(series, { window = 30, direction = 'both' } = {}) {
  if (series.length < JUDGED + 5) return { breached: false, reason: 'not enough history', rules: [] };
  const judged = series.slice(-JUDGED);
  const baseline = series.slice(Math.max(0, series.length - JUDGED - window), series.length - JUDGED);
  const { mean, sd } = stats(baseline);
  if (sd === 0) {
    const moved = judged.at(-1) !== mean;
    return { breached: moved, tier: moved ? '3sigma' : null, rules: moved ? ['WE1'] : [], mean, sd, latest: judged.at(-1) };
  }
  const z = judged.map((v) => (v - mean) / sd);
  const sideOk = (s) => direction === 'both' || (direction === 'up' ? s > 0 : s < 0);
  const rules = [];
  let tier = null;
  const raise = (rule, t) => {
    rules.push(rule);
    if (!tier || TIER_ORDER.indexOf(t) > TIER_ORDER.indexOf(tier)) tier = t;
  };

  const last = z.at(-1);
  if (Math.abs(last) > 3 && sideOk(Math.sign(last))) raise('WE1', '3sigma');
  for (const side of [1, -1]) {
    if (!sideOk(side)) continue;
    if (z.slice(-3).filter((v) => v * side > 2).length >= 2) raise('WE2', '2sigma');
    if (z.slice(-5).filter((v) => v * side > 1).length >= 4) raise('WE3', '1sigma');
    if (z.slice(-8).every((v) => v * side > 0)) raise('WE4', '1sigma');
  }
  const unique = [...new Set(rules)];
  return { breached: unique.length > 0, tier, rules: unique, mean, sd, latest: judged.at(-1), z: Math.round(last * 100) / 100 };
}

export async function readSeries(source) {
  if (source.type === 'file') {
    return JSON.parse(fs.readFileSync(source.path, 'utf8')).map((p) => p.value);
  }
  if (source.type === 'prometheus') {
    const end = Math.floor(Date.now() / 1000);
    const url = new URL('/api/v1/query_range', source.url);
    url.search = new URLSearchParams({ query: source.query, start: String(end - source.rangeSeconds), end: String(end), step: String(source.stepSeconds) });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`prometheus ${res.status}`);
    const body = await res.json();
    return (body.data?.result?.[0]?.values ?? []).map(([, v]) => Number(v));
  }
  throw new Error(`unknown source type ${source.type}`);
}

export function loadBands(file = 'monitoring/bands.json') {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export async function detectAll(bands = loadBands()) {
  const out = [];
  for (const m of bands.metrics) {
    if (m.enabled === false) continue;
    const series = await readSeries(m.source);
    out.push({ metric: m.metric, ...detect(series, { window: m.baseline?.window, direction: m.direction }) });
  }
  return out;
}

if (process.argv[1]?.endsWith('detect.mjs')) {
  detectAll()
    .then((r) => process.stdout.write(`${JSON.stringify(r, null, 2)}\n`))
    .catch((e) => {
      process.stderr.write(`${e.message}\n`);
      process.exit(1);
    });
}
