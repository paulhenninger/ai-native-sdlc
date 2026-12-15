---
id: 2026-06-02-claims-status-self-service
status: done
author: S. Kim (engineer) with claude (plan mode)
approved-by: S. Kim (routine change)
---
# Plan: claims status self-service (from intent.md 2026-06-02)

## Files that change
- `src/claims/status.mjs` (new): state -> next step and expected-by date; strips PII.
- `src/claims/cache.mjs` (new): TTL cache in front of claims-core.
- `src/api/server.mjs` (new): `GET /claims/{id}/status` behind existing auth.
- `test/status.test.mjs` (new): the four claim states, business days, no PII.
- `test/server.test.mjs` (new): auth, ownership 404, cache, error shape.

## Order of work
1. Status domain function and its tests (all four states).
2. Add the status endpoint behind existing auth.
3. Cache claims-core reads.
4. Panel against the endpoint; wire into the portal nav (portal repo, separate PR).

## Risks
- The claims-core API rate-limits at 50 rps; the panel must cache (R4).
- An ownership check done after the 401 but before the lookup would leak existence through timing;
  the lookup is cached and both failure paths return the same 404 body.
- Not done: pushing status changes to the portal (websocket). Polling on page view is enough for
  the call-deflection goal and keeps the change inside existing auth.

## Proof
- `test/status.test.mjs` covers the four claim states; `test/server.test.mjs` covers auth,
  ownership and the cache.
- `npm run verify` green; portal screenshot matches the approved mock.
