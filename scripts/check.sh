#!/usr/bin/env bash
# The repo's whole check: what the commit gate and CI run. Runs everything,
# then exits 1 if anything failed.
set -u
cd "$(dirname "$0")/.." || exit 1

rc=0
fail() { echo "check: FAILED: $1" >&2; rc=1; }

for f in scripts/*.sh; do
  bash -n "$f" || fail "bash -n $f"
done
# The 3D card's build and the engine package: installed when CI runs it or the lock file moved.
if [ -n "${CI:-}" ] || [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  npm ci --ignore-scripts --no-audit --no-fund || fail "npm ci"
fi
npm run -s typecheck || fail "typecheck"
npm run -s test || fail "card and demo tests"
# house3d/ is built here and committed: the deploy copies it as it is, so it must match the
# sources and the engine in the lock file, and be as built
node card/build.mjs --check || fail "house3d build"
# the demo is published from a bare checkout, so this file of the package is committed
cmp -s node_modules/@khelias/ui/dist/back.js demo/back.js || fail "demo/back.js: cp node_modules/@khelias/ui/dist/back.js demo/"
node --test tests/cards/cards-*.test.mjs || fail "dashboard card tests"
while IFS= read -r f; do
  node --input-type=module --check < "$f" || fail "syntax: $f"
done < <(find cards demo tests/cards -type f \( -name '*.js' -o -name '*.mjs' \) -print | sort)
python3 -I -m unittest discover -s tests/house3d || fail "demo build tests"
python3 -I -m unittest discover -s tests/dashboard || fail "dashboard tests"

# The demo dashboard comes from the real generator, so it is scanned with the real model (the
# main checkout's khe-meta, also from a worktree, or HOUSE3D_MODEL); CI has none and skips.
# The whole demo build is scanned, as published. The demo's models (the committed one and the
# built Estonian and English) carry a devices layer under a `devices` key by design (the card
# reads it), so that key is allowed in them only; the card's code reads that key too, and the
# engine module names it (house3d-build.py allows that one).
common=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)
model=${HOUSE3D_MODEL:-${common:+$(dirname "$common")/../khe-meta/house/house-model.md}}
if [ -n "$model" ] && [ -f "$model" ]; then
  out=$(mktemp -d)
  if python3 -I scripts/house3d-build.py --demo "$out" >/dev/null; then
    allow=()
    for f in demo/model.json "$out/model.json" "$out/model.en.json"; do
      allow+=(--allow-devices-key "$f")
    done
    dash_public=()
    for f in scripts/dashboard/*.py; do
      [ "$f" = "scripts/dashboard/entities.py" ] && continue
      dash_public+=("$f")
    done
    python3 -I scripts/house3d-build.py --scan --count "${allow[@]}" \
      "$model" house3d card cards demo scripts/dashboard_demo.py scripts/dashboard_demo_en.py scripts/dashboard_scenarios.py "${dash_public[@]}" tests/cards/fixtures \
      "$out" || fail "privacy scan"
  else
    fail "demo build"
  fi
  rm -rf -- "$out"
else
  echo "check: privacy scan skipped, no real model (CI)"
fi

v=.venv/Scripts; [ -d $v ] || v=.venv/bin
RUFF=${RUFF:-$v/ruff}
$RUFF check scripts || fail "ruff check"
$RUFF format --check scripts || fail "ruff format"

[ "$rc" -eq 0 ] && echo "check: all passed"
exit "$rc"
