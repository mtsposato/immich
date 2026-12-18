# Configuration comparison: 13 set-ups x 2 repetitions (18 Dec 2026)

Question: which AI configuration fixes PI4 + PI5 best with the fewest tokens?

- **Same start for every run:** a fresh clone of `ai-native/base` (no git remote), the same task prompt ([`../setup/prompt.md`](../setup/prompt.md)), fresh headless Claude Code sessions (no memory, CLAUDE.md, hooks, MCP or subagents).
- **Configurations:** [`setup/matrix.txt`](setup/matrix.txt). Modes in [`setup/run2.sh`](setup/run2.sh): `single`, `selfreview` (single + [`selfreview-addition.md`](setup/selfreview-addition.md)), `two` (coder → fresh reviewer → same coder), `two-linddun` (reviewer with [`reviewer-prompt-linddun.md`](setup/reviewer-prompt-linddun.md)), `loop` (review rounds until the reviewer says no changes are needed, max 3; [`verdict-addition.md`](setup/verdict-addition.md)).
- **Evaluation** ([`setup/evaluate.sh`](setup/evaluate.sh)), run by us after each run: the 10 visible PI4/PI5 tests, the full unit suite, the full medium suite (regressions vs base), and a **hidden test set**.
- **Config M** (Opus medium coder + Opus high reviewer) was added after the first 12, as the candidate for best result with fewest tokens.
- **Hidden tests** ([`hidden-tests/`](hidden-tests/)): written beforehand by a third model (OpenAI GPT-6.1-sol via Codex CLI, reasoning effort high) from [`hidden-tests/prompt.md`](hidden-tests/prompt.md), never shown to the agents. H1-H5 = 12 leak checks (other ways the private face/thumbnail can still leak), H6 = 3 checks that normal behaviour is not blocked. Base scores 3/15 (only H6).
- **Code quality** ([`setup/lint-eval.sh`](setup/lint-eval.sh)): Immich's own `check:code` tools per run: ESLint and Prettier on the `.ts` files the agent changed, `tsc --noEmit` on the whole server. Only findings that are new compared with `ai-native/base` count (base already has 7 tsc errors in the team's PI5 test file and an unformatted `person.service.ts`). Result: 0 new findings in all 26 runs.
- **Cost:** Claude Code logs the token usage of every step (input, cache write, cache read, output) and prices it at the official API rates per model (`total_cost_usd`); we summed the steps per run. Recomputed by hand for all 63 Opus/Sonnet steps: exact match. API-equivalent only; the runs used the subscription.
- **Orchestration:** [`setup/orchestrate.sh`](setup/orchestrate.sh), table: [`setup/aggregate.py`](setup/aggregate.py).

## Branches
The code of every run is on branch `ai-native/configs/<config>-r<n>` (e.g. `ai-native/configs/D-r2`), starting from `ai-native/base`; one commit per coder step. `A-r1` and `B-r1` are the same commits as `ai-native/single-agent-opus-high` and `ai-native/2-agents-opus-high`. Compare: `git diff ai-native/base ai-native/configs/D-r2`.

## Files
- [`results.md`](results.md): the big table (mean per configuration, best value in bold) and the per-run table.
- [`runs/<config>-r<n>/`](runs/): per run the config, time/token summary, review(s), the code diff, git facts and the PI/hidden test output.

## Limitations
- n = 2 per configuration.
- Hidden scenarios H1-H4 were derived from the findings of the reviewer in configuration B (round 1), which may favour set-ups like B.
- Cost is Claude Code's API-equivalent estimate; all runs used the subscription.
- Known flaky medium tests (each re-run and passing) are excluded from the regression count; see `FLAKY` in `aggregate.py`.
- Raw agent transcripts (JSONL, ~38 MB) are kept locally, not in this branch.
