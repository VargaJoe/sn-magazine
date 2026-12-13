# Page titles and React page views

The site name comes from the route content's expanded SenseNet `Workspace`,
not from a hostname table or a new configuration service. The home content's
`DisplayName` supplies its title; elsewhere the format is
`Workspace.DisplayName - context.DisplayName`. The configured `REACT_APP_DATA_PATH`
also identifies the home content when its Workspace reference is absent.
API URL, content root, canonical host and existing branding environment values
remain per-build configuration. They are not a runtime JSON configuration layer.

`PageWrapper` resolves the route content (including async article data and
Workspace), then its inherited Layout and Widgets. Only the current navigation's
resolved context and Layout reach `AnalyticsTracker`. Request generations and an immediate
render gate prevent stale responses from rendering or publishing a previous page.
Layout-query failure retains automatic layout fallback. An absent context or HTTP
404 shows the dedicated not-found template. Network failures, timeouts and other
HTTP errors use the configured maintenance template with an in-place retry.
Malformed responses are errors rather than evidence that a page does not exist.

`AnalyticsTracker` centrally validates the title, sets `document.title` synchronously
in a layout effect, then pushes exactly once for that resolved navigation:

```js
{ event: 'react_page_view', page_title: document.title, page_path: location.pathname, page_type: 'content' }
```

The queue is initialized if GTM has not loaded. Existing queue entries are preserved.
StrictMode effect replay, store updates and repository-provider refresh do not
republish a navigation. New pushes, replacements, query/hash changes and back/forward
visits are separate navigations; `page_path` deliberately contains only the pathname.
Completed not-found and error navigations use `page_type: 'not_found'` and `'error'`.
Their title is set before the same single event, and both add a managed
`<meta name="robots" content="noindex">`. Returning to content removes it.
Not-found views omit the canonical link; returning to content restores its route's
canonical. Maintenance canonical behavior is unchanged.
Retry updates the current view/title without counting another navigation; a new
navigation after recovery emits a content event. Context requests have a 15-second
timeout and are aborted when the user leaves or retries.
An abandoned navigation with no valid content/title sends no event. Returning to an
earlier history entry still sends a fresh event, even if the intervening page failed
or was still loading. Invalid names produce no synthetic fallback title/event.

`partial-head.js` shares the resolved title for Open Graph metadata and computes canonical URLs from the
configured site host plus the browser route. The login/error layouts no longer write
competing titles. Both static HTML templates have an empty, site-neutral title.

## Optional SEO fields

Each field resolves independently from the addressed content (`context`), then the
resolved Layout (`page`):

| Field | Priority | Output |
| --- | --- | --- |
| `MetaTitle` | context → Layout → automatic title above | document title, `og:title`, analytics `page_title` |
| `MetaDescription` | context → Layout → context `Description` → Workspace `Description` | description, `og:description` |
| `MetaRobots` | context → Layout → no explicit directive | robots |

An explicit `MetaTitle` is the complete title; the site name is not appended.
Missing, invalid, whitespace-only and empty HTML values are skipped. HTML tags and
non-content script/style nodes are removed, entities decoded and whitespace
collapsed before metadata is written. System error/not-found `noindex` overrides
any editable robots directive.

An addressed content's valid future `PublishDate` overrides both its own and the
Layout's `MetaRobots` with `noindex, follow`. From the exact publication timestamp,
the normal field priority applies again, including an intentionally stored
`noindex` or no explicit directive. The CMS fields and publication workflow are
unchanged. An open page also refreshes its robots directive at that time without
another page-view event or repository request. ISO timezone offsets and legacy
SenseNet `/Date(milliseconds)/` values are compared as absolute instants; absent,
unset or malformed dates retain the existing metadata fallback.

The manual sitemap generator already excludes future `PublishDate` values using
its generation cutoff. A scheduled article can enter the stored XML only after
publication and another manual generation; see [sitemap visibility](repository-sitemap.md).

Layout defaults can apply to many addressed contents, so their text should suit
that shared role. When the addressed content is itself a Layout, its own fields
take priority in the same way. No extra repository request is made.

The Layout schema already defines these optional fields. Other content types can
add `MetaTitle` (ShortText), `MetaDescription` (LongText) and `MetaRobots`
(ShortText) to their own shared parent schema so descendants inherit them. Treat
MetaDescription as plain text in the editor. Adding fields does not require
rewriting existing contents, and repositories without them keep the existing
fallbacks. Site-specific content type definitions belong to their repository's
schema deployment; private exports must not be copied into this generic engine.
For an existing repository, preserve its full CTD and add the optional definitions
through the documented [CTD upload update](https://docs.sensenet.com/api-docs/content-management/04-upload/#update-a-ctd),
then verify the installed schema and inheritance before editing any content values.

`Description`, `Lead` and `Body` continue to be rendered by the existing widgets
without changes. Editing the new SEO fields does not change article introductions,
list previews, translation descriptions or related-link descriptions.

When hosting injects a static meta description into the initial HTML, it remains
available while the first context is loading. After Helmet writes the resolved
description, its synchronous client-state callback removes unmarked default
description tags, including case variants. The resulting head has one managed
description before the navigation event is published. Other static metadata is
left alone; subsequent content, fallback and error updates use the same managed tag.

## Implementation entry points

- `public/index.html`, `public/template.html`: neutral static titles.
- `src/page-meta.js`: validated title construction from existing SenseNet data.
- `src/AnalyticsTracker.jsx`: ordered title/metadata/event coordination and deduplication.
- `src/components/page-wrapper.js`: navigation-bound async resolution; mounts the tracker.
- `src/components/layouts/partial-head.js`: shared title, dynamic description/canonical.
- `src/AnalyticsTracker.test.jsx`, `src/components/page-wrapper.test.js`: race/navigation regressions.
- `scripts/verify-page-meta.cjs`: browser acceptance checks, optionally using a local build override.

## GTM and verification limits

The engine queues navigation events for an externally configured GTM container.
It does not define a container ID, add gtag.js or a GA snippet, or provide a
server-side HTML injection mechanism. Container configuration and loading belong
to the deployment that hosts the engine.

Putting a dynamic GTM script first in head and a working noscript iframe immediately
after body requires an existing host-side configuration/injection point; a
React-only runtime insertion cannot provide source HTML or work with JS disabled.
That deployment integration and Search Console verification remain unverified.
GTM auto events emitted before the repository response cannot know the eventual
title; this change guarantees the ordered custom page view, not GA4/GTM delivery.

## Verification

```powershell
$env:CI = 'true'
npm test -- --watchAll=false --runInBand
$env:CI = 'false'
npm run build
```

Builds retain pre-existing unused-variable warnings in unrelated widgets.
Strict `CI=true` builds treat those warnings as errors.

Repeat this manual smoke with at least two independent site configurations:

1. Directly open `/`, a section, and an article. Check the tab title and console:
   `window.dataLayer.filter(x => x.event === 'react_page_view')`.
   A fresh load has one entry; its `page_title` equals `document.title` and its
   `page_path` equals `location.pathname`.
2. Follow actual site links home → section → article → home, then use Back/Forward.
   Each completed navigation adds one entry. Slow the network and go back while
   the next page is loading; the return visit also adds one entry.
3. Check View Source: empty title, no site name and no `W3.CSS Template`.
4. Use GTM Preview/GA4 DebugView separately to verify the existing container maps
   `react_page_view`, `page_title`, `page_path` as expected.

Browser automation requires Playwright with Chromium available (or its package
directory supplied via `NODE_PATH`):

```powershell
node scripts/verify-page-meta.cjs --origin https://site-a.example --section /section --article /section/article --name 'Example Site A'
node scripts/verify-page-meta.cjs --origin https://site-b.example --section /section --article /section/article --name 'Example Site B'
```

Add `--build <absolute-build-directory>` to test a locally built version without
deploying. The browser replaces only that host's static assets/HTML; its real
SenseNet API and repository data remain in use. The script checks direct entry,
real SPA links, back/forward, title at the instant of push, event count and neutral
source HTML. It also holds a real API request, returns to the previous page, then
releases the stale response. Without `--build` it checks the actual deployed version.

## Error views and hosting status

A 404 response has no expanded Workspace. The wrapper loads the configured
`REACT_APP_DATA_PATH` root with `Workspace,Children`, takes its DisplayName, and
links to its visible `menuitem` children using the same `DisplayZone` choices as
the site menu. Technical, hidden, external and out-of-root records do not become
section links. A failed supplementary root request preserves the original 404.
Backend errors use the last resolved Workspace name for this repository, falling
back to the existing `REACT_APP_MAINTENANCE_SITE_NAME` for a cold offline visit.
There is no hostname table, persisted cross-site cache or extra configuration API.

Like the maintenance strings, these optional per-site build variables customize
the generic error UI: `REACT_APP_NOT_FOUND_TITLE`, `REACT_APP_NOT_FOUND_TEXT` (HTML),
`REACT_APP_HOME_LABEL`, `REACT_APP_SECTIONS_LABEL`, `REACT_APP_RETRY_LABEL`.
The default not-found title is `Az oldal nem található`; document.title is
`<dynamic site name> - <configured not-found title>`. Static HTML remains neutral.

**Hosting choice B:** keep the existing HTTP 200 SPA fallback and use noindex on
the rendered error views. The manually generated sitemap intentionally omits some
existing routes and can lag new content; it cannot safely decide route existence.
A sitemap-membership Edge Function would create false HTTP 404 responses. A true
HTTP status requires an authoritative server/edge lookup of the route, with its
own outage handling, rather than treating sitemap exclusion as absence.
See [Netlify's SPA rewrite behavior](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/#history-pushstate-and-single-page-apps).
This change leaves sitemap generation/proxy rules and robots.txt output unchanged.
Noindex is client-rendered and does not turn the initial HTTP response into a 404.

Manual acceptance after building/deploying a reviewed version:

1. Open an unknown nested path directly: the dedicated view, site name, section
   links, matching tab title, `noindex` and one `not_found` event should appear.
2. Follow Home, then use Back/Forward: one event per visit and no `noindex` on
   content. Check normal home/section/article events now include `page_type: content`.
3. Block the page-context API request, then repeat with a 503 response or a request
   hanging longer than 15 seconds. Each completed navigation shows maintenance,
   Retry, `noindex` and one `error` event whose title equals document.title.
4. Unblock the request and click Retry: content returns and `noindex` clears;
   the retry does not append a second event for the same navigation. Navigate
   again and verify a fresh content event. Repeat with another site configuration.

Automate those checks against a matching local production build and the real
anonymous API (Playwright/Chromium required, no server writes):

```powershell
node scripts/verify-error-pages.cjs --env .env.site-private --build temp/site-build --output temp/error-smoke.json
```

The report and optional screenshots stay private. The test covers actual missing
paths, an empty successful response, Home/Back/Forward, and browser-only injected
network/503/timeout failures followed by retry recovery.

## Optional consent-aware measurement

The site stores the visitor's preference and calls the shared store action
`setMeasurementConsent` with that decision. The engine starts with all four
Google consent categories denied. Only an explicit grant enables analytics.
Advertising remains denied.

Set the public container identifier through `SN_GTM_CONTAINER_ID` in the
production hosting environment. Only the production build passes this value
to the client. Never pass tokens, personal data or credentials to a browser
environment variable. The client also checks the configured HTTPS origin.

The ordinary `dataLayer` stays local. Only the verified current content view
is forwarded to `snMeasurementLayer` after consent. Never replay earlier views.
Check that the tag manager routes `react_page_view` to a single GA4 page view.
Disable duplicate automatic page views in the container. Withdrawal sends a
denial, clears analytics cookies and reloads a document with an active tag.
