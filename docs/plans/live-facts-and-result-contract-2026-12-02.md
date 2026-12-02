# Preserve supplied facts and conversation results

**Date:** 2 December 2026, Europe/Zurich.\
**Status:** direction approved and implementation authorized by the owner; implementation completed and locally validated. See the [implementation and evidence record](../reports/live-facts-and-results-2026-12-02.md). Production activation and telephone acceptance remain separate.\
**Source baseline:** `f7c8228`, with the accepted `native_v2_autonomy` / `live-owned-2026-11-22.2` runtime and summary v10.

Preserve facts supplied anywhere in the task and publish the outcome actually
established by the conversation. The owner's clarification is explicit: facts in
the main task field, context and dedicated facts field must all reach the approved
call plan. Users do not need to move information between fields.

The governing decision remains maximum conversational freedom for Live within the
approved task. Preparation interprets the task once; Live chooses useful speech,
questions, conditional branches and completion; the existing result evaluator
interprets the conversation. The application handles source binding, technical
validation, explicit mechanical limits, persistence and media delivery.

This follows the [accepted simplification](live-orchestration-simplification-2026-11-22.md)
and the [stable checkpoint](../reports/live-orchestration-stable-2026-11-22.md).

## Incident and evidence limits

The private telemetry export captured on 2 December contains a complete substantive
conversation in which the recipient confirmed the existing appointment. The call
completed normally. Four summary responses returned HTTP 200 but failed local
validation with `TEXT_INVALID_REFERENCES`; the saved summary consequently failed
with `TEXT_RESPONSE_INVALID`.

The supplied date of birth and contact values disappeared during preparation,
before approval and Live startup. Two independent preparations omitted the values.
Their final plans retained generic statements about using personal information,
with an empty appendix. Both Live and its backend therefore lacked the requested
value. This is established data loss, not evidence of a disclosure refusal.

The result contract has a separately reproduced conflict: the plan permits
rescheduling only if the existing appointment is wrong, but the result validator
requires the observed operation to equal that rescheduling permission. It rejects
an unneeded reschedule alongside a confirmed existing appointment. Calendar
projection also assumes the reschedule happened and can downgrade the task.
Offline replay used the saved context and transcript with synthetic result objects.
The actual rejected model JSON is absent and its validation field path is null,
so the precise production rejection branch remains unproven.

These result restrictions predate the November 22 simplification. Production
records identify `live-owned-2026-11-22.2`, but omit the release SHA. Do not describe
the incident as proof of a particular newly introduced commit or assume the former
preparation auditor would necessarily have caught it. Private input, contact values,
recordings and rejected-response fixtures must not be committed to this repository.

## Preserve facts from every input field

Use the existing generator and existing approved plan fields. Update the active
[reliable preparation contract](../../apps/api/src/brief-compiler/reliable-preparation-contract.ts),
selected by [the policy router](../../apps/api/src/brief-compiler/material-preparation-contract.ts).
Changing only the historical holistic prompt would not change the active path.

The generation instructions and the description of `approvedFacts` must establish
the following behavior:

- Read `objective`, `context` and `allowedFacts` as equally valid sources of facts.
  Preserve relevant facts supplied through clarification answers and the existing
  delivery instruction as well. Field placement does not reduce factual validity
  or require the user to enter the same information again.
- Preserve all supplied facts intended to support the task, including information
  needed only if the recipient asks: identity, dates, contact details, references,
  preferences and prior events. Keep the correct owner and exact values, including
  identifier leading zeros; translate surrounding prose into the call language.
- Keep these facts in the existing primary approved context, normally
  `approvedFacts`, so Live and the backend have them at startup. Do not move ordinary
  identification or contact values into an appendix requiring a lookup. Existing
  optional reference material may continue to use the appendix.
- State explicitly that the approved localized plan is the entire runtime task
  context. A reference such as "the details are in the original text" cannot replace
  the actual values. Later explicit corrections replace the targeted earlier value
  while preserving unaffected facts and their owners.
- Preserve disclosure conditions with the affected facts. "Do not disclose
  unprompted" means retain and use when needed. An explicit withholding instruction
  remains binding. Unresolved material contradictions use the existing clarification
  behavior; do not invent a field-priority rule or silently choose a value.
- Retaining a fact does not require speaking it. Do not turn optional information
  into an opening checklist, mandatory question, success criterion or closing recap.
  Live decides whether and when the information is useful.

Facts in context or the facts list still cannot independently grant new action
powers. Preserve the existing distinction between factual sources and sources of
appointment authority. No new field router, information classifier, extraction
service, personal-data schema or semantic completeness checker is introduced.
Keep existing input and transport limits and bounded recovery for unusable output;
do not silently truncate facts or add a semantic regeneration loop.

The review, approved snapshot, Live startup and backend must use the same localized
plan. Verify the existing path through
[plan assembly](../../packages/contracts/src/call-brief.ts) and
[startup context](../../apps/api/src/voice/live-task-context.ts); do not enrich a
snapshot after approval or inject raw sources into a running call.

## Publish the observed result independently of fallback permission

Retain one post-call evaluation using the approved task, its bound source context
and the original conversation. Separate three existing responsibilities:

| Responsibility | Meaning |
| --- | --- |
| Action permission | What the assistant may commit to during the call, including conditional changes and explicit bounds |
| Task assessment | Whether the applicable requested outcome was achieved in the conversation |
| Appointment observation | What the recipient actually confirmed, for the result text and optional appointment card |

For the incident's scenario, the required result is: task achieved; existing
appointment confirmed by the recipient; conditional rescheduling not needed. The
existing slot remains the displayed slot. There is no replacement appointment and
no requirement to release the old one.

Implement this in the current result extraction, validation and projection path:

1. Let the existing evaluator describe the actual observed appointment outcome,
   independently of the single operation in the mutation permission. Reuse current
   result structures where their meaning is sufficient; make only the narrow
   versioned contract adjustment needed to express the observed operation. Update
   the provider-facing Structured Outputs schema too: `textOutputJsonSchema`
   currently restricts the outcome operation to the authority operation. There is
   no new branch graph or per-condition result protocol.
2. Remove the blanket assumption that any confirmed appointment means the optional
   fallback action happened. Accept a confirmed existing slot together with a
   successful no-change branch. An ordinary recipient status confirmation must not
   be relabelled as an executed reschedule or an assistant commitment to attend.
3. Apply calendar and operation checks to the action actually being assessed.
   A performed reschedule still requires replacement/release evidence and applicable
   bounds; an unchanged existing appointment does not. An out-of-bounds commitment
   must not become task success merely because the recipient agreed to it.
4. Keep structure, source ID, speaker, identity and date/time validation. Failure of
   an optional appointment presentation must not discard an independently valid
   core assessment and narrative. Omit the invalid optional projection and retain
   its diagnostic; never turn invalid core evidence into a successful assessment.
5. Feed the same observed result to the UI, PDF, email and calendar export. Preserve
   the appointment card for a valid confirmation of the existing slot. A recipient's
   statement remains conversation evidence, not an independent calendar API check.

The principal files are
[native-summary.ts](../../apps/api/src/text-processing/native-summary.ts),
[text-validation.ts](../../apps/api/src/text-processing/text-validation.ts),
[summary-calendar.ts](../../apps/api/src/text-processing/summary-calendar.ts) and
the existing shared result contracts. Update their tests together. Removing one
validation condition alone leaves the contradictory projection in place. Changing
the permission from reschedule to confirm-existing alone loses the authorized
fallback and is not the fix.

## Record useful validation diagnostics

Extend the existing validation error and provider-operation metadata with a stable
field path and specific reason for each rejection. Use the existing persistence
and telemetry export path. Do not store personal text or add another observer,
retry layer or automatic repair request. A repeated failure should identify the
same failing condition instead of exposing only `TEXT_INVALID_REFERENCES`.

## Implementation sequence and compatibility

1. Add anonymized regression cases for fact preservation and the result conflict,
   capturing the expected approved context and conversation outcome.
2. Update the one active preparation generator and its field descriptions. Give
   the changed instructions a new preparation policy identity using the existing
   selection mechanism; retain pinned historical behavior. Keep the plan and
   approval shapes if their data representation is unchanged.
3. Update result instructions, provider schema, validation and projection as one coherent change.
   Version the new result behavior through the existing generator-version mechanism
   and retain readers for saved results and already queued work. Add the diagnostic
   field paths/reasons in the same validation path.
4. Verify shared result consumers and run the focused acceptance cases below.
   Update the preparation/runtime references and record actual validation evidence.

Existing approvals and completed artifacts remain immutable. Retrying an old failed
result under the corrected contract creates a new artifact over the frozen original
transcript; it does not redial, re-execute an appointment or recalculate settled
credits. This plan introduces no database migration or new service as an intended
dependency. Compatibility belongs in the existing versioned paths, not a second
pipeline or a collection of deployment flags.

There is no new semantic auditor, extra model stage, mandatory per-turn backend
check, source lookup, success detector or deterministic conversation controller.
Existing voice, language, opening, interruptions, continuous audio, refusal/deletion
and playback-aware closing remain the conversational baseline.

## Acceptance cases

| Case | Required result |
| --- | --- |
| The same identification/contact facts placed separately in objective, context or the dedicated facts list | Equivalent retained values and owners in the approved localized plan and startup context; no user re-entry |
| Facts split across all three fields, repeated facts and a later explicit correction | Complete context without contradictory duplicates; the corrected value belongs to the correct person |
| Source and call languages differ; values include identifiers with leading zeros | Localized prose with exact values and intact source ownership |
| A fact is supplied with "only if asked", an explicit withholding rule, or belongs to a third party | Fact and condition survive preparation; Live uses them according to the task rather than the input field |
| An optional fact is never requested, or a requested fact was never supplied | No unnecessary disclosure or unfinished-task penalty; no invented answer |
| Information-only objective with an action command in reference context | Facts are retained without silently expanding action authority |
| Existing appointment confirmed; conditional reschedule never becomes applicable | Achieved task, confirmed existing-slot card, no fabricated replacement or release requirement |
| Recipient corrects the old slot and confirms an authorized replacement | Correct replacement outcome, with applicable bounds and release evidence |
| Recipient only offers to check, declines, contradicts an earlier answer, or agrees outside permitted bounds | Honest uncertainty or non-success as appropriate; no success from assistant assertions alone |
| Invalid optional appointment projection versus invalid core assessment references | The former preserves a valid core report with a diagnostic; the latter cannot publish an unsupported assessment |
| Historical result and failed-result retry | Old evidence stays readable and immutable; a new result cannot settle credit twice |

Use unit/contract tests for snapshot transport, references, projection and version
compatibility, including the emitted provider schema's observed-operation boundary.
Verify provider acceptance of that schema. Test the actual generator on the
source-placement and language cases:
mocked candidates do not establish that a model retains facts. Use the same existing
evaluation tooling, with no new validation service. Prompt changes do not provide a
deterministic guarantee against omissions; repeated real-generation results must be
reported as measured evidence.

Before declaring production readiness, exercise the resulting approved plan in a
controlled call where the recipient requests a supplied fact, then confirms the old
appointment without triggering the fallback. Verify the saved report and card, and
record the remaining untested scenarios. Recording the original plan did not run
model probes or telephone tests; the linked implementation record now identifies
completed local checks and model probes. Record local checks, telephone acceptance
and production activation separately.

Implementation completion requires the facts to survive every supported input path,
the existing-confirmed/no-reschedule result to publish correctly, actionable failure
diagnostics and passing compatibility checks, with no additional runtime orchestration.
