# Stable Live orchestration checkpoint

**Decision date:** 22 November 2026, Europe/Zurich.\
**Status:** the product owner accepted the current implementation as stable after
the successful local telephone test and explicitly requested merge to `main`, push
and CI verification. Production deployment is not part of this operation.\
**Checkpoint:** annotated tag `stable-2026-11-22`, published only after the `main`
push CI succeeds for the exact tagged commit. Its annotation records the commit
and successful CI run URL; old stable tags are not moved.

## Accepted implementation

The checkpoint combines the implementation in `003dbfe`, the preparation
availability correction in `abca8d1`, the consistent simplification in `8d75a2d`
and the real-call validation in `8150c1f`. Maintained documentation and the
environment example now identify the accepted profile consistently. The example
does not modify existing environment files, deployed services or the code's
no-profile compatibility behavior.

| Component | Accepted identity |
| --- | --- |
| Profile selector | `CALL_RUNTIME_PROFILE=native_v2_autonomy` |
| Profile release | `native-v2-autonomy-2026-11-22-v2` |
| Preparation policy | `preparation-live-autonomous-2026-11-22` |
| Voice implementation | `live-owned-2026-11-22.2` |
| Summary | `summary-v10:grounded-v3:text-processing-v2:<driver>:<model>` |
| Display review | `review-translation-v1:text-processing-v2:<driver>:<model>`, unchanged |
| Compiler / plan schema / approval | 17 / 11 / 10, unchanged |
| Summary extraction / schema-11 source context | `native-summary-v3` / 3, unchanged |
| SQL catalog | `0001`–`0116`, unchanged |

- Preparation uses one structured generation, not a mandatory semantic auditor.
  Format repair is bounded; moderation and technical admission/budget limits remain.
  Historical policies remain pinned. There is no hidden Fast pricing-expiry date
  and no artificial minimum preparation admission at zero configured capacity.
- Live owns meaning, conditions, corrections and completion. Mechanical permission
  checks use the approved operation, calendar and numeric bounds. Spoken agreement
  and closing do not depend on a completed appointment journal or exact recipient
  quotation. Terminal audit persistence cannot delay physical hangup.
- Ordinary Live speech instructions, complete startup context, voice, audio,
  interruption handling and playback-aware closing are preserved. Invalid provider
  tool schemas are fixed; an unrecoverable backend failure no longer starts spoken
  internal narratives and repeated recovery cycles.
- V10 results use the original conversation and model-selected outcome, with source
  references and structured date checks. Natural number/date/quote formatting is not
  a separate veto. Full input is evaluated together within existing transport limits;
  larger inputs retain explicit partial coverage. Prior canonical settlements and
  historical artifacts are not overwritten by display revisions.

## Evidence and boundaries

The final affected API run passed 533 tests in 22 suites, including isolated
PostgreSQL tests. All 521 web and 298 contract tests passed, as did API/web/contracts
type checks, the API build and built profile activation/rollback checks. Actual
provider requests accepted the final tool schemas. Eleven synthetic preparations
covered ordinary and conditional appointment/information tasks; a missing fallback
in the generator's date rules was corrected and retested against collect-only scope.

The owner's 22:15–22:17 local telephone test used the exact current runtime/source
digest and the new preparation policy. Preparation completed in 7.61 seconds with
one generation and no audit/repair. The ordinary appointment result was correct;
one accepted `end_call` closed after playback drain, about three seconds after the
last voiced audio. All 373 trace entries were retained without runtime/provider
errors. V10 result generation succeeded automatically in one request. The owner
reported that the call appeared correct.

That call selected an original permitted slot and did not invoke
`prepare_appointment` or `record_appointment_result`. It demonstrates correct
dialogue, closing and results without a journal, but does not establish precommit
permission-tool enforcement or telephone behavior for an unauthorized counteroffer,
fallback, refusal, cancellation or reschedule. Stability acceptance is the owner's
selected source baseline, not a claim of universal model correctness or production
validation. The [detailed regression and acceptance record](local-call-orchestration-regressions-2026-11-22.md)
preserves the evidence and remaining coverage.

CI supplies repository-wide lint, dependency audit, migration/cutover, unit and
integration tests, encryption/backup recovery, build and built-profile checks.
The tag is created only after these pass for its exact `main` commit. Green CI
authorizes no automatic deployment; see the [separate activation contract](../plans/production-activation-stable-2026-11-22.md).

Private call data, diagnostics, credentials and host state remain in ignored local
operational directories. Existing `native_v2` and managed profiles are available
on this build; their availability does not make an older binary compatible with
new preparation policies or summary artifacts.
