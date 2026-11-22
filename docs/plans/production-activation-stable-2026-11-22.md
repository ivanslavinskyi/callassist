# Production activation contract — stable-2026-11-22

Prepared 22 November 2026. The source is accepted as stable; this document prepares
the later rollout and does not record a production deployment. The current task
stops after merge, push, successful CI and publication of the stable tag. Verify
the exact commit and successful `main` push CI URL in that tag before deployment.

## Required version alignment

| Component | Required value |
| --- | --- |
| API and every worker profile | `CALL_RUNTIME_PROFILE=native_v2_autonomy` |
| Profile release | `native-v2-autonomy-2026-11-22-v2` |
| Saved preparation policy | `preparation-live-autonomous-2026-11-22` |
| Voice implementation | `live-owned-2026-11-22.2` |
| New summaries | `summary-v10:grounded-v3:text-processing-v2:<driver>:<model>` |
| Display review | `review-translation-v1:text-processing-v2:<driver>:<model>` |
| Compiler / plan schema / approval | `brief-compiler-17` / 11 / 10 |
| SQL catalog | Through `0116_preparation_validation_events.sql`; no new migration |

The integer preparation-policy revision belongs to each database. Let the audited
configurator increment it; never copy local revision 26 into production. Profile
activation preserves existing model, service-tier, voice, capacity and budget
choices. A source merge or new `.env.example` does not activate the saved policy.
Summary v10 is selected by new code, independently of the named voice profile.

## Rollout when separately authorized

1. Verify the actual production code, profile, policy and migration checksums, then
   stage the exact CI-passed release. Retain the previous compatible configuration,
   versioned build and a verified backup using the existing host runbook.
2. Pause admission and drain active calls, preparations and relevant jobs using the
   supervised procedure. Stop matching API/workers before changing the saved policy;
   do not mix old binaries with new-policy work. Keep web/API/worker on one build.
3. Set the intended profile on API and all workers, preview the candidate's audited
   configurator, then apply and check it from that same build/environment:

   ```sh
   corepack pnpm --filter @callassist/api runtime:configure:prod
   corepack pnpm --filter @callassist/api runtime:configure:prod --apply
   corepack pnpm --filter @callassist/api runtime:check:prod
   ```

   These commands do not apply migrations, change model choices or start calls.
   Use no direct SQL policy/revision update.
4. Start matching services and verify API/worker readiness, actual runtime descriptor
   and source version, saved policy and gateway configuration. Green health checks
   alone do not establish model quality or telephone behavior.
5. Prepare a new plan to exercise the new policy; previous approved plans remain
   immutable. Inspect automatic summary v10 and ordinary credit settlement for an
   explicitly authorized acceptance call. Check natural speech/closing and intended
   constraints, including the remaining scenarios in the
   [stable record](../reports/live-orchestration-stable-2026-11-22.md).

Historical ready artifacts and queued policies remain pinned. Failed v9 summaries
can be retried as new v10 artifacts over the same source; this is not a bulk regrade
or a change to canonical billing evidence. No production replay is implied here.

## Recovery compatibility

The existing `scripts/shprohli-vps-release.sh` checks the exact `main` push CI, but
does not activate the new saved preparation policy and can restart old binaries
during automatic recovery. Use the supervised policy transition; do not assume
SQL catalog equality makes a binary downgrade safe.

Prefer recovery on a build that understands both new and historical artifacts.
Switching to `native_v2` or `managed` on that compatible build requires draining and
the same explicit audited profile configuration/check. A profile switch preserves
the v10 reader but does not switch the code back to summary v9. Host-specific paths,
credentials and commands belong in the ignored operational runbook.
