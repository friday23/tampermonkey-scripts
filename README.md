# Tampermonkey scripts

Personal [Tampermonkey](https://www.tampermonkey.net/) userscripts, versioned here.
One folder per script under `scripts/`.

## Scripts

| Script | What it does | Install |
|---|---|---|
| [Bunnings cart export](scripts/bunnings-cart-export/) | Exports the cart to CSV, or a printable pick list with pictures, aisle, bay and stock | [Install](https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/bunnings-cart-export/bunnings-cart-export.user.js) |
| [Fast800 Recipe Extractor](scripts/fast800-recipe-extractor/) | Extracts Fast800 recipe names and image URLs as CSV/JSON/TXT | [Install](https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/fast800-recipe-extractor/fast800-recipe-extractor.user.js) |
| [Gumtree campervan saved-search extract](scripts/gumtree-campervan-saved-search-extract/) | Runs every saved search on Gumtree Australia and saves one CSV per search | [Install](https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/gumtree-campervan-saved-search-extract/gumtree-campervan-saved-search-extract.user.js) |
| [caravancampingsales saved-search extract](scripts/caravancampingsales-saved-search-extract/) | Runs every saved search on caravancampingsales.com.au and saves one CSV per search | [Install](https://raw.githubusercontent.com/friday23/tampermonkey-scripts/main/scripts/caravancampingsales-saved-search-extract/caravancampingsales-saved-search-extract.user.js) |

With Tampermonkey installed, clicking an Install link opens its install page.
Installed scripts check `main` for a higher `@version` and update themselves.

## Repository layout

```
scripts/<name>/   script, README, CHANGELOG, tests/, docs/
templates/        starting point for a new script
tools/            helper checks (version check)
.claude/skills/   Claude Code workflow skill
CLAUDE.md         instructions for Claude Code
```

## Working on a script

See `CLAUDE.md` and `.claude/skills/userscript-workflow/SKILL.md`.
In short: branch, change, bump `@version`, update the CHANGELOG, run the tests (unless explicitly waived), commit.
Merging to `main` publishes the update to every installed copy, so test on the live site first.

## Public repository warning

Everything here is public. Never commit saved pages containing names, addresses,
account details or tokens, and remember that deleting a file does not remove it from history.
