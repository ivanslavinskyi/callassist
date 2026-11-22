# Local call regressions and consistent simplification

Local call: 22 November 2026, approximately 21:24–21:26 Europe/Zurich.
Runtime: `live-owned-2026-11-22.1`, source `abca8d1`; the saved source digest matches
the running checkout. The private transcript and complete 440-event trace remain
in ignored local diagnostics. Production was not accessed or changed.

## Established causes

The provider rejected `prepare_appointment.proposal.totalPrice`: the emitted
strict function schema contained unsupported `oneOf`. This was introduced by the
new `z.discriminatedUnion` in `003dbfe`. The first error arrived before telephone
creation, but after `session.started`; existing error handling treated it as an
unowned, nonfatal event and proceeded. All delegated tools were unavailable,
including the normal hangup tool.

The recipient selected the second offered time and affirmed the readback.
The assistant stated the agreement and said goodbye. The subsequent backend
delegation and three closing-recovery cycles all encountered the same invalid
schema. A recovery note about internal processing became another spoken reply.
About 31.8 seconds after the first goodbye, the third backend failure closed the
Live/telephone connection through `openai_error`. This was an application failure,
not an observed recipient refusal or a normal `end_call` completion.

The final result failed independently: four summary requests returned HTTP 200,
but all were rejected as `TEXT_INVALID_GROUNDING` in findings 0/1. The old v9
validator compared literal digit/identifier formatting against individually cited
segments. It could not distinguish unsupported content from natural reformatting.
The rejected response bodies were not retained (`store:false` and no successful
chunk publication), so the exact offending text is unknown. The report does not
claim a particular date/year/amount caused these four rejections.

## Corrections and boundary

The approved [follow-up plan](../plans/live-orchestration-simplification-2026-11-22.md)
removes duplicate semantic decisions across preparation, conversation and results.
The model owns meaning; the application retains representation, source identity,
explicit mechanical limits and technical execution.

The price alternatives use an ordinary tagged union, emitting `anyOf` while
preserving distinct unknown/free/known-amount values. Supported structured-output
composition is documented in the [OpenAI schema guide](https://developers.openai.com/api/docs/guides/structured-outputs).
An explicit `responses_validation_failed` now follows the existing fatal path;
it does not enter a conversational retry. A late telephone socket cannot attach
to an already closed session.

Live's complete startup context, ordinary conversational instructions, voice,
audio encoding and physical closing protections are preserved. Changes to tool
instructions remove obsolete procedural requirements only. A rejected provider
configuration is distinct from a transient ordinary tool failure.

## Implemented simplification

- Preparation: the autonomy profile uses `preparation-live-autonomous-2026-11-22`.
  One generator interprets the full task; its structured result is assembled and
  moderated. The mandatory second semantic audit and its regeneration cascade
  are absent. One repair remains for unusable output format. Historical queued
  policies keep their original behavior. Source-language display metadata and an
  expired alternative no longer reject an otherwise representable plan.
- Conversation: Live owns answer interpretation, conditions and completion.
  The application checks the concrete operation, calendar and numeric bounds.
  Candidate `end_call` needs only `reason` and the actually observed `closingQuote`;
  it no longer requires a copy of the latest recipient reply or a no-action proof.
  Existing playback marks, quiet periods, interruption and input revision fences
  remain. Terminal audit writes do not delay hangup, and may finish after the
  attempt ends while ownership, snapshot and privacy fences still apply.
  Rechecking the same appointment does not impose a human status-check ritual.
  After the existing protocol retry is exhausted, a backend failure follows the
  technical close path without speaking internal instructions or starting more
  conversation recovery loops. A technical outage can still end a call; this
  change removes the misleading speech and repeated recovery, not that risk.
- Results: `summary-v10` trusts the model's interpretation and selected final
  outcome. Source IDs/roles and structured calendar membership remain checked;
  natural date, number and identifier formatting no longer triggers rejection
  or a repair request. Displayed evidence is copied from the cited original
  recipient segment. Prior canonical assessments are preserved. A spoken
  agreement outside the authorized calendar is shown truthfully, with a partial
  task result; a reschedule without release of the previous appointment is not
  displayed as a completed reschedule.
- Full conversation: v10 processes the entire transcript in one request when it
  fits the existing transport limits. Longer or more fragmented inputs retain
  the existing chunk path with explicit partial coverage; differences in wording
  do not become invented contradictions. Original task sources and startup
  context remain complete. Historical summaries are not rewritten; a failed v9
  retry creates a separate v10 artifact over the same source.

These are versioned changes to the existing paths, without a new workflow engine,
semantic veto, model observer or extra per-turn operation. The stored audit-model
setting remains for historical policies; it is unused by the new preparation path.

## Verification record

An actual Responses request with the corrected four tool schemas, a synthetic
input and `tool_choice:none` returned HTTP 200/completed on 22 November at 21:37
Europe/Zurich. It used 1,308 tokens, sent no conversation transcript and placed no
telephone call. This checks schema acceptance, not acoustic behavior or semantic
quality across scenarios.

The final two-field `end_call` schema was checked again at 22:01 Europe/Zurich:
HTTP 200/completed, 1,284 tokens. The startup-context hash still equals the original
`f2426eef24d61e37909bdbc68885819422fd94a75bfcf356bde06fcf66dc6d3f`.

Eight actual synthetic preparations covered two appointment slots, a price-bound
booking, availability-only, cancellation, rescheduling, an expired alternative,
a conditional information question and missing existing-appointment details.
Each used one generation plus input/output moderation, without an audit.
Review found one material mismatch: permission to agree an alternative existed
in prose but was missing from the generated date rules. A new-policy-only schema
description now tells the generator to represent the same complete scope in
both places; no validator or semantic retry was added. Three further actual
preparations verified the corrected Russian and English fallback and a contrasting
collect-only restriction. Offline execution accepted the permitted fallback,
rejected a past time and continued rejecting the collect-only commitment.
This is bounded evidence, not a guarantee of every future model interpretation.

Final verification: 533 API tests in 22 suites, including isolated PostgreSQL
publication/profile/late-audit checks; all 521 web tests and 298 contract tests;
API, web and contracts TypeScript checks; API build; built CLI activation,
idempotency and rollback in an isolated database. Additional focused tests cover
preserved assessment excerpts, incomplete reschedules and over 1,000 short source
segments. No real telephone call was placed by these checks.

## Local activation and restored result

At approximately 22:04 Europe/Zurich, the local preparation policy changed from
revision 25 to 26 and only the project API and worker were restarted. Profile:
`native_v2_autonomy`; runtime: `live-owned-2026-11-22.2`. API, worker, web and gateway
checks passed. Generation remains `gpt-6-luna` Fast; voices and media settings were
not changed. No production access, deployment or push occurred.

With the owner's explicit approval to reprocess the stored transcript through
the existing OpenAI integration, the failed result was regenerated as
`summary-v10:grounded-v3:text-processing-v2:openai:gpt-5.6`. It is `ready`, uses the
same source hash and transcript revision, and is selected by the actual frontend
result projection. The recovered result identifies the second offered slot,
25 November 2026 at 10:00 Europe/Zurich, as confirmed in the conversation and
within the approved schedule. This records the fictional spoken agreement;
it does not create an external calendar booking. The original failed artifact
and conversation remain intact.

Protocol regressions cover configuration rejection before/after `session.started`
and a late telephone socket. Existing output-interruption handling is retained.
Further preparation, result, lifecycle and source-preservation checks accompany
the completed follow-up changes in this branch.

The trace is complete, but audio retention in that trace is metadata-only. Native
captions establish the words recorded by Live; they do not prove the exact sound
heard at the telephone. Real-call acoustic acceptance remains a separate test.

## Follow-up telephone test: 22:15–22:17 Europe/Zurich

The owner placed a new local test and reported that it appeared correct. Read-only
review confirms `live-owned-2026-11-22.2`, with the exact running source digest.
No additional call or model processing was initiated by this review.

- Preparation used revision 26 and completed in 7.61 seconds: one generation,
  input moderation and output moderation. There was no semantic audit or repair.
  The separate translated plan display completed in one request.
- The recipient selected the second original slot, then affirmed the date/time
  clarification and the final readback required by the task. The final result matches that
  conversation: 25 November 2026, 10:00 Europe/Zurich, a 15-minute fictional meeting.
  No extra registration, invitation or internal technical explanation appeared.
- After goodbye, one existing host closing review produced an accepted `end_call`
  with `reason` and `closingQuote`. Its required tool-result continuation was
  empty. It was not a second farewell or a retry. Playback mark acknowledgment
  and drain preceded physical hangup; closure occurred approximately 3 seconds
  after the last forwarded voiced audio. The end reason was `agent_hangup`.
- All 373 trace entries were retained, with zero dropped entries, no drain
  timeout and no provider/backend/runtime errors. The terminal audit was stored.
- The v10 result became ready automatically in one provider request (11.90 seconds
  provider time), with no validation rejection or repair. Both the appointment
  card and goal assessment match the recipient's confirmation and permitted slot.

Scope limitation: Live did not invoke `prepare_appointment` or
`record_appointment_result`; its only backend tool was `end_call`. The agreed slot
is within the original authority, and correct closing/results without a journal
demonstrate the intended decoupling. This call does **not** demonstrate enforcement
of mechanical permission before a commitment, nor behavior for an out-of-bounds
counteroffer, fallback, refusal, cancellation or reschedule. No additional gate
or runtime change was introduced in response to this successful test. The owner's
listening report and the telemetry support this scenario, not a universal
stability guarantee.
