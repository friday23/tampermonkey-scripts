---
name: userscript-workflow
description: Use whenever changing, testing, committing or releasing a Tampermonkey userscript in this repo. Covers branching, version bump, changelog, fixtures, running tests, committing to a branch, and the explicit release step (merge to main, tag, push). Trigger on requests like "fix the script", "add a feature to the cart export", "update the selectors", "new userscript", or "release it".
---

# Userscript workflow

Follow the phases in order. Phases 1 to 4 end with a commit on a branch. Phase 5 only runs when the user explicitly asks to release.

## 0. Preflight

1. `git status` must succeed. If the directory is not a git repo, stop and ask the user how to proceed. Do not run `git init` on your own.
2. The remote must be set and reachable: `git remote -v`, then `git ls-remote origin` (or `gh repo view <owner>/<repo>`). If the remote is missing, unreachable, or the repo does not exist, stop and ask.
3. If `origin/main` does not exist yet, this is a fresh repo — bootstrap it first (below), then treat the actual change as phases 1–4.

### Bootstrap (fresh repo, no `origin/main`)

- Commit the files as found on `main` as the baseline. Do not edit or bump versions in the bootstrap commit.
- Every change after the bootstrap must bump `@version` above the version in the bootstrap commit, even if that version was never released. The version guard compares against `main`, so the first change on a fresh repo always needs a bump.
- Changelog entries for versions that predate the git history cannot be derived from a diff: ask the user what changed instead of guessing (see phase 2).
- Never push a non-`main` branch to the remote before `main`'s first push. GitHub makes the first pushed branch the default; pushing `main` first keeps the default branch correct.

## 1. Prepare

1. Identify the script folder `scripts/<name>/`. For a new script, copy `templates/new-script.user.js` first (see CLAUDE.md).
2. Run `git status`. If there are uncommitted changes you did not make, stop and ask.
3. Create a branch from up-to-date `main`: `git checkout main && git pull && git checkout -b <type>/<name>-<short-topic>` where type is `fix`, `feat` or `chore`.

## 2. Change

1. If the change depends on the website's HTML and you do not have a sample, ask the user for the element's outerHTML (DevTools, Elements, right-click, Copy outerHTML) instead of guessing selectors.
2. Edit the `.user.js`. Keep it self-contained.
3. Bump `@version` (fix = patch, feature = minor, breaking = major).
4. Add a `## <version>` entry at the top of the script's `CHANGELOG.md` listing what changed in plain words. Base it on the actual diff (`git diff main`). If there is no history to diff against (pre-git versions, fresh repo), ask the user what changed — do not write a generic entry from guesses.
5. Update the script's `README.md` if behaviour, usage or known limits changed.

## 3. Test

1. New or changed site HTML goes in `tests/fixtures/`. Before saving: remove `<script>` blocks, remove names, addresses, emails, account or order details and tokens. Search the file for these and tell the user what you checked. If unsure, ask.
2. Add or update tests in `tests/test_*.py` to cover the change (include the failing case when fixing a bug).
3. Run `pytest scripts/<name>/tests` and `python tools/check_versions.py main` from the repo root. Fix failures. Do not weaken a test to make it pass without telling the user why.
4. Tests may only be skipped with an explicit waiver from the user (e.g. "no testing required", or pytest is not installed and the user says to skip). The version guard always runs, waiver or not.
5. Report results honestly. State that these tests use saved pages, and that the user should try the script on the live site before releasing.

## 4. Commit to the branch

1. `git add` only the files for this change (script, changelog, README, tests, fixtures).
2. Commit with a message like `feat(bunnings-cart-export): add store detection (1.2.0)`.
3. Stop. Do not merge, tag or push. Tell the user the branch name, the new version, what to try on the live site, and that saying "release" will run phase 5.

## 5. Release (only when asked)

Pushing to `main` updates every installed copy, and a public repo cannot be quietly corrected.

1. Confirm the branch has been tried on the live site. If the user has not said so, ask.
2. Re-run the tests and `python tools/check_versions.py main`. Stop on any failure. Tests may be skipped only with the user's explicit waiver; say in the confirmation below that tests were skipped.
3. Run `git diff main --stat` and read `git diff main` for personal data in fixtures or text. Stop if anything looks personal.
4. **Ask for confirmation**, showing: script name, old and new version, the commit list, whether tests were skipped, and the exact commands that will run (including any remote branch deletions from step 7). Wait for an explicit yes.
5. After yes:
   - `git checkout main && git pull` — skip the pull if `origin/main` does not exist yet (first push)
   - `git merge --no-ff <branch> -m "<message>"`
   - `git tag <name>/v<version>`
   - `git push origin main <name>/v<version>` — add `-u` on the first push to an empty remote
   - Verify the default branch: `gh repo view <owner>/<repo> --json defaultBranchRef`. If it is not `main`, fix it: `gh repo edit <owner>/<repo> --default-branch main`.
6. Tell the user installed scripts pick up the update on Tampermonkey's next check, or immediately via Tampermonkey's script "Check for updates". To roll back, publish the old code under a new higher version; reverting the version number alone does nothing.
7. Clean up stale remote branches: list `git branch -r`. Delete branches merged into `origin/main` with `git push origin --delete <branch>`. A branch whose last commit message is "Merge pull request #N from <owner>/main" is a reversed PR (`main` merged into the branch, not the other way) — its content is already on `main`, so it is stale too; confirm with `git diff origin/main origin/<branch>` (empty diff = safe to delete). Include any deletions in the confirmation in step 4.

## Never

- Push, merge to `main` or tag outside phase 5, or without the confirmation in step 4.
- Commit unsanitised saved pages.
- Change code without bumping `@version`.
- Run `git init` or create the remote repo without being asked.
