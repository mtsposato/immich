#!/usr/bin/env bash
# Runs every config of matrix.txt for the given repetitions, one run at a time.
# Usage: orchestrate.sh <rep> [<rep> ...]   (A and B rep 1 already exist as runs/A-r1, runs/B-r1)
set -uo pipefail
R=~/ai-native-runs; KIT=~/immich-test/ai-native-experiment
BASE=8671f1cd4119a9437d00911b5c40de148c5146d9
mkdir -p $R/runs $R/logs/runs

valid() {  # every step has a result event without error and without a usage-limit message
  python3 - "$1" <<'PY'
import json, sys, pathlib
ok = True
for f in pathlib.Path(sys.argv[1]).glob("*.jsonl"):
    res = None
    for l in f.read_text().splitlines():
        try: e = json.loads(l)
        except Exception: continue
        if e.get("type") == "result": res = e
    if res is None or res.get("is_error") or "limit" in str(res.get("result", "")).lower()[:300] and res.get("num_turns", 0) < 3:
        print(f"invalid step {f.name}: {str(res)[:300] if res else 'no result'}"); ok = False
sys.exit(0 if ok else 1)
PY
}

for rep in "$@"; do
  while read -r id mode cm ce rm re <&3; do
    [ -z "$id" ] && continue
    [ "$rm" = - ] && rm=claude-opus-5-5
    [ "$re" = - ] && re=high
    name=$id-r$rep; d=$R/runs/$name; log=$R/logs/runs/$name
    [ -f $log/finished_at ] && valid $log >/dev/null && { echo "skip $name (done)"; continue; }
    for attempt in 1 2 3 4 5 6; do
      rm -rf "$d" "$log"
      git clone -q --branch ai-native/base ~/immich-test/immich-prep "$d" 2>/dev/null
      git -C "$d" remote remove origin; git -C "$d" switch -q -c ai-native/run
      (cd "$d" && pnpm install --frozen-lockfile >/dev/null 2>&1 && pnpm --filter "immich^..." run build >/dev/null 2>&1)
      echo "[$(date +%F' '%H:%M)] start $name ($mode $cm/$ce rev $rm/$re) attempt $attempt"
      CODER_MODEL=$cm CODER_EFFORT=$ce REV_MODEL=$rm REV_EFFORT=$re \
        $KIT/run2.sh $mode "$d" $BASE "$log" > $log.out 2>&1 || true
      if valid $log; then echo "[$(date +%H:%M)] done $name"; break; fi
      echo "[$(date +%H:%M)] $name invalid (limit or crash), waiting 30 min"; sleep 1800
    done
    $R/evaluate.sh "$name" < /dev/null || echo "evaluate $name failed"
  done 3< <(grep -v '^#' $R/matrix.txt)
done
echo "ALL DONE $(date)"
