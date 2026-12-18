"""Summarise one experiment arm: tokens, cost, time and turns per agent step."""

import json
import sys
from pathlib import Path

log = Path(sys.argv[1])
rows = []
for jsonl in sorted(log.glob("*.jsonl"), key=lambda p: p.stat().st_mtime):
    result = None
    for line in jsonl.read_text().splitlines():
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        if event.get("type") == "result":
            result = event
    if result is None:
        rows.append((jsonl.stem, None))
        continue
    usage = result.get("usage", {})
    rows.append(
        (
            jsonl.stem,
            {
                "wall_s": float((log / f"{jsonl.stem}.time").read_text()),
                "api_s": result.get("duration_api_ms", 0) / 1000,
                "turns": result.get("num_turns"),
                "input": usage.get("input_tokens", 0),
                "cache_write": usage.get("cache_creation_input_tokens", 0),
                "cache_read": usage.get("cache_read_input_tokens", 0),
                "output": usage.get("output_tokens", 0),
                "cost_usd": result.get("total_cost_usd", 0),
                "error": result.get("is_error"),
                "models": ", ".join(result.get("modelUsage", {}).keys()),
            },
        )
    )

keys = ["wall_s", "api_s", "turns", "input", "cache_write", "cache_read", "output", "cost_usd"]
print(f"# Summary {log.name}\n")
print(f"Started {(log / 'started_at').read_text().strip()}, finished {(log / 'finished_at').read_text().strip()}, "
      f"total wall time {float((log / 'total.time').read_text()):.0f} s\n")
print("| step | " + " | ".join(keys) + " | models |")
print("|---" * (len(keys) + 2) + "|")
totals = dict.fromkeys(keys, 0)
for name, r in rows:
    if r is None:
        print(f"| {name} | no result event (crashed?) |")
        continue
    print(f"| {name} | " + " | ".join(f"{r[k]:.2f}" if isinstance(r[k], float) else str(r[k]) for k in keys)
          + f" | {r['models']} |")
    for k in keys:
        totals[k] += r[k] or 0
print("| **total** | " + " | ".join(f"{totals[k]:.2f}" if isinstance(totals[k], float) else str(totals[k]) for k in keys) + " | |")
print("\ncost_usd is Claude Code's API-equivalent estimate; the runs use the subscription, nothing is billed.")
