# Magazine loading stages

`MagazineProvider` keeps configuration, the ordinary article catalogue and the
validated editorial graph separate. Repository widgets still control the query,
roots, default browse mode and references. No application hostname, path or skin
selects the loading behavior.

## Native editorial opt-in

When the configured source has `EditorialRoot`, the catalogue uses an explicit
reader projection. It retains publication/visibility fields, titles, summaries,
the complete `Body`, cover data, bylines, publisher and related contents. Most
older articles use a paragraph from `Body` as their card summary.

`RelatedContent` remains fully expanded. Selecting individual reference fields
can introduce an explicit null on a type which has no such field. For example,
native links without `PublishDate` must not become unpublished references just
because a projection added `PublishDate: null`.

The legacy source without `EditorialRoot` and callers which use the default
`loadMagazineCatalogue` signature retain their original complete projection and
reference expansions.

## Readiness and failures

After the configuration resolves, the provider starts the catalogue and the
independent editorial item/collection reads concurrently. Membership and
annotation queries still wait for verified canonical article targets.

Existing `loading`, `error`, `items`, `articles`, `stories`, `annotations` and
`editorial` consumers retain the complete-graph contract. A pending graph does
not appear as a completed empty graph, and a failed graph does not fall back to
legacy series or membership data.

Ordinary publication-order category lists use `catalogueLoading`,
`catalogueError`, `catalogueArticles` and `catalogueStories`. They can render
after their own catalogue arrives. A later editorial failure does not invalidate
that already validated list. Grouped browsing remains unavailable until its
graph is complete; a configured grouped default continues to wait for it.

Source/repository changes immediately hide previous-route state. Request aborts,
identity/path validation, visibility and publication checks, complete paging and
editorial scope/reference validation remain in force. There is no permanent
cross-route catalogue cache.

## Validation

The provider, editorial loader and reader component tests cover delayed and
failed graphs, parallel requests, stale navigation, body/cover preservation,
legacy requests and grouped-view gating. Run the engine React suite and package
tests before exporting an SDK:

```powershell
$env:CI = 'true'
npm test -- --watchAll=false --runInBand
npm run test:packaging
```

For consumer regression checks, export the engine once and pass the same export
to each application's `--engine` build/test override. Compare the recorded
engine fingerprints, not only the package version. Dependency pins need not be
changed for this local verification.
