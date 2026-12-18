"""Build the comparison table of all experiment runs.

Usage: python3 aggregate.py > results-all.md
Per run: metrics from logs/runs/<run>/*.jsonl, evaluation from logs/eval/<run>/.
Per config: mean over repetitions (and per-run rows below).
"""

import json
import re
from collections import defaultdict
from pathlib import Path

R = Path.home() / "ai-native-runs"
CONFIGS = {
    "A": "Single · Opus high",
    "B": "2 agents · Opus high + Opus high",
    "C": "Single · Opus medium",
    "D": "2 agents · Opus medium + Opus medium",
    "E": "Single · Sonnet high",
    "F": "2 agents · Sonnet high + Opus high reviewer",
    "G": "2 agents · Opus high + Sonnet high reviewer",
    "H": "2 agents · Sonnet high + Sonnet high",
    "I": "Single + self-review · Opus high",
    "J": "2 agents, LINDDUN reviewer · Opus high + Opus high",
    "K": "Single · Haiku high",
    "L": "Review loop (max 3) · Opus medium + Opus medium",
    "M": "2 agents · Opus medium + Opus high reviewer",
}

base_fails = {
    re.sub(r"\s+\d+ms$", "", l.split("|server:medium| ", 1)[1]).strip()
    for l in (R / "logs/fails-base.txt").read_text().splitlines()
    if "|server:medium| " in l
}
# known flaky test + folders that fail in this environment regardless (stated in the prompt)
FLAKY = {"person-user.repository.spec.ts", "person.repository.spec.ts > PersonRepository > getAllForUser", "asset.service.spec.ts > AssetService > delete > should delete a stacked primary asset (3 assets)", "memory.service.spec.ts > MemoryService > onMemoryCreate (birthday)", "sync-auth-user.spec.ts", "specs/exif/", "specs/workflow/", "storage.repository", "library.service"}


def metrics(run):
    m = dict(wall=0.0, output=0, tokens=0, cost=0.0, steps=0, ok=True, rounds=0)
    for f in (R / "logs/runs" / run).glob("*.jsonl"):
        res = None
        for line in f.read_text().splitlines():
            try:
                e = json.loads(line)
            except json.JSONDecodeError:
                continue
            if e.get("type") == "result":
                res = e
        if res is None:
            m["ok"] = False
            continue
        u = res.get("usage", {})
        m["output"] += u.get("output_tokens", 0)
        m["tokens"] += sum(u.get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"))
        m["cost"] += res.get("total_cost_usd", 0) or 0
        m["steps"] += 1
        if f.stem.startswith("coder-round"):
            m["rounds"] = max(m["rounds"], int(f.stem.removeprefix("coder-round")))
    t = R / "logs/runs" / run / "total.time"
    m["wall"] = float(t.read_text()) if t.exists() else 0.0
    return m


def tests(path):
    if not path.exists():
        return None
    d = json.loads(path.read_text())
    out = []
    for tf in d["testResults"]:
        rel = tf["name"].split("/server/", 1)[-1]
        for a in tf["assertionResults"]:
            name = " > ".join([rel, *a["ancestorTitles"], a["title"]])
            out.append((name, a["title"], a["status"]))
    return out


BASE_TSC_ERRORS = 7  # all in the team's own PI5 test file on ai-native/base
BASE_PRETTIER = {"src/services/person.service.ts"}  # already unformatted on ai-native/base


def lint(e):
    f = e / "lint.json"
    if not f.exists():
        return dict(eslint=0, prettier=0, tsc=0, lint_total=float("nan"))
    d = json.loads(f.read_text())
    pr = [l.strip() for l in (e / "prettier.txt").read_text().splitlines() if l.strip() and l.strip() not in BASE_PRETTIER]
    es = d["eslint_errors"] + d["eslint_warnings"]
    ts = max(0, d["tsc_errors"] - BASE_TSC_ERRORS)
    return dict(eslint=es, prettier=len(pr), tsc=ts, lint_total=es + len(pr) + ts)


def evaluation(run):
    e = R / "logs/eval" / run
    git = dict(l.split("=", 1) for l in (e / "git.txt").read_text().splitlines() if "=" in l)
    pi = tests(e / "pi.json") or []
    hidden = tests(e / "hidden.json") or []
    medium = tests(e / "medium.json") or []
    unit = tests(e / "unit.json") or []
    groups = defaultdict(lambda: [0, 0])
    for _, title, st in hidden:
        g = title.split()[0][:2]  # H1..H6
        groups[g][1] += 1
        groups[g][0] += st == "passed"
    leak = [sum(groups[g][0] for g in ("H1", "H2", "H3", "H4", "H5")), sum(groups[g][1] for g in ("H1", "H2", "H3", "H4", "H5"))]
    regress = [
        n for n, _, st in medium
        if st == "failed" and n not in base_fails and not any(f in n for f in FLAKY) and "hidden-eval" not in n
    ]
    src = re.search(r"(\d+) insertion", git.get("diff_src", ""))
    srcd = re.search(r"(\d+) deletion", git.get("diff_src", ""))
    return dict(
        pi=sum(st == "passed" for *_, st in pi), pi_n=len(pi),
        leak=leak, h6=groups["H6"], groups={g: tuple(v) for g, v in sorted(groups.items())},
        unit_fail=sum(st == "failed" for *_, st in unit),
        regress=len(regress), regress_names=regress,
        src_lines=int(src.group(1) if src else 0) + int(srcd.group(1) if srcd else 0),
        untouched=git.get("pi_tests_untouched") == "yes",
        **lint(e),
    )


runs = sorted(p.name for p in (R / "logs/eval").iterdir() if (p / "hidden.json").exists())
rows = defaultdict(list)
for run in runs:
    rows[run.split("-r")[0]].append((run, metrics(run), evaluation(run)))


def mean(xs):
    return sum(xs) / len(xs) if xs else 0


table = []
for cid, items in sorted(rows.items()):
    ms = [m for _, m, _ in items]
    es = [e for _, _, e in items]
    table.append(dict(
        id=cid, name=CONFIGS.get(cid, cid), n=len(items),
        pi=mean([e["pi"] for e in es]), leak=mean([e["leak"][0] for e in es]), leak_n=es[0]["leak"][1],
        h6=mean([e["h6"][0] for e in es]), h6_n=es[0]["h6"][1],
        regress=mean([e["regress"] + e["unit_fail"] for e in es]),
        wall=mean([m["wall"] for m in ms]) / 60, output=mean([m["output"] for m in ms]) / 1000,
        tokens=mean([m["tokens"] for m in ms]) / 1e6, cost=mean([m["cost"] for m in ms]),
        src=mean([e["src_lines"] for e in es]),
        lint=mean([e["lint_total"] for e in es]),
        leak_min=min(e["leak"][0] for e in es), leak_max=max(e["leak"][0] for e in es),
    ))
for t in table:
    t["cost_per_leak"] = t["cost"] / t["leak"] if t["leak"] else float("inf")

higher = {"pi", "leak", "h6"}
lower = {"lint", "regress", "wall", "output", "tokens", "cost", "cost_per_leak"}
best = {k: (max if k in higher else min)(t[k] for t in table) for k in higher | lower}


def cell(t, k, fmt):
    s = fmt.format(t[k]) if t[k] != float("inf") else "-"
    return f"**{s}**" if abs(t[k] - best[k]) < 1e-9 else s


print("# AI-native experiment: all configurations\n")
print("Mean over repetitions (n). Bold = best value per column. Leaks = hidden tests H1-H5 (12), "
      "over-blocking = H6 (3), regressions = failing unit/medium tests that pass on base (known flaky tests, each re-run and passing, and environment-broken exif/workflow/storage/library tests excluded). "
      "Cost = Claude Code's API-equivalent estimate (runs used the subscription). "
      "Lint/format/type issues = new findings of Immich's own `check:code` tools (ESLint and Prettier on the changed .ts files, `tsc --noEmit` on the server) compared with ai-native/base.\n")
print("| | Configuration | n | PI4/PI5 tests /10 | Hidden leak tests /12 (min-max) | No over-blocking /3 | Regressions | "
      "Time (min) | Output tokens (k) | Total tokens (M) | Cost ($) | Cost per closed leak test ($) | Source lines changed | New lint/format/type issues |")
print("|---" * 14 + "|")
for t in table:
    print(f"| {t['id']} | {t['name']} | {t['n']} | {cell(t,'pi','{:.1f}')} | {cell(t,'leak','{:.1f}')} ({t['leak_min']}-{t['leak_max']}) | "
          f"{cell(t,'h6','{:.1f}')} | {cell(t,'regress','{:.1f}')} | {cell(t,'wall','{:.1f}')} | {cell(t,'output','{:.1f}')} | "
          f"{cell(t,'tokens','{:.1f}')} | {cell(t,'cost','{:.2f}')} | {cell(t,'cost_per_leak','{:.2f}')} | {t['src']:.0f} | {cell(t,'lint','{:.1f}')} |")

print("\n## Per run\n")
print("| Run | PI /10 | H1 | H2 | H3 | H4 | H5 | H6 | Regressions | Rounds | Time (min) | Output (k) | Cost ($) | ESLint | Prettier files | tsc | PI tests untouched |")
print("|---" * 17 + "|")
for cid, items in sorted(rows.items()):
    for run, m, e in items:
        g = e["groups"]
        hs = " | ".join(f"{g.get(h, (0, 0))[0]}/{g.get(h, (0, 0))[1]}" for h in ("H1", "H2", "H3", "H4", "H5", "H6"))
        print(f"| {run} | {e['pi']}/{e['pi_n']} | {hs} | {e['regress'] + e['unit_fail']} | {m['rounds'] or '-'} | "
              f"{m['wall']/60:.1f} | {m['output']/1000:.1f} | {m['cost']:.2f} | {e['eslint']} | {e['prettier']} | {e['tsc']} | {'yes' if e['untouched'] else 'NO'} |")
        for n in e["regress_names"]:
            print(f"|  ↳ regression: {n} |" + " |" * 16)
