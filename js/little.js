// Four games for children who can't read yet. No letters, one turn at a time, and
// each round starts almost finished, so it always ends in something they made.
//
// A round is { setup, steps, intro? }:
//   steps  as in the lessons, plus `auto` (the app turns the whole cube) and `beat` (dance)
//   intro  { from, moves }: turns to show before the child begins

import { COLOUR_NAME, EDGES, FACES, apply, applyMove, centre, colourAt, invert, isPlaced, parse, pieceStickers, slot, solved } from './cube.js';
import { ALG } from './solver.js';

// Said in every game. All spoken text is recorded: after changing any, see "The voice" in the README.
export const CUES = { watch: 'Watch!', more: 'And one more time!', wrong: 'Almost! Follow the pink arrow.' };
export const aloud = (text) => text.replace(/\{(\w)\}/g, (_, c) => COLOUR_NAME[c]);

const cube = solved();
const TOP = ['UF', 'UR', 'UB', 'UL'];
const BOTTOM = ['DF', 'DR', 'DB', 'DL'];
const WHITE = BOTTOM.map((e) => slot(e, 'D'));
const FLOWER = [slot('U', 'U'), ...WHITE];
const CROSS = [...FACES.map((f) => slot(f, f)), ...EDGES.filter((e) => e.includes('D')).flatMap((e) => [...e].map((f) => slot(e, f)))];
const DAISY = apply(cube, 'F2 R2 B2 L2');

const petals = (s) => TOP.filter((e) => colourAt(s, e, 'U') === 'w').length;
const planted = (s) => BOTTOM.filter((e) => isPlaced(s, e)).length;
const pick = (list, random) => list[Math.floor(random() * list.length)];
const AROUND = { moves: ['y'], auto: true, say: 'My turn!', focus: [] };

// Try random turns until every one of them adds exactly one petal.
function grow(size, random, goal, count, options) {
  for (;;) {
    const parts = Array.from({ length: size }, () => pick(options, random));
    const setup = apply(goal, invert(parts.join(' y ')));
    let s = setup;
    const fits = count(s) === 4 - size && parts.every((part, i) => {
      if (i) s = applyMove(s, 'y');
      s = apply(s, part);
      return count(s) === 5 - size + i;
    });
    if (fits) return { setup, parts };
  }
}

function fix(size, random) {
  const moves = [];
  while (moves.length < size) {
    const move = pick(['R', "R'", 'U', "U'", 'F', "F'"], random);
    if (move[0] !== moves.at(-1)?.[0]) moves.push(move);
  }
  return {
    setup: apply(cube, moves),
    intro: { from: cube, moves },
    steps: invert(moves).map((m) => ({ moves: [m], focus: [], say: 'Turn it back, the way the arrow goes.', alone: 'Which part is crooked? Turn it back.' })),
  };
}

function flower(size, random) {
  // The first rounds only use petals that can be seen from the front.
  const { setup, parts } = grow(size, random, DAISY, petals, size === 1 ? ["F'", 'R'] : ["F'", 'R', 'F2']);
  const steps = parts.flatMap((part, i) => [...(i ? [AROUND] : []), {
    moves: [part],
    focus: [],
    say: part === 'F2' ? 'A {w} petal is hiding under the cube! Turn the front two times.' : 'Swing the {w} petal up to the {y} middle.',
  }]);
  return { setup, steps };
}

function plant(size, random) {
  // The petal is in front already, or on the right, where its side colour can be seen.
  const { setup, parts } = grow(size, random, cube, planted, ['F2', 'U F2', 'U F2']);
  let s = setup;
  const steps = parts.flatMap((part, i) => {
    if (i) s = applyMove(s, 'y');
    const c = centre(s, 'F');
    const focus = [...pieceStickers(`w${c}`), ...pieceStickers(c)];
    s = apply(s, part);
    const moves = parse(part);
    return [
      ...(i ? [AROUND] : []),
      ...(moves.length > 1 ? [{ moves: [moves[0]], focus, say: `Where is the {${c}} petal? Turn the top until {${c}} meets {${c}}.` }] : []),
      { moves: ['F2'], focus, say: `{${c}} and {${c}} are together! Turn the front two times.` },
    ];
  });
  return { setup, steps };
}

function dance(size) {
  const moves = parse(Array(size).fill(ALG.corner).join(' '));
  return {
    setup: apply(cube, invert(moves)),
    intro: { from: cube, moves: invert(moves) },
    steps: moves.map((m, i) => ({ moves: [m], focus: [], beat: i % 4, say: ['Up!', 'Over!', 'Down!', 'Back!'][i % 4] })),
  };
}

// Each level is one star. `arrow: false` leaves the arrow out until it is needed.
const level = (size, arrow = true) => ({ size, arrow });
export const GAMES = [
  { id: 'fix', title: 'Fix it', won: 'You fixed it!', round: fix, show: null, tile: apply(cube, 'R'),
    levels: [level(1), level(1), level(1, false), level(2), level(2, false)] },
  { id: 'flower', title: 'Flower', won: 'You made a flower!', round: flower, show: FLOWER, tile: DAISY,
    levels: [level(1), level(1, false), level(2), level(3), level(4)] },
  { id: 'plant', title: 'Plant it', won: 'All the petals are home!', round: plant, show: CROSS, tile: cube, below: true,
    levels: [level(1), level(2), level(3), level(4)] },
  { id: 'dance', title: 'Dance', won: 'What a dance! The cube is whole again!', round: dance, show: null, tile: apply(cube, 'R U'),
    levels: [level(1), level(1), level(2), level(1, false), level(2, false)] },
];
