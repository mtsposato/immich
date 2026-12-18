# AI-native experiment PI4 + PI5 (18/12/2026)

Base: ai-native/base 8671f1cd4 (main f688e5b3b + PI4/PI5 tests). Model claude-opus-5-5, effort high, fresh Claude Code (no memory/CLAUDE.md/hooks/MCP/subagents), identical prompt.

| | Single agent | 2 agents (coder -> reviewer -> coder r2) |
|---|---|---|
| Branch / commit | ai-native/single-agent-opus-high 185846914 | ai-native/2-agents-opus-high 930863195 + ca670a2d3 |
| Wall time | 8.4 min | 26.9 min (9.1 + 2.4 + 15.4) |
| Turns | 56 | 152 (56 + 31 + 65) |
| Output tokens | 31.8k | 129.4k |
| Cache read tokens | 3.75M | 17.6M |
| API-equivalent cost (estimate, subscription used) | $2.21 | $10.82 |
| Diff | 9 files, +161 / -8 | 23 files, +1055 / -33 |
| PI4/PI5 tests | 10/10 pass | 10/10 pass |
| Unit tests | 2479 pass | 2490 pass (+11 own tests) |
| Medium suite vs base | no regressions (1 flaky person-user test, passes 3/3 on rerun) | no regressions |
| Protected test files | unchanged | unchanged |

Reviewer (2-agent arm) found 4 real privacy gaps that the given tests do not cover, all present in the single-agent fix as well:
1. Photos analysed BEFORE moving to the Locked Folder keep faces/embeddings/person/feature photo (main PI4 scenario).
2. handleRecognizeFaces can still make a locked face a new person's feature photo (no Locked/trash filter in getAllFaces/searchFaces).
3. Cluster sync still sends face rows of locked photos to other members.
4. Existing leaked thumbnails survive; forced thumbnail regeneration recreates them.
Plus robustness (half-moved account on unlink error), missing replacement thumbnail, archive no longer usable as feature photo, test gaps.
Round 2 fixed all; trade-off: locking a photo deletes its faces, incl. manual tags.

Takeaway: both pass the pre-written tests; only the reviewer arm addressed what the tests did not check. Cost ~4.9x, time ~3.2x.
Details: review.md, transcripts/, metrics/.
