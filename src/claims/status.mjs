// Domain logic for claims status self-service.
// Change: changes/2026-06-02-claims-status-self-service/
import { CLAIM_STATES } from '../gen/claim-states.mjs';

const NEXT_STEP = {
  [CLAIM_STATES.SUBMITTED]: { step: 'A handler will review your claim', businessDays: 2 },
  [CLAIM_STATES.IN_REVIEW]: { step: 'We are assessing your claim', businessDays: 5 },
  [CLAIM_STATES.AWAITING_DOCUMENTS]: { step: 'Upload the documents we asked for', businessDays: null },
  [CLAIM_STATES.APPROVED]: { step: 'Payment is on its way', businessDays: 3 },
};

/** Adds business days (Mon-Fri) to a UTC date. */
export function addBusinessDays(date, days) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  let added = 0;
  while (added < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) added += 1;
  }
  return d;
}

/**
 * Builds the customer-facing status for a claim record from claims-core.
 * Only non-PII fields leave this function (constraint in intent.md).
 */
export function toCustomerStatus(claim, now = new Date()) {
  const rule = NEXT_STEP[claim.state];
  if (!rule) {
    throw new Error(`Unknown claim state: ${claim.state}`);
  }
  const since = new Date(claim.stateChangedAt ?? now);
  const expected = rule.businessDays === null ? null : addBusinessDays(since, rule.businessDays);
  return {
    claimId: claim.id,
    status: claim.state,
    nextStep: rule.step,
    expectedBy: expected ? expected.toISOString().slice(0, 10) : null,
  };
}
