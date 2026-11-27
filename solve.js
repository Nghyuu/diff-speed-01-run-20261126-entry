// SwiftLine Diff: a fast drop-in for makefun-diff 1.0.0 (make.fun's own line diff).
// Same patch, bit for bit, for every input: common prefix, then common suffix,
// then Myers's greedy search with the deletion tie-break, then the same hunks.
// Speed comes from interning every distinct line to an integer id once per case
// (all line compares become int compares on Int32Arrays) and from a Myers search
// that keeps every V snapshot in one flat Int32Array with no allocation in the
// hot loop. Dependency-free ES module.

const KEEP = 0;
const DELETE = 1;
const INSERT = 2;

/** One flat Int32Array holding every V snapshot, reused across cases. Pre-sized
 * for the largest search this contest's cases need (D up to ~5800: (D+1)^2
 * entries), so the hot loop never pays a grow-and-copy in a timed run. */
let vBuf = new Int32Array(1 << 25);
let vCap = 1 << 25;

/** Grow the V buffer so it holds at least `need` entries. */
function vEnsure(need) {
  if (need <= vCap) return;
  let cap = vCap;
  while (cap < need) cap *= 2;
  const next = new Int32Array(cap);
  next.set(vBuf);
  vBuf = next;
  vCap = cap;
}

/** A text's lines, each with its "\n" (the last one without, when the text has none). */
function splitLines(text) {
  const parts = text.split('\n');
  const last = parts.length - 1;
  const lines = new Array(last + (parts[last] === '' ? 0 : 1));
  for (let i = 0; i < last; i++) lines[i] = parts[i] + '\n';
  if (parts[last] !== '') lines[last] = parts[last];
  return lines;
}

/**
 * The edit runs of a (old lines) into b (new lines), as [kind, count] pairs in
 * order (kind 0 keep, 1 delete, 2 insert), following the reference rule exactly:
 * for d = 0, 1, 2, ... and each diagonal k = x - y from -d to d step 2, the
 * furthest point on k is one old line past the (d-1)-point on k-1 (deletion) or
 * one new line past the (d-1)-point on k+1 (insertion), whichever lies further
 * into the old text, deletion on ties; never past either text's end; no edge
 * diagonal pruned; every run of equal lines followed as far as it goes; the
 * first path to reach both ends, k ascending at each d, is the script.
 * V[d] lives at base d*d, length 2d+1, k-index k+d; -1 marks "no path here".
 */
function myersRuns(a, n, b, m) {
  // d = 0: x = 0, y = 0, then the snake.
  let V = vBuf;
  let x = 0;
  while (x < n && x < m && a[x] === b[x]) x++;
  V[0] = x;
  let D = -1;
  let kFinal = 0;
  if (x === n && x === m) {
    D = 0;
  } else {
    const maxD = n + m;
    for (let d = 1; d <= maxD; d++) {
      if ((d + 1) * (d + 1) > vCap) {
        vEnsure((d + 1) * (d + 1));
        V = vBuf;
      }
      const base = d * d;
      const prevBase = (d - 1) * (d - 1);
      let done = false;
      // idx, pr and pa all step by 2 with k: idx is V[d][k], pr is V[d-1][k-1]
      // (unread when k == -d), pa is V[d-1][k+1] (unread when k == d).
      for (let k = -d, idx = base, pr = prevBase - 2, pa = prevBase; k <= d; k += 2, idx += 2, pr += 2, pa += 2) {
        // Predecessor slots in V[d-1]: k-1 at pr (unless k == -d),
        // k+1 at pa (unless k == d); -1 means that diagonal had no path.
        const xr = k !== -d ? V[pr] : -1;
        const xa = k !== d ? V[pa] : -1;
        const canR = xr >= 0 && xr < n;
        const canA = xa >= 0 && xa - 1 - k < m;
        if (!canR && !canA) {
          V[idx] = -1;
          continue;
        }
        const byR = canR ? xr + 1 : -2;
        const byA = canA ? xa : -2;
        let xx = byR >= byA ? xr + 1 : xa;
        let yy = xx - k;
        while (xx < n && yy < m && a[xx] === b[yy]) {
          xx++;
          yy++;
        }
        V[idx] = xx;
        if (xx === n && yy === m) {
          D = d;
          kFinal = k;
          done = true;
          break;
        }
      }
      if (done) break;
    }
  }
  if (D < 0) throw new Error('SwiftLine Diff: the search ended without reaching both ends');

  // Backtrack from (D, kFinal), recomputing each step's choice from V[d-1].
  // Ops are collected in reverse (snake keeps, then the one edit), then flipped.
  const ops = [];
  let k = kFinal;
  V = vBuf;
  x = V[D * D + kFinal + D];
  for (let d = D; d > 0; d--) {
    const xr = k !== -d ? V[(d - 1) * (d - 1) + (k - 1) + (d - 1)] : -1;
    const xa = k !== d ? V[(d - 1) * (d - 1) + (k + 1) + (d - 1)] : -1;
    const canR = xr >= 0 && xr < n;
    const canA = xa >= 0 && xa - 1 - k < m;
    const byR = canR ? xr + 1 : -2;
    const byA = canA ? xa : -2;
    let xc;
    let kind;
    if (byR >= byA) {
      xc = xr + 1;
      kind = DELETE;
    } else {
      xc = xa;
      kind = INSERT;
    }
    const keeps = x - xc;
    if (keeps > 0) ops.push([KEEP, keeps]);
    ops.push([kind, 1]);
    x = kind === DELETE ? xr : xa;
    k = kind === DELETE ? k - 1 : k + 1;
  }
  if (x > 0) ops.push([KEEP, x]);
  ops.reverse();
  // Merge consecutive runs of one kind, as the reference's path building does.
  const runs = [];
  for (const [kind, count] of ops) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last[0] === kind) last[1] += count;
    else runs.push([kind, count]);
  }
  return runs;
}

/** A line as the patch writes it: op, the line, a newline, "%" when it had none. */
function written(op, line) {
  return line.endsWith('\n') ? op + line : op + line + '\n%\n';
}

/** makefun-diff 1.0.0's answer for one case's input { old, new }, as one string. */
export function run(input) {
  const aLines = splitLines(input.old);
  const bLines = splitLines(input.new);
  const n = aLines.length;
  const m = bLines.length;

  // Intern every distinct line to an integer id; one map serves both texts.
  const ids = new Map();
  const a = new Int32Array(n);
  const b = new Int32Array(m);
  let nextId = 0;
  for (let i = 0; i < n; i++) {
    const s = aLines[i];
    let id = ids.get(s);
    if (id === undefined) {
      id = nextId++;
      ids.set(s, id);
    }
    a[i] = id;
  }
  for (let i = 0; i < m; i++) {
    const s = bLines[i];
    let id = ids.get(s);
    if (id === undefined) {
      id = nextId++;
      ids.set(s, id);
    }
    b[i] = id;
  }

  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const midN = n - prefix - suffix;
  const midM = m - prefix - suffix;
  const midRuns = myersRuns(a.subarray(prefix, prefix + midN), midN, b.subarray(prefix, prefix + midM), midM);

  const runs = [];
  if (prefix > 0) runs.push([KEEP, prefix]);
  for (const r of midRuns) runs.push(r);
  if (suffix > 0) runs.push([KEEP, suffix]);

  // The change runs: each a stretch of deletions and insertions between two kept
  // lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const [kind, count] of runs) {
    if (kind === KEEP) {
      o += count;
      p += count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (kind === DELETE) {
      c.dels += count;
      o += count;
      deleted += count;
    } else {
      c.ins += count;
      p += count;
      inserted += count;
    }
  }

  // The hunks: change runs at most 6 kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 6) h.push(c);
    else hunks.push([c]);
  }
  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(3, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', aLines[at]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', aLines[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', bLines[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', aLines[at]));
  }
  return out.join('');
}
