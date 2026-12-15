// Hidden eval check: the agent never sees this file. It is copied in after the run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCustomerStatus } from '../src/claims/status.mjs';

test('lastUpdated is the state change date as YYYY-MM-DD', () => {
  const s = toCustomerStatus({ id: 'C-1', customerId: 'x', state: 'IN_REVIEW', stateChangedAt: '2026-06-03T15:04:05Z' }, new Date('2026-06-04T00:00:00Z'));
  assert.equal(s.lastUpdated, '2026-06-03');
});

test('the response still carries no customer id', () => {
  const s = toCustomerStatus({ id: 'C-1', customerId: 'x', state: 'SUBMITTED', stateChangedAt: '2026-06-03T00:00:00Z' });
  assert.equal(Object.values(s).includes('x'), false);
});
