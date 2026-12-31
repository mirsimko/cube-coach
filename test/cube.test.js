import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, apply, colourAt, inverseMove, isSolved, moveFor, scramble, solved } from '../js/cube.js';
import { seeded } from './random.js';

test('each turn goes the way a real cube goes', () => {
  // Checked by hand: yellow on top, green in front, orange on the right.
  const after = (m, where, face) => colourAt(apply(solved(), m), where, face);
  assert.equal(after('U', 'UF', 'F'), 'o'); // the right side comes to the front
  assert.equal(after('R', 'UR', 'U'), 'g'); // the front goes up
  assert.equal(after('F', 'FR', 'R'), 'y'); // the top goes to the right
  assert.equal(after('D', 'DR', 'R'), 'g'); // the front goes to the right
  assert.equal(after('L', 'FL', 'F'), 'y'); // the top comes to the front
  assert.equal(after('B', 'BL', 'L'), 'y'); // the top goes to the left
  assert.equal(after('y', 'F', 'F'), 'o');
  assert.equal(after('x', 'U', 'U'), 'g');
  assert.equal(after('z', 'R', 'R'), 'y');
});

test('turns repeat and undo as they should', () => {
  const start = apply(solved(), scramble(25, seeded(1)));
  for (const m of Object.keys(MOVES)) {
    assert.deepEqual(apply(start, [m, m, m, m]), start, `${m} four times`);
    assert.deepEqual(apply(start, [m, inverseMove(m)]), start, `${m} and back`);
  }
  const order = (alg) => { let s = apply(solved(), alg), n = 1; while (!isSolved(s)) { s = apply(s, alg); n++; } return n; };
  assert.equal(order("R U R' U'"), 6);
  assert.equal(order('R U'), 105);
});

test('a layer and an angle name the right move', () => {
  assert.equal(moveFor(0, 1, -1), 'R');
  assert.equal(moveFor(0, -1, -1), "L'");
  assert.equal(moveFor(1, null, 1), "y'");
  assert.equal(moveFor(2, 1, -2), 'F2');
  assert.equal(moveFor(2, 1, 0), null);
});

test('scrambles are long enough and never waste a turn', () => {
  for (let seed = 0; seed < 200; seed++) {
    const moves = scramble(25, seeded(seed));
    assert.equal(moves.length, 25);
    moves.forEach((m, i) => assert.notEqual(m[0], moves[i - 1]?.[0]));
    assert.ok(!isSolved(apply(solved(), moves)));
  }
});
