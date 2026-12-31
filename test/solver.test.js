import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, apply, pieceStickers, scramble, solved } from '../js/cube.js';
import { STAGES, readyFor, solve } from '../js/solver.js';
import { check } from './check.js';
import { seeded } from './random.js';

test('works from any way of holding or half-turning the cube', () => {
  const all = Object.keys(MOVES);
  for (let seed = 0; seed < 500; seed++) {
    const random = seeded(seed);
    check(apply(solved(), Array.from({ length: 30 }, () => all[Math.floor(random() * all.length)])), `mixed seed ${seed}`);
  }
});

test('does nothing to a solved cube and survives nearly solved ones', () => {
  assert.deepEqual(solve(solved()), []);
  for (const m of Object.keys(MOVES)) check(apply(solved(), [m]), m);
});

test('practice cubes are ready for exactly the stage they are for', () => {
  for (let stage = 0; stage < 8; stage++) {
    let made = 0;
    for (let seed = 0; made < 40; seed++) {
      const s = readyFor(stage, apply(solved(), scramble(25, seeded(seed))));
      if (!s) continue;
      made++;
      assert.ok(!STAGES[stage].done(s));
      assert.ok(solve(s).every((p) => p.stage >= stage));
    }
  }
});

test('highlighted pieces are real pieces', () => {
  assert.equal(pieceStickers('wgo').length, 3);
  assert.equal(pieceStickers('w').length, 1);
});
