---
name: secure-api-review
description: Apply the API security standard. Use whenever creating or modifying an external-facing endpoint, reviewing API code, writing an API spec, or generating an OpenAPI document.
owner: A. Patel (AppSec). Changes need the owner's approval in PR review.
---
# Secure API review

When you create or change an API endpoint:

1. **Authentication**: every endpoint requires the gateway token (`verifyToken`); no anonymous
   routes outside `/health`.
2. **Authorization and existence**: a resource the caller does not own answers exactly like one
   that does not exist (404, same body). Never 403: it confirms the id is real.
3. **Input validation**: validate path parameters and bodies against an explicit shape (length,
   charset) before using them; reject unknown fields.
4. **Audit**: every state-changing endpoint emits an audit event with actor, action, entity and
   timestamp (never the payload).
5. **Data classification**: customer ids, names, emails, addresses and claim notes are PII. They
   never appear in responses that don't need them, in logs, or in error messages. Errors return a
   generic body; details go to the internal log without PII.
6. **Abuse**: anything that fans out to a rate-limited upstream (claims-core: 50 rps) caches or
   batches, and the cache is bounded.

Then add tests for 1, 2 and 5 (unauthenticated -> 401, someone else's resource -> 404, body has no
PII), run `npm run verify`, and include its output in your summary.

This skill is advisory. The deterministic backstops are the hidden-test evals in `evals/`, the
security pass in `REVIEW.md`, and lint's `no-pii-log` rule.
