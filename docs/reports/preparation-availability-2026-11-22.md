# Preparation availability incident and audit — 22 November 2026

Branch: `codex/live-orchestration-simplification-plan`. Scope: local remediation;
no production deployment or real provider/telephone test was performed.

## Origin and observed failure

Commit `d00e43dd33f8c0477fa3fd7711fa8f3747f5a6d7`, dated 5 October 2026,
introduced `preparationRequestReserve` with configurable preparation and worker
capacity. Its comment required a promotional tariff review before new paid
requests after a date. The implementation threw `PREPARATION_PRICING_EXPIRED`
for every Fast request at or after `2026-11-22T00:00:00Z`. The rollout guide
explicitly documented that calendar shutdown. Git establishes this technical
origin and rationale; it does not establish who requested the product behavior.

This predates the Live autonomy change. The local failing preparation on
22 November, 19:53:09–19:53:30 UTC, pinned revision 23 and `gpt-6-luna:fast`.
Its worker made three successful input-moderation requests, then exhausted three
durable attempts. No generation request reached the provider. An offline replay
with the saved input and mocked transport reproduced the exception from the
reserve calculation before provider-operation registration.

The plain exception became generic `BRIEF_COMPILATION_FAILED`, which was
incorrectly presented as `plan_validation_failed`. The visible “reliable plan”
message therefore did not describe a model rejection or an appointment failure.
Readiness was green because database access, worker heartbeat and policy
compatibility do not exercise generation. The temporary local workaround switched
only generation to Standard, revision 24; the permanent fix restores Fast.

## Corrections

- Removed the date comparison and the clock argument from reserve calculation.
  Fast availability no longer depends on the age of the rate card. Existing rates,
  pricing versions, actual-tier accounting and explicit spending/request bounds
  are preserved. Rate updates remain explicit, versioned changes.
- Generic preparation execution failure now uses the existing service-unavailable
  presentation. Explicit invalid generated responses still use plan-validation
  presentation. Failure codes, diagnostics and bounded retry behavior are retained;
  no new validation or provider probe was added.
- Fixed an independent capacity bug in both PostgreSQL and memory: multiplying a
  positive requests-per-minute limit by the non-voice fraction could round to zero.
  The preparation share now retains at least one whole request. It cannot exceed
  the configured positive total RPM. Token, slot and cooldown limits still apply.
  Very low explicit capacity can still be insufficient to complete a preparation
  within its configured deadline; this fix does not override those limits.
- Removed expired appointment fixtures from `probe-native-profiles.mjs`. Its
  authority, task text and actor speech now share dates seven/eight calendar days
  after the current Zurich date. This prevents the test tool from reporting a
  runtime regression merely because its fixed November appointments are past.

No Live prompt, full startup context, audio transport, turn-taking, appointment
authorization or call-ending implementation changed in this follow-up.

## Audit scope and remaining time limits

Searched API, web, contracts, scripts and SQL for fixed date/epoch comparisons,
expiration, sunset, promotion and deprecation behavior. Reviewed runtime-profile
readiness, preparation policy/admission, capacity, pricing, beta controls, testing
access, Live tool routing, telephony, job scheduling and deployment controls.
No second arbitrary calendar-based production shutdown was found.

Dated prompt/model/configuration versions are identifiers, not expiration gates.
The dated public interactive demo is a standalone simulation with no API request.
Historical offline evaluations that freeze their reference clock do not expire.

Remaining time checks serve concrete operations: a preparation's own deadline,
queue age, worker leases, rolling quotas/cooldowns, the actual appointment date,
sessions and verification codes, retention and notification retries. Manual
deployment/outbound-call controls and explicit budgets remain explicit controls.
No startup model probe, new allowlist, calendar deadline or semantic check was
introduced as a substitute for the removed shutdown.

## Verification

- API: 10 affected suites, 259 tests passed, including PostgreSQL capacity/runtime,
  durable jobs, concurrent preparation, compiler, call service, text processing
  and historical pricing accounting. Database tests used disposable random
  databases, not the local call database.
- Fast preparation regression covers the instant before the former cutoff, the
  cutoff itself and January 2027 through the mocked generation/audit pipeline.
  A rejected explicit spend reservation still prevents any generation request.
- Fast plan-review translation, transcript translation and call-summary processing
  also succeed in January 2027 with mocked transport and normal reservation.
- Both capacity engines admit the first request at RPM 1 / voice reserve 90%,
  reject the second request and admit again after the rolling window.
- Web: preparation presentation suite, 8 tests passed, including legacy fallback
  without an issue payload and preserved invalid-response messaging.
- Contracts: all 27 suites / 298 tests passed. API, web and contracts TypeScript
  checks passed; the API production build and migration-copy step passed.
- Probe syntax and offline fixture checks passed across local midnight, New Year,
  DST and leap day: 24 authority validations and 18 schema checks. No paid calls.

Readiness and mocked tests do not replace the owner's real-call acceptance test.
The original failed preparation remains failed; a new preparation uses the fixed
code and current settings. Existing input and failure evidence are retained.
