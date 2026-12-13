# Távlat with SenseNet

The browser makes anonymous requests through `@sensenet/client-core`.
The CMS chooses the registered template, widgets, their order, content
sources and stylesheet references on each page load. Changing a record
or switching between registered widgets requires a reload. Adding a new
React implementation or changing the repository origin requires a build.

## Local setup

Use the Node version from `.nvmrc`, PowerShell 7, a Windows .NET SDK that
can run the pinned SnIO tool, and Docker Desktop with Linux containers.
Run the [setup commands](../README.md#sensenet-showcase) from the project root.
The script starts `sn-magazine-tavlat` with its own named volumes and loopback
ports 51216 and 51217. It waits for the OData service to respond before
restarting the API. The writer configuration stays in the ignored
`deploy/local/runtime/tavlat/` folder. Keep it with the local volumes.
The installer refuses to overwrite an existing Távlat site.

To resume a stopped instance with its existing data, use the commands below.

```powershell
docker compose --project-name sn-magazine-tavlat --env-file deploy/local/runtime/tavlat/docker.env -f deploy/local/compose.yml up -d
npm run preview:showcase
```

Stop just these services with the same Compose command ending in `stop`
instead of `up -d`. The two independent magazine applications keep their
own Docker projects, data and build settings.

## Inspect a live change

1. Open [the local reader](http://127.0.0.1:4188/). Inspect the response
   for [the home feed](http://127.0.0.1:51216/OData.svc/Root/Content/Tavlat/%28layout%29/This%28%27Feed%27%29?metadata=no)
   and the reader's **Felépítés** dialog.
2. Run `npm run showcase:layout -- list` in another terminal. This writes
   `Feed.ClientComponent` and the home Layout's `Stylesheets` via the local
   writer API and checks the saved values. Reload to see the timeline and
   dark theme. Use `npm run showcase:layout -- grid` to restore the initial
   layout. The command targets only the dedicated local example.
3. In a CMS editor change the DisplayName of the article at
   `/Root/Content/Tavlat/tajak/dunakanyar`. Reload the home page and the
   article URL. Restore the original title when finished.
4. Open a category and article directly and inspect the inherited layouts
   `(layout)/ShowcaseCategory` and `(layout)/ShowcaseArticle`. The only
   home override is `(layout)/This`. The `siteLayoutsOnly` option lets
   PageWrapper query within the workspace even when its parent is private.
   Existing consumers retain the shared ancestor lookup by default.

## Content packages

`deploy/New-SenseNetSchemaPackage.ps1` exports the base types from a Git
commit. `node showcase/prepare-sample.mjs` generates three additional SnIO
trees under an ignored, fresh temp directory. Install the native base
schema first, then the sample `types/Root`, `content/Root`, and `pages/Root`
in that order. The sample grants Visitor See and Open on its own workspace.
Use a dedicated empty target and review the generated files before a remote
import. The local installer and layout command do not write to remote CMSs.

## Netlify

Use a separate site connected to this repository. Configure the following
public build inputs before enabling builds.

| Variable | Value |
| --- | --- |
| `SN_SHOWCASE_REPOSITORY_URL` | Required on Netlify. Public HTTPS origin only, without credentials or paths. Defaults to `http://127.0.0.1:51216` locally. |
| `SN_SHOWCASE_ROOT` | Defaults to `/Root/Content/Tavlat`. Point to the installed workspace. For another site, update its query paths and references in the CMS as well. |

Enable anonymous reads on the selected content, widgets, layouts and assets.
Allow the reader's origin in SenseNet CORS. Keep editor access and API keys
outside the frontend. The build generates `_headers` for the specified origin.
The root `netlify.toml` runs `npm run build:showcase` and publishes only
`build/showcase`. Direct routes use SPA fallback, so the reader shows missing
content with an HTTP 200 document response. A service failure shows a retry
action. Verify both a deep route and a CMS edit after deployment.

## Offline development

`npm run build:offline` and `npm run preview:offline` run an explicitly
labelled in-memory fixture on port 4187. Its bundle, sample records, local
themes and generated assets remain in `build/offline`. The Netlify build
cannot select this mode. Neither showcase enters the engine package.
