# Runtime profiles

**Status:** 2 December candidate implemented; accepted stable checkpoint remains `stable-2026-11-22`. Production deployment is separate.\
**Source reviewed:** 2026-12-02. Candidate checks do not establish new stable acceptance or activate production.

`CALL_RUNTIME_PROFILE` selects a reviewed pair of voice runtime and preparation
instructions. The recommended selector and checked-in environment example are `native_v2_autonomy`. Existing
installations without this variable retain their previous low-level behavior.

| Profile | Voice | Preparation policy | Compiler / plan schema |
| --- | --- | --- | --- |
| `native_v2_autonomy` | Preserved Native v2 speech with Live-owned appointment meaning, `live-owned-2026-11-22.2` | `preparation-live-autonomous-2026-12-02` | 17 / 11 |
| `native_v2` | Compatibility/rollback Native v2, `live-plan-only-2026-11-12.2` | `preparation-live-holistic-2026-11-13-v2` | 17 / 11 |
| `managed` | Managed Live, `live-managed-v9` | `preparation-2026-10-05` | 6 / 4 |

The [12 November checkpoint](reports/native-brand-stable-2026-11-12.md) updates
voice instructions and transcript display only. It retains the holistic profile
release, preparation policy, compiler/schema versions and migration catalog.
The [13 November preparation update](reports/preparation-material-validation-2026-11-13.md)
changes the profile's preparation policy/release metadata only. Its voice runtime,
compiler/schema versions, action validators and migration catalog stay unchanged.
The subsequent `2026-11-13-v2` preparation policy makes the selected call language
explicit, excludes advisory source-language metadata from semantic grading and
explains required pre-call appointment details. It preserves both previous holistic
policies and their instructions for pinned jobs. Voice and assessment remain unchanged.
See the [v2 validation record](reports/preparation-reliability-v2-2026-11-13.md)
for the paired model evaluation and the limits of local acceptance.
The same stable checkpoint independently adds `review-translation-v1` and
`summary-v9`; these are selected by the application build, not the profile command.
Those records remain historical. The [22 November checkpoint](reports/live-orchestration-stable-2026-11-22.md)
accepts the simplified preparation/runtime and `summary-v10`; see its separate
[activation list](plans/production-activation-stable-2026-11-22.md). Summary versions
are selected by the application build, not the profile command.

The [2 December candidate](reports/live-facts-and-results-2026-12-02.md) changes
the expected preparation policy and adds summary v11. Facts supplied in the
objective, context and dedicated facts field must reach the primary approved plan.
The observed appointment result is separate from conditional mutation permission.
The voice implementation, plan/approval formats and SQL catalog remain unchanged.

All named profiles select the Live driver, disable automatic Realtime fallback and enable
agent hangup. Models, service tiers, provider budgets, capacity limits, pricing and
approved model profiles retain their existing settings. The current native policy uses
one plan generation, with bounded format repair if needed; it has no second semantic
audit. The compatibility `native_v2` policy retains its combined source-fidelity and
completeness audit. Approval 10 excludes original
task fields and audit source quotations from Live and its backend; post-call
assessment retains the original source. Earlier approvals require new preparation
and approval on this profile. Optional restrictions
can be empty. Live delegates silently after its farewell; only the backend supplies
closing quotes. The current profile exposes `end_call` with `reason` and
`closingQuote` only; `native_v2` retains its earlier conditional-evidence contract.

## Configuration

`native_v2_autonomy` retains its explicit configuration name after stable acceptance;
neither `native_v2` nor low-level defaults are renamed. It preserves the complete
approved startup context, ordinary Live instructions, models, voices, media transport
and physical closing mechanism. The current candidate release is
`native-v2-autonomy-2026-12-02`; the accepted November release remains historical.
Appointment meaning belongs to Live; the host checks mechanical authority and keeps
an optional observation journal. Journal and terminal-audit persistence do not delay
speech or hangup. Preparation uses the distinct policy in the table above.
Changing an example or accepting the checkpoint does not change deployed settings.

The 22 November local call `e7006025-10a7-4b63-be7e-26a9398f33aa` completed with a played farewell,
matching playback acknowledgment and hangup, without backend/runtime errors. It
called `end_call` but neither appointment tool: it does not validate the required
pre-commitment `prepare_appointment` path. See the
[checkpoint evidence and limits](reports/live-orchestration-stable-2026-11-22.md).

Set the same value for API and every worker:

```dotenv
CALL_RUNTIME_PROFILE=native_v2_autonomy
```

Remove the old `VOICE_RUNTIME_DRIVER`, `VOICE_RUNTIME_LIVE_FALLBACK`,
`VOICE_RUNTIME_LIVE_EXPERIMENT` and `REALTIME_AGENT_HANGUP_ENABLED` assignments, or
keep only values matching the selected profile. Conflicting overrides fail validation
with the variable name and required value; they are never silently ignored.
`VOICE_RUNTIME_NATIVE_V2_LOCAL` remains obsolete and ignored.

## Applying the saved policy

The profile defines the desired configuration. PostgreSQL retains the audited
preparation policy used to pin new requests. Startup checks alignment without
silently changing that policy.

The December candidate adds no database migration. It still requires preview,
apply and check with the existing configurator during rollout: retaining the same
profile selector does not automatically update the saved November policy. Use
matching API/worker builds, drain active work and preserve pinned historical jobs.

The native profiles require migration `0116_preparation_validation_events.sql`
and an explicit transition to the selected policy using the command below.
Previously approved plans, completed artifacts and pinned preparation
jobs are not rewritten; prepare and approve a new revision to receive the selected
preparation instructions. Startup rejects a saved policy that does not match the selected
release rather than silently running new calls with the previous preparation policy.

After normal schema migrations, with calls/preparations drained and API/workers
stopped, use the same deployment environment for these commands:

```sh
corepack pnpm runtime:configure          # Preview; no persistent changes
corepack pnpm runtime:configure --apply  # Apply the selected policy with audit
corepack pnpm runtime:check              # Read-only; nonzero exit on mismatch
```

For an installation using built artifacts, the equivalent API-package commands are:

```sh
corepack pnpm --filter @callassist/api runtime:configure:prod --apply
corepack pnpm --filter @callassist/api runtime:check:prod
```

The operation requires PostgreSQL and the current migration catalog, at least
through `0116`. It validates applied migration names and checksums before changing
settings. The configurator does not apply migrations itself.

Application takes a transaction lock, checks for active calls and unfinished
preparations, changes only `policy.promptVersion` and its revision, and writes
previous/next settings plus the selected release to `preparation_settings_audit`.
It preserves generation/audit/review models, capacity and approved model profiles.
An already aligned policy is a no-op. Concurrent identical applications produce
one revision and one audit entry. The command does not stop services, drain work,
start calls, contact model providers, apply migrations or run objective backfill.

Existing requests retain their pinned policy and deadlines. Existing compilations,
approvals, recordings, results and accounting are not rewritten. New requests use
the applied policy. Memory storage initializes directly from the selected profile;
it has no persistent policy to migrate.

## Startup and diagnostics

- API and every worker validate the saved policy before starting work. A mismatch
  stops startup with `RUNTIME_PROFILE_MISMATCH` and the configuration command.
- `/health/ready` includes `checks.runtimeProfile` for a selected profile. It returns
  503 on policy drift, while distinguishing a reachable database from a mismatch.
- Admin System → Call plan preparation shows the profile, release, compiler, saved
  policy and alignment status. Required policy is also shown on mismatch.
- The admin settings API exposes this status as read-only `runtimeProfile` metadata.
  It cannot change the deployment profile or the preparation prompt version.
- `deployment:check` reports the selected profile but remains environment-only.
  Use `runtime:check` for the database/policy check. Neither proves deployment parity,
  provider availability or the quality of a real call.

The configuration is read at process startup. Health checks expose drift; they do
not rewrite policy or terminate active calls. Policy changes are deployment operations
with all instances stopped, not a hot switch in the admin UI.

## Rollback

For the current candidate profile, select `native_v2` on the **same upgraded build** after
draining active calls and stopping matching API/worker processes. Its preparation
policy differs: preview, apply and check the compatibility policy before restarting.
The configurator is a no-op only when the selected policy is already aligned.
This route preserves both historical v1 actions
and v2 observations. An active attempt remains pinned to its original runtime
identity; it cannot switch profiles mid-call. An older stable binary is not the
rollback route because it does not understand v2 observation payloads.
The December policy and v11 result metadata likewise require compatible readers;
switching the voice profile does not switch new summary generation back to v10.

SQL catalog equality is not sufficient for binary rollback. The holistic release
adds compiled schema 11 and summary source 3 while retaining approval 10 and
terminal decision 3. Older binaries
may reject those artifacts or the newly saved policy. Do not automatically restart
them after new preparations have been accepted. Prefer a compatible forward fix or
the managed profile on the upgraded build.

Drain work and stop API/workers. Set `CALL_RUNTIME_PROFILE=managed`, remove conflicting
legacy overrides, run the same configuration/check commands and restart the matching
builds. Prepare and approve new plans for managed calls. Keep the upgraded database
and history readers: changing a runtime profile does not downgrade the schema or
make an old binary compatible with newly stored data.

Deployment helpers must explicitly support policy activation between stopping the
old processes and starting the new ones. The repository's current
`scripts/shprohli-vps-release.sh` does not invoke the profile configurator, and its
ordinary failure recovery can restart old binaries. For a policy/format transition,
use the supervised local runbook: build and preview first; pause admission and API
writes; drain calls, preparations, due jobs and exports; stop matching services;
verify a fresh backup; apply/check the selected profile; switch and verify all
processes; restore admission only after readiness and data-preservation checks.
Do not use the helper's automatic deploy or rollback blindly for this transition.

Leaving `CALL_RUNTIME_PROFILE` unset keeps legacy mode selection available, including
native v1 and Realtime. That compatibility path does not enforce a runtime/preparation
pair and is not the recommended deployment configuration. Changing only the old
experiment flag does not activate the named-profile checks.

## Sources and verification

The [profile registry](../apps/api/src/config/runtime-profile.ts) is the single mapping
of profile names to releases and preparation policies. See the
[configuration command](../apps/api/src/db/configure-runtime-profile.ts),
[startup check](../apps/api/src/runtime/runtime-profile-readiness.ts),
[profile tests](../apps/api/src/config/runtime-profile.test.ts) and
[PostgreSQL transition tests](../apps/api/src/db/configure-runtime-profile.integration.test.ts).
Tests cover compiler/schema selection, conflicting flags, preview, concurrent/repeated
application, immutable requests, active-work refusal, checksums, rollback, startup
mismatch, authenticated admin diagnostics and seven-language status rendering.
After the build, CI runs `runtime:test:build` against another disposable database.
It checks the actual production CLI, including the guarantee that preview, check
and apply do not run migrations themselves, and exercises native activation and
managed rollback. The migrator's entrypoint is explicitly restricted to its own
filename so importing catalog helpers in a bundled command cannot execute it.
