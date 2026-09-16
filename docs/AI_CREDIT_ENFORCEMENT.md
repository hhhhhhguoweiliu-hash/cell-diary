# AI credit enforcement

Payment fulfillment and AI consumption share `cell_diary_storage_usage`, keyed by SHA-256 of trusted OpenID (first 32 hex characters). Payment callback code is unchanged.

## Billing

- Mini text and image requests call `analyzeMicroscope`. The server obtains OpenID from wx-server-sdk, reserves credits transactionally before calling the model, then settles actual usage. Client-supplied owner, cost and model are not trusted.
- Web reserves through webDiary before model execution. Each reservation has a random settlement capability retained only by the Next.js server; the database stores its hash. A user session alone cannot settle or refund another request's reservation.
- Bonus credits are used first, purchased credits second. Expired bonus is not restored by refunds. Repeated settlement/refund is idempotent; concurrent reservations cannot spend the same balance.
- Failed requests refund their reservation. Minimum charge is 1; input/output rates are 600/1800 credits per million tokens. Actual charge is capped at the reservation. Requests require the estimated reservation balance (which may exceed the final charge), at most 120 credits.
- Zero/insufficient balance returns `AI_CREDIT_EXHAUSTED` before model invocation. Local record editing, backup/export and offline text formatting remain free.
- Mini temporary images use a server-issued owner-specific path; the handler rejects unrelated files before downloading or deleting them.
- Sync/preference writes use transactions to avoid restoring an obsolete wallet during a concurrent recharge/charge.

## Validation

Run `node scripts/test-ai-billing.js`, payment/session tests, `node scripts/test-sync-entitlement-policy.js`, and Web typecheck/test. Synthetic tests cover paid/bonus split, exhausted wallet, concurrent last-credit reservations, duplicate settlement/refund, wrong owner/capability, expired bonus, model failure refund, authenticated text/image success and no model call at zero balance. They do not spend a real user's credits.

Deploy the three functions using `cloudbaserc.ai-billing.json`; preserve existing environment maps. Recompile the mini-program to use the new callFunction entry point. The Web API change requires its PR Preview deployment. Never merge PR #55 automatically.

## Release acceptance and operational boundaries

1. Read paid order, fulfillment ledger and wallet; require one grant per order.
2. On the updated mini-program, run one explicit AI request and refresh quota. Require a settled charge and matching wallet delta.
3. Use an isolated account at zero balance; request text and image AI. Require `AI_CREDIT_EXHAUSTED`, no provider request and no negative wallet. Do not empty a customer's wallet to test.
4. Verify client SDK cannot write wallet/charge/ledger collections. Remove or deny the legacy `wx.cloud.extend.AI` direct entry at platform level; a source-code replacement alone does not revoke already installed clients. Do not claim platform-level closure without a real denied direct-call probe.
5. A process kill or database outage after reservation can leave a `reserved` charge. Inspect the immutable ledger and provider outcome before reconciliation; do not blindly refund active requests. Ordinary handled provider failures refund automatically. No automatic stale-charge sweep is enabled in this revision.

Live deployment, platform permissions and real-device acceptance are recorded separately in `.ai/STATE.md`; local tests alone do not establish them.

## 2026-09-16 acceptance

- Deployed and read back analyzeMicroscope/webDiary/syncDiary; existing environment variables preserved. CLI updated timeouts to 120/30/30 seconds but retained existing Nodejs16.13 runtimes (runtime migration is not claimed).
- Live isolated wallet acceptance PASS: 5 credits consumed as 2 then 3; next request denied at zero; concurrent last-balance reservation has one winner; duplicate settlement/refund and wrong capability verified; 3 charges and 6 ledger entries. Synthetic rows were precisely cleaned and absence verified. Real paid wallet unchanged.
- Wallet, charges, AI ledger, payment orders/ledger, Web sessions and pairing codes are ADMINONLY, read back after changes. No client-side direct DB access to these collections exists in the current mini-program.
- One explicitly authorized synthetic TokenHub connectivity probe passed. Live mini function rejects missing trusted OpenID. Device-authenticated new-client invocation remains to be accepted.
- Billing protocol version 2 is required before Web reservation, so old clients cannot strand credits without a settlement capability. Preview must include the matching route change.
- Direct CloudBase model groups remain enabled: platform-wide disable requires explicit user approval; requested, not yet received. Source removal alone is not full legacy revocation.
