# Native GPT-Live validation

**Status:** maintained engineering procedure for the user-accepted stable checkpoint of 2026-11-22.\
**Source reviewed:** 2026-11-22.\
**Scope:** current `native_v2_autonomy` / `live-owned-2026-11-22.2`, plus `native_v2` compatibility; commands do not imply a production deployment.

Use the [runtime specification](native-live-runtime.md) for behavior and the
[dated implementation record](reports/native-live-integrity-2026-11-08.md) for
native integrity results already obtained. The subsequent
[feature record](reports/task-input-testing-implementation-2026-11-08.md) covers task
information, retention, tester access, expenses and PDF assessment. Commands below
are procedures, not claims that they
were executed during a documentation update.
The [22 November checkpoint](reports/live-orchestration-stable-2026-11-22.md) records
current checks and the local call; production activation follows its
[separate checklist](plans/production-activation-stable-2026-11-22.md).

## Establish a reproducible baseline

Record the branch, commit, dirty-tree diff or source digest, migration catalog,
runtime descriptor, preparation policy revision, selected models and rate-card
version. A commit ID alone cannot identify an uncommitted experiment. Use synthetic
fixtures in version control; keep recordings, decrypted exports and local credentials
outside it. Preserve the working call database when running database tests.

From the repository root, after installing the locked dependencies:

```text
corepack pnpm --filter @callassist/contracts test
corepack pnpm --filter @callassist/web test
corepack pnpm --filter @callassist/api typecheck
corepack pnpm --filter @callassist/web typecheck
corepack pnpm --filter @callassist/api test:isolated --reporter=dot
git diff --check
```

The API wrapper creates a randomly named disposable database using the test
database connection configuration, then drops only that database. It needs a
PostgreSQL role with database-creation rights. Read
[isolated-test-database.ts](../apps/api/src/db/isolated-test-database.ts) before
configuring it; do not run fixtures against a working or production database.
Mock-provider tests do not establish real model or telephone performance.

For the current `native_v2_autonomy` profile, also run the mechanical validator,
observation, prompt-preservation and `native-live-autonomy` tests, the PostgreSQL
native privacy suite, and the built runtime-profile switch/rollback check. Compatibility
native tests remain required. The [implementation record](reports/live-orchestration-simplification-2026-11-22.md)
and [stable checkpoint](reports/live-orchestration-stable-2026-11-22.md) distinguish
completed offline checks from actual telephone observations. The broader matrix in the
[plan](plans/live-orchestration-simplification-2026-11-22.md) remains relevant to future
validation; the accepted local sample does not prove every scenario or delegation path.
Mock socket success is not evidence that speech sounded natural.

## Runtime prerequisites

Use the normal local setup in the [README](../README.md) and
[engineer guide](engineer-guide.md#development-and-verification), then check:

| Requirement | Expected state |
| --- | --- |
| Database | Catalog through `0116`; API and workers use the same intended database |
| Profile | `CALL_RUNTIME_PROFILE=native_v2_autonomy` on API and every worker; `native_v2` only when explicitly testing compatibility/rollback |
| Configuration | `runtime:configure --apply` completed; `runtime:check` passes |
| Environment | Development and production supported; obsolete `VOICE_RUNTIME_NATIVE_V2_LOCAL` ignored |
| Completion | Enabled by the profile; conflicting low-level overrides are rejected |
| Preparation | Verify the saved policy revision, not just the selected model |
| Current plan | Policy `preparation-live-autonomous-2026-11-22`, compiler 17, schema 11, approval 10 |
| Native instructions | Newly described current-profile attempts use `live-owned-2026-11-22.2`; full approved startup context, preserved ordinary conversation instructions and tools derived from appointment authority |
| Workers | `/health/ready` and `/health/workers` pass for the selected worker mode |
| Telephone transport | Signed Twilio callbacks and Media Stream reach the same admitted attempt |

The public admin preparation API cannot set `promptVersion`. The
[runtime profile command](runtime-profiles.md) applies the policy with revision/audit
provenance. Selecting a generation model alone does not activate a preparation policy.
An existing approved plan retains its version. Create and approve a new plan to
exercise new preparation instructions.

Provider session admission precedes dialing and can accrue usage before a human
answers. Health checks do not start calls. Restart processes only after confirming
that no active call or relevant job would be interrupted; configuration is read at
startup. The [12 November stable checkpoint](reports/native-brand-stable-2026-11-12.md)
records the accepted pronunciation/display update and its verification. The
[13 November checkpoint](reports/preparation-results-stable-2026-11-13.md)
records preparation/translation reliability and `summary-v9`, with the voice
implementation unchanged. Its historical [activation list](plans/production-activation-stable-2026-11-13.md)
separates policy changes from code versions. The
[11 November validation record](reports/preparation-holistic-validation-2026-11-11.md)
retains preparation and appointment evidence; production
deployment and a controlled production call remain separate steps. Use the current local runbook for host
operations. The 8 November preparation record describes the earlier schema transition.
For the current checkpoint use the [22 November activation list](plans/production-activation-stable-2026-11-22.md).
Switching back to `native_v2` on the same build also changes the required saved policy;
drain work, stop matching processes and apply/check it before restarting.

An explicit provider `responses_validation_failed` must terminate admission or the
already-started session without backend retries or spoken internal failure narration.
Exercise both event orderings around `session.started` and a late media attachment.
The provider can reject after admission completes; readiness does not promise that
every delayed rejection precedes dialing.

For the new feature checks, verify objective encryption/backfill separately from
migration application. The [backfill command](task-input-and-testing.md#objective-storage-and-backfill)
defaults to a dry run. The catalog starts empty: an active superadmin can create
synthetic active scenarios without a tester grant. Catalog creation and button
insertion do not call a provider or start preparation automatically.

## Offline coverage map

| Boundary | Representative source tests |
| --- | --- |
| Preparation, conditional order, typed failures | `brief-compiler/native-preparation.test.ts`, `compiler-instructions.test.ts`, `preparation-issues.test.ts` |
| Holistic preparation, canonical language and bounded recovery | `brief-compiler/holistic-preparation.test.ts`, `text-processing/plan-language-workflow.test.ts` |
| Current single-generation preparation, format-only recovery and pinned compatibility | `brief-compiler/autonomous-preparation.test.ts`, `config/runtime-profile.test.ts` |
| Independent encrypted preparation diagnostics | `preparation-validation-api.test.ts`, `storage/preparation-validation-store.integration.test.ts` |
| Roles, source fidelity, bounded audit repair | `brief-compiler/execution-fidelity.test.ts`, `preparation-role-evaluation.test.ts`, `voice/live-native-profiles.test.ts` |
| Task-only constraints, source coverage, conditional criteria and request accounting | `brief-compiler/task-only-preparation.test.ts` |
| Current format persistence, admin timeline and exported evidence | `db/configure-runtime-profile.integration.test.ts`, `telemetry-export/telemetry-export.integration.test.ts` |
| Empty sections and explicit restrictions in seven UI locales | Web `lib/task-only-plan.test.tsx` |
| Historical contracts and approvals | `brief-compiler/archived-native-compatibility.test.ts`, contract `live-task.test.ts` |
| Startup and conversational profiles | `voice/native-live-admission.test.ts`, `live-native-prompts.test.ts`, `live-native-profiles.test.ts` |
| Assistant identity and transcript spelling | API `voice/live-assistant-identity.test.ts`; contract `live-task.test.ts`; web `lib/native-transcript-display.test.ts`, `final-transcript-export.test.ts`, `call-result-projection.test.ts`, `components/call-result-panel.test.tsx` |
| Numeric evidence and action lifecycle | `appointments/native-terms-evidence.test.ts`, `native-appointment-authorization.test.ts`, `voice/native-appointment-call.test.ts` |
| Current mechanical authority, late observations and independent persistence | `appointments/live-appointment-authorization.test.ts`, `voice/live-appointment-observation.test.ts` |
| Current tool schemas, full startup context, stale input and nonblocking closing | `voice/live-owned-prompts.test.ts`, `native-live-autonomy.test.ts` |
| Provider schema failure before/after admission | `voice/native-live-admission.test.ts`, `openai-live-bridge.test.ts` |
| Approved tool IDs, internal argument repair and private diagnostics | `voice/native-appointment-contract.test.ts`, `voice/native-live-v2.test.ts` |
| Interruptions, closing and recovery | `voice/live-native-closing.test.ts`, `native-live-stability.test.ts`, `native-live-v2.test.ts` |
| Grounded result and partial coverage | `text-processing/native-summary.test.ts`, `native-summary-source.test.ts`, `summary-workflow.test.ts` |
| Summary-v10 source references, immutable assessments and truthful appointment display | `text-processing/conversation-assessment.test.ts`, `summary-calendar.test.ts`, `credits/final-assessment.test.ts`; web `components/native-appointment-details.test.tsx` |
| Privacy, retry and durable history | `storage/native-live-privacy.integration.test.ts`, `call-retry.integration.test.ts`, `history-read-model.test.ts` |
| Export, cost and provenance | `telemetry-export/coverage.test.ts`, `timing.test.ts`, `telemetry-export.integration.test.ts`, `billing/expense-accounting.integration.test.ts` |
| UI and notifications | Web `components/preparation-issues.test.tsx`, `native-appointment-details.test.tsx`; API `notifications/user-call-email.test.ts`, `superadmin-notifications.integration.test.ts` |
| Native supplied information | API `voice/supplied-information.test.ts`; source-review UI and field-placement browser checks |
| Retention defaults and compatibility | Contract `call-brief.test.ts`; API `testing/postgres-store.integration.test.ts` for attempt policy and repeated callbacks |
| Tester access, revisions, encryption and backfill | API `testing/store.test.ts`, `routes.test.ts`, `postgres-store.integration.test.ts` |
| Attribution and expense cohorts | API `admin-operations.test.ts`, `storage/admin-operations.test.ts`; contract `admin-operations.test.ts` |
| First-page PDF assessment | Web `lib/transcript-assessment.test.ts`, `transcript-pdf-layout.test.ts`; synthetic PDF render inspection |

API paths in the table are relative to `apps/api/src`; web paths to `apps/web` and
contract paths to `packages/contracts/src`. Short filenames in a row share its
preceding directory. Use focused suites during development, then the
appropriate full suites after changes cross preparation, runtime and result boundaries.

For role fidelity, test that the correct subject survives preparation,
question purposes, criteria and the final spoken recap. Include identical first
names, distinct names, third parties, a result genuinely about the principal and a
later correction. The optional preparation `--suite=roles` corpus is documented in
[preparation runtime](preparation-runtime.md#reproducible-verification-tools). Model-output
fixtures verify request bounds and compatibility audit handling, not semantic accuracy.
The current policy has no second semantic auditor. Compare repeated live runs with only the plan fixed, only the closing prompt
fixed and both fixed. Do not infer speech accuracy from passing mock tests or a
post-call `goal=achieved` alone.

For the current compiler, include a simple task with no restrictions, an explicit restriction
that resembles an internal rule, an omitted restriction and a conditional branch
that does not apply. Verify that only user task content appears in the reviewed
plan. On a real call, check that one natural farewell is followed by silence and
disconnection, while a substantive correction still receives an answer. The offline
probe acceptance helper `apps/api/scripts/native-closing-evidence.ts` rejects the
captured duplicate-farewell/tool-narration pattern; its unit test does not generate
speech. The existing paid probe requires its diagnostic credentials and budget;
the helper is not a production speech filter or a universal semantic detector.

Place distinct source-only canaries in every raw field and nested requirement quote.
Verify absence from Live, its backend, reference-tool responses and recovery while
approved facts and numeric limits remain available. Preserve source access for the
post-call evaluator. Reject old approvals rather than silently dropping their facts.
Exercise noise without captions, a false short caption, a new question with pauses,
empty recovery, stale marks and backend text after failed/unattributed responses.
A current answer after a successful or rejected tool lookup must resume conversation
without retaining the old closing deadline. These checks add no runtime model stage.

For compatibility appointment regressions, replay the saved private capture entirely offline from
`apps/api` with `node --import tsx scripts/replay-appointment-contract.mjs --capture PATH`.
The current fixture expects the five captured rejected proposals; it freezes their
timestamps, uses the actual handler in memory and verifies unchanged full startup
context plus seven authority controls. It neither modifies the saved call nor sends
private transcript data to a provider; `--live` is rejected.

For the current profile, verify a delayed or failed observation/terminal write cannot
delay the played farewell or hangup; an accepted result cannot stale a parallel
current `end_call`; newer input still revokes obsolete closing. Verify historical
observations are retained without becoming current confirmation, and the server
overrides any attempted input-epoch spoof. Missing journal rows and quote links
must not trigger human re-confirmation. Exhausted backend failure must end technically
without another internal-narration/review cycle; a prior actual agreement remains
available to independent post-call assessment.

The separate synthetic backend evaluation is
`node --use-system-ca --import tsx scripts/evaluate-plan-conversation.mjs --live --backend-only`.
It uses fictional participants, bounded provider reservations and no telephone calls.
Record first-response failures separately from repairs in existing tool continuations.
Neither this text-model run nor the offline replay establishes acoustic naturalness.
Also verify that a detected task-input language controls the review translation
independently of UI/call language and that only the canonical call-language plan
enters Live and its backend.

Generate the eight synthetic PDF fixtures from `apps/api`:

```text
node --import tsx ../web/scripts/verify-transcript-pdf.ts
```

Inspect rendered first pages, including Russian and unavailable/partial states,
plus long text, page breaks, links and footers. Text extraction alone does not
establish visual layout. This script uses synthetic data and makes no model call.

Before telephone acceptance, check the following UI and persistence boundaries:

- Place the same factual values in objective, context, facts and clarification
  answers; inspect all original sources in review. Exercise aggregate limits,
  explicit withholding, conflicting values and unsupported action authority.
- Confirm a fresh 30-day default, retained explicit 0/7/30 values and historical
  7-day readers. Duplicate recording callbacks and result retries must not extend
  an established deadline; refusal/deletion must still fence late writes.
- Exercise automatic superadmin access, a granted account, an ordinary account,
  revocation, suspension and server-side denial. Check scenario replacement,
  cancel, undo, edited text, busy state, mobile layout and an unavailable catalog.
- Check concurrent catalog/grant edits, archive visibility and a previously
  selected revision. Account and telemetry exports must honor their inventories.
- Reconcile tester/ordinary/unclassified expenses without changing overall pricing
  or credit totals; verify missing attribution and recent-row filter scope.
- Check PDF achieved/partial/not-achieved/uncertain, pending and unavailable states,
  revision mismatch, partial analysis and the historical exporter.

## Provider probes

[probe-native-profiles.mjs](../apps/api/scripts/probe-native-profiles.mjs) runs real
OpenAI sessions with a synthetic actor and an in-memory telephone transport. It
does not place a telephone call. It is **paid**, unlike the offline suites above.

The script requires a unique `NATIVE_PROBE_RUN`, a distinct diagnostic
`OPENAI_DIAGNOSTIC_PROJECT_ID` / `OPENAI_DIAGNOSTIC_API_KEY`, and explicit
`NATIVE_PROBE_MAX_USD` and `NATIVE_PROBE_MAX_REQUESTS`. The project must differ from
`OPENAI_PROJECT_ID` when that application project is configured; the diagnostic
key must differ from the application key. Limits are positive, at most USD 100 and
100 requests. Reusing a run ID is rejected.

After explicitly selecting a diagnostic budget and credentials, run from `apps/api`:

```text
node --use-system-ca --import tsx scripts/probe-native-profiles.mjs general book
```

The local ledger is `.tools/native-profiles-provider-results/experiment-ledger.jsonl`.
Admission reserves USD 1 for speech, USD 1 for a Live session and USD 5 for a backend
request. Those fixed reserves limit dispatch; they are not a guaranteed provider
invoice ceiling. Reconcile actual usage with the diagnostic project's billing.
Do not assign unregistered historical probe costs to user calls.

## Telephone acceptance matrix

The accepted local call `e7006025-10a7-4b63-be7e-26a9398f33aa` ran on 22 November
2026, 21:15:37.652–21:17:02.136 UTC. It completed with no protocol error,
backend failure or runtime failure, and a complete trace with zero dropped events.
Its closing sequence, relative to trace start, was:

| Event | Elapsed time |
| --- | ---: |
| Farewell recovery review (`farewell_without_end_call`) | 81.255 s |
| `end_call` accepted | 82.346 s |
| Closing playback mark sent / matching acknowledgment | 83.350 / 83.458 s |
| Playback drained / hangup requested | 83.816 s |
| Hangup completed | 83.847 s |

The request followed the last forwarded voiced audio by 2.963 seconds; the mark
acknowledgment was followed by the existing late-input guard. There was one farewell
and no spoken tool acknowledgment or internal failure narrative. The host's existing
farewell recovery initiated delegation; this sample does not establish spontaneous
Live delegation. The required tool continuation returned empty text without more speech.

**Coverage limit:** this call invoked only `end_call`; neither `prepare_appointment`
nor `record_appointment_result` ran. It therefore verifies physical closing and the
absence of the earlier rejected tool schema, but does not demonstrate pre-commitment
permission or observation recording on the telephone. In a future authorized
appointment test, inspect actual `prepare_appointment` dispatch and acceptance before
the dependent commitment; do not infer authorization from the spoken agreement.

Use the same approved task, model/settings and controlled acoustic conditions when
comparing compatibility and current profiles. Record attempt IDs and changes between runs. A model probe
cannot test real carrier buffering, background sound or the person's perception.

| Scenario | Required observation |
| --- | --- |
| General question, including a substantive negative answer | Concise introduction/notice/readiness; correct represented identity; useful answer and appropriate result |
| Price first, then conditional booking | Ask the unknown prerequisite first; do not recite the budget or future branches; proceed only on the permitted branch |
| High price or unresolved prerequisite | Correct no-action completion when the approved condition resolves; uncertainty when it does not |
| Free service, ranges, hourly prices, supplements | No fabricated currency or numeric authorization from ambiguous wording |
| Numeric correction before/after confirmation | Recheck the changed candidate against approved limits, preserve actual uncertainty and avoid duplicate commitments |
| Confirm, reschedule, cancel, alternatives | Correct operation/person/slot; preserve the configured selection policy; verify old-slot disposition for rescheduling |
| Interruption and reciprocal goodbye | No clipped speech, repeated commitment or unnecessary second farewell; hang up after verified playback |
| Recipient hangs up first | Telephone ends promptly; transcript/result jobs complete independently |
| Machine/fax/voicemail and repeat | Accurate lifecycle label; repeat is offered only when the source attempt is eligible |
| Refusal | Stop and discard; late callbacks cannot restore conversation data |
| Preparation rejection | Clear localized reason and actionable next step; no invented safety category |
| Facts in objective, context or facts list | Use exact relevant identifiers and represented person; ask only for missing information; honor withholding |
| Scenario-created task | Same approval, authority and conversational behavior as equivalent manual input |
| Long conversation | Either full evaluation or visible partial coverage in card, copy, PDF and email |
| Cost/export reconciliation | Same operation cohort, finality, missing evidence and diagnostic separation across views |

Stop acceptance after lost audio, unauthorized action, duplicate commitment,
privacy failure, unsupported success, or hangup failure. Save evidence before
changing configuration. Do not switch an active attempt's frozen runtime descriptor.
A successful sample does not establish p95 latency or all-profile model quality.

## Interpret telemetry

Export v4 carries raw retained records and per-attempt `coverage.json`. Check
completeness before comparing timings. The following names are emitted by
[timing.ts](../apps/api/src/telemetry-export/timing.ts):

| Metric | Interpretation |
| --- | --- |
| `traceStartToSessionStartedMs` | Trace initialization to observed session start; not pure network handshake time |
| `admissionToFirstSpeechForwardMs` | Host media admission to first forwarded speech |
| `inputStopToNextSpeechForwardMs` | Input-activity stop to next forwarded speech; not measured audible response latency |
| `backendResponseMs` | Backend response creation to terminal event |
| `toolReadyToOutputMs` | Tool readiness to returned tool output |
| `closingMarkRoundTripMs` | Closing playback mark to acknowledgement |
| `lastSpeechForwardToHangupRequestMs` | Last forwarded speech to hangup request |
| `playbackDrainedToHangupRequestMs` | Verified drain to hangup request |
| `hangupRequestMs` | Host hangup request duration |

Samples are capped at 256 per metric with `omittedSamples`. Trace loss, missing
closure or incomplete final usage must remain visible. Do not treat missing samples
as zero latency. Compare closing/action recovery and backend-busy counters, startup
context sizes, grounding-repair counts and dropped-event fractions alongside timings.
Human listening and synchronized playback evidence are needed for acoustic claims.

## Troubleshooting by symptom

| Symptom | First evidence to inspect |
| --- | --- |
| Opening absent or cut off | Admission, media readiness, audio forwarding, interruption/clear events and actual recording |
| Goodbye spoken but call remains connected | Closing delegation, `end_call` validation, fresh recipient revision, pending backend, mark acknowledgement and hangup request |
| Booking appears partial | Executed source context, conversation evidence, selected result and display assessment revision; current observation journals are diagnostic, not the post-call verdict |
| Tools never become usable | Provider schema diagnostics, including `responses_validation_failed`, fatal session closure and late media handling |
| Result unavailable | Text artifact status, generator version, request budget, validation diagnostics and retry eligibility; page reads must not trigger ASR |
| Owner email missing without a ready assessment | Recording basis and fallback evidence; declarative native transcripts lack the affirmative-consent timestamp used by the current fallback |
| Cost unexpectedly high or incomplete | Active Live duration, backend requests, preparation stages, summary repairs, usage finality and separate diagnostic-project billing |
| Trace absent | Distinguish legacy absence, privacy deletion, missing manifest, payload loss and pending drain |

Never repair the appearance of a call by inventing final usage, rewriting canonical
billing evidence, promoting an uncertain action, or reconstructing deleted content.
