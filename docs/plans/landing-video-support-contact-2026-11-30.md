# Landing video and general enquiries

The landing's existing CMS `problem` block controls position and visibility. The
published frontend renders `PublicFounderStory` in that position: the “Behind
Shprohli” copy and portrait already come from frontend locale messages, not the
CMS snapshot. The pitch player is part of this same component, not a new CMS block
type. No landing migration or change to stored editorial JSON is needed. Draft
preview now renders that component too, using the selected content locale.

Both supplied English MP4s and extracted poster images ship under
`apps/web/public/brand/pitch/`. This existing static namespace bypasses locale
redirects. Screens up to 767px use 4:5; larger screens use 16:9. Native controls,
inline playback, no autoplay and `preload="none"` keep playback user initiated.
The caption identifies the English language in all seven interface locales.
Video URLs and captions are maintained in code; they are not CMS-editable fields.

Support is CMS content. Migration `0117_support_general_contact.sql` appends a
localized general-enquiries section linking to `info@shprohli.ch`. It creates a
new published support revision, preserving old revisions and existing fields.
Existing drafts receive only the missing section, preserving their edits. An
existing info email link prevents duplicate insertion. Other pages and optional
locales are unchanged. Seeds provide the same section on fresh installations.
There is no change to legal acceptance, call policy or voice orchestration.

## Deployment

Deploy API/web together with the four static assets and run the standard migration
runner through 0117 following the production runbook. API startup requires the
current migration catalog, so this is a release with a content migration, not a
web-only file copy. Retain the ordinary database backup and supervised migration
procedure. Do not rerun the November 22 commands that pin catalog116. No manual
CMS publication, profile activation or settings change is required. Existing
content responses can remain cached by Next.js for up to 60 seconds.

Local verification: migration exercised in a rolled-back transaction over the
existing seven-language support publication, including custom draft preservation,
unchanged historical rows/metadata, seed parity and repeat execution without
duplicates. Then applied to the local database via the standard migration ledger
after a local backup. Browser checks verified all seven support routes, both
video dimensions and playback, no MP4 download before play and no horizontal
overflow at 390px. Production was not changed.

API/web TypeScript and targeted frontend ESLint checks passed. The content service,
locale and production-upgrade suites passed (17 tests) on an isolated temporary
database. Local API and worker readiness returned 200 after migration.

## Production layout comparison

On 30 November, fresh desktop1280/mobile390 captures and public content endpoints
showed an existing CMS difference: production places the founder/problem block
immediately after hero and disables languages; local revision1 still placed the
founder after how_it_works and enabled languages. Section dimensions outside the
founder matched at the same viewport. The video addition itself changes only the
founder section height. The initial verification missed this baseline difference.

Published local landing revision2 with only sortOrder/enabled matched to the
production public response. Preserved local text, all historical revisions and
drafts. This local data alignment is not a release migration: production already
has the desired arrangement, and deploying video must preserve its CMS settings.
Evidence and the local previous-publication snapshot are under the ignored
`.tools/runtime/landing-compare-20261130/` directory.
Post-fix browser checks at1280px and390px confirm the same seven visible section
headings in production order. Heights of the six sections other than the founder
match the captured production values; the founder includes the new video.

The tracked `landing-release-preservation.integration.test.ts` now reproduces the
production block order and hidden languages block in a separate database, including
a saved editorial draft. It applies0117 and runs both content seed initializers
twice. All editorial rows and collection metadata remain exactly unchanged; all
seven locales keep the same order and support receives its contact section.

The existing VPS release helper rejects a changed migration catalog in ordinary
deploy mode; its deploy-schema allowlist also does not include0117. Use the
supervised migration procedure, not those commands unmodified. This operational
constraint does not require changing the landing data or runtime profile.

Production-mode web build passed on30November in a separate build directory. Its
browser checks passed for7locales ×2viewports (1280/390): seven visible sections,
founder second, languages absent, one correctly sized video, no horizontal overflow.
Public production block IDs/order/enabled flags were fetched again and matched the
local publication. MP4 range requests returned206 and both posters returned200.
This checked layout/static delivery, not login/call acceptance: the temporary3003
preview origin is not in the existing API CORS allowlist, so its session-aware CTA
showed the retry state. Main dev preview on3000 was left intact. Temporary Next
type-path changes from the separate build were reverted.
