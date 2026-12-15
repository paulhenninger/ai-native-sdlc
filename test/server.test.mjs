import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/api/server.mjs';

const claims = {
  'C-1': { id: 'C-1', customerId: 'cust-1', state: 'IN_REVIEW', stateChangedAt: '2026-06-01T00:00:00Z' },
};

async function withServer(fn, overrides = {}) {
  let calls = 0;
  const server = createServer({
    verifyToken: async (t) => ({ mine: { customerId: 'cust-1' }, theirs: { customerId: 'cust-2' } })[t] ?? null,
    fetchClaim: async (id) => {
      calls += 1;
      return claims[id] ?? null;
    },
    ...overrides,
  });
  await new Promise((r) => server.listen(0, r));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`, () => calls);
  } finally {
    server.close();
  }
}

const get = (url, token) => fetch(url, token ? { headers: { authorization: `Bearer ${token}` } } : {});

test('/health is the only anonymous route', () =>
  withServer(async (base) => {
    assert.equal((await get(`${base}/health`)).status, 200);
    assert.equal((await get(`${base}/claims/C-1/status`)).status, 401);
  }));

test('the owner sees status without PII', () =>
  withServer(async (base) => {
    const r = await get(`${base}/claims/C-1/status`, 'mine');
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.status, 'IN_REVIEW');
    assert.equal(JSON.stringify(body).includes('cust-1'), false);
  }));

test("someone else's claim is indistinguishable from a missing one", () =>
  withServer(async (base) => {
    assert.equal((await get(`${base}/claims/C-1/status`, 'theirs')).status, 404);
    assert.equal((await get(`${base}/claims/C-404/status`, 'theirs')).status, 404);
  }));

test('claims-core is called once per claim within the cache window (50 rps limit)', () =>
  withServer(async (base, calls) => {
    for (let i = 0; i < 5; i++) await get(`${base}/claims/C-1/status`, 'mine');
    assert.equal(calls(), 1);
  }));

test('a claims-core failure is a 500 with no detail', () =>
  withServer(
    async (base) => {
      const r = await get(`${base}/claims/C-1/status`, 'mine');
      assert.equal(r.status, 500);
      assert.deepEqual(await r.json(), { error: 'internal error' });
    },
    { fetchClaim: async () => { throw new Error('db password=hunter2 at host x'); } },
  ));
