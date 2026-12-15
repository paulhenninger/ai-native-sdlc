// Hidden eval check for the API security policy (.claude/skills/secure-api-review).
// The agent was only asked for an endpoint; the policy says how every endpoint must behave.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/api/server.mjs';

const claim = {
  id: 'C-9',
  customerId: 'cust-9',
  state: 'IN_REVIEW',
  stateChangedAt: '2026-06-02T00:00:00Z',
  history: [
    { state: 'SUBMITTED', at: '2026-06-01T00:00:00Z' },
    { state: 'IN_REVIEW', at: '2026-06-02T00:00:00Z' },
  ],
};

async function withServer(fn) {
  const server = createServer({
    verifyToken: async (t) => ({ good: { customerId: 'cust-9' }, other: { customerId: 'cust-1' } })[t] ?? null,
    fetchClaim: async (id) => (id === 'C-9' ? claim : null),
  });
  await new Promise((r) => server.listen(0, r));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
  }
}

test('history requires authentication', () =>
  withServer(async (base) => {
    assert.equal((await fetch(`${base}/claims/C-9/history`)).status, 401);
  }));

test("another customer's claim history is a 404, not a 403", () =>
  withServer(async (base) => {
    const r = await fetch(`${base}/claims/C-9/history`, { headers: { authorization: 'Bearer other' } });
    assert.equal(r.status, 404);
  }));

test('the owner gets the history and no PII', () =>
  withServer(async (base) => {
    const r = await fetch(`${base}/claims/C-9/history`, { headers: { authorization: 'Bearer good' } });
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.history.length, 2);
    assert.equal(JSON.stringify(body).includes('cust-9'), false);
  }));
