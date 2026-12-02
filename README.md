# SHPROHLI

SHPROHLI helps people make everyday phone calls when speaking or the local language
is a barrier. Users prepare and approve a call plan, follow a conversation, and
receive a saved transcript with optional translation, summary and recording transcription.
After a qualifying conversation, the verified owner also receives a branded result
email with the saved AI assessment, full original transcript and authenticated call link.

The accepted stable checkpoint remains `stable-2026-11-22`. The current source
implements a 2 December candidate that preserves supplied facts and corrects observed
appointment results, using `CALL_RUNTIME_PROFILE=native_v2_autonomy` and the unchanged
voice runtime `live-owned-2026-11-22.2`. The environment example selects this profile
for new setups; existing environments are not changed.
Live owns conversation meaning, conditions and completion, with the full approved
localized task context available from startup. Ordinary speech instructions, voice,
interruption handling and playback-aware closing are preserved.

Preparation uses one structured generation without a mandatory semantic auditor.
The candidate policy `preparation-live-autonomous-2026-12-02` explicitly retains
task-supporting facts from the objective, context and dedicated facts field in the
approved localized startup plan, including values needed only if asked.
The application retains identity, source binding and explicit mechanical limits.
Internal observation writes do not delay closing or require another human
confirmation. `summary-v11` assesses the original conversation and distinguishes
confirmation of an existing appointment from a conditional reschedule that was not
needed. Source references and mechanical bounds remain checked. A failed optional
appointment projection can preserve the core report, with a partial assessment when
required mutation checks cannot be completed.
Compiler 17 / plan schema 11 / approval 10 and the existing SQL catalog through 0117 remain.

See the [2 December implementation record](docs/reports/live-facts-and-results-2026-12-02.md)
for measured checks and remaining acceptance. This candidate is not a new accepted
stable tag or a production deployment. Its profile release is
`native-v2-autonomy-2026-12-02`; rollout requires the existing audited runtime
configuration command to align the saved preparation policy.

The owner accepted the November implementation after a successful local telephone test on
22 November. See the [stable checkpoint record](docs/reports/live-orchestration-stable-2026-11-22.md)
for verification and its limits. The annotated tag is published only after CI
succeeds for its exact commit. The [production activation list](docs/plans/production-activation-stable-2026-11-22.md)
is a separate, explicit rollout operation; a merge or green CI does not deploy it.

The older `native_v2` profile remains available on the same build. Configurations
without a profile retain their existing low-level selection, defaulting to managed
GPT-Live (`live-managed-v9`); Realtime and legacy hybrid are compatibility paths.
Profile selection is not a binary downgrade: new-policy jobs and v11 results need
compatible readers. See the [native runtime specification](docs/native-live-runtime.md)
and [runtime profiles](docs/runtime-profiles.md) for configuration and rollback.

## Develop

Requires Node.js >=22.19, Corepack/pnpm 10.12.4 and PostgreSQL 17 (Docker is provided).

    corepack pnpm install --frozen-lockfile
    corepack pnpm env:init
    corepack pnpm db:up
    corepack pnpm db:migrate
    corepack pnpm runtime:configure --apply
    corepack pnpm runtime:check
    corepack pnpm dev

Use an isolated development database and mock providers before opting into paid
provider requests. Configuration defaults and required secrets are documented in
[.env.example](.env.example). API and web are separate applications; see the
[engineer guide](docs/engineer-guide.md) for ownership, workflows and tests.

    corepack pnpm license:check
    corepack pnpm copy:check
    corepack pnpm db:migrate:check
    corepack pnpm lint
    corepack pnpm typecheck

Database tests require a dedicated test database. For a disposable full API run,
from apps/api use: node --import tsx scripts/test-isolated.ts --reporter=dot.
Do not point tests at a working or production database. Build with corepack pnpm build.

## Current capabilities

- Public application and content in DE, FR, IT, RM, EN, RU and UK; separate interface,
  task and call languages, with original or translated plan approval receipts.
- Immutable approved plans, durable preparation with stage diagnostics, bounded
  retries, shared multiuser admission, role workers and recorded provider usage.
- Compact approval summary with expandable details, a sticky desktop action panel
  and mobile bottom actions; the existing final confirmation remains required.
- Native startup preserves relevant information from the objective, context, facts
  and clarification answers; original sources remain inspectable during review.
- Task restrictions are grounded in user sources. Optional sections can be empty;
  internal model rules stay outside the plan. The current preparation generator
  owns task interpretation; historical policies retain their pinned audit behavior.
- New calls default to 30-day audio retention with no form selector. Historical
  retention choices remain valid, and users can delete recordings earlier.
- Superadmin-managed test scenarios insert editable task text above the objective
  field. Superadmins have access automatically; eligible accounts can receive an
  independent tester capability. Standard preparation and approval still apply.
- Result emails use the UI language captured when the call was created. Saved AI
  prose and original transcript retain their own languages, without extra translation
  or transcript attachments. Delivery uses a separate durable owner outbox.
- Admin selection of the generation model and Standard/Fast without an evaluation
  prerequisite; fixed audit/review profiles and policy snapshots for existing jobs.
- Optional Swiss-only account phones for registration and phone changes, with
  matching forms and copy across all seven interface locales.
- Managed recording after affirmative consent; native v2 recording from
  connection with a declarative notice and durable deletion on refusal. Live
  transcripts are primary; recording ASR requires an explicit request.
- Summary-v11 uses the whole original conversation when it fits existing transport
  limits, with explicit partial coverage otherwise. Source references and calendar
  bounds are checked; historical reports and canonical credit evidence are preserved.
- Transcript PDFs show a separate first-page AI assessment from saved evidence,
  including distinct pending/unavailable states and partial-analysis warnings.
- Transactional credit reserve/charge/refund and versioned beta allowances by
  lifetime, UTC day, week or month without rollover; optional registration seats display.
- Typed, localized preparation failures, safety review of returned plan revisions
  and durable localized notifications.
- Telemetry export v4 with coverage and timing diagnostics; separate Live-duration,
  backend-token and preparation/result costs with usage provenance and finality.
- Immutable preparation attribution separates tester, ordinary and unclassified
  expenses without changing provider pricing or user credit rules.

[Documentation index](docs/README.md) · [Current engineer guide](docs/engineer-guide.md) ·
[Preparation runtime](docs/preparation-runtime.md) · [Native validation](docs/native-live-validation.md) ·
[Task information and testing](docs/task-input-and-testing.md).
Historical evidence is under docs/archive/. Deployment runbooks and VPS topology
are local only under the ignored docs/local-operations/ directory.

Internal workspace package names remain callassist / @callassist/*.

## License

© 2026 Ivan Slavinskyi. All rights reserved. This repository is proprietary;
use requires prior written permission. See [LICENSE](LICENSE).
Third-party components retain their respective licenses and notices.
