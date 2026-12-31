// 10,000 scrambles in four parts. Node runs test files side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, scramble, solved } from '../js/cube.js';
import { PROMISE, check } from './check.js';
import { seeded } from './random.js';

export const scrambleTest = (part) => test(`solves scrambles ${part * 2500} to ${part * 2500 + 2499}, and every instruction is true`, () => {
  const seen = new Set();
  let longest = 0;
  for (let seed = part * 2500; seed < (part + 1) * 2500; seed++) {
    const plan = check(apply(solved(), scramble(25, seeded(seed))), `seed ${seed}`);
    plan.forEach((p) => seen.add(p.id));
    longest = Math.max(longest, plan.reduce((n, p) => n + p.moves.length, 0));
  }
  assert.ok(longest < 300, `longest solution was ${longest}`);
  for (const id of Object.keys(PROMISE)) if (id !== 'yellow-up') assert.ok(seen.has(id), `${id} never came up`);
});
