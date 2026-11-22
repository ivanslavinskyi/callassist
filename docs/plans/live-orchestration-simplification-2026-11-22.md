# Live orchestration simplification and voice preservation

**Date:** 22 November 2026, Europe/Zurich.\
**Status:** consistent follow-up implemented and locally activated as `live-owned-2026-11-22.2`, preparation policy revision 26. Automated, database and actual provider checks pass; the failed result was regenerated successfully. The owner's new telephone test at 22:15–22:17 Europe/Zurich passed the reviewed preparation, ordinary agreement, closing and result paths. Alternative scenarios and the precommit permission-tool path remain untested by this call. Production remains unchanged.\
**Source baseline:** `e8d0e8d72cc86ade61eecd020a5b2daa0b2cc425`, stable checkpoint `stable-2026-11-13`.\
**Voice baseline:** native v2, `live-plan-only-2026-11-12.2`; compiler 17, plan schema 11, approval 10, summary v9.

The owner subsequently designated this implementation the
[stable-2026-11-22 checkpoint](../reports/live-orchestration-stable-2026-11-22.md)
and requested merge/push followed by CI. Production activation remains a later,
separate operation; the original baseline and investigation below are historical.

## Follow-up scope after the local call

The local test on 22 November reached a spoken agreement, but an unsupported
tool-schema keyword disabled the entire delegated backend, including `end_call`.
The application ignored the startup rejection and repeatedly retried that broken
configuration after goodbye. Separately, four successful summary responses were
rejected by literal numeric comparisons. The rejected prose was not retained;
its exact failing literal cannot be recovered. These failures require removing
coupling and duplicate judgments, not more runtime semantic guards.

The revised implementation boundary is consistent across all three stages:

| Stage | Model responsibility | Application responsibility |
| --- | --- | --- |
| Preparation | Interpret the complete task, conditions, clarification needs and supported scope in one structured generation. | Assemble the approved plan, preserve identity and authority, validate shape and transport limits. Keep one bounded repair for unusable output; remove the mandatory second semantic audit. |
| Conversation | Interpret answers, corrections, commitments and completion. | Check explicit mechanical limits before commitments, retain observations, and execute playback-aware closing. Diagnostic storage and exact recipient quotation do not authorize or delay conversation progress. |
| Result | Interpret the complete original conversation, choose the final appointment outcome and write the summary. | Validate source identities/references, derive displayed quotations from cited source text, check the chosen date/time against authority and publish. Do not reject natural numeric formatting or infer contradictions from paraphrases/unused alternatives. |

Concrete follow-up work:

1. Emit supported provider schemas and test the emitted boundary. Treat an explicit
   Responses-configuration rejection as a technical session failure; do not retry
   identical configuration through conversation recovery.
2. Give the autonomy profile a versioned preparation policy with one generator,
   no blocking critic, and no audit/semantic-regeneration cascade. Preserve full
   generation context and Live startup context. Preserve expired alternatives
   as task data; validate the actual proposed commitment against current time.
3. Reduce candidate `end_call` to its meaningful operation and closing evidence.
   Keep playback, quiet tail, marks and interruption protections. Make terminal
   audit persistence independent of physical hangup. Rechecking an unchanged
   appointment must not manufacture a human status-confirmation ritual.
4. Version the result change as `summary-v10`: reference-based narrative checks,
   source-derived audit quotation, model-selected final outcome and separate
   calendar eligibility. Prefer one request with the whole transcript within the
   existing input limit. Chunked evidence without a whole-conversation evaluation
   remains explicitly partial; textual differences are not a contradiction test.
5. Preserve historical queued policies, v9 summaries and approved snapshots. A
   retry of the failed v9 result creates a new v10 artifact over the same source.
   Existing billing settlements are not recalculated by a display revision.
6. Test ordinary information requests, short contextual answers, two time choices,
   fallback conditions, refusal, cancellation/rescheduling, corrections, missing
   captions, storage failure and natural hangup. Include real provider schema
   acceptance and regenerate the reported result from the original transcript.

No new semantic classifier, general workflow language, per-turn observer, context
lookup, extra TTS stage or replacement conversation controller is part of this work.
Authentication, consent/deletion, immutable source binding, explicit spending and
time bounds remain separate technical responsibilities.

The follow-up implementation and evidence are recorded in
[the local regression report](../reports/local-call-orchestration-regressions-2026-11-22.md).
All six implementation steps above are complete. Protocol tests cover closing;
schema acceptance and preparation evaluations do not replace a real acoustic test.
The original design and investigation below remain as the decision history.

The application should enforce the user's explicit, mechanically checkable limits
while Live owns conversation meaning and progress. Agreement in the conversation
must not depend on completing an internal booking ritual. Recording an observation
must not cause the recipient to repeat an answer already understood by Live.

The owner explicitly accepts the current Live instructions, natural voice behavior
and complete approved task context at startup. These are the starting point to
preserve. Simplification targets appointment authorization, result recording and
redundant backend intervention around that working runtime. Reliable, natural
closing is an equal release requirement, not a later optimization.

## Scope and governing decisions

1. Keep the current approved localized plan as the single task definition. Reuse
   its objective, criteria, conditional follow-ups, facts and typed authority.
2. Preserve full approved context at startup for Live and its delegated backend.
   Do not replace it with summaries, staged disclosure by the application, or
   routine context lookup. Existing user-directed confidentiality conditions still
   determine what Live may say to the recipient.
3. Preserve the working Live conversational instructions. Make only the smallest
   edits needed to remove contradictory appointment and journal prerequisites.
   Preserve opening, pronunciation, language, addressing, backchannel,
   interruption, ordinary delegation and natural closing instructions.
4. Keep Live as the owner of interpretation: meaning of a short answer, applicable
   condition, substantive correction, need for clarification and task completion.
5. Keep application validation of representable user constraints and technical
   identity. Remove mandatory semantic rejudgment and exact quotation repair from
   the ordinary conversation path.
6. Separate permission, conversation observations, persistence and media delivery.
   Missing internal registration is not missing human confirmation.
7. Preserve the current media and physical closing implementation initially.
   Reduce appointment intervention before changing any closing recovery policy.
8. Introduce no general task DSL, new branch graph, universal success compiler,
   per-turn observer model, new TTS stage or second conversation controller.

This plan does not change models, selected voices, VAD, audio encoding, admission,
recording policy, pricing, credits or post-call transcription policy. It does not
add calendar integrations. Future tools with external effects would need their
own execution authorization and receipts; that future work is not a reason to
make a spoken meeting agreement imitate a calendar API transaction.

## Incident and established evidence

On 21 November a fictional meeting scenario asked the assistant to offer times,
repeat the chosen date, time and purpose, and obtain confirmation. Live obtained
a short affirmative answer to that complete readback. Internal appointment
authorization was created afterwards. A second affirmative answer was treated
by the backend as availability only, and the conversation escalated to asking
the recipient to create an invitation. That extra procedure was not part of the
approved task.

After an explicit result eventually arrived, `record_appointment_result` rejected
the actual later request paired with its answer. The same answer was accepted
when the backend substituted an earlier availability recap as `assistantQuote`.
The first speech after authorization had been frozen as the action's delivery
receipt, preventing the later actual request from satisfying the quote check.

The local investigation established:

- All 55 manifest-listed files matched their sizes and SHA-256 hashes. The
  affected attempt has 1,169 trace events with no sequence or payload loss.
- All 17 associated provider operations succeeded. The export's unrelated
  unfinished operation does not establish a transport fault in this call.
- There were 14 backend Responses requests, four appointment recovery reviews
  and four closing recovery reviews. The other four calls had one to four
  backend requests each. These counts describe different units and are not
  interchangeable with function calls or Live delegations.
- The affected call reached 39,820 input tokens for one backend request and a
  9.658-second input-stop-to-next-speech-forward interval. Those measurements
  do not establish acoustic latency or prove that context length caused the delay.
- Seven targeted existing suites passed, totaling 132 tests. A separate in-memory
  reproduction of the first-recap/later-request sequence still reproduced the
  false rejection and acceptance after changing only the assistant quote.

The original export, recordings, identities and exact production dialogue remain
outside Git. During implementation, create a fictional regression fixture that
preserves event order and the failure mechanism. Record the private source
mapping in the existing ignored operational location. The investigation used
native transcripts and traces; the recording was not independently audited by
listening. New acoustic acceptance remains necessary.

## Current boundaries and their disposition

The current [proposal validator](../../apps/api/src/appointments/native-appointment-authorization.ts)
checks normalized action data, calendar bounds and numeric limits. It also requires
literal supporting quotes and condition identifiers. The
[appointment journal](../../apps/api/src/voice/native-appointment-call.ts) makes
confirmation depend on an authorization episode and its frozen delivery quote.
The [runtime](../../apps/api/src/voice/native-live-v2-call.ts) uses journal state
both for reviews and permission to end with `objective_resolved`.

| Responsibility | Target treatment |
| --- | --- |
| Valid date/time, approved windows, time zone, DST and future time | Keep deterministic checks. They establish permitted time, not recipient availability. |
| Supported operation and exact existing appointment where relevant | Keep binding to approved authority. Recipient speech cannot grant a different operation. |
| Price, currency and finish deadline | Keep arithmetic checks when explicitly required; Live supplies interpreted normalized facts. |
| Semantic conditions, parties, service, correction and selection meaning | Live interprets the approved plan and actual conversation. Do not add another routine semantic judge. |
| Evidence references | Preserve source identity, speaker, chronology and revisions for audit; missing captions do not require new human speech. |
| Exact quote matching and natural-language numeric parsing | Remove as mandatory conversational success gates for the candidate runtime; retain historical readers and required diagnostic evidence. |
| Appointment playback bookkeeping | Decouple from whether an agreement exists. Never equate the first post-authorization utterance with the requested commitment. |
| Candidate deduplication and one active arrangement | Preserve identities and correction/reconciliation behavior; retries cannot create another commitment. |
| Closing media evidence and playback marks | Preserve the current protected closing subsystem, including its quote adapter initially. Appointment changes must not weaken it. |
| Session/attempt/snapshot identity, refusal and deletion fences | Preserve independently of appointment simplification. |

Checks such as `serviceMatches` and `detailsMatch` already depend on model
interpretation. A boolean plus a literal quote is not independent verification of
meaning. The new boundary must be explicit: code validates structured facts
against approved constraints; Live interprets the audio and language. Code cannot
prove that a model-supplied price or confirmation correctly represents the audio.
Evidence, evaluation and truthful uncertainty remain necessary.

## Target conversation and tool flow

### Existing plan and startup context

Use the existing approved objective and criteria to distinguish a spoken
agreement from a request to a provider to perform an operation. A short affirmative
answer to a complete meeting readback can satisfy an agreement task. A promise to
check availability cannot satisfy a task to obtain a provider booking. An offered
invitation is an optional new topic unless the approved task requires it.

Do not create a mandatory new completion schema to express this distinction.
First evaluate it using the existing plan and precise appointment instructions.
If evaluation demonstrates a specific ambiguity that cannot be expressed
reliably, document that case before adding a small versioned field. A new field
must not introduce another compiler stage or another model gate.

All relevant approved task information remains available from session start.
Preserve the approved-plan boundary: original raw sources and audit-only quotes
do not become voice instructions. Existing optional reference access may remain,
but it must not become a substitute for full startup task context.

### Necessary permission checks

Reuse the current typed appointment authority and one deterministic candidate
validator. A valid result states which candidate and approved snapshot it covers,
and which mechanical constraint failed when invalid. It provides no spoken script
or general reassessment of the dialogue.

For fully specified choices whose required facts and prerequisites are already
known, validate at startup and supply that existing permission alongside the full
plan. This can eliminate a redundant conversational round trip. A window of
possible times, an unresolved price or a conditional branch is not automatically
prevalidated merely because an appointment authority exists.

Bind prevalidated permission to the candidate, snapshot and a bounded validity
period derived from trusted application time. Eliminate the later check only
when time-sensitive bounds remain valid throughout that period and the relevant
prerequisites remain unchanged. A near-term slot that can become past during the
attempt uses the dynamic path. Later corrections revoke the affected permission;
startup validation does not authorize ignoring changed facts. Dynamic checks use
current trusted time at the required candidate boundary.

For a dynamic proposal, Live gathers and normalizes the necessary facts, then uses
the existing delegation route to perform the required mechanical check before
making the dependent commitment. Other useful speech continues while work runs.
The result applies only to that candidate; changed date, amount, currency or other
relevant terms requires renewed validation before a new dependent commitment.
Avoid an additional synchronous database prerequisite for a permission that can
be checked from an immutable approved snapshot and current candidate.

For example, with a CHF 100 ceiling and a finish deadline, Live interprets the
recipient's quoted total and duration. Code checks the amount/currency and
calculated end time. Unknown, approximate or conditional terms stay unknown
until materially resolved; do not normalize them into invented exact values.
For a semantic condition such as a named practitioner, Live applies the condition
without a parallel language classifier. A factual reference is not an additional
grant of authority.

The present media path does not inspect or block every spoken commitment. The
requirement to wait for a dependent permission remains a model instruction,
supported by evaluation. Hard enforcement of real application tool effects is
separate; do not claim that journal validation can undo already spoken words.

### Observations and result recording

Live interprets a response together with the relevant question and subsequent
corrections. It can acknowledge an allowed agreement and move to the existing
natural closing without waiting for a database result-recording receipt.

Make recording a lightweight operation in the existing tool/persistence path.
Reuse existing transcript identities and observation structures where possible.
Capture the candidate identity, observed result, relevant source references and
observation revision. The exact transport shape should be the smallest change
needed by the supported Live/delegation interface; no new conversational stage
or always-running extraction model is required.

Missing or delayed references are an internal evidence-coverage state. Resolve
them from arriving captions or existing post-call processing; never fill the gap
with fabricated quotes. Distinguish that state from an uncertain human answer.
Keep literal excerpts for inspection when useful, without asking the model to
reproduce an exact string to unlock conversation progress.

Late journal creation must preserve the original observation time and result.
It cannot grant retroactive permission: a conversation outside the approved
limits is recorded as an observation plus an authority discrepancy. An actual
out-of-bounds commitment needs an honest conversational correction when possible.
The system must not conceal it by refusing to store what happened.

Persistence remains required operational work. Use existing durable mechanisms
and explicit finality/coverage to reconcile delayed records. A storage failure
must be visible internally and in affected result availability, but must not
become a claim that the recipient failed to confirm. Telephone closure does not
wait for post-call reconciliation. No reconciliation job may redial, repeat a
spoken commitment or execute a new appointment.

Claim durable capture only after successful persistence or successful handoff to
a durable queue. An in-memory pending write is not that handoff. Recovery may use
retained transcript/evidence when available; a crash before handoff can leave
unrecoverable gaps, which must remain explicitly missing or unknown. Do not
invent a saved result or promise that reconciliation can reconstruct lost audio.

### Corrections and repeat execution

Preserve a stable candidate/action identity and version. An explicit rejection
may permit a different authorized proposal; a correction to an already accepted
arrangement requires understanding its actual current status before another
commitment. Rescheduling must account for replacement of the old appointment.

Apply late results only to the matching candidate and relevant condition revision.
An unrelated acknowledgment or goodbye does not invalidate an already sufficient
result merely by incrementing a global input/caption counter. A real correction
to that candidate or its prerequisites does. This distinction follows Live's
interpretation and structured result revision; it adds no background classifier.
It does not relax the separate conservative input checks of the closing subsystem.
Ignore duplicate delivery of the same result. A stale tool result cannot overwrite
a later correction. Recovery after process interruption records uncertainty when
needed; it does not repeat an appointment request automatically.

## Protect the working voice and closing behavior

### Voice and prompt invariants

- Keep models, selected voices, native audio transport, VAD and interruption
  behavior fixed for the initial baseline/candidate comparison.
- Keep the accepted introduction, Shprohli pronunciation, German greeting,
  disclosure, addressing, language and speaker-role rules.
- Preserve all complete approved startup context and supported limits. Compare
  both Live and backend startup payloads before and after the change.
- Preserve ordinary conversational instruction sections. Review a prompt diff,
  marking every change with the specific obsolete appointment/journal obligation
  it removes. A wholesale prompt rewrite fails scope review.
- Continue forwarding audio and captions while backend work is running. Do not
  introduce an occupancy-based mute, synthetic silence or application-owned TTS.
- Let Live speak the factual outcome or uncertainty, thanks and goodbye in its
  existing style. Do not require a perfect recap, an extra question or a second
  farewell to satisfy an internal operation.

The [10 November polish record](native-call-polish-2026-11-10.md) documents why
backend-based muting is prohibited: it clipped both readback and closing, lost
usable caption evidence and prevented application hangup.

### Closing remains a protected subsystem

Keep the existing path through `end_call`,
[LiveNativeClosing](../../apps/api/src/voice/live-native-closing.ts) and
`prepareAgentHangup`. Initially preserve its observed-closing quote adapter,
continuous audio observations, revision checks and exactly-once hangup behavior.
Do not apply the removal of appointment quote gates to closing by analogy.

The current continuous-mode settings remain unchanged during initial
implementation and acceptance:

| Mechanism | Preserved behavior |
| --- | --- |
| Closing observation | Actual concluding text plus at least 100 ms of observed voiced audio |
| Quiet tail | 1,000 ms before sending the current playback mark |
| Playback completion | Actual matching Twilio mark acknowledgement |
| Late-activity guard | 350 ms after acknowledgement before accepting the drain |
| Revocation | New relevant media/input/captions invalidate pending playback permission |
| Interrupted closing bound | Existing 30-second recovery deadline; never proof of successful delivery |
| Provider trace drain | Existing separate 15-second grace after call closure; never keeps the telephone connected |

A mark returned after `clear` is not proof of playback. A mark from an older
revision cannot close a resumed conversation. Recipient speech in progress must
not be cut off by the interrupted-closing deadline. When substantive conversation
resumes, the old closing deadline must be cancelled.

Separate permission to disconnect from classification of task success. Remove
the dependency on a `confirmed` appointment journal once the new observation
path is ready. Preserve the actual observed farewell, fresh input handling and
playback safeguards. Live still must not claim a result it does not have; an
unresolved user task can end honestly with uncertainty. A pending internal save
does not convert an achieved agreement into `cannot_proceed`.

The current API path obtains `end_call` through Responses delegation. Preserve
that route and required function-output continuations until the supported
protocol proves an alternative. Do not promise arbitrary direct Live function
calls or remove required `response.create` continuations to reduce a counter.

### Preserve closing recovery while reducing appointment recovery

Remove appointment-result reviews whose only trigger is a missing journal entry.
Do not simultaneously remove the closing fallback: prior accepted runs show that
Live does not always initiate closing delegation after a farewell.

Keep current closing scheduling initially: farewell hint at 400 ms, unknown
farewell/quiet fallback at 6,000 ms, and existing interruption recovery. Preserve
the 2,000-ms `confirmed_action_without_end_call` closing recovery too: when journal
state is decoupled, bind this recovery to the accepted current result observation,
with equivalent freshness and deduplication, rather than to completion of a save.
It is distinct from the `delivered_action_without_result` appointment review that
this plan removes. A provisional fragment or a persistence callback must not
create a new result boundary. Test this handoff explicitly; any later removal of
the confirmed-result closing recovery needs separate evidence and acoustic
acceptance. These are review hints, never permission to hang up from silence.
Do not tune thresholds as a substitute for eliminating unnecessary work.

Preserve these behaviors when changing the surrounding orchestration:

- One review of unchanged context; deduplication includes meaningful assistant
  conclusion changes, not just the recipient input revision.
- A new question or correction suspends disconnect and receives a useful answer.
  Short input such as a negation cannot be ignored solely because it is brief.
- A reciprocal goodbye can renew the decision silently using the already spoken
  farewell. It must not require another recap or farewell.
- Noise without text and false short captions are tested separately. A pending
  fragment is allowed to continue; do not install an automatic keyword shortcut
  that discards a genuine correction.
- Empty, failed, stale or unattributed backend reviews cannot authorize hangup.
  Preserve bounded suspended-closing recovery and resumption after a useful
  current response, including tool continuation responses.
- Refusal and `stop_and_discard` retain priority over pending work and follow
  their existing immediate termination/deletion path.
- Recipient-first hangup closes promptly; transcript finalization, assessment,
  accounting and trace drainage continue under their existing independent rules.

The [earlier autonomy plan](live-conversation-autonomy-2026-11-10.md) and
[stabilization record](native-runtime-plan-boundary-stabilization-2026-11-10.md)
contain the regressions behind these requirements: recap-induced reopening,
missed closing delegation, suppression of a new conclusion, and an empty review
after a false short caption. These must remain executable regressions.

## Reduce backend intervention without reducing startup context

Keep the existing delegation transport. Consolidate overlapping appointment work
at a concrete candidate/revision boundary. Do not schedule a semantic review
after each acknowledgment or ordinary pause. Necessary tool repair owns its
existing continuation; a watchdog must not start the same work again.

Return compact factual tool results and specific constraint failures. Remove
backend directions to ask another confirmation when the failure is technical.
Do not replace the full approved startup task with a compact summary. Reducing
repeated transcript copies in recovery messages is a separate change: preserve
the initial plan, chronology and all evidence needed for current decisions.
Use bounded transcript deltas/checkpoints only after replay verifies equivalent
context and correction handling; this optimization is not required for the first
functional candidate.

Retain safety, transport and closing recovery. Any later reduction of closing
reviews requires its own before/after traces and acoustic acceptance. Backend
request count is a diagnostic measure, not a quota that can force lost answers
or prevent reliable hangup.

## Storage and historical compatibility

Separate the current journal's authority receipt from the observation of what
was said, using the existing store and smallest versioned extension. Do not build
a second competing state machine or fabricate intermediate delivery events to
make old transition rules accept a late observation.

The current [contract](../../packages/contracts/src/native-appointment.ts)
requires an authorized first revision and delivery before confirmation. The
[SQL migration](../../apps/api/src/db/migrations/0112_native_appointment_actions.sql)
also constrains persisted state names. Late-observation support therefore needs
explicit versioned transition/read behavior; prompt edits alone cannot implement
it. Prefer existing high-level state names only where their meaning stays truthful.
If new state names or storage are necessary, use an additive migration and update
all readers, export validation and deletion paths. Do not promise no migration
before this design is verified against those constraints.

Preserve immutable approved snapshots, existing hashes, encrypted revisions,
historical transcripts, assessment revisions and canonical credit evidence.
Queued jobs retain their pinned formats and policies. Summary v9 already judges
conversation success independently of journal completion; keep that boundary.

Cards, calendar exports, PDFs and email must describe the evidence truthfully:
an agreed time, a recipient-reported booking, and an independently executed tool
action are different claims. Current tools do not independently verify a remote
calendar. No historical assessment is recomputed merely by opening a call.

A new runtime/configuration identity must cover changed prompts, tools and
orchestration and be pinned per attempt. Define compatibility for each supported
approval version. Internal bookkeeping changes alone need not demand a new
approval; changed task meaning or insufficient old authority cannot be silently
reinterpreted. Use the existing explicit re-preparation path where required.

## Implementation sequence and exit criteria

Each stage is reviewable and tested independently. A stage completion is not
permission to promote an incomplete candidate to production. Maintain one
coherent selectable candidate through the existing profile/configuration system;
avoid a matrix of interacting appointment flags.

| Stage | Work and primary locations | Exit criterion |
| --- | --- | --- |
| 0 Baseline and fixtures | Voice configuration, startup prompts/context, existing voice tests, synthetic incident fixture and private baseline evidence | Baseline behavior and failures reproduced; prompt/context/voice/closing invariants recorded |
| 1 Mechanical permission boundary | `appointments/native-appointment-authorization.ts`, `native-terms-evidence.ts`, appointment tool schemas and helpers | Existing date/operation/numeric limits enforced without a conversational quote-repair gate; static and dynamic permission paths covered |
| 2 Observation recording | `voice/native-appointment-call.ts`, `storage/native-live-store.ts`, contract/store tests and any required additive migration | First recap cannot monopolize evidence; late acceptance, corrections and storage failure are represented truthfully without repeating speech |
| 3 Coherent conversation ownership | Narrow changes to `voice/live-task-context.ts`, `native-live-v2-call.ts`, necessary delegation/state notifications | The meeting ends after contextual agreement; redundant appointment reviews and journal-before-success rules are removed together |
| 4 Closing and downstream integration | Existing closing adapter, terminal decisions, summary source, result projections, exports, privacy and accounting boundaries | Natural observed closing and exactly-once application hangup work for agreement, uncertainty, corrections and pending persistence; historical readers pass |
| 5 Comparative acceptance | Existing native probes, dialogue fixtures, controlled telephone calls and measured traces | Voice quality and closing do not regress; required scenario matrix and promotion criteria pass |
| 6 Activation and observation | Existing profile registry/readiness, API/worker compatibility and operational rollout record | Explicit activation of the tested commit; new attempts pinned; rollback verified with new records |

Stages 1–4 may require small coordinated contract edits, but keep the media drain
implementation and acoustic constants untouched. When a protected invariant needs
changing, isolate that change and its evidence instead of hiding it inside the
appointment simplification. Update maintained runtime documentation only when
implementation actually changes its behavior.

## Verification matrix

### Deterministic and protocol replay

Extend the existing appointment, native v2, stability, completion, closing,
protocol transport and storage suites. Exercise actual event handlers and ordering,
not only helpers with a pre-injected correct `end_call`.

| Scenario | Required result |
| --- | --- |
| Fictional meeting readback followed by a short affirmative answer | Agreement recorded; no invented requirement to create an invitation or repeat confirmation |
| Permission followed by an acknowledgment, then actual request and answer | Actual request/answer remain usable; first speech does not monopolize delivery evidence |
| Agreement before journal write, fast answer before mark, delayed captions | Preserve observation and its time; no repeated commitment or fabricated receipt |
| In-range and out-of-range dates, DST and past time | Mechanical permission results remain correct |
| Fixed slots with unresolved condition | No unconditional permission just because the slot is known |
| Prevalidated slot expires or a known prerequisite changes | Expired/revoked permission cannot support a new commitment; use current candidate validation |
| Price ceiling, currency, finish deadline, free/approximate/hourly prices | No invented normalized facts or expanded authority; arithmetic limits stay enforced |
| Provider promise, prerequisite, explicit rejection or changed time | Live can preserve uncertainty or choose a permitted alternative; observation matches the actual dialogue |
| Correction after agreement, duplicate callback, reconnect or stale result | No second commitment or overwriting newer evidence |
| Harmless acknowledgment versus a material correction during result recording | Preserve sufficient evidence across thanks/goodbye; invalidate only the affected candidate or condition on a real correction |
| Persistence failure after agreement | No request for another human confirmation; result availability/finality reflects the technical failure |
| Process dies before durable observation handoff or storage remains unavailable | No false durable-capture claim or invented recovery; missing coverage remains explicit and hangup stays independent |
| Audio/captions overlap backend delegation and recovery | No clipped or discarded content; usable closing evidence retained |
| Mark after clear, old mark, input 300 ms after ACK, late output | No premature hangup; only current completed playback can drain |
| Reciprocal goodbye or background sound | No unnecessary spoken acknowledgment, recap or farewell |
| False short caption and genuine unfinished correction with pauses | Bounded recovery for false input; genuine continued speech receives an answer |
| Recipient speaking beyond the 30-second closing recovery bound | No cutoff due to the obsolete closing deadline; resume correctly |
| Empty/failed/stale/unattributed backend review or tool continuation | No false hangup permission; current useful response can resume the conversation |
| Live omits closing delegation or uses unknown farewell wording | Existing fallback still obtains a valid closing decision and application hangup |
| Accepted result without a journal receipt or closing delegation | The preserved 2,000-ms result-boundary closing recovery remains reachable and deduplicated; it does not restart appointment work |
| Assistant gives a new conclusion without new recipient input | Deduplication does not suppress necessary closing recovery |
| Conditional no-action, honest inability, refusal and remote hangup | Correct distinct outcomes and existing lifecycle/privacy handling |
| Old approvals, new observations, exports, result cards and jobs | No historical rewrite, duplicate credit settlement or incompatible reader |

Deletion tests must include pending observation writes and post-call
reconciliation: refusal/deletion fences must reject late restoration of content.
Use isolated test storage/databases; do not replay against production state.

### Model and acoustic comparison

Keep baseline and candidate models, voices, tasks and input conditions identical;
alternate runs to reduce ordering effects. Use fictional tasks in provider probes.
Start with at least five runs per version for each of ten core situations: simple
information, spoken meeting agreement, provider booking, conditional booking,
changed date, uncertain result, ordinary goodbye, reciprocal goodbye/noise,
substantive closing interruption, and missing/empty closing delegation. Expand
the affected matrix when a failure appears. These repetitions detect instability;
they do not establish a production latency percentile.

Run real Live audio sessions through the application protocol and then controlled
telephone calls. Do not count a text-only backend test as voice acceptance. Listen
to recordings for full words, natural pacing, complete questions, interruptions,
pronunciation, accurate recap, a single useful farewell and actual disconnection.
Keep supported call locales distinct from UI locales. Exercise persisted locale
compatibility in deterministic tests and record which languages/voices received
actual acoustic acceptance.

Provider probes and phone calls require an explicit scope and budget when that
work is commissioned. This documentation task does not initiate them or upload
private production recordings. Existing authorized budgets must not be inferred
from historical reports.

## Measurements and release gates

Record candidate identity, models, voices, settings and evidence coverage with
each run. Measure Live delegations, application reviews, Responses requests,
function calls, required continuations and rejected calls separately.

Track conversational quality alongside final task status:

- Unnecessary reconfirmations and requests to repeat evidence already supplied.
- Added requirements absent from the approved task.
- Duplicate commitments, unsupported success and ignored corrections.
- Input-stop-to-speech-forward timing, with its transport-only meaning stated.
- Time from the last sufficient task answer to the natural conclusion.
- Pauses inside the conclusion, repeated farewells and internal workflow narration.
- Playback mark acknowledgement, verified drain, hangup request and remote end.
- Actual heard ending and disconnect timing from acoustic evidence when measured.
- Observation persistence/coverage, context size, usage and privacy finality.

For the simple fixed-slot agreement fixture, the ordinary path should need no
appointment-result semantic audit and no journal repair dialogue. The existing
closing delegation and its required protocol continuation are allowed. A closing
fallback is allowed when needed and is recorded separately, not concealed as a
normal fast path.

Promotion requires all of the following:

1. No unauthorized operation, duplicate commitment, unsupported success, privacy
   regression, lost substantive correction, clipped speech, premature hangup or
   hangup failure in the required acceptance set. Any occurrence blocks promotion.
2. The incident sequence completes without an extra booking/invitation ritual or
   repeated confirmation caused by internal evidence handling.
3. Full startup context and accepted conversational prompt sections are preserved;
   every intentional prompt difference is narrowly justified and evaluated.
4. Existing ordinary conversations retain natural speech and reliable closing in
   paired listening review. Unit-test success alone does not satisfy this gate.
5. Unnecessary appointment reviews, rejection/repair loops and observed pauses
   decrease without weakening the protected lifecycle behavior.
6. Every accepted closing attempt has evidence of the applicable application
   hangup or an earlier remote termination. A `completed` telephony status alone
   does not prove that the assistant successfully hung up.

Use normal closing within five seconds of the actually heard final speech as an
evaluation target, consistent with prior work. Report individual timings and
sample sizes; do not claim p90/p95 from a few calls. Explain fallback cases
separately. Never meet a latency target by dropping speech, ignoring corrections,
removing a necessary tool continuation or hanging up from silence alone.

## Activation and rollback

Keep the stable native runtime available until the coherent candidate passes
the full gates. Use the existing profile/readiness infrastructure with one pinned
candidate identity. Do not mutate an active attempt's runtime or prompt snapshot.
Drain active calls before process replacement and ensure compatible API/worker
builds and policy configuration.

Before rollout, exercise the actual rollback route against new payloads and
database state. SQL compatibility alone does not make an older binary a valid
rollback. Prefer a compatible build capable of selecting the stable behavior;
keep historical readers and new-format handling available after selection changes.
Never roll back by deleting observations or editing already applied migrations.

Start with controlled local calls, then explicitly activated limited production
traffic. Compare conversation friction, closing evidence and invariant failures
with the baseline. Stop new admissions to the candidate on a blocking regression,
allow active attempts to terminate under their pinned behavior, and use the
verified rollback route for later calls. Preserve evidence before making changes.

## Completion checklist

Implementation and offline checks are tracked here. Paired listening acceptance
remains a separate gate; the candidate has not been promoted. Startup preauthorization
is deliberately deferred for the schema-11 reasons in the implementation record.

- [x] Synthetic incident ordering and historical closing regressions are covered offline.
- [x] Accepted Live instructions and complete startup context are preserved, apart from the narrowly documented appointment procedure edits.
- [x] Mechanical permission and observation recording are separate.
- [x] Ordinary agreement and confirmation meaning belong to Live.
- [x] No conversation progress depends on exact appointment quote matching or a journal receipt.
- [x] Dynamic conditions, corrections and repeat execution remain bounded.
- [x] Media forwarding, interruption and physical closing protections pass unchanged in deterministic tests.
- [x] Closing fallback remains effective without appointment-result review loops in deterministic tests.
- [x] Versioned storage, deletion, old approvals and downstream readers pass compatibility tests; preparation jobs retain their unchanged policy/schema.
- [ ] Paired model and telephone listening acceptance meets the release gates.
- [x] Runtime identity and same-build profile switch/rollback are verified offline.
- [ ] Paired operational measurements demonstrate the release gates on actual Live audio.
- [x] Maintained documentation describes the implemented candidate accurately.

## Relationship to existing documentation

The [native runtime specification](../native-live-runtime.md) describes the stable
profile and the explicit differences of the implemented candidate.
The [validation guide](../native-live-validation.md) and
[runtime profiles](../runtime-profiles.md) retain their operational boundaries.

This plan deliberately replaces the earlier autonomy plan's requirement to
register an appointment result before acknowledging success, and its mandatory
appointment evidence ritual. It preserves that plan's successful voice, startup
context, natural closing and recovery lessons. It also preserves the
[preparation simplification](preparation-audit-simplification-2026-11-11.md)
decision to avoid duplicated semantic representations, and the
[summary v9 assessment](../reports/conversation-assessment-2026-11-13.md)
boundary between conversation achievement and internal bookkeeping.
