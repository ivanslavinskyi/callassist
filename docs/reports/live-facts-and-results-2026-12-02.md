# Supplied facts and observed call results

**Date:** 2 December 2026, Europe/Zurich.\
**Status:** implementation completed and locally validated; candidate awaiting telephone acceptance. No production activation is claimed.\
**Source baseline:** `748e958`, following the [approved implementation plan](../plans/live-facts-and-result-contract-2026-12-02.md). The accepted stable checkpoint remains `stable-2026-11-22`.

The candidate preserves task-supporting facts in the approved primary context and
separates the appointment observed in the conversation from permission for a
possible conditional change. Preparation still uses one structured generator;
Live retains conversational decisions; the existing post-call evaluator interprets
the conversation. There is no additional model stage, semantic auditor, per-turn
gate, source lookup or conversation controller.

## Implementation

| Component | Candidate identity |
| --- | --- |
| Profile selector | `native_v2_autonomy` |
| Profile release | `native-v2-autonomy-2026-12-02` |
| Preparation policy | `preparation-live-autonomous-2026-12-02` |
| Voice implementation | `live-owned-2026-11-22.2`, unchanged |
| Summary | `summary-v11:grounded-v3:text-processing-v2:<driver>:<model>` |
| Compiler / plan schema / approval | 17 / 11 / 10, unchanged |
| Summary extraction / schema-11 source context | `native-summary-v3` / 3, unchanged |
| SQL catalog | `0001`–`0117`, no new migration |

The new preparation contract reads `objective`, `context` and `allowedFacts` as
equally valid factual sources, including existing clarification and delivery
fields. It preserves owners, exact values, leading zeros, corrections and
disclosure conditions in `approvedFacts`. The approved snapshot supplies the same
context to Live and its backend. Retaining a fact does not require speaking it or
make an unused optional fact a failed task. Factual source parity does not grant
new action authority through reference context.

The contract also preserves the existing representation of a conditional
replacement: `reschedule` permission with its condition and alternatives, while
confirming the original slot remains a successful no-change branch. Generation
and the existing bounded schema repair must not remove that permission to resolve
a `confirm_existing`/alternatives mismatch. Trusted recipient and principal roles
remain distinct throughout the localized plan.

Summary v11 describes the observed operation. Recipient confirmation of the exact
existing appointment can produce an achieved task and a confirmed existing-slot
card even when the plan permits a conditional reschedule. An actual replacement
still requires release/replacement evidence, the permitted operation and applicable
slot bounds. No appointment is inferred from an offer, a promise to check or the
assistant's own assertion. A need to check is not automatically a promised action
after the call.

The report's core assessment and source references are validated independently of
optional appointment presentation. Invalid optional extraction is omitted with a
bounded, server-owned `appointmentProjectionIssue`; it cannot make valid prose
unavailable. Known bound violations remain downgrades. When a required mutation
cannot be checked, the report retains partial coverage rather than certifying
success. Invalid core references still reject the report. Provider responses cannot
supply the server diagnostic or use the trusted cached-output path.

Web results, appointment details, copy/PDF projection and assessment storage accept
v11. Existing email readers consume the saved assessment without a separate version
gate. No separate ICS export implementation exists in this repository. The same
observed result remains the source for the appointment card and existing exports.

Historical policies, queued work, successful artifacts and canonical credit
settlements remain pinned. Explicitly retrying a failed supported v4–v10 summary
creates a v11 artifact over the current frozen original transcript, preserving
the old artifact. An automatic retry of an already queued historical job keeps
its version and cached chunks. Re-rendering cannot settle credit twice.

Validation failures now retain a machine-readable field path and reason through
provider metadata, PostgreSQL storage and telemetry export. Diagnostics contain no
source text or personal values. Existing telemetry remains readable when the new
optional diagnostic fields are absent.

## Automated validation

| Check | Result |
| --- | --- |
| API `src` tests, isolated PostgreSQL | 2,988 tests, 213 suites passed |
| Contracts | 306 tests, 28 suites passed |
| Web | 526 tests, 82 suites passed |
| Final summary/assessment regression run | 307 tests, 13 suites passed |
| Workspace typecheck and lint | Passed |
| Workspace production build | Passed |
| Built runtime configurator: activation, idempotence, compatibility/managed rollback | Passed on an isolated database; no provider traffic |
| Public copy, migration catalog, license, dependency compatibility | Passed |
| Patch whitespace validation | Passed |

The first broad API run overlapped ongoing edits and reported two failures in the
new observed-result suite against cached earlier modules; the final affected-suite
run passed. A separate final `src` run excludes ignored local diagnostic scratch
tests and passed against the frozen implementation. The API, contracts and web
suites total 3,820 passing tests; focused reruns are not added to that total.
Remote CI and a dependency vulnerability
audit are separate from the local checks above.

Regression coverage includes source placement, owners, corrections, withholding,
unknown values, reference-text authority, approved/startup context identity,
conditional rescheduling, provider schema acceptance, existing confirmation,
replacement/release, out-of-bounds and superseded candidates, optional versus core
validation failures, cached output, historical retries, storage and credit
immutability, telemetry and web/PDF projection.

PostgreSQL tests use randomly named isolated test databases and remove only their
own databases. Production data and saved runtime settings are not changed by
these checks. Synthetic fixtures and provider outputs are kept outside the
repository; private production telemetry is not a committed fixture.

## Real-model validation

Preparation uses the existing evaluation entry point with `--suite=facts`.
The synthetic corpus includes the same facts in each of the three input fields,
split/corrected facts, multiple owners and disclosure conditions, delivery and
clarification facts, missing information, quoted action commands, material
contradictions and conditional replacement. `--full` expands the corpus to four
call languages. Dry-run is the default; live evaluation requires the existing
explicit billable-evaluation switch and a reservation cap.

The initial `gpt-6-luna:default` run made 18 preparations (nine cases twice,
English source to German call language), with no status mismatches. Manual review
confirmed supplied values and owners in the primary context, correct disclosure
conditions, no invented missing value and clarification for both indispensable
conflicts. The 16 ready plans were approved in memory and projected through the
actual Native v2 startup path; Live/backend context was identical. The two conflict
plans were not approved. Conservative reservation was USD 0.237798, not the actual
provider charge. One clarification used German rather than the source language;
one superseded email remained explicitly labelled as obsolete.

Additional repeated conditional-replacement probes exposed a principal/recipient
mix-up and a schema repair that discarded fallback authority. Those observations
led to the narrow contract refinements described above; intermediate runs are not
claimed as clean acceptance. Against the final contract, all six preparations
(three source placements twice) passed manual review: values/owners, recipient and
principal roles, localized prose, exact original slot, executable conditional
replacement and the successful unchanged-slot branch were retained. All six used
one generation with zero repairs. Actual approval-to-startup projections matched
for Live and its backend. The final run reserved USD 0.080894; all conditional
iterations together reserved USD 0.322926, below their aggregate USD 0.50 cap.
The earlier 18-case result belongs to the preceding prompt revision, not this final
one. Final generation SHA-256:
`b680ec8a75d7eec9eb70de9b9e019130eeaac43d74424512128bd6ac38278c4a`;
provider schema SHA-256:
`4df6a2425f7268ab3fee7c21542c738961115c830b83a5e6946f27e9016efea7`.

A final complete 12-case run on that frozen contract produced all expected
statuses: 11 ready plans and one clarification. All 12 used one generation and no
repair; the conservative reservation was USD 0.161497 under a separate USD 0.50
cap. Manual review confirmed values/owners, disclosure conditions, absence of
invented information, no appointment powers in informational/quoted-command cases,
and retained conditional replacement in all three relevant cases. All 11 ready
outputs passed actual in-memory approval and equal Live/backend startup projection.
The unresolved conflict was not approved. This is not a universal prose-quality
pass: one delivery phrase reverses who requested an email reply, although the email
value and no-send restriction remain intact; one clarification uses German instead
of the source English. The corrected old email is retained only as explicitly
obsolete history. No additional semantic control loop was introduced to address
these residual language-generation limitations.

The standalone synthetic summary probe made three `gpt-5.6:default` requests,
with a total conservative reservation of USD 1.42837 below its USD 2 cap:

- Existing appointment confirmed, fallback inactive: achieved, `confirm_existing`,
  correct old date/time/person, no fabricated replacement or release.
- Explicit replacement and old-slot release: achieved, `reschedule`, correct new
  slot and release evidence; old candidates superseded.
- Recipient cannot confirm without checking: not achieved, `cannot_answer`,
  unconfirmed existing slot; no false confirmation or replacement.

All three requests passed provider schema and local validation without repair.
Manual review found that the third narrative implied a future checking commitment.
The v11 prompt was clarified and that scenario was repeated once: the assessment
and card remained correct, `nextSteps` was empty, and uncertainty stayed in the
findings. That request reserved USD 0.478005 under a USD 0.50 cap. These are model
samples, not deterministic guarantees of future language generation.

Local evidence directories are `callassist-facts-validation-20261202`,
`callassist-conditional-facts-validation-20261202` and its final `-contract-v3` run,
`callassist-facts-final-corpus-20261202`,
`callassist-observed-summary-pBh0KN` and
`callassist-observed-summary-promise-mlC2qm` under the OS temporary directory.
They retain synthetic inputs, outputs, request/usage metadata and review evidence.

## Activation and remaining acceptance

The same profile selector now expects the December preparation policy. A deployment
must use matching API/worker builds and the existing runtime configurator's preview,
apply and check steps. Merely replacing code does not update saved preparation
settings. See [runtime profiles](../runtime-profiles.md). Existing approvals are
immutable; prepare and approve a new revision to obtain the retained facts.

No production deployment, phone call or new stable tag was performed here. Before
accepting this candidate for production, run the planned controlled call in which
the recipient requests a supplied fact and then confirms the existing appointment
without triggering the fallback. Check the actual spoken answer, persisted result
and appointment card. Full multilingual model coverage, real telephone fallback
execution and arbitrary model output remain outside the local evidence.
