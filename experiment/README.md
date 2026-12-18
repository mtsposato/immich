# AI-native experiment: PI4 + PI5 (18 Dec 2026)

Question: does a 2-agent set-up (coder → reviewer → coder) fix the privacy issues PI4 and PI5 better than a single agent, and at what cost?

## Branches
| Branch | What |
|---|---|
| `ai-native/base` | main (all team fixes PI1-PI3) + the PI4/PI5 tests, written beforehand. Common start for both arms. |
| `ai-native/single-agent-opus-high` | Single agent, 1 commit (`185846914`). |
| `ai-native/2-agents-opus-high` | Coder round 1 (`930863195`), then round 2 after the review (`ca670a2d3`). |
| `ai-native/results` | This folder only (no code changes). |

See each round's code: `git diff ai-native/base 930863195` (round 1) and `git diff 930863195 ca670a2d3` (round 2).

## Set-up
- Same prompt for both arms: [`setup/prompt.md`](setup/prompt.md). Reviewer prompt: [`setup/reviewer-prompt.md`](setup/reviewer-prompt.md). Message to the coder for round 2: [`setup/round2-message.md`](setup/round2-message.md).
- Model Claude Opus 5.5, effort high, Claude Code in headless mode, fresh session per step: no memory, no CLAUDE.md, no hooks, no MCP, no subagents. The agent only saw its own clone of `ai-native/base` (without a git remote) and the prompt.
- Single: 1 session. 2 agents: coder session → reviewer in a fresh session (read-only, sees only the diff and the task) → the same coder session resumed with the review.
- Script: [`setup/run.sh`](setup/run.sh), metrics: [`setup/summarize.py`](setup/summarize.py).
- Afterwards the tests were run by us, not taken from the agents' own claims.

## Follow-up: 12 configurations
See [`configs/`](configs/): 13 set-ups (single, self-review, 2 agents, LINDDUN reviewer, review loop; Opus/Sonnet/Haiku; medium/high effort), each run twice and scored on a hidden test set. Table: [`configs/results.md`](configs/results.md).

## Files
- [`results.md`](results.md): comparison table and conclusion.
- [`review.md`](review.md): the full review the reviewer gave (8 findings).
- [`transcripts/`](transcripts/): what each agent did, step by step (messages, commands, truncated output, final summary).
- [`metrics/`](metrics/): time and tokens per step, medium-suite results for base, single and two.
