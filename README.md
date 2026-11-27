# SwiftLine Diff

[![make.fun](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Nghyuu/diff-speed-01-run-20261126-entry/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Nghyuu/diff-speed-01-run-20261126-entry/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

A fast drop-in for makefun-diff 1.0.0: `solve.js` returns make.fun's own patch of two texts, bit for bit, several times faster than the house baseline.

How it is fast: every distinct line is interned to an integer id once per case, so all line compares are int compares on `Int32Array`s, and Myers's greedy search keeps every V snapshot in a single flat `Int32Array` with no allocation in the hot loop. The rule is replicated exactly — common prefix, then common suffix, Myers with the deletion tie-break, no pruned edge diagonals, and the reference's hunk rendering (context 3, hunks merged at most 6 kept lines apart).

`main.ts` reads every case from `/input/cases.json` (`MAKEFUN_INPUT_DIR`), answers each with `run`, and writes `/output/answers.json` (`MAKEFUN_OUTPUT_DIR`).
