---
name: userscript-workflow
description: Use whenever changing, testing, committing or releasing a Tampermonkey userscript in this repo. Covers branching, version bump, changelog, fixtures, running tests, committing to a branch, and the explicit release step (merge to main, tag, push). Trigger on requests like "fix the script", "add a feature to the cart export", "update the selectors", "new userscript", or "release it".
---

# Userscript workflow

Follow the phases in order. Phases 1 to 4 end with a commit on a branch. Phase 5 only runs when the user explicitly asks to release.

## 1. Prepare

1. Identify the script folder `scripts/<name>/`. For a new script, copy `templates/new-script.user.js` first (see CLAUDE.md).
2. Run `git status`. If there are uncommitted changes you did not make, stop and ask.
3. Create a branch from up-to-date `main`: `git checkout main && git pull && git checkout -b <type>/<name>-<short-topic>` where type is `fix`, `feat` or `chore`.

## 2. Change

1. If the change depends on the website's HTML and you do not have a sample, ask the user for the element's outerHTML (DevTools, Elements, right-click, Copy outerHTML) instead of guessing selectors.
2. Edit the `.user.js`. Keep it self-contained.
3. Bump `@version` (fix = patch, feature = minor, breaking = major).
4. Add a `## <version>` entry at the top of the script's `CHANGELOG.md` listing what changed in plain words.
5. Update the script's `README.md` if behaviour, usage or known limits changed.

## 3. Test

1. New or changed site HTML goes in `tests/fixtures/`. Before saving: remove `<script>` blocks, remove names, addresses, emails, account or order details and tokens. Search the file for these and tell the user what you checked. If unsure, ask.
2. Add or update tests in `tests/test_*.py` to cover the change (include the failing case when fixing a bug).
3. Run `pytest scripts/<name>/tests` and `python tools/check_versions.py main` from the repo root. Fix failures. Do not weaken a test to make it pass without telling the user why.
4. Report results honestly. State that these tests use saved pages, and that the user should try the script on the live site before releasing.

## 4. Commit to the branch

1. `git add` only the files for this change (script, changelog, README, tests, fixtures).
2. Commit with a message like `feat(bunnings-cart-export): add store detection (1.2.0)`.
3. Stop. Do not merge, tag or push. Tell the user the branch name, the new version, what to try on the live site, and that saying "release" will run phase 5.

## 5. Release (only when asked)

Pushing to `main` updates every installed copy, and a public repo cannot be quietly corrected.

1. Confirm the branch has been tried on the live site. If the user has not said so, ask.
2. Re-run the tests and `python tools/check_versions.py main`. Stop on any failure.
3. Run `git diff main --stat` and read `git diff main` for personal data in fixtures or text. Stop if anything looks personal.
4. **Ask for confirmation**, showing: script name, old and new version, the commit list, and the exact commands that will run. Wait for an explicit yes.
5. After yes:
   - `git checkout main && git pull`
   - `git merge --no-ff <branch>`
   - `git tag <name>/v<version>`
   - `git push origin main <name>/v<version>`
6. Tell the user installed scripts pick up the update on Tampermonkey's next check, or immediately via Tampermonkey's script "Check for updates". To roll back, publish the old code under a new higher version; reverting the version number alone does nothing.

## Never

- Push, merge to `main` or tag outside phase 5, or without the confirmation in step 4.
- Commit unsanitised saved pages.
- Change code without bumping `@version`.
