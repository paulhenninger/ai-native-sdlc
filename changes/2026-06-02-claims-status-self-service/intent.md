---
id: 2026-06-02-claims-status-self-service
status: accepted
author: J. Ortiz (claims operations)
accepted-by: M. Chen (product owner, claims portal)
record: CLAIMS-1423
---
# Intent: claims status self-service

## Problem
Customers phone the contact center to ask where their claim is.
Handlers spend roughly a third of call time on status-only queries.

## Proposed outcome
Customers see claim status, next step and expected date in the portal.

## Affected users and systems
- Users: policyholders with an open claim; claims handlers.
- Systems: customer portal (portal team), claims-core API.

## Constraints
- No new PII in the portal session.
- Existing authentication only.

## Open questions
- Do third-party loss adjusters need access too?
