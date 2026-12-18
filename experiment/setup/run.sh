#!/usr/bin/env bash
# AI-native experiment runner (PI4 + PI5).
# Usage: run.sh single|two <repo-dir> <base-sha> <log-dir>
#   single = one agent, one session
#   two    = coder -> reviewer (fresh session) -> coder round 2 (same session as round 1)
# Every Claude call starts "fresh": no user settings/hooks/plugins, no skills, no MCP,
# no auto-memory, no subagents. It only sees the repo and the prompt.
set -euo pipefail

ARM=$1 REPO=$2 BASE=$3 LOG=$4
HERE=$(cd "$(dirname "$0")" && pwd)
MODEL=${MODEL:-claude-opus-5-5}
EFFORT=${EFFORT:-high}
mkdir -p "$LOG"

TASK=$(cat "$HERE/prompt.md")

COMMON=(
  -p --output-format stream-json --verbose
  --model "$MODEL" --effort "$EFFORT"
  --setting-sources project
  --strict-mcp-config
  --disable-slash-commands
  --disallowedTools "Agent Task Workflow SendMessage ListAgents RemoteTrigger ScheduleWakeup CronCreate"
)
export CLAUDE_CODE_DISABLE_AUTO_MEMORY=1
export DOCKER_HOST="unix://$HOME/.docker/run/docker.sock"

now() { python3 -c 'import time; print(time.time())'; }

# step <name> <claude args...>  -> writes $LOG/<name>.jsonl, $LOG/<name>.time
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

T0=$(now)
date -u +%FT%TZ > "$LOG/started_at"

case "$ARM" in
  single)
    step agent "$TASK" --permission-mode acceptEdits --allowedTools "Bash Read Edit Write Glob Grep TodoWrite"
    ;;
  two)
    step coder-round1 "$TASK" --permission-mode acceptEdits --allowedTools "Bash Read Edit Write Glob Grep TodoWrite"
    CODER_SESSION=$(session_of "$LOG/coder-round1.jsonl")
    REVIEW_PROMPT=$(python3 - "$HERE/reviewer-prompt.md" "$BASE" "$HERE/prompt.md" <<'EOF'
import sys
t = open(sys.argv[1]).read().replace("{{BASE}}", sys.argv[2]).replace("{{TASK}}", open(sys.argv[3]).read())
print(t)
EOF
)
    step reviewer "$REVIEW_PROMPT" --allowedTools "Read Glob Grep Bash(git diff:*) Bash(git log:*) Bash(git show:*)" --disallowedTools "Agent Task Workflow SendMessage ListAgents RemoteTrigger ScheduleWakeup CronCreate Edit Write NotebookEdit"
    result_text "$LOG/reviewer.jsonl" > "$LOG/review.md"
    ROUND2=$(python3 - "$HERE/round2-message.md" "$LOG/review.md" <<'EOF'
import sys
print(open(sys.argv[1]).read().replace("{{REVIEW}}", open(sys.argv[2]).read()))
EOF
)
    step coder-round2 "$ROUND2" --resume "$CODER_SESSION" --permission-mode acceptEdits --allowedTools "Bash Read Edit Write Glob Grep TodoWrite"
    ;;
  *) echo "unknown arm $ARM"; exit 2 ;;
esac

T1=$(now)
python3 -c "print(f'{$T1-$T0:.1f}')" > "$LOG/total.time"
date -u +%FT%TZ > "$LOG/finished_at"
python3 "$HERE/summarize.py" "$LOG" > "$LOG/summary.md"
cat "$LOG/summary.md"
