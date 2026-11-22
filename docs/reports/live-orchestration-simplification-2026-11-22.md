# Live orchestration simplification candidate

> Historical initial candidate record (`003dbfe`, runtime `.1`). The later
> [incident/follow-up](local-call-orchestration-regressions-2026-11-22.md) supersedes
> its implementation status. The accepted current checkpoint is documented in
> [stable-2026-11-22](live-orchestration-stable-2026-11-22.md).

**Date:** 22 November 2026, Europe/Zurich.\
**Branch:** `codex/live-orchestration-simplification-plan`.\
**Status:** opt-in implementation; no production activation or provider/telephone evaluation.\
**Previous baseline (with the known orchestration defect):** `e8d0e8d72cc86ade61eecd020a5b2daa0b2cc425`, `live-plan-only-2026-11-12.2`.

This implements the [approved plan](../plans/live-orchestration-simplification-2026-11-22.md).
The owner additionally emphasized avoiding new conversational checks: the purpose
is to remove orchestration, not replace it with another semantic state machine.

## Resulting behavior

Select `CALL_RUNTIME_PROFILE=native_v2_autonomy` to use candidate identity
`live-owned-2026-11-22.1`. The previous `native_v2` remains available and the checked-in
environment default is unchanged. Implementation commit `003dbfe` did not switch
an environment. The owner subsequently requested local activation for manual testing;
production remains unchanged. The separate preparation availability failure and
follow-up fixes are recorded in the [incident audit](preparation-availability-2026-11-22.md).

Live interprets the approved task, prerequisites, offered alternatives, corrections,
and short contextual answers. A spoken agreement can satisfy a meeting task without
an invented calendar-entry or invitation requirement. Application tools have no
access to the recipient's calendar and do not independently establish availability.

The ordinary appointment path has one mechanical permission check before the
dependent commitment. The check retains explicit operation, existing-appointment
identity, date/time/zone, approved windows, DST and past-time validity, price/currency,
finish deadline and unapproved-term limits. Prose conditions, recipient/service meaning,
and alternative preference remain with Live. Unknown price is distinct from free.
Changing a merely authorized candidate does not require a fictitious rejection first.

`record_appointment_result` records an observation; it is not another booking or
confirmation step. An answer can precede this internal registration. Exact matching
of appointment quotes, appointment playback marks and persistence receipts no longer
gate conversational progress. Missing captions or a failed save do not imply missing
human agreement. Live may acknowledge the result and conclude before registration.

The candidate does not schedule appointment-result reviews. The existing Responses
tool-output continuation remains necessary protocol work. Closing retains its
existing recovery, but no longer requires confirmed appointment journal state or
separate proof of a conditional no-action branch (`noActionRequired` is null).

## Preserved voice boundaries

The complete approved startup input, optional context appendix, opening, identity,
pronunciation, locale, voice, ordinary role/backchannel/interruption/closing
instructions and model settings are retained. General-task prompts and tools remain
identical. Appointment prompt edits are limited to the obsolete procedural gates.
Tests compare the preserved sections and startup data across English, German and
Russian fixtures; this is byte/content verification, not acoustic acceptance.

Audio and captions continue during backend work. The physical `LiveNativeClosing`
implementation is unchanged: observed closing quote, voiced playback, quiet tail,
matching Twilio mark acknowledgment, late-input guard, and interruption recovery
remain in force. The 400 ms farewell, 6 s quiet and 2 s confirmed-result recovery
timings are unchanged. The latter uses a current in-memory observation rather than
waiting for storage. A newer correction invalidates the old observation's fast
closing trigger. The separate 15 s trace drain remains after telephone completion.

## Observation and compatibility boundaries

The v2 payload separates permission (`authorizedAt`, which may be null), Live's
interpretation, optional transcript links, current input coverage, and persistence.
It never fabricates played delivery or retroactive permission. The backend response's
input generation is supplied by the host; the model cannot certify its own freshness.
Late observations remain evidence and do not override newer corrections. This
coverage check starts no new semantic reviewer and requests no new human answer.

Future-time validation applies to new permission. Historical observation recording
does not reject an agreement because its slot began while registration was delayed;
date validity, DST and the approved mechanical bounds still apply. Registration
does not manufacture a prior permission receipt. It also does not advance the
effect generation and revoke a concurrent closing decision for unchanged input.

Idempotent observations and relevant candidate revisions prevent duplicate or
conflicting updates. Evidence-only attachments do not force a retry of valid pending
work. A conflicting observed candidate preserves the prior unresolved arrangement.
Restore cannot turn an old capture into a fresh result because a new transcript
happens to contain the same short answer.

Observation publication precedes its serialized storage write. Pending/failed/saved
status and durable revision remain explicit; a process crash can lose a pending
observation. Existing transcript/final assessment remains the independent source for
the conversation outcome. There is no claim of durability before a successful write.
Storage failure does not become permission to make another commitment.

The user-facing appointment fallback card does not turn v2 journal state into a
conversation verdict. In particular, missing optional registration is not displayed
as “not confirmed”. The existing transcript-based summary remains the outcome source;
historical v1 cards retain their behavior.

Version 1 readers and stable transitions remain; v2 uses the existing encrypted
revision table and SQL state names. No migration or historical rewrite is needed.
Privacy deletion still fences late writes. Rollback is `native_v2` on the upgraded
build after draining calls, not an older binary. Preparation policy, compiler 17,
schema 11, approval 10 and summary v9 are unchanged. Attempt descriptors pin the
selected runtime and reject mid-attempt switching.

## Deliberate scope decision

The plan proposed preauthorizing unconditional fixed slots at startup. This
implementation defers that optimization: schema 11 permits semantic prerequisites
in the approved prose, without a reliable typed guarantee that a task is
unconditional. Guessing with regexes, adding another classifier or introducing a
parallel condition language would contradict the simplification goal. A single
dynamic mechanical check before the dependent commitment is retained. This does
not defer context loading or add routine context lookups.

## Verification

Offline verification covers the synthetic incident ordering, short agreement,
late/missing captions, later acknowledgment and substantive correction, candidate
amendment, duplicate recording, lost save acknowledgment, delayed/failed persistence,
restore, deletion and the existing closing regressions. Protocol tests exercise
actual mocked Responses event ordering and required continuations, including stale
prepare/end-call rejection and server-owned observation generation.

Final affected API verification passed **883 tests in 44 files**, covering voice,
appointment validators, configuration, native storage/privacy and profile
configuration. Web passed **515 tests in 81 files**; contracts passed **298 tests
in 27 files**. API/web TypeScript checks and the API build passed. The built profile
command verified candidate activation and return to stable on the same build,
without preparation-policy changes or provider traffic. `git diff --check` passed.

An earlier broad API run was started while the final concurrency regression and
fix were still being completed. It finished with **2,898 passed and 2 failed**:
the observation/closing race returned `stale_request`, and an existing PostgreSQL
email-language fixture exceeded its 10-second timeout. This is not a clean run of
the final source. The fresh 883-test run above includes the corrected race and all
affected voice suites. The email-language test also passed independently for both
memory and PostgreSQL (**2 passed**, same timeout); its implementation was unchanged.
The entire API suite was not rerun after the final fix.

PostgreSQL checks used a newly initialized, temporary loopback-only cluster and
random disposable test databases. Existing application databases and services were
not used or restarted. The temporary server is stopped after verification.

No production recording or transcript was added to version control. Provider
sessions, paid model probes and telephone calls were not initiated. Paired acoustic
and telephone acceptance from the plan is still required before promotion; the
offline suite cannot establish perceived naturalness, provider behavior or audible
hangup timing. Production remains unchanged.
