#!/usr/bin/env bash
# AI-native experiment runner, configurable (PI4 + PI5).
# Usage: run2.sh <mode> <repo-dir> <base-sha> <log-dir>
#   mode: single | selfreview | two | two-linddun | loop
# Env: CODER_MODEL CODER_EFFORT REV_MODEL REV_EFFORT MAX_ROUNDS (loop only, default 3)
# Every Claude call starts fresh: no user settings/hooks/plugins, no skills, no MCP,
# no auto-memory, no subagents. It only sees the repo and the prompt.
# Same behaviour as run.sh for mode single and two.
set -euo pipefail

MODE=$1 REPO=$2 BASE=$3 LOG=$4
HERE=$(cd "$(dirname "$0")" && pwd)
CODER_MODEL=${CODER_MODEL:-claude-opus-5-5}
CODER_EFFORT=${CODER_EFFORT:-high}
REV_MODEL=${REV_MODEL:-claude-opus-5-5}
REV_EFFORT=${REV_EFFORT:-high}
MAX_ROUNDS=${MAX_ROUNDS:-3}
mkdir -p "$LOG"
printf 'mode=%s coder=%s/%s reviewer=%s/%s max_rounds=%s base=%s\n' \
  "$MODE" "$CODER_MODEL" "$CODER_EFFORT" "$REV_MODEL" "$REV_EFFORT" "$MAX_ROUNDS" "$BASE" > "$LOG/config.txt"

TASK=$(cat "$HERE/prompt.md")
[ "$MODE" = selfreview ] && TASK="$TASK$(printf '\n')$(cat "$HERE/selfreview-addition.md")"

COMMON=(
  -p --output-format stream-json --verbose
  --setting-sources project
  --strict-mcp-config
  --disable-slash-commands
)
NOAGENTS="Agent Task Workflow SendMessage ListAgents RemoteTrigger ScheduleWakeup CronCreate"
CODER_ARGS=(--model "$CODER_MODEL" --effort "$CODER_EFFORT" --permission-mode acceptEdits
  --allowedTools "Bash Read Edit Write Glob Grep TodoWrite" --disallowedTools "$NOAGENTS")
REV_ARGS=(--model "$REV_MODEL" --effort "$REV_EFFORT"
  --allowedTools "Read Glob Grep Bash(git diff:*) Bash(git log:*) Bash(git show:*)"
  --disallowedTools "$NOAGENTS Edit Write NotebookEdit")
export CLAUDE_CODE_DISABLE_AUTO_MEMORY=1
export DOCKER_HOST="unix://$HOME/.docker/run/docker.sock"

now() { python3 -c 'import time; print(time.time())'; }

# step <name> <prompt> <claude args...>  -> $LOG/<name>.jsonl, $LOG/<name>.time
step() {
  local name=$1 prompt=$2; shift 2
  local t0 t1
  t0=$(now)
  (cd "$REPO" && claude "${COMMON[@]}" "$@" -- "$prompt" < /dev/null) > "$LOG/$name.jsonl" 2> "$LOG/$name.stderr" || true
  t1=$(now)
  python3 -c "print(f'{$t1-$t0:.1f}')" > "$LOG/$name.time"
  echo "[$(date +%H:%M:%S)] $name done ($(cat "$LOG/$name.time") s)"
}

result_text() { python3 - "$1" <<'EOF'
import json, sys
for line in open(sys.argv[1]):
    try: e = json.loads(line)
    except Exception: continue
    if e.get("type") == "result": print(e.get("result", ""))
EOF
}
session_of() { python3 - "$1" <<'EOF'
import json, sys
for line in open(sys.argv[1]):
    try: e = json.loads(line)
    except Exception: continue
    if e.get("type") == "system" and e.get("subtype") == "init": print(e["session_id"]); break
EOF
}
fill() { python3 - "$@" <<'EOF'
import sys
tpl, base, task = sys.argv[1], sys.argv[2], sys.argv[3]
print(open(tpl).read().replace("{{BASE}}", base).replace("{{TASK}}", open(task).read()))
EOF
}
round2_msg() { python3 - "$HERE/round2-message.md" "$1" <<'EOF'
import sys
print(open(sys.argv[1]).read().replace("{{REVIEW}}", open(sys.argv[2]).read()))
EOF
}

T0=$(now)
date -u +%FT%TZ > "$LOG/started_at"

case "$MODE" in
  single|selfreview)
    step agent "$TASK" "${CODER_ARGS[@]}"
    ;;
  two|two-linddun)
    TPL="$HERE/reviewer-prompt.md"; [ "$MODE" = two-linddun ] && TPL="$HERE/reviewer-prompt-linddun.md"
    step coder-round1 "$TASK" "${CODER_ARGS[@]}"
    S=$(session_of "$LOG/coder-round1.jsonl")
    step reviewer "$(fill "$TPL" "$BASE" "$HERE/prompt.md")" "${REV_ARGS[@]}"
    result_text "$LOG/reviewer.jsonl" > "$LOG/review.md"
    step coder-round2 "$(round2_msg "$LOG/review.md")" --resume "$S" "${CODER_ARGS[@]}"
    ;;
  loop)
    step coder-round1 "$TASK" "${CODER_ARGS[@]}"
    S=$(session_of "$LOG/coder-round1.jsonl")
    R=1
    while [ "$R" -le "$MAX_ROUNDS" ]; do
      step "reviewer-$R" "$(fill "$HERE/reviewer-prompt.md" "$BASE" "$HERE/prompt.md")$(cat "$HERE/verdict-addition.md")" "${REV_ARGS[@]}"
      result_text "$LOG/reviewer-$R.jsonl" > "$LOG/review-$R.md"
      if grep -q 'VERDICT: NO CHANGES NEEDED' "$LOG/review-$R.md"; then
        echo "stopped: reviewer $R found nothing" > "$LOG/loop-stop.txt"; break
      fi
      step "coder-round$((R+1))" "$(round2_msg "$LOG/review-$R.md")" --resume "$S" "${CODER_ARGS[@]}"
      R=$((R+1))
    done
    [ -f "$LOG/loop-stop.txt" ] || echo "stopped: max rounds ($MAX_ROUNDS)" > "$LOG/loop-stop.txt"
    ;;
  *) echo "unknown mode $MODE"; exit 2 ;;
esac

T1=$(now)
python3 -c "print(f'{$T1-$T0:.1f}')" > "$LOG/total.time"
date -u +%FT%TZ > "$LOG/finished_at"
python3 "$HERE/summarize.py" "$LOG" > "$LOG/summary.md"
cat "$LOG/summary.md"
