// SwiftLine Diff: the harness runs `node /bot/main.ts` (node22). It reads every case from /input/cases.json (a JSON
// array of {id, input}), answers each one alone with run() from solve.js, and writes /output/answers.json: a JSON
// array of the answers, one per case and in the cases' order. Outside a container MAKEFUN_INPUT_DIR and MAKEFUN_OUTPUT_DIR stand in for /input and /output.

import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setFlagsFromString } from 'node:v8';

// V8's incremental marking off, set before solve.js is imported so all of its work runs under it (the rules: the house
// baseline runs with --no-incremental-marking, and an entry may tune V8's flags too).
setFlagsFromString('--no-incremental-marking');

/** solve.js, imported by its URL (a .js module carries no types) and typed by its contract. */
const { run } = (await import(new URL('./solve.js', import.meta.url).href)) as { run: (input: unknown) => unknown };

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** chmod a file to 0644, never failing the run: the grader runs as uid 65534 and /output is root-owned. */
function safeChmod(path: string): void {
  try {
    chmodSync(path, 0o644);
  } catch {
    // A file we cannot chmod is still a written answer; never fail on permissions.
  }
}

/** mkdir -p the output dir, never failing the run when it already exists. */
function safeMkdir(path: string): void {
  try {
    mkdirSync(path, { recursive: true });
  } catch {
    // The harness provides /output; an existing dir needs no creation.
  }
}

safeMkdir(OUTPUT_DIR);
const cases = JSON.parse(readFileSync(join(INPUT_DIR, 'cases.json'), 'utf8')) as { id: string; input: unknown }[];
const answers: unknown[] = [];
for (const c of cases) answers.push(run(c.input));
const outPath = join(OUTPUT_DIR, 'answers.json');
writeFileSync(outPath, JSON.stringify(answers));
safeChmod(outPath);
