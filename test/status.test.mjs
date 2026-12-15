import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCustomerStatus, addBusinessDays } from '../src/claims/status.mjs';
import { createTtlCache } from '../src/claims/cache.mjs';

const at = '2026-06-05T10:00:00Z'; // a Friday

test('covers the four claim states (plan.md: Proof)', () => {
  const cases = {
    SUBMITTED: '2026-06-09',
    IN_REVIEW: '2026-06-12',
    AWAITING_DOCUMENTS: null,
    APPROVED: '2026-06-10',
  };
  for (const [state, expectedBy] of Object.entries(cases)) {
    const s = toCustomerStatus({ id: 'C-1', customerId: 'cust-1', state, stateChangedAt: at });
    assert.equal(s.status, state);
    assert.equal(s.expectedBy, expectedBy, state);
    assert.ok(s.nextStep.length > 0);
  }
});

test('business days skip the weekend', () => {
  assert.equal(addBusinessDays(new Date(at), 1).toISOString().slice(0, 10), '2026-06-08');
});

test('no PII leaves the domain function', () => {
  const s = toCustomerStatus({ id: 'C-1', customerId: 'cust-1', name: 'Ada', state: 'SUBMITTED', stateChangedAt: at });
  assert.deepEqual(Object.keys(s).sort(), ['claimId', 'expectedBy', 'nextStep', 'status']);
});

test('an unknown state is an error, not a guess', () => {
  assert.throws(() => toCustomerStatus({ id: 'C-1', state: 'CLOSED' }), /Unknown claim state/);
});

test('the cache expires entries and stays bounded', () => {
  let now = 0;
  const cache = createTtlCache({ ttlMs: 100, maxEntries: 2, clock: () => now });
  cache.set('a', 1);
  cache.set('b', 2);
  cache.set('c', 3);
  assert.equal(cache.size(), 2);
  assert.equal(cache.get('a'), undefined);
  now = 150;
  assert.equal(cache.get('c'), undefined);
});
