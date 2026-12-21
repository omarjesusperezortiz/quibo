# Upstream sync playbook (Q-116)

How to pull `stablyai/orca` into Quibo. Run it weekly: smaller gaps mean smaller merges.

**Expect conflicts.** The [dry-run](./UPSTREAM-SYNC-DRY-RUN.md) found 25 conflicted files (11 locale JSON, 14 code and tests) with upstream 206 commits ahead. No real sync has been done with this playbook yet, so treat its time cost as unknown.

## 1. Prepare

Use a clean, dedicated worktree. One-time setup, skipping the remote lines if `upstream` exists:

```sh
git remote add upstream git@github.com:stablyai/orca.git
git remote set-url --push upstream DISABLED_fetch_only
git config rerere.enabled true        # remembers your conflict resolutions
git config merge.conflictStyle zdiff3 # shows the common ancestor in conflicts
```

## 2. Merge an upstream tag

Quibo is pinned to one upstream commit, recorded in [`UPSTREAM_BASE`](../../UPSTREAM_BASE). Sync only to an upstream release tag, never to `upstream/main`, and only on a sync branch. The first pin (Orca `main@53042fb6dba8`, Q-041) is the one exception.

```sh
git fetch origin && git fetch upstream --tags
git tag -l 'v*' --sort=-v:refname | head -5   # pick the release, e.g. v1.4.320
TAG=v1.4.320
git switch -c sync/orca-$TAG origin/main
git merge --no-ff "$TAG"
git diff --name-only --diff-filter=U  # conflicted files
```

Merge, never rebase or cherry-pick. After the merge commit, move the pin in the same branch:

```sh
sed -i '' -e "s/^ref=.*/ref=$TAG/" \
  -e "s/^commit=.*/commit=$(git rev-parse "$TAG^{commit}")/" \
  -e "s/^orca_version=.*/orca_version=${TAG#v}/" UPSTREAM_BASE
```

`orca_version` becomes the first part of every Quibo build version (`1.4.320-quibo.0.1.0.TIME.COMMIT`), so plugins that need a newer Orca start loading. Bump [`QUIBO_VERSION`](../../QUIBO_VERSION) separately, when Quibo itself releases.

## 3. Resolve conflicts

`ours` is Quibo, `theirs` is upstream. Resolve hunk by hunk. `git checkout --theirs <file>` replaces the whole file and silently drops every Quibo change in it.

| Conflict                                          | Rule                                                                                                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/packages/quibo`, `docs/quibo`, Quibo plugins | Keep ours.                                                                                                                                       |
| User-visible text                                 | Take upstream's new wording and behavior, then re-apply the Quibo name. Keep the MIT credit. Don't rename internal identifiers.                  |
| Updater, reporting, star prompts, plugin catalogs | Keep the gates in `src/shared/upstream-services.ts`.                                                                                             |
| Locale JSON                                       | Keep upstream's new keys and our Quibo wording. Then run `pnpm sync:localization-catalog` and `pnpm verify:localization-catalogs` (needs `bun`). |
| Tests                                             | Match the resolved code.                                                                                                                         |
| `pnpm-lock.yaml`                                  | Take upstream's, then run `pnpm install` to re-add our dependencies.                                                                             |
| Unsure                                            | Stop and ask. `git merge --abort` costs nothing but the resolutions not yet recorded.                                                            |

Then `git add` the resolved files and `git commit`.

## 4. Verify

Do every step. A sync is not done until the app has been run for real: the userData rename in #340 passed type checks and broke the `orca` CLI (#37) and the engine's `orca` runner (#39).

### Review what upstream brought in

A clean merge can still bring back the Orca name or a new call to an upstream service.

```sh
# New "Orca" text and new upstream URLs
git diff HEAD^1 HEAD -- src/renderer/src/i18n/locales/en.json | grep -E '^\+.*Orca'
git diff -U0 HEAD^1 HEAD -- src ':!*.test.*' | grep -E '^\+.*(stablyai|onorca)'
# New or changed workflows, which may run on the fork
git diff --stat HEAD^1 HEAD -- .github/workflows
```

### Update the patch ledger

```sh
node config/scripts/quibo-core-guard.mjs --write-ledger
node config/scripts/quibo-core-guard.mjs --check
```

Read the [ledger](../UPSTREAM_PATCHES.md) diff: a row that disappeared means upstream now does what Quibo patched in; a new row needs a real reason. Update the divergence table at the top with the new numbers.

### Checklist

- [ ] `pnpm install`
- [ ] `pnpm tc:node && pnpm tc:web && pnpm tc:cli`
- [ ] Full unit suite: `pnpm test` (the one time to run all of it locally; CI runs it too)
- [ ] `pnpm --filter '@quibo/engine...' build` and the engine tests
- [ ] `pnpm check:changed`
- [ ] Build and install the app (`scripts/build-local-mac.sh`). About shows the new Orca base.
- [ ] Dev build with `ORCA_BACKGROUND_LAUNCH=1`: over CDP the Quibo panels load and the updater does not offer an upstream release.
- [ ] **`orca` CLI:** `which orca` prints a path, and `orca status --json` reports the running app and `orca worktree list` answers.
- [ ] **Engine `orca` runner:** with `QUIBO_ENGINE_RUNNER=orca`, `quibo-engine status` is healthy and one canary ticket starts an agent in the app, which shows in the Workers tab.
- [ ] **LH canary:** run one ET-99xx canary ticket end to end through the pipeline. Never real LH data.

Write the results in the PR description, one line per box.

## 5. Open the PR

```sh
git push -u origin HEAD
gh pr create -R omarjesusperezortiz/quibo --base main --head "$(git branch --show-current)"
```

Wait for CI. Merge with **Create a merge commit**. Squash or rebase would lose upstream ancestry, and the next sync would hit the same conflicts again.

## Rollback

- **Merge not committed:** `git merge --abort`.
- **Committed, not merged into `main`:** close the PR and delete the sync branch.
- **Merged into `main`:** revert through a new PR:

```sh
git fetch origin && git switch -c revert-sync origin/main
git revert -m 1 <merge-commit-sha>
```

Git still considers the reverted upstream commits merged. Before the next sync, revert that revert (and fix the cause), or those changes will be missing.
