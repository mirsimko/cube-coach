import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, isSolved, scramble, solved, STICKER_COLOUR } from '../js/cube.js';
import { LESSONS, openPage } from '../js/lessons.js';
import { Player, moveWords } from '../js/player.js';
import { STAGES, solve } from '../js/solver.js';
import { PROMISE } from './check.js';
import { seeded } from './random.js';

const pages = LESSONS.flatMap((l) => l.pages.map((p) => ({ lesson: l, page: openPage(p) })));

test('every lesson cube shows the case its text describes', () => {
  // Pages built by the solver check each of its steps. The others are checked as one case.
  const partial = ['cross-match', 'corner-stuck', 'middle-stuck', 'home-none']; // these stop before the stage is done
  let checked = 0;
  for (const { lesson, page } of pages) {
    const label = `${lesson.title} / ${page.title}`;
    let s = page.setup;
    const claims = [];
    for (const step of page.steps) {
      const before = s;
      s = apply(s, step.moves);
      if (page.solver) claims.push([step.id, before, s, step.focus]);
    }
    if (!page.solver) claims.push([page.id, page.setup, s, page.steps[0]?.focus ?? []]);
    for (const [id, a, b, focus] of claims) {
      if (!PROMISE[id] || id.startsWith('daisy')) continue; // daisy pages have their own test
      checked++;
      assert.ok(PROMISE[id](a, b, focus.slice(0, 2).map((i) => STICKER_COLOUR[i]).join('')), `${label}: ${id}`);
    }
    if (lesson.stage !== undefined && page.steps.length && !partial.includes(page.id)) {
      assert.ok(STAGES[lesson.stage].done(s), `${label} does not reach its goal`);
    }
  }
  assert.ok(checked >= 14, `only ${checked} claims were checked`);
});

test('daisy pages start with exactly one petal missing', () => {
  for (const { page } of pages.filter((p) => p.page.id.startsWith('daisy'))) {
    assert.ok(!STAGES[0].done(page.setup), page.id);
    assert.ok(STAGES[0].done(apply(page.setup, page.steps[0].moves)), page.id);
  }
});

test('each lesson covers what the solver can say in that stage', () => {
  // Pure set-up steps (turn the top, turn the cube) are explained inside the case pages.
  const setup = /hold|match|above|home$|finish|next|turn-cube|drop|yellow-up/;
  for (let seed = 0; seed < 300; seed++) {
    for (const step of solve(apply(solved(), scramble(25, seeded(seed))))) {
      if (setup.test(step.id)) continue;
      assert.ok(LESSONS.some((l) => l.stage === step.stage && l.pages.some((p) => p.id === step.id)), `no page for ${step.id}`);
    }
  }
});

test('the player goes forward, back and through half turns', () => {
  const start = apply(solved(), scramble(25, seeded(5)));
  const player = new Player(start, solve(start));
  while (!player.atEnd) { assert.ok(moveWords(player.expected)); player.advance(); }
  assert.ok(player.finishedCube && isSolved(player.state));
  while (player.undo) player.retreat();
  assert.deepEqual(player.state, start);

  const p = new Player(solved(), [{ moves: ['F2', 'U'], say: '' }]);
  assert.equal(p.judge('U'), 'wrong');
  assert.equal(p.judge("F'"), 'half');
  p.acceptHalf("F'");
  assert.equal(p.expected, "F'");
  assert.equal(p.undo, 'F');
  assert.equal(p.judge('F'), 'wrong');
  assert.equal(p.judge("F'"), 'done');
  p.advance();
  assert.deepEqual(p.state, apply(solved(), 'F2'));
  assert.equal(p.expected, 'U');
});
