---
id: 2026-06-02-claims-status-self-service
status: approved
author: claude (design pass, /spec), reviewed by M. Chen
approved-by: M. Chen (product owner), security concern closed with A. Patel (AppSec)
skills: secure-api-review, ux-standards
---
# Spec: claims status self-service

## Requirements
- R1. A signed-in customer can see, for each of their claims: the status, the next step, and the date
  the next step is expected by (or no date where it depends on the customer).
- R2. Status covers the four claim states claims-core reports today: SUBMITTED, IN_REVIEW,
  AWAITING_DOCUMENTS, APPROVED. An unknown state is an error, never a guessed label.
- R3. A customer can never see, or learn the existence of, another customer's claim.
- R4. The panel works within claims-core's 50 rps rate limit at peak portal traffic.

## Design
- `GET /claims/{id}/status` in the claims API, behind the gateway JWT the portal already uses
  (verifyToken). Response: `{claimId, status, nextStep, expectedBy}`.
- Expected dates are business days from the state change: SUBMITTED +2, IN_REVIEW +5, APPROVED +3.
  AWAITING_DOCUMENTS has no date: it waits on the customer.
- Responses from claims-core are cached per claim for 30 seconds.
- Portal: a StatusPanel on the claim detail page, matching the approved mock (Claude Design export).

## Policies applied
- secure-api-review: auth on every route but /health; an unowned claim answers exactly like a missing
  one (404, not 403); no PII in the body, logs or errors.
- ux-standards: plain-language next steps, dates as calendar dates, no internal state codes shown
  without a label.

## Areas of concern
- [AppSec, A. Patel] Returning 403 for someone else's claim would confirm the claim id exists ->
  resolved: answer 404 for both (R3).
- [Claims ops, J. Ortiz] Expected dates read as promises -> resolved: copy says "expected by", and
  AWAITING_DOCUMENTS shows no date.

## Open questions
- Third-party loss adjusters: out of scope for this change (they use the handler console).
  Carried forward as a separate intent if claims ops wants it.
