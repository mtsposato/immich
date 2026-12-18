#!/bin/bash
# Code-quality check per run with Immich's own tools (check:code = prettier + eslint + tsc).
# eslint and prettier only on the .ts files the agent changed in server/; tsc on the whole server.
# Usage: lint-eval.sh <run-dir> <out-dir>
set -u
d=$1; out=$2; mkdir -p "$out"
cd "$d/server"
files=$(git diff --name-only --diff-filter=AM ai-native/base..HEAD -- . | grep -E '^server/(src|test)/.*\.ts$' | sed 's|^server/||')
echo "$files" > "$out/lint-files.txt"
if [ -n "$files" ]; then
  npx eslint --format json $files > "$out/eslint.json" 2>/dev/null
  npx prettier --list-different $files > "$out/prettier.txt" 2>/dev/null
else echo '[]' > "$out/eslint.json"; : > "$out/prettier.txt"; fi
npx tsc --noEmit > "$out/tsc.txt" 2>&1
python3 - "$out" <<'PY'
import json,sys,re
o=sys.argv[1]; e=json.load(open(o+'/eslint.json'))
err=sum(f['errorCount'] for f in e); warn=sum(f['warningCount'] for f in e)
rules={}
for f in e:
  for m in f['messages']: rules[m.get('ruleId')]=rules.get(m.get('ruleId'),0)+1
pr=len([l for l in open(o+'/prettier.txt') if l.strip()])
ts=len(re.findall(r'error TS\d+', open(o+'/tsc.txt').read()))
json.dump({'eslint_errors':err,'eslint_warnings':warn,'eslint_rules':rules,'prettier_files':pr,'tsc_errors':ts,'files':len([l for l in open(o+'/lint-files.txt') if l.strip()])},open(o+'/lint.json','w'))
print(o.split('/')[-1], err, warn, pr, ts, rules)
PY
