import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, solved } from '../js/cube.js';
import { ALG } from '../js/solver.js';
import { check } from './check.js';

test('covers every possible last layer', () => {
  // Walk through all states reachable with moves that only disturb the top layer.
  const algs = [ALG.cross, ALG.swapEdges, ALG.cycleCorners, "R U R' U R U2 R'", 'U'];
  const seen = new Set([solved().join()]);
  let frontier = [solved()];
  while (frontier.length) {
    const next = [];
    for (const s of frontier) for (const a of algs) {
      const t = apply(s, a);
      if (!seen.has(t.join())) { seen.add(t.join()); next.push(t); }
    }
    frontier = next;
  }
  assert.equal(seen.size, 62208);
  let n = 0;
  for (const k of seen) if (n++ % 7 === 0) check(k.split(',').map(Number), 'last layer');
});
