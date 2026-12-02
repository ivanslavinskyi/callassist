# Next ESLint glob replacement

`@next/eslint-plugin-next@15.5.29` uses `fast-glob` only in `getRootDirs()`.
That dependency introduces `micromatch → braces`, affected by
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm).
No fixed `braces` release was available on 2026-10-04.

The version-scoped pnpm override resolves that one dependency to `glob@14.0.6`.
The patch adapts its `globSync()` result to directories only, returning full
paths for Next's root-directory consumers. The existing `brace-expansion`
security override also applies to glob's transitive dependencies. Framework
versions, application dependencies and lint rules are unchanged. The vulnerable
`braces`/`micromatch` chain is absent from the lockfile; no audit exclusions exist.

`apps/web/lib/next-eslint-glob.test.ts` exercises the installed patched plugin,
including explicit roots without descendant expansion, glob/brace patterns,
arrays, relative/Windows paths, symlinks/junctions, nonexistent directories and
file exclusion.
Normal lint and the Next production build verify the actual configuration.

Keep the override and patch together. On a Next lint-plugin update, review its
glob usage and either remove both after the upstream dependency is safe or port
the patch and rerun the compatibility tests, frozen-lockfile install and full
dependency audit. The patch modifies third-party MIT-licensed Next code; its
upstream license continues to apply.

## Minimatch compatibility

The security override resolves minimatch to `11.0.8`. Its small patch preserves
callable CommonJS and default ESM exports used by the existing ESLint plugins,
without changing pattern parsing or escaping. Keep both export adaptations when
updating the patched version and run `test:dependency-compat` against the installed
packages. The version fixes [wildcard compilation cost](https://github.com/advisories/GHSA-cf2h-pxjq-68xw)
and [literal escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4).
The glob alias is at `14.0.6` to fix the [ignore-pattern expansion limit](https://github.com/advisories/GHSA-qxr8-q827-836c).
