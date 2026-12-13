# Engine development and releases

The intended permanent branches are `develop` (default, integration) and
`main` (release). Both carry the engine, reusable features, tests, build
tools and a single neutral example under `showcase/`. Applications own their
source, skins, configuration and deploy history independently.

## Consolidation

While the previous integration branch is still the default, review the
consolidation there once. Do not merge superseded changes a second time.
Before retiring an old ref, preserve its full commit, check open pull requests,
local changes and worktrees, and verify that both production deployments use
their own repositories. Preserve reachable commits used by application locks.
A squash alone does not retain the old commits as ancestors.

Establish `main` from the last shared release and `develop` from the reviewed
integration tip. Git cannot store `develop` and `develop/review-site` at
the same time. Move the default to a valid branch before retiring the old
namespace, then set the default to `develop`. Verify both branch names,
the default, protection rules, CI, existing install pins and Netlify settings
after the transition. A branch rename is independent of a release.

## Normal workflow

1. Start a short-lived `feature/*` or `fix/*` branch at the current `develop`.
2. Run the checks in the [README](../README.md). Open a reviewed PR targeting
   `develop`. The owner normally squash-merges the PR and retires its branch.
3. For an approved release, update clean local branches and fast-forward
   `main` to the reviewed `develop` commit. Stop on divergence.
4. Verify identical commit IDs and zero commits on either side. Each
   application upgrades its full Git SHA and lockfile in a separate review.

```sh
git fetch origin
git switch develop
git merge --ff-only origin/develop
git switch main
git merge --ff-only origin/main
git merge --ff-only origin/develop
git rev-list --left-right --count main...origin/develop
# Expect 0 0 before pushing the release
git push origin main
git fetch origin
git rev-list --left-right --count origin/main...origin/develop
```

The CI workflow runs checks only. The showcase can be deployed from the
verified release output. The release and both application deployments each
require their own owner decision.
