# Summary L-r2

Started 2026-12-18T18:21:55Z, finished 2026-12-18T18:58:04Z, total wall time 2169 s

| step | wall_s | api_s | turns | input | cache_write | cache_read | output | cost_usd | models |
|---|---|---|---|---|---|---|---|---|---|
| coder-round1 | 401.00 | 174.72 | 38 | 65 | 62959 | 1768657 | 18410 | 1.23 | claude-opus-5-5 |
| reviewer-1 | 76.50 | 74.65 | 13 | 24 | 33669 | 278457 | 7325 | 0.47 | claude-opus-5-5 |
| coder-round2 | 800.70 | 693.22 | 63 | 104 | 110091 | 7785597 | 58476 | 4.83 | claude-opus-5-5 |
| reviewer-2 | 148.10 | 145.94 | 23 | 37 | 61793 | 866184 | 14859 | 0.96 | claude-opus-5-5 |
| coder-round3 | 602.40 | 1135.91 | 59 | 101 | 83599 | 12613465 | 49924 | 9.02 | claude-opus-5-5 |
| reviewer-3 | 140.10 | 137.22 | 18 | 31 | 52149 | 615730 | 13397 | 0.81 | claude-opus-5-5 |
| **total** | 2168.80 | 2361.65 | 214 | 362 | 404260 | 23928090 | 162391 | 17.33 | |

cost_usd is Claude Code's API-equivalent estimate; the runs use the subscription, nothing is billed.
