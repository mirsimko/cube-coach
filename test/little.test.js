import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { apply, applyMove, centre, colourAt, isPlaced, isSolved, MOVES } from '../js/cube.js';
import { GAMES } from '../js/little.js';
import { STAGES } from '../js/solver.js';
import { lines } from '../tools/lines.mjs';
import { seeded } from './random.js';

const EASY = ['U', "U'", 'U2', 'R', "R'", 'F', "F'", 'F2'];
const petals = (s) => ['UF', 'UR', 'UB', 'UL'].filter((e) => colourAt(s, e, 'U') === 'w').length;
const GOAL = { fix: isSolved, dance: isSolved, flower: (s) => petals(s) === 4, plant: STAGES[1].done };

test('every round of every game ends in its goal, with turns a child can see', () => {
  for (const g of GAMES) for (const size of new Set(g.levels.map((l) => l.size))) for (let seed = 1; seed <= (g.id === 'dance' ? 1 : 200); seed++) {
    const { setup, steps, intro } = g.round(size, seeded(seed));
    const label = `${g.id} ${size} ${seed}`;
    assert.ok(!GOAL[g.id](setup), `${label} starts finished`);
    assert.ok(!steps[0].auto && !steps.at(-1).auto, label);
    if (intro) assert.deepEqual(apply(intro.from, intro.moves), setup, label);
    let s = setup;
    for (const step of steps) {
      assert.equal(step.moves.length, 1, label);
      const [m] = step.moves;
      assert.ok(step.auto ? m === 'y' : EASY.includes(m), `${label}: ${m}`);
      const before = s;
      s = applyMove(s, m);
      // What the voice says has to be true.
      if (g.id === 'flower' && !step.auto) {
        assert.equal(petals(s), petals(before) + 1, label);
        if (/hiding/.test(step.say)) assert.equal(colourAt(before, 'DF', 'D'), 'w', label);
        else assert.ok(colourAt(before, 'FR', 'F') === 'w' || colourAt(before, 'FR', 'R') === 'w', `${label}: the petal is out of sight`);
      }
      if (g.id === 'plant' && !step.auto) {
        const c = centre(before, 'F');
        assert.ok(step.say.includes(`{${c}}`), label);
        const matched = (x) => colourAt(x, 'UF', 'U') === 'w' && colourAt(x, 'UF', 'F') === c;
        if (m[0] === 'U') assert.ok(!matched(before) && matched(s) && colourAt(before, 'UR', 'R') === c, label);
        else assert.ok(matched(before) && isPlaced(s, 'DF'), label);
      }
    }
    assert.ok(GOAL[g.id](s), `${label} misses its goal`);
  }
});

test('without an arrow, only one single turn finishes a one-turn round', () => {
  // Otherwise a child could be told that a right answer is wrong.
  const single = Object.keys(MOVES).filter((m) => MOVES[m].layers.length === 1);
  for (const id of ['fix', 'flower']) {
    const g = GAMES.find((x) => x.id === id);
    for (let seed = 1; seed <= 200; seed++) {
      const { setup, steps } = g.round(1, seeded(seed));
      assert.deepEqual(single.filter((m) => GOAL[id](applyMove(setup, m))), steps[0].moves, `${id} ${seed}`);
    }
  }
});

test('every spoken line has a recording, and no recording is left over', () => {
  const files = readdirSync(new URL('../audio/', import.meta.url)).sort();
  assert.deepEqual(files, lines().map((l) => l.file).sort());
});
