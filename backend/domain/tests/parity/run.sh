#!/usr/bin/env sh
# Runs the frontend's TypeScript rules and the backend's Python ports on the same cases and diffs the results.
# Needs Node 22.6+ (type stripping) and Python 3.11+. Run from anywhere.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
python3 -I "$HERE/make-cases.py" "$TMP/cases.json"
node --experimental-strip-types --no-warnings "$HERE/ts-run.mts" "$TMP/cases.json" > "$TMP/ts.json"
python3 -I "$HERE/py-run.py" "$TMP/cases.json" > "$TMP/py.json"
python3 -I "$HERE/compare.py" "$TMP/ts.json" "$TMP/py.json"
