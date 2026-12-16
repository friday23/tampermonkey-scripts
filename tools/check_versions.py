#!/usr/bin/env python3
"""Fail if a userscript changed relative to a base branch without a higher @version,
or if its CHANGELOG lacks that version, or its update URLs point at the wrong path.

The expected update URL is built from the origin remote, so a renamed or moved repo
is caught even if this file's fallback constant goes stale.

Usage: python tools/check_versions.py [base-ref]   (default: main)
Run from the repository root.
"""
import re, subprocess, sys
from pathlib import Path

BASE_REPO = "friday23/tampermonkey-scripts"  # fallback when no origin remote is configured
base = sys.argv[1] if len(sys.argv) > 1 else "main"


def git(*a):
    r = subprocess.run(["git", *a], capture_output=True, text=True)
    return r.returncode, r.stdout


def remote_repo():
    """Return 'owner/repo' from the origin remote (https or ssh), or None."""
    code, out = git("remote", "get-url", "origin")
    if code != 0 or not out.strip():
        return None
    m = re.search(r"(?:https?://|git@)github\.com[:/]([^/]+)/([^/.]+?)(?:\.git)?/?$", out.strip())
    return f"{m.group(1)}/{m.group(2)}" if m else None


def version_of(text):
    m = re.search(r"@version\s+([\d.]+)", text)
    return tuple(int(x) for x in m.group(1).split(".")) if m else None


repo = remote_repo() or BASE_REPO

problems = []
for f in sorted(Path("scripts").glob("*/*.user.js")):
    text = f.read_text(encoding="utf-8")
    ver = version_of(text)
    if ver is None:
        problems.append(f"{f}: no @version")
        continue
    vs = ".".join(map(str, ver))
    expected = f"https://raw.githubusercontent.com/{repo}/main/{f.as_posix()}"
    for tag in ("updateURL", "downloadURL"):
        m = re.search(rf"@{tag}\s+(\S+)", text)
        if not m or m.group(1) != expected:
            problems.append(f"{f}: @{tag} should be {expected}")
    log = f.parent / "CHANGELOG.md"
    if not log.exists() or not re.search(rf"^##\s+{re.escape(vs)}\b", log.read_text(encoding="utf-8"), re.M):
        problems.append(f"{f}: CHANGELOG.md has no '## {vs}' entry")
    code, old = git("show", f"{base}:{f.as_posix()}")
    if code == 0 and old != text:  # file exists on base and was edited
        oldver = version_of(old)
        if oldver and ver <= oldver:
            problems.append(f"{f}: code changed but @version {vs} is not higher than {'.'.join(map(str, oldver))} on {base}")

if problems:
    print("Version check failed:\n- " + "\n- ".join(problems))
    sys.exit(1)
print("Version check passed.")
