# Architecture

**Source reviewed:** 2026-11-22, accepted stable profile `native_v2_autonomy`
(`live-owned-2026-11-22.2`); migration catalog `0001`–`0116`.

SHPROHLI has a Next.js web application, a Fastify API, PostgreSQL-backed durable
workers and shared TypeScript contracts. The API owns authorization and immutable
execution snapshots. Workers perform preparation, transcript/result processing,
retention, notifications and reconciliation. External providers supply telephony,
voice, delegated reasoning and explicitly requested text/audio processing.

```mermaid
flowchart LR
  Web[Web application] --> API[Authenticated API]
  API --> DB[(PostgreSQL)]
  DB <--> Workers[Durable workers]
  Workers --> Prep[Preparation and result models]
  API <--> Phone[Twilio telephone transport]
  API <--> Live[GPT-Live]
  Live <--> Backend[Responses delegation]
  Backend --> Tools[Application tool validation]
  Tools --> DB
  Workers --> Outputs[Results, email and exports]
```

## Runtime boundaries

Without a named profile, the default voice configuration selects managed `UnifiedLiveCall`
(`live-managed-v9`). It retains application-controlled disclosure, affirmative
consent and rendered closing. The selected `NativeLiveV2Call` implementation gives
GPT-Live the opening, ordinary conversation and brief spoken closing. Responses
delegation handles reasoning and tools. Live owns conversational meaning; application
tools check mechanical user limits, identity and privacy and retain diagnostic
observations without making storage a prerequisite for speech or closing. Playback
drain and current input still control telephone termination. Native v2 starts recording
with a declarative notice and discards content on refusal. Explicit production selection
is supported. Realtime and legacy hybrid implementations remain compatibility paths.

Native v2 was accepted as stable on 2026-11-08 after local telephone testing. This
integration keeps runtime selection explicit; see the
[acceptance decision](reports/native-v2-stable-acceptance-2026-11-08.md) and subsequent
[production preparation](reports/native-v2-production-readiness-2026-11-08.md).
The [12 November checkpoint](reports/native-brand-stable-2026-11-12.md) records the
established voice instructions and transcript display without changing these
runtime boundaries.
The [13 November checkpoint](reports/preparation-results-stable-2026-11-13.md)
keeps the same voice implementation, simplifies preparation/display translation,
and evaluates task achievement from the conversation without requiring an internal
action journal. Explicit approved appointment authority still controls whether a
conversation-derived appointment card is available.

The accepted stable selection is `CALL_RUNTIME_PROFILE=native_v2_autonomy`, binding
`live-owned-2026-11-22.2` to `preparation-live-autonomous-2026-11-22`: compiler 17,
plan schema 11 and approval 10. The previous `native_v2` remains a compatibility
and rollback profile. The audited configuration
command applies the policy; API and worker startup require a matching saved value.
The [profile contract](runtime-profiles.md) defines activation and rollback. Low-level
compatibility flags and model choices alone do not switch the preparation policy.
See the [native runtime specification](native-live-runtime.md) for the version matrix.
The [22 November stable record](reports/live-orchestration-stable-2026-11-22.md)
records the reviewed telephone scenario and its limits; stable acceptance is separate
from production activation.

## Data and evidence boundaries

- Preparation preserves the complete original task and facts alongside a reviewable
  plan. Approval freezes authority, language, identity and runtime settings.
- The selected compiler-17 policy assembles one model-generated candidate into the
  runtime plan, with schema/mechanical validation and one bounded format repair.
  It retains input/output moderation and full user review, without a second semantic
  audit. Older preparation policies retain their original audit and recovery rules.
  New plans omit model-written source quotations and duplicated `taskEvidence`;
  historical compilations and hashes remain readable.
- Live and its backend receive only the approved localized plan at startup.
  Original task fields and audit source quotations stay outside the conversational
  runtime; post-call assessment retains the original source. Optional approved
  appendix content is retrieved only when needed. Tools cannot expand permissions.
- The review translation uses the detected task-input language independently of UI
  and call language. Its receipt binds approval to the canonical plan; the display
  translation never becomes conversational authority.
- `prepare_appointment` checks the proposed candidate against approved mechanical
  limits. Live interprets conditions and agreements; `record_appointment_result`
  retains an observation, including late observations, without executing a booking.
  In-memory acceptance and durable persistence are distinct, and an internal save
  failure does not undo a spoken agreement. Existing action identity and revisions
  prevent a second arrangement from silently replacing an unresolved one.
  Spoken claims do not independently verify the recipient's calendar.
- Transcript revisions, result artifacts and assessment revisions preserve their
  source identities. Summary-v10 binds model meaning to source IDs/roles and derives
  the quoted excerpt from the source, without literal prose or ASR-order gates.
  Spoken appointment status is separate from calendar eligibility; incomplete
  whole-call evaluation remains visible. Historical jobs/results stay pinned, and
  display reassessment does not rewrite canonical credit evidence.
- Privacy deletion fences late writes. Encrypted trace content is separate from
  operational diagnostics and accounting; missing evidence is never reconstructed.
- Preparation validation diagnostics survive failures before plan publication.
  Bounded private evidence is encrypted, expires and is cleared on cancellation or
  deletion; sensitive admin access requires a reason and an audited read.
- Provider expenses, account billing and user credits are separate quantities.

Live chooses ordinary speech and follow-ups. After one natural closing it delegates
silently with `reason` and an observed `closingQuote`; the current input and playback
mark still protect physical hangup. The terminal audit is asynchronous and may be
retained after the call ends, subject to the same identity and privacy fences.

## Task input, testing and presentation

The approved native context preserves the objective, context, facts and clarification
answers. Relevant factual information can come from any of them; explicit withholding
and disclosure conditions still apply. Action authority is grounded separately in the
objective or clarification answers. The review UI exposes original sources alongside
the compiled plan. Personal data does not grant new action permissions.

Tester access is an independent capability with automatic access for active
superadmins. The API owns grants, immutable encrypted scenario revisions and audit
records. Scenario buttons only populate an editable objective; they enter the normal
preparation and approval pipeline. Catalog reads do not enter the Live conversation
path. Preparation attribution is stored outside approval hashes and joins subsequent
usage records; missing historical attribution remains unclassified.

Fresh-call audio defaults to 30 days. Existing choices and the attempt's frozen
policy remain authoritative; later callbacks do not renew an established deadline.
Objective projections and scenario revision payloads use the data encryption keyring.
Transcript PDFs render a first-page assessment from saved evidence for the exported
revision, without invoking a model. Pending, unavailable and partial evaluation are
distinct presentation states.

## Detailed references

| Topic | Maintained document |
| --- | --- |
| Repository ownership and shared domain rules | [Engineer guide](engineer-guide.md) |
| Preparation, errors, policy and worker admission | [Preparation runtime](preparation-runtime.md) |
| Native prompts, actions, closing, results and evidence | [Native GPT-Live runtime](native-live-runtime.md) |
| API, environment and compatibility paths | [Runtime and API reference](runtime-reference.md) |
| Input sources, retention, tester access and PDF assessment | [Task information and testing](task-input-and-testing.md) |
| Offline checks, probes and telephone acceptance | [Native validation](native-live-validation.md) |

Dated reports are evidence for their recorded code and environment, not deployment
certification. Superseded designs and investigations remain in the [archive](archive/README.md).
