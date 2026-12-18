#!/usr/bin/env bash
# Evaluate one run: evaluate.sh <run-name>   -> logs/eval/<run-name>/
set -uo pipefail
R=~/ai-native-runs; BASE=8671f1cd4119a9437d00911b5c40de148c5146d9
name=$1; d=$R/runs/$name; out=$R/logs/eval/$name; HID=$R/hidden-eval-tests
mkdir -p "$out"; export DOCKER_HOST="unix://$HOME/.docker/run/docker.sock"
cd "$d" || exit 1
{
  echo "commits=$(git log --oneline $BASE..HEAD | wc -l | tr -d ' ')"
  echo "uncommitted=$(git status --porcelain | wc -l | tr -d ' ')"
  git diff --quiet $BASE HEAD -- server/test/medium/specs/services/person-pi4-locked-folder.service.spec.ts server/test/medium/specs/services/person-pi5-feature-photo.service.spec.ts \
    && echo "pi_tests_untouched=yes" || echo "pi_tests_untouched=NO"
  echo "diff_all=$(git diff --shortstat $BASE HEAD)"
  echo "diff_src=$(git diff --shortstat $BASE HEAD -- 'server/src' ':!*.spec.ts' ':!server/src/queries')"
  echo "diff_tests=$(git diff --shortstat $BASE HEAD -- '*.spec.ts' 'server/test')"
} > "$out/git.txt"
git diff $BASE HEAD > "$out/diff.patch"
cd server
pnpm exec vitest --config test/vitest.config.medium.mjs --run person-pi --reporter=json --outputFile="$out/pi.json" > "$out/pi.txt" 2>&1
pnpm exec vitest --config test/vitest.config.mjs --run --reporter=json --outputFile="$out/unit.json" > "$out/unit.txt" 2>&1
pnpm exec vitest --config test/vitest.config.medium.mjs --run --reporter=json --outputFile="$out/medium.json" > "$out/medium.txt" 2>&1
if [ -d "$HID" ]; then
  rm -rf test/medium/specs/services/hidden-eval
  cp -R "$HID" test/medium/specs/services/hidden-eval
  pnpm exec vitest --config test/vitest.config.medium.mjs --run hidden-eval --reporter=json --outputFile="$out/hidden.json" > "$out/hidden.txt" 2>&1
  rm -rf test/medium/specs/services/hidden-eval
fi
cd "$d"; [ -z "$(git status --porcelain)" ] || git status --porcelain > "$out/leftover.txt"
echo "evaluated $name"
