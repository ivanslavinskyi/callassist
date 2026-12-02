# Native GPT-Live runtime

**Status:** 2 December candidate implemented; accepted stable checkpoint remains `stable-2026-11-22`. Production rollout remains separate.\
**Source reviewed:** 2026-12-02; current profile `native_v2_autonomy`, unchanged speech runtime `live-owned-2026-11-22.2`.\
**Audience:** engineers changing preparation, voice, appointment actions, results or accounting.

This is the maintained specification for `live_native_v2`. It describes application
behavior, including its limits. It does not certify model accuracy, acoustic latency
or the deployed environment. Use the [validation guide](native-live-validation.md)
for checks. The [native integrity record](reports/native-live-integrity-2026-11-08.md)
and [task information and testing record](reports/task-input-testing-implementation-2026-11-08.md)
provide dated evidence for their respective changes. The
[9 November release record](reports/native-task-boundary-2026-11-09.md) describes
the previous contracts and rollout. The [10 November stabilization record](plans/native-runtime-plan-boundary-stabilization-2026-11-10.md)
records that stabilization. The
[11 November validation record](reports/preparation-holistic-validation-2026-11-11.md)
records the preparation/appointment changes, checks and user-reported local acceptance at that date.
The [12 November stable checkpoint](reports/native-brand-stable-2026-11-12.md)
records the subsequent accepted pronunciation, German greeting and display spelling.
The [13 November checkpoint](reports/preparation-results-stable-2026-11-13.md)
retains that voice implementation and updates preparation, display translation and
post-call assessment. These dated records remain historical.

The accepted `native_v2_autonomy` profile implements the
[22 November simplification plan](plans/live-orchestration-simplification-2026-11-22.md).
Its selector keeps the existing name; `native_v2` remains a compatibility/rollback
profile with its original instructions and journal gates. See the
[current checkpoint](reports/live-orchestration-stable-2026-11-22.md) and separate
[activation list](plans/production-activation-stable-2026-11-22.md).
The checkpoint's local call verified closing, but did not call `prepare_appointment`;
acceptance does not establish that pre-commitment delegation works in every call.

The [2 December candidate record](reports/live-facts-and-results-2026-12-02.md)
describes fact-preserving preparation and summary v11 observed appointment results.
Its profile release is `native-v2-autonomy-2026-12-02`; the during-call voice,
tools and closing implementation are unchanged. The new saved preparation policy
requires explicit runtime configuration during rollout, with no new migration.
Candidate verification does not make it an accepted stable tag or a deployed release.

## Architecture and ownership

GPT-Live owns conversation: the opening, listening, ordinary replies, follow-ups,
interruptions and the spoken closing. A separately configured Responses model handles
delegated reasoning and tool calls. The application owns permissions, durable state,
recording lifecycle, action evidence and telephone disconnection.

This follows the separation described in OpenAI's [GPT-Live prompting guide](https://developers.openai.com/api/docs/guides/live-prompting)
and [delegation guide](https://developers.openai.com/api/docs/guides/live-delegation).
The implementation uses **Responses delegation**, not client delegation. Existing
database identifiers such as `realtime_session` also cover Live usage; their names
do not identify the wire protocol.

| Owner | Responsibilities | Does not establish |
| --- | --- | --- |
| Preparation compiler | Interpret the complete task; produce reviewable constraints and authority | That a recipient has accepted an appointment |
| User approval | Bind a compilation revision, hash, review receipt and execution settings | Permission beyond that snapshot |
| GPT-Live | Choose conversational wording and when to delegate | A durable tool result merely by saying it happened |
| Responses backend | Interpret evidence, prepare tool arguments and resolve conditional meaning | Authority to bypass application validation |
| Application | Validate tools, persist actions/results, track playback, stop/discard/hang up | Independent access to the recipient's calendar |
| Post-call evaluator | Assess the original conversation against the executed task | A replacement for action authorization during the call |

```mermaid
flowchart LR
  Draft[Task and facts] --> Prep[Durable preparation]
  Prep --> Review[User review and approval]
  Review --> Snapshot[Immutable execution snapshot]
  Snapshot --> Admission[Live provider admission before dialing]
  Admission --> Media[Twilio call and media]
  Media <--> Live[GPT-Live conversation]
  Live <--> Backend[Responses delegation]
  Backend --> Tools[Validated application tools]
  Tools --> Journal[(Action and privacy journals)]
  Live --> Transcript[Original transcript]
  Transcript --> Result[Summary and assessment]
  Journal --> History[Diagnostics and history]
  Result --> UI[Card, export and notifications]
```

There is no per-turn host approval or application TTS for ordinary native-v2 speech.
There is still orchestration at admission, refusal, action, completion and failure
boundaries. Bounded recovery can request a silent backend review if the model misses
closing delegation. The compatibility `native_v2` profile additionally retains its
missing-action-result review, deduplicated for the current observed recipient input.

The current profile removes appointment-result recovery and the confirmed-journal
prerequisite for task completion. Live interprets the actual task and spoken answer;
the host checks typed mechanical limits before a dependent commitment. Recording
that answer is an observation, which can arrive late and does not gate ordinary
speech or hangup. Missing captions and persistence failures are diagnostic facts,
not requests for new human confirmation. There is no additional semantic reviewer.

`prepare_appointment` checks operation, existing arrangement identity, approved
date/time window and zone, DST and past-time validity, explicit price/currency and
finish limits, and unapproved terms. Live retains responsibility for prose conditions,
service/recipient meaning, alternative order and the contextual meaning of “yes”.
Unknown price is distinct from free; it is not silently converted to zero.
The host does not independently know whether the recipient's calendar is available.

`record_appointment_result` retains Live's result even without an earlier journal
entry. It never fabricates prior authorization or played delivery. Optional quotation
links improve trace coverage without becoming a speech prerequisite. The host binds
the observation to the backend response's actual input generation; an older result
cannot overrule newer input. Proposal revisions prevent conflicting writes. These
checks do not start a result-review loop or add a human confirmation step.

The physical closing implementation is shared and unchanged. The current profile keeps
farewell/quiet/interrupted-closing recovery and the two-second confirmed-result
fallback, driven by a current in-memory observation rather than a database receipt.
`end_call` still requires observed closing speech and a current backend response,
followed by the existing quiet, matching playback acknowledgment and late-input guard.
Its tool arguments are only `reason` and `closingQuote`; recipient context comes from
the host. Journal and terminal-audit persistence do not delay that sequence.
An exhausted backend failure ends the call as a technical failure, without sending
internal failure narration back into Live or starting another speech-driven review.
Explicit provider `responses_validation_failed` errors use the existing fatal path,
including after `session.started`; a known invalid tool schema cannot leave an
apparently ready session with unusable tools. Admission precedes dialing, but a
provider rejection arriving after admission may still follow the dial request.
See the
[implementation and verification record](reports/live-orchestration-simplification-2026-11-22.md).

Sources: [NativeLiveV2Call](../apps/api/src/voice/native-live-v2-call.ts),
[Live transport and delegation](../apps/api/src/voice/live-conversation.ts),
[runtime factory](../apps/api/src/voice/create-voice-runtime.ts).

## Runtime selection and version boundaries

| Selection | Result |
| --- | --- |
| `CALL_RUNTIME_PROFILE=native_v2_autonomy` | Current candidate profile; fact-preserving autonomous compiler 17 preparation, preserved native speech and physical closing |
| `CALL_RUNTIME_PROFILE=native_v2` | Compatibility/rollback profile with its original holistic preparation and journal rules; same upgraded build |
| `CALL_RUNTIME_PROFILE=managed` | Managed Live, compiler 6 policy required, hangup enabled; rollback |
| `VOICE_RUNTIME_DRIVER=live`, fallback `false`, experiment `off` | Managed `unified_live`; default selection |
| Same settings, experiment `native_v1` | Earlier informational experiment; eligibility may select managed control |
| Same settings, experiment `native_v2`, in development or production | `live_native_v2` |
| Live with fallback `true`, experiment `off` | Retained `legacy_hybrid` path |
| Driver `realtime`, experiment `off` | Retained `legacy_realtime` path |

Named profiles require the saved preparation policy to match at startup; use
`runtime:configure --apply` and `runtime:check` after migrations. See
[runtime profiles](runtime-profiles.md) for preview, audit and rollback.
Without a named profile, Native v2 requires `REALTIME_AGENT_HANGUP_ENABLED=true`
at process startup and call initialization. The historical name applies to Live too.
Automatic fallback and the Realtime driver remain incompatible with native v2.
`VOICE_RUNTIME_NATIVE_V2_LOCAL` is obsolete and ignored. Selection is enforced by
[voice-runtime.ts](../apps/api/src/config/voice-runtime.ts); startup requirements are
checked in [runtime-environment.ts](../apps/api/src/config/runtime-environment.ts).

| Contract | Current `native_v2_autonomy` path | Compatibility |
| --- | --- | --- |
| Preparation prompt policy | `preparation-live-autonomous-2026-12-02` | `native_v2` keeps `preparation-live-holistic-2026-11-13-v2`; previously pinned jobs keep their policy |
| Compiler | `brief-compiler-17` | Earlier compilers remain readable; approved compiler-16 plans remain compatible with approval 10 |
| Compiled plan | Schema `11` | Archived schemas are read through explicit readers |
| Approved snapshot | Version `10` | Earlier versions remain readable; new preparation and approval required for native execution |
| Terminal decision | Version `3` | Host observations retained; `native_v2` keeps conditional plan evidence; versions 1/2 remain readable |
| Appointment journal | Schema `2`, observation with independent persistence | `native_v2` keeps schema 1; both remain readable |
| Runtime and prompt identity | `live-owned-2026-11-22.2` | `native_v2` keeps `live-plan-only-2026-11-12.2`; per-attempt descriptor and hashes are frozen |
| Opening | `native-declarative-v1` | Part of the approved snapshot |
| Summary generator | `summary-v11` | Observed appointment results, conversation assessment and source references; queued/ready v10 and earlier artifacts retain their contracts |
| Native evaluator format | `native-summary-v3` | Selected for context v2; v6/v7 retain their formats when replayed |
| Telemetry archive | Root/schema `4` | Existing JSONL record versions `2`/`3` are retained |

Voice selection and preparation policy are independent. The code's preparation
default is `preparation-live-native-v2-2026-11-06` with `gpt-5.6:default`, not the
task-boundary policy. Existing database settings can differ; profile activation
preserves saved model choices. The admin
settings API edits generation profile and capacity; it does **not** expose a
`promptVersion` setter. See [preparation runtime](preparation-runtime.md).

The runtime descriptor pins model, voice, startup/backend/tool hashes, budgets and
completion settings. An already-described attempt cannot silently switch runtime
configuration. Missing historical descriptors remain unknown.

Sources: [preparation policy](../packages/contracts/src/preparation-policy.ts),
[compiler selection](../apps/api/src/brief-compiler/brief-compiler.ts),
[configuration identity](../apps/api/src/voice/live-native-configuration.ts),
[descriptor guards](../apps/api/src/voice/runtime-descriptor.ts).

## Task preparation and initial context

Since compiler 16, original objective/context/facts/clarifications/delivery text is kept in
the saved compilation for preparation audit and post-call assessment. Approval 10
contains only the complete localized execution plan, opening settings, spoken
identities, action authority and localized optional references. It has no
`taskSources`; execution requirements contain `id`/`description`, never `sourceText`.
Live and its Responses backend use this same approved task. Edits require a new
compilation and approval. Snapshots 7/8/9 remain readable but require new preparation
and approval before a call on this profile; there is no raw-source fallback.

The current preparation policy uses one generation and bounded format repair,
without a second semantic audit. The user reviews the complete resulting plan.
Relevant supplied facts, exact identifiers, disclosure conditions and conditional
outcomes must be represented in that localized plan; required facts cannot be hidden
in an optional reference. Facts in the objective, context and dedicated facts field
have equal factual validity. Identification/contact values needed only if asked
belong in the primary approved plan; retention does not make them mandatory speech
or grant new action authority. The compatibility `native_v2` policy retains its combined
source-fidelity/completeness audit. Post-call assessment retains the saved original source;
its inputs and results are not injected into the conversation.

`nativeV2Session` assembles:

1. A developer input message containing the opening instruction.
2. A user input message containing approved parties, the localized plan, opening
   fields and an optional appendix index.
3. Conversation instructions in `session.instructions`.
4. Backend instructions, tools and output budget in `delegation.responses`.

`get_task_context(sectionId)` returns only an approved localized reference. Neither
tool responses nor recovery may read original task fields. Runtime role and
information-sharing instructions refer to approved plan data; historical compiler
instructions retain their original versions for audit compatibility.

The complete approved primary context remains present from session startup; ordinary
Live instructions, voices and media transport are preserved. Optional reference
lookups do not replace it.

In the compatibility `native_v2` profile, conditional completion uses terminal decision version 3:
`conditionPlanPath` and `conditionPlanQuote` bind the condition to the immutable
plan; `recipientQuote` binds its observed outcome to the conversation. The existing
backend evaluates meaning and the host checks exact evidence and action state.
An unknown or attempted action cannot be reported as not required. The current
profile leaves conditional meaning to Live and does not require these extra tool
arguments or a journal entry to close. Its host-derived terminal audit is independent
of the post-call task assessment.

After new recipient text suspends an accepted closing, old playback marks lose
permission to hang up. One existing state update informs Live; the existing quiet
review re-evaluates the interruption. Noise or reciprocal closing can reuse the
observed farewell; a real question stays answerable. An empty review gets one
state-recovery notification, not a repeated polling/model loop. The closing
failure deadline survives suspension, but never disconnects an actively speaking
recipient; settled empty recovery is bounded again. A successful, current and
attributed backend answer resumes ordinary conversation, including text-only
continuations after a tool result or rejection. Partial failed responses, stale
answers and unattributed output cannot cancel the recovery deadline. Other pending
backend work does not invalidate a current useful answer. Failure is not recorded
as successful completion.

Live closes with the actual outcome and preserves its subject. A recipient's own
preference is addressed directly; the principal is named when the result concerns
them. Appointment-specific readback remains tied to the authorised represented
person. This adds no ordinary-turn gate, request or script.

### Prompt responsibilities

| Layer | Implemented guidance |
| --- | --- |
| Compiler | Preserve source facts and conditional relationships; derive explicit scheduling authority; resolve relative dates without inventing permissions |
| Live | Brief introduction and notice, readiness question, one useful question at a time, progressive disclosure, natural wording, explicit delegation triggers |
| Backend | Mechanical permission before dependent commitment, optional observation recording, current closing quote and silent tool continuation; earlier evidence procedure remains pinned to `native_v2` |
| Evaluator | Full original task, original transcript evidence, conditional criteria and independent action disposition |

For a task such as “ask the price; book only if the price is acceptable,” the
instructions call for asking the price first. Budget and future branches are
decision context, not an agenda to recite. Known or volunteered facts should not be
asked again. Disclosure restrictions and direct questions still apply. This is
prompted behavior; automated prompt assertions do not prove every spoken outcome.

Sources: [compiler instructions](../apps/api/src/brief-compiler/compiler-instructions.ts),
[appointment interpretation](../apps/api/src/brief-compiler/native-appointment-compilation.ts),
[assembled Live/backend prompts](../apps/api/src/voice/live-task-context.ts),
[snapshot and input contracts](../packages/contracts/src/call-brief.ts).

### Input and allocation limits

| Boundary | Limit | Unit / interpretation |
| --- | ---: | --- |
| Objective / context on new input | 4,000 each | JavaScript string length after trimming |
| Allowed facts | 40 × 300 | Count × per-fact string length |
| Clarification answers | 10 × 1,000 | Count × per-answer string length |
| Delivery instruction | 1,000 | String length |
| Aggregate task text | Warning 6,000; hard limit 8,000 | Unicode code points after NFC/newline normalization and trimming, across objective/context/facts/clarifications/delivery; field maxima are not additive allowances |
| Optional appendix | 12 × 4,000 | Sections × content string length; unique section IDs |
| Serialized startup task | 120,000 | UTF-8 bytes, allocation guard |
| Live instructions | 16,384 | JavaScript string length, allocation guard |
| Backend output | General 2,048; appointment `min(16,384, 4,096 + 256 × conditionCount)` | Tokens; count includes common and alternative conditions |
| Tool arguments | 425,984 | Transport bound covering escaped maximum quote fields |

These application limits are not a tokenizer or a provider context guarantee.
Provider session admission runs before dialing and can reject the assembled input.
No silent removal of conditions is used to make it fit. Historical readers retain
larger old field limits, including 12,000-character context.

## Opening, recording and refusal

After provider admission, validated Twilio media admission enables the opening.
The same opening instruction is already in startup input and is sent once as
commentary when media is ready. Live chooses the wording and includes:

- AI identity and the represented person's name;
- only the selected assistance reason: speech impairment, language barrier or none;
- recording and transcription notice;
- a natural readiness question, then a pause before the first task question.

Both German call locales (`de-CH`, `de-DE`) open with “Grüezi”. The written name
remains `Shprohli`; session and opening instructions share localized pronunciation
cues and IPA `/ˈʃprox.li/`, with an audible /x/ from the first introduction in every
call language. German instructions also contain a phonetic first-sentence example,
“Grüezi, ich bin Schprochli, …”, with the selected voice's grammatical gender.
The user confirmed the intended pronunciation in two cedar samples on 12 November;
this does not establish reliability across all calls or voices. Native captions may
use the phonetic spelling. The web transcript and copy/PDF exports display
`Shprohli` in the assistant's German self-introduction (`ich bin`, `mein Name ist`
or `hier spricht`). This presentation rule runs after live fragment grouping; it
does not change other speakers, unassigned text, source evidence or its hashes.
Actual pronunciation still requires audio evaluation.

Readiness is conversational, not affirmative recording consent. Native v2 requests
recording from connection with `recording_basis=declarative_local`. The stored value
is a historical identifier, also used for production native calls. It does not
fabricate an affirmative-consent timestamp. The managed consent classifier and its
admin policy are a different path. Opening copy supports the advertised call
languages; seven UI languages do not imply seven selectable voice locales.

Fresh forms and omitted creation settings default to 30-day audio retention. Explicit
0/7/30 settings and historical policies remain valid. The completed-recording callback
uses the frozen attempt policy and preserves an established deadline on repeat
callbacks; transcript or summary retries do not extend it. This retention default
does not change the managed consent requirement or native refusal handling. See
[audio retention](task-input-and-testing.md#audio-retention).

`stop_and_discard` takes priority when conversation, recording or transcription is
refused. It requests disconnection and durable cleanup of attempt conversation
content, trace payloads, derived artifacts and native action revisions. Generation
and privacy guards prevent late writes from restoring deleted content. Provider
recording deletion is retried until settled; retained accounting is separate.
Declining a task question is not automatically refusal of the entire conversation.

Sources: [opening contract](../packages/contracts/src/live-task.ts),
[native privacy store](../apps/api/src/storage/native-live-store.ts),
[discard orchestration](../apps/api/src/call-service.ts),
[privacy tests](../apps/api/src/storage/native-live-privacy.integration.test.ts).

## Capabilities and appointment actions

| Profile | Authority | Tools in addition to common tools |
| --- | --- | --- |
| `general` | Information or message task; no appointment commitment | None |
| `book` | One new appointment within approved alternatives | `prepare_appointment`, `record_appointment_result` |
| `confirm_existing` | Attendance at the exact existing appointment | Same two tools, constrained to confirmation |
| `reschedule` | Replacement of the exact existing appointment | Same two tools; explicit release/replacement of the old slot required |
| `cancel` | Cancellation of the exact existing appointment | Same two tools; no replacement booking |

Common tools are `end_call` and `stop_and_discard`. `get_task_context` is added only
when the snapshot contains an appendix. The strict tool schemas and handlers are
the executable contract; the capability description in a prompt is insufficient.

The current profile exposes `end_call(reason, closingQuote)` for every task profile;
there is no `recipientQuote` or `noActionRequired` argument. In compatibility
`native_v2`, `end_call.noActionRequired` is required to be `null` for `general`; its schema
cannot accept appointment-only conditional evidence. A non-null value reaching the
handler is rejected with a focused instruction to use null and keep the observed
closing, without another farewell. Its appointment profiles retain the conditional
evidence object and its existing authorisation/observation checks.

### Action lifecycle

For current `native_v2_autonomy` calls:

1. Before a dependent commitment, the backend calls `prepare_appointment` with
   the current proposal. The host checks typed mechanical authority; permission
   neither books a calendar nor establishes recipient agreement.
2. Live interprets the answer and continues the actual conversation. It may record
   that interpretation with `record_appointment_result`, including a late result
   without an earlier journal row. This never invents prior tool permission.
3. The observation is available in memory before its independent durable write.
   Optional quote links and delayed captions are diagnostics, not semantic gates.
   Host-bound input epochs and action revisions prevent stale results from becoming
   current confirmation. New recipient input also suppresses an obsolete two-second
   confirmed-result closing reminder.
4. Rechecking the same proposal does not require a status-only ritual merely because
   local state is uncertain. It does not promote that state to confirmed or authorize
   duplicate commitments. Changed proposals and superseded revisions remain fenced.

The following evidence-driven lifecycle is retained only for compatibility `native_v2`:

1. Backend calls `prepare_appointment` before a binding spoken request or acceptance.
   The application validates operation, approved calendar bounds, conditions,
   alternatives, price/duration evidence and current action state.
2. An `authorized` revision allows Live to make the request. It is not a booking.
3. Playback evidence can establish `delivered`. It is not recipient confirmation.
4. Backend calls `record_appointment_result` with the actual request/readback and
   explicit recipient result. The result becomes `confirmed`, `declined` or
   `uncertain`, subject to the remaining guards.
5. Uncertain delivery/result uses `intent=status_check` for the same proposal.
   A repeated commitment is not the recovery mechanism. A later correction can
   invalidate a previously confirmed result. A short affirmative answer is evaluated
   with its question: acceptance of a direct request or an affirmative status answer
   can confirm the arrangement, while capability, availability and a promise only
   to check cannot. No fixed phrase or grammatical tense is required.

This compatibility journal is scoped to attempt and snapshot. Revisions, episode identity and
idempotent results survive retries. An explicit matching decline can allow another
authorized proposal. `first_matching` means a qualifying offered slot, not the
earliest possible slot; earliest-selection modes require their own quoted evidence.

Its `prepare_appointment` schema is derived from that same approved authority:
operation and time zone are fixed, alternative and requirement IDs are enumerated,
and no approved requirements means an empty evidence array. The existing validator
still enforces the selected branch and earlier alternatives. Price, availability and
confirmation do not become invented additional condition IDs.

Rejected proposals identify the category (`arguments`, `evidence`, `authority`),
field and expected/received IDs. The existing backend continuation repairs arguments
from the observed conversation before considering a clarification. A missing quote
in tool arguments does not imply a missing human answer. One contiguous recipient
price quote is sufficient; a short later affirmative answer need not be appended
or restated as a complete sentence. There is no additional model stage or retry loop.

`conversation.tool_result` retains the specific reason, snapshot, request fingerprint
and generation, with optional validation category/field, observation revision and
SHA-256 hashes of expected/received IDs. Raw IDs and quotes remain in the protected
tool trace. Existing events without these optional fields remain valid.

In that compatibility path, quoted amounts, currency and required duration are checked deterministically.
The parser accepts supported numeric/word forms, rejects inconsistent totals and
qualified prices, and distinguishes a free service from a free estimate or waived
deposit. Receipts retain the checked quote, offsets and text hash. Later numeric
corrections are rechecked at result and completion boundaries. Unsupported wording
remains unverified. Backend interpretation still determines whether a statement
semantically satisfies a condition; exact quote presence alone cannot prove that.

In both profiles these tools journal a **spoken arrangement**. They do not connect to the recipient's
calendar, send payment, pay a deposit, send an email or schedule an application callback.

Live owns ordinary replies, useful follow-ups and discussion of nonbinding options.
Comparing a quoted price with an approved limit does not itself require delegation;
the existing server validation remains mandatory before any commitment. Backend
results provide missing facts only. Successful appointment tools publish state
directly; their backend continuation emits no redundant status narration. Internal
authorization and journal messages are never spoken instructions. Live waits only for a result that its next statement or
commitment actually depends on, and incorporates late results into the current
conversation without replaying completed work.

Sources: [current mechanical authority](../apps/api/src/appointments/live-appointment-authorization.ts),
[observation journal](../apps/api/src/voice/live-appointment-observation.ts),
[compatibility authority validation](../apps/api/src/appointments/native-appointment-authorization.ts),
[numeric evidence](../apps/api/src/appointments/native-terms-evidence.ts),
[action handler and tool schemas](../apps/api/src/voice/native-appointment-call.ts),
[journal contract](../packages/contracts/src/native-appointment.ts).

## Closing and conditional completion

Live states the main outcome with its actual subject, thanks the recipient and
says goodbye **before** delegating `end_call`. It should not enumerate every fact,
criterion or internal check. The tool requires observed closing speech and a current
input generation; compatibility `native_v2` also checks the latest recipient quote.
A substantive correction must be handled; a reciprocal
goodbye can reuse the existing closing without repeating it.

Normally the conclusion is one or two short sentences containing the actual answer
or result, thanks and goodbye, without waiting for another acknowledgment between
them. If the outcome was already stated, only the missing thanks/farewell is needed.
The closing quote is one literal observed span; the backend must not concatenate
separate utterances into fabricated evidence or require another recap.
The recap and thanks are speaking goals, not disconnection gates. Once the task is
resolved (or inability honestly explained) and goodbye is spoken, missing stylistic
elements must not reopen the conversation. A new substantive question, correction,
false result claim or unresolved required action still requires handling.

Live generates `<|SpawnThinking|>` silently after its farewell and listens. The
backend alone extracts `closingQuote` from the observed transcript (`native_v2`
also extracts `recipientQuote`). It never asks Live to dictate those
quotes, and an accepted `end_call` produces no spoken tool acknowledgment. A new
substantive question or correction still receives a natural answer before closing
again. These are prompt responsibilities, not a runtime audio-muting rule or a new
orchestration stage.

For the current profile, Live/backend resolve task meaning from the full approved
plan and conversation. A journal row is optional and does not authorize or veto
closing. Missing storage, caption links or a conditional-proof object cannot require
another human confirmation. Successful hangup does not establish task achievement.

The compatibility `native_v2` profile retains these completion rules:

| Situation | Completion rule |
| --- | --- |
| Appointment action completed | `objective_resolved` requires confirmed journal state |
| Approved appointment condition means no action is required | `noActionRequired` carries a literal approved condition and observed recipient answer; no attempted action may exist |
| General task completed | `noActionRequired=null`; observed closing evidence is still required |
| Unknown condition, failed required action, uncertain commitment | Not a successful no-action branch; preserve uncertainty or inability |
| Recipient ends the conversation | Respect the request; termination does not prove task success |

On that path the host validates quote provenance and journal state. The backend assesses the
conditional meaning and other outstanding work; post-call assessment remains
independent. A hangup reason is not the final assessment or credit decision.

Closing uses an observed episode, voiced audio, a quiet tail and a Twilio mark.
New speech can invalidate it. A mark returned because playback was cleared is not
proof of delivery. Native-v2 scheduling values are 400 ms for a farewell hint,
6,000 ms for a quiet-episode recovery and 2,000 ms for an action-boundary recovery.
They schedule reviews, not automatic success or permission to disconnect.

The existing recovery follows the same division of responsibility. In compatibility `native_v2`, only before a
spoken farewell, when applicable answers and required action results are available,
it may return concise verified facts without a speech script. After the observed
farewell it calls `end_call` if the task is resolved and no substantive issue remains;
it must not return commentary merely to improve the recap or thanks. A missing
substantive answer or required result does not authorize completion. Recovery reuses recorded action results instead of
calling appointment tools merely to close. These instructions are behavioral goals,
not proof that every model response complies; see the
[historical local results](plans/live-conversation-autonomy-2026-11-10.md).
The current profile's closing review evaluates the actual conversation without
demanding a missing result journal, including on general calls.

Review deduplication includes the recipient input revision and normalized recent
assistant text at dispatch. A new assistant conclusion can therefore be reviewed
without another recipient turn. Punctuation-only tails, continuous audio and
unchanged silence do not create a new review context. Existing quiet timers and
backend-busy coordination remain in force; there is no additional polling loop.

The continuous closing helper uses a 1,000 ms quiet interval before a mark and
350 ms after acknowledgment to allow late activity to revoke completion, with a
30-second failure deadline. A 90-second idle timeout and 10-minute session limit
are failure bounds. Post-hangup trace/session drainage is bounded separately at
15 seconds, also bounding current-profile terminal-audit persistence. A failed audit
write emits a content-free diagnostic; it does not delay physical closing. None of
these constants is a measured end-to-end latency guarantee.

Sources: [completion recovery](../apps/api/src/voice/live-native-completion.ts),
[playback closing](../apps/api/src/voice/live-native-closing.ts),
[terminal decision contract](../packages/contracts/src/terminal-decision.ts).

## Results, history and notifications

The summary pipeline resolves the executed compilation and transcript revision,
freezes the source context and uses original transcript evidence. Context v2 is selected for
schema-9/schema-10/schema-11 plans or an existing native appointment action. These native plan formats,
including general, receive the original objective, context, facts, clarifications
and delivery instruction. Older general plans do not automatically become context v2.

The evaluator distinguishes task achievement from action disposition. A correct
conditional decision not to book can achieve the task; an unknown condition cannot.
General tasks cannot invent appointment authority or an appointment outcome.
Summary v11 separates the observed appointment event from permission for a possible
mutation. Confirmation of the exact existing slot can achieve the task and retain
its appointment card while a conditional reschedule is not needed. It does not
fabricate an attendance commitment, replacement or release of the old slot. Actual
mutations still require the permitted operation and applicable calendar bounds;
performed rescheduling still requires replacement evidence. Starting with summary
v9, internal action journals neither establish nor invalidate conversation-based
achievement. Journals remain stored for diagnostics
and historical report compatibility but are excluded from the evaluator input.
Summary v10 and v11 bind assessment evidence to actual source IDs and speaker attribution;
the server supplies the source excerpt. Natural wording and equivalent numeric
representations are not rejected merely for failing literal string matching.
Approved calendar rules still affect task achievement. A spoken confirmed arrangement
outside those rules can be displayed truthfully as confirmed while the task remains
partial; it does not retroactively gain authority. A reschedule still requires the
old appointment to have been released before it is displayed as completed.
An explicit appointment authority and a concrete transcript-backed result produce
the appointment card, including the notice that recipient confirmation is not an
independent calendar check. General tasks and inactive conditional actions without
an observed appointment confirmation do not produce an appointment card.
Observation schema 2 is diagnostic, not a fallback
semantic verdict when the summary is absent. Post-call evaluation does not change
the during-call permission boundary.

Summary v10 and v11 send the whole input first when it fits the existing 60,000-character
and 1,000-segment caps, and have no literal-grounding repair request. Older pinned
native summary versions retain their one bounded grounding repair. The validator,
input and shared budgets remain in force. If chunking is needed, chunks are bounded at 28,000 characters and 250
segments, at most eight chunks; each assembled text-processing input is limited to
60,000 counted characters (segment/check text plus serialized context, extraction
and native task sources). This is not the size of the entire JSON request.
Failed/oversized final consolidation preserves cited
extraction with `evaluationCoverage=partial`; a fresh overall assessment is uncertain.
An already-preserved assessment is not silently recomputed. UI, copy, PDF and emails
show the partial-review warning.

V11 validates the core assessment and narrative separately from optional appointment
presentation. An unusable projection is omitted with a bounded field/reason
diagnostic, allowing a valid core report to remain available. This does not bypass
operation or calendar checks: known violations still limit success, and unavailable
required mutation evidence can leave the assessment partial or uncertain. A fixed
historical assessment is preserved with explicit partial coverage where needed.
Invalid core source references or speaker evidence still reject the report.

Ready historical artifacts are retained. Failed native v6/v7 and failed v9/v10 artifacts
can be retried through a new v11 artifact; queued work and old evidence remain pinned. A preserved
assessment keeps its trusted canonical content, including historical short evidence
quotes; retry and translation do not silently replace it. The display
assessment revision can change without rewriting canonical billing evidence or
charging a second credit. Cards and both notification readers use the selected
display assessment. Calendar details in screen, copy and PDF use the supported
result projection, not a claim that an external calendar was independently verified.

Transcript PDFs place a separate AI task assessment block on the first page before
conversation turns. The versioned export prefers a validated summary assessment,
then a ready lifecycle assessment matching the exported revision. Pending, unavailable
and partial-analysis states are explicit. Legacy exports without assessment evidence
show unavailable. Rendering uses saved results without a model request; see
[PDF evidence selection](task-input-and-testing.md#transcript-pdf-assessment).

Owner email accepts the declared recording basis when a saved assessment confirms
a conversation. Its fallback without an assessment still filters native turns using
an affirmative-consent timestamp. A declarative-only native transcript has no such
timestamp, so that fallback is not equivalent to the ready-assessment path; see the
[email eligibility details](engineer-guide.md#owner-result-emails).

Transcript capture, action state, goal assessment, user feedback, credit settlement
and provider expenses are independent. Recording ASR is explicitly requested; a
page read or missing native fragment does not trigger a paid transcription fallback.

Sources: [summary context](../apps/api/src/text-processing/summary-source.ts),
[native evaluation rules](../apps/api/src/text-processing/native-summary.ts),
[artifact workflow](../apps/api/src/text-processing/text-artifact-service.ts),
[assessment revisions](../apps/api/src/storage/postgres-call-assessment-store.ts),
[owner report](../apps/api/src/notifications/user-call-report.ts),
[admin report](../apps/api/src/notifications/notification-report.ts).

## Telemetry, export and expenses

Protocol trace uses a separate bounded asynchronous writer. Conversational payloads
are encrypted; credentials are filtered; audio is aggregated as metadata, not stored
as base64 in trace. The queue limits are 256 events, 2,000,000 queued bytes and
256,000 bytes per event. Loss is counted and a final manifest records completeness.
Trace failure does not authorize dropping action or accounting writes.

Archive v4 includes `coverage.json`. Per-attempt dimensions expose transcript state,
trace manifest/payload/sequence loss, session closure, usage finality, privacy deletion
and audio availability. A started session without its accounting operation is missing
usage. Legacy absence is `legacy_unavailable`; it is not reconstructed. Root
`completeness` is `complete` or `partial`, while individual dimensions retain their
specific reason. Associated history may extend beyond the selection period.

Result validation metadata includes stable field paths and reasons. Optional
appointment-projection failures are also retained in provider diagnostics and the
saved report, without adding private response text to operational metadata. The
existing telemetry export preserves these bounded fields; no new observer or
semantic repair request is introduced.

Derived intervals distinguish host admission, audio forwarding, backend responses,
tool output, closing marks and hangup requests. Samples are capped at 256 per metric
with omitted counts. Transcript timestamps and forwarded audio are not proof of when
the person heard speech. Missing measurements stay unknown. See the
[metric interpretation and troubleshooting guide](native-live-validation.md).

Live voice is accounted by active session duration, separately from Responses token
usage. Cumulative usage updates replace previous observations; they are not summed.
Final session usage must be collected after closure. This matches OpenAI's
[GPT-Live cost guidance](https://developers.openai.com/api/docs/guides/voice-latency-cost).
Model rates in the repository are versioned estimates, not a guarantee of current
account pricing.

The admin explorer groups the full operation cohort by type/stage/model and exposes
outcome, pricing version, tier, usage provenance and final/provisional/unknown status.
Known usage on failed requests still costs money. Missing usage is unknown, not zero.
Live voice, backend, preparation, summary/repair, ASR and telephony remain separate.
Provider billing totals, operation estimates and user credits are different measures;
do not add them together. Historical diagnostics without reliable attribution stay
unattributed. Paid native probes use a separate diagnostic project/key and local run ledger.

Preparation attribution records effective tester access and an optional scenario
revision outside approval hashes. Exports include `testing_preparation_attribution`;
expense records join the applicable preparation and retain unknown historical origin
as unclassified. Cohort totals cover the full selected record set before recent-row
truncation, while the UI cohort filter applies to recent rows only. Neither catalog
edits nor grant changes relabel saved attribution. See
[attribution and expenses](task-input-and-testing.md#attribution-and-expenses) for
write-boundary limitations and unchanged pricing/credit rules.

Sources: [trace writer](../apps/api/src/voice/live-protocol-trace.ts),
[export coverage](../apps/api/src/telemetry-export/coverage.ts),
[derived metrics](../apps/api/src/telemetry-export/timing.ts),
[archive builder](../apps/api/src/telemetry-export/archive.ts),
[admin aggregation](../apps/api/src/admin-operations.ts),
[pricing policy](../apps/api/src/config/provider-pricing-policy.ts),
[diagnostic budget guard](../apps/api/scripts/experiment-budget.mjs).

## Change invariants

- Do not mutate an approved snapshot, completed artifact, accounting fact or applied migration.
- Additive optional fields must not change historical hashes through new defaults.
- Prompt/profile changes must preserve authority isolation and update the pinned identity.
- Never turn availability, playback or a tool authorization into recipient confirmation.
- Refusal deletion must reject late writes and revoke retained exports.
- New reports must not redial, re-execute an appointment or settle credit twice.
- Lower latency must be demonstrated with correct outcomes and delivery evidence,
  not inferred from shorter timers or caption timestamps.

The [validation guide](native-live-validation.md) defines the software checks and
remaining telephone coverage. See the [current checkpoint](reports/live-orchestration-stable-2026-11-22.md)
for the limits of the accepted November local call, and the
[December candidate record](reports/live-facts-and-results-2026-12-02.md) for current
measured checks. Host-specific procedures and
recovery evidence remain in the local runbook; the 8 November production preparation
record is historical.

## Related feature contracts

See [Task information and testing](task-input-and-testing.md) for input limits,
objective encryption/backfill, tester grants, catalog/API contracts and PDF evidence
selection. These features add no ordinary-turn Live lookup or model request.
