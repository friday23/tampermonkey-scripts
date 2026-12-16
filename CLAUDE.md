# Tampermonkey scripts: project instructions

Public GitHub repo `friday23/tampermonkey-scripts`, default branch `main`.
Each folder under `scripts/` is one userscript. Installed copies auto-update from `main`
using `@updateURL`/`@downloadURL`, so **whatever reaches `main` is live in the user's browsers.**

## Layout

- `scripts/<name>/<name>.user.js`: the script (folder and file names match, kebab-case)
- `scripts/<name>/README.md`, `CHANGELOG.md`, `tests/`, `tests/fixtures/`, `docs/`
- `templates/new-script.user.js`: header and skeleton for new scripts
- `tools/check_versions.py`: version and changelog guard
- `.claude/skills/userscript-workflow/`: the change, test and release workflow. Use it for any script change.

## Rules

1. **Never push, merge to `main`, or tag unless the user asks for a release**, and then only after the confirmation step in the skill. Normal work ends with a commit on a branch.
2. **Always bump `@version`** when script code changes (fix = patch, feature = minor, breaking = major), or Tampermonkey will not update. Add a matching `## <version>` entry to the script's `CHANGELOG.md`.
3. **Public repo hygiene.** Saved pages in `tests/fixtures/` must have scripts removed and no names, addresses, emails, account or order details, or tokens. Check before committing; history is permanent.
4. Keep `@updateURL` and `@downloadURL` as `https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/<name>/<name>.user.js`.
5. Scripts stay self-contained: a single `.user.js`, no build step, no external network calls unless the script's purpose requires them.
6. Site-specific selectors (such as `data-locator` attributes) are fragile. Prefer stable attributes, and say in the README what each script depends on.
7. Tests use saved pages, not the live site. A passing test does not prove the live site still works, so tell the user to try the script on the real site before release.

## Commands

```
pip install pytest playwright && playwright install chromium   # once
pytest scripts/<name>/tests                                    # tests for one script
python tools/check_versions.py main                            # version guard (run from repo root)
```

## New script

Copy `templates/new-script.user.js` to `scripts/<name>/<name>.user.js`, replace the
`SCRIPT-FOLDER-NAME` and `SCRIPT NAME` placeholders, set `@match`, add README, CHANGELOG
(`## 0.1.0`), `tests/fixtures/`, and a row in the root README table.

## Known gaps

- Bunnings cart export: store name is typed by the user, not detected. Fixtures only cover the in-stock case; add out-of-stock and no-aisle pages when seen.
