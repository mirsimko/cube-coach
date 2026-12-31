// What the lessons say and show. The turns come from the solver's own list, and
// tests check that each page's cube really shows what its text describes.
//
// A page is { id, title, text, why?, setup, steps, show, below?, pad? }:
//   setup  the cube before the first turn
//   show   sticker ids that keep their colour; the rest turn grey
//   below  look at the cube from underneath first
//   pad    let the learner turn the cube freely

import { CORNERS, EDGES, FACES, apply, invert, parse, pieceStickers, scramble, slot, solved } from './cube.js';
import { ALG, solve } from './solver.js';

const cube = solved();
const idsOf = (places) => places.flatMap((p) => [...p].map((f) => slot(p, f)));
const yellowOf = (places) => places.map((p) => slot(p, 'U'));
const at = (list, letter) => list.filter((p) => p.includes(letter));

const MIDDLES = idsOf(FACES);
const CROSS = [...MIDDLES, ...idsOf(at(EDGES, 'D'))];
const LAYER1 = [...CROSS, ...idsOf(at(CORNERS, 'D'))];
const LAYER2 = [...LAYER1, ...idsOf(EDGES.filter((e) => !/[UD]/.test(e)))];
const TOP_CROSS = [...LAYER2, ...yellowOf(at(EDGES, 'U'))];
const TOP_EDGES = [...LAYER2, ...idsOf(at(EDGES, 'U'))];
const ALL = cube;

const DAISY = apply(cube, 'F2 R2 B2 L2');
const one = (moves, say, extra) => [{ moves: parse(moves), say, focus: [], ...extra }];
const times = (alg, n) => Array(n).fill(alg).join(' ');
const before = (goal, moves) => apply(goal, invert(moves));

// A page whose cube and steps come from the solver: find a scramble in which the
// wanted case comes up, and play from there until `until` has happened.
function fromSolver(id, until) {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (;;) {
    let state = apply(cube, scramble(25, random));
    const plan = solve(state);
    let from = plan.findIndex((s) => s.id === id);
    if (from < 0) continue;
    const { stage } = plan[from];
    if (['turn-cube', 'home-hold'].includes(plan[from - 1]?.id)) from--;
    let to = plan.findIndex((s, i) => i > from && until.includes(s.id));
    if (to < 0 || plan[to].stage !== stage) continue;
    for (const s of plan.slice(0, from)) state = apply(state, s.moves);
    return { setup: state, steps: plan.slice(from, to + 1) };
  }
}

export const LESSONS = [
  {
    title: 'Meet the cube',
    pages: [
      { id: 'middles', title: 'Middles', show: MIDDLES, setup: cube, steps: one("R U F' L", 'The middles stay where they are.'),
        text: 'Every side has one middle piece, and middles never swap places. The side with the {g} middle will be the green side. {y} is always across from {w}.' },
      { id: 'edges', title: 'Edges', show: idsOf(EDGES), setup: cube, steps: one("R U R' U'", 'Watch the edges travel.'),
        text: 'Edges sit between two corners and have two colours. There are 12 of them.' },
      { id: 'corners', title: 'Corners', show: idsOf(CORNERS), setup: cube, steps: one("R U R' U'", 'Watch the corners travel.'),
        text: 'Corners have three colours. There are 8 of them.' },
      { id: 'layers', title: 'Layers', show: LAYER2, setup: cube, steps: [], below: true,
        text: 'We don’t solve one side at a time. We build up in layers, like a house: the {w} floor, then the middle, then the {y} roof.' },
    ],
  },
  {
    title: 'Turn words',
    pages: [
      { id: 'letters', title: 'Letters', show: ALL, setup: cube, steps: [], pad: true,
        text: 'Each side has a letter: Right, Left, Up, Down, Front, Back. A letter alone means a quarter turn like a clock, as if you were looking straight at that side. Try them all!' },
      { id: 'mark', title: 'The little mark', show: ALL, setup: cube, steps: one("R R'", 'First R, then R’ takes it back.'),
        text: 'A little mark, as in R’, means turn it the other way. So R’ undoes R.' },
      { id: 'two', title: 'The 2', show: ALL, setup: cube, steps: one('F2 F2', 'F2 is two turns of the front.'),
        text: 'A 2 means do it twice. F2 turns the front halfway round, and it doesn’t matter which way.' },
      { id: 'corner-moves', title: 'Corner moves', show: ALL, setup: cube, steps: one(times(ALG.corner, 6), 'Up, over, down, back. Six times!', { group: 4 }),
        text: 'These four turns do half the work, so learn them by heart. Do them six times and the cube is solved again. Try it on a real cube!' },
    ],
  },
  {
    title: 'Daisy', stage: 0,
    pages: [
      { id: 'goal-daisy', title: 'The goal', show: CROSS, setup: DAISY, steps: [],
        text: 'Make a flower: four {w} petals around the {y} middle. The petals’ other colours don’t matter yet.',
        why: 'Putting white next to yellow first is easier than building the white cross straight away, because you can see everything on top.' },
      { id: 'daisy-middle', title: 'In the middle row', show: CROSS, setup: before(DAISY, 'R'), steps: one('R', 'One turn swings the edge up next to yellow.'),
        text: 'Is a {w} edge in the middle row? Turn the side it is lying on, and it swings up.' },
      { id: 'daisy-under', title: 'Underneath', show: CROSS, setup: before(DAISY, 'F2'), steps: one('F2', 'Turn that side twice.'),
        text: 'Is {w} facing the floor? Turn that side twice to bring it to the top.' },
      { id: 'daisy-flipped', title: 'White facing out', show: CROSS, setup: before(DAISY, "F' U' R"), steps: one("F' U' R", 'To the middle row, make room, swing it up.'),
        text: 'Is {w} facing you from the top or bottom row? Move the edge to the middle row first. Then swing it up.' },
      { id: 'daisy-room', title: 'Make room', show: CROSS, setup: before(DAISY, "U R U'"), steps: one("U R U'", 'Turn the top first, so an empty spot is waiting.'),
        text: 'Would a turn knock out a petal you already have? Turn the top first, so an empty spot is waiting there.' },
    ],
  },
  {
    title: 'White cross', stage: 1,
    pages: [
      { id: 'goal-cross', title: 'The goal', show: CROSS, setup: cube, steps: [], below: true,
        text: 'Move the petals down to make a {w} cross on the bottom. Each arm must also match the middle next to it.' },
      { id: 'cross-match', title: 'Match, then drop', show: CROSS, setup: before(DAISY, 'U'), steps: [
        { moves: ['U'], focus: pieceStickers('wg'), say: 'Turn the top until {g} meets the {g} middle.' },
        { moves: ['F2'], focus: pieceStickers('wg'), say: 'Turn the front twice. The petal drops to the bottom.' }],
        text: 'Look at the side of a petal, not the top. Turn the top until that colour meets its middle. Then turn that side twice.' },
      { id: 'cross-all', title: 'All four petals', show: CROSS, setup: DAISY, steps: one('F2 y F2 y F2 y F2', 'Drop one, turn the whole cube, drop the next.'),
        text: 'Do the same with every petal. Turn the whole cube to bring the next one to the front.' },
    ],
  },
  {
    title: 'White corners', stage: 2,
    pages: [
      { id: 'goal-corners', title: 'The goal', show: LAYER1, setup: cube, steps: [], below: true,
        text: 'Fill in the four {w} corners, so the whole bottom layer is done.' },
      { id: 'corner-right', title: 'White on the right', show: LAYER1, setup: before(cube, ALG.corner), steps: one(ALG.corner, 'Watch it drop in and turn {w} side down.', { group: 4 }),
        text: 'Hold the corner right above its home, at the front right. Is {w} on the right? Do the corner moves once.' },
      { id: 'corner-up', title: 'White on top', show: LAYER1, setup: before(cube, times(ALG.corner, 3)), steps: one(times(ALG.corner, 3), 'It goes in, comes out again, and fits the next time.', { group: 4 }),
        text: 'Is {w} on top? Do the corner moves three times.' },
      { id: 'corner-front', title: 'White in front', show: LAYER1, setup: before(cube, times(ALG.corner, 5)), steps: one(times(ALG.corner, 5), 'Stop when {w} is underneath and the sides match.', { group: 4 }),
        text: 'Is {w} facing you? Do the corner moves five times.',
        why: 'You never have to count. Keep repeating the four turns, and stop when the corner is home. One, three or five times always does it.' },
      { id: 'corner-stuck', title: 'A stuck corner', show: LAYER1, solver: ['corner-stuck', ['corner-right', 'corner-front', 'corner-up']],
        text: 'Is a {w} corner in the bottom layer, but in the wrong place or turned the wrong way? Put it at the front right and do the corner moves once. It pops out on top.' },
    ],
  },
  {
    title: 'Middle layer', stage: 3,
    pages: [
      { id: 'goal-middle', title: 'The goal', show: LAYER2, setup: cube, steps: [],
        text: 'Put four edges into the middle row. Look for edges on top that have no {y}.' },
      { id: 'middle-right', title: 'Go right', show: LAYER2, setup: before(cube, ALG.edgeRight), steps: one(ALG.edgeRight, 'Move the edge away, lift the corner out, and put both back together.'),
        text: 'First match the front of the edge with its middle. Is the colour on top the same as the right side? Then the edge goes right.',
        why: 'The first turn moves the edge away from its home. The next turns lift out the corner, join it to the edge, and put both back together.' },
      { id: 'middle-left', title: 'Go left', show: LAYER2, setup: before(cube, ALG.edgeLeft), steps: one(ALG.edgeLeft, 'The same thing in a mirror.'),
        text: 'Is the colour on top the same as the left side? Then the edge goes left. It is the same dance in a mirror.' },
      { id: 'middle-stuck', title: 'A stuck edge', show: LAYER2, solver: ['middle-stuck', ['middle-right', 'middle-left']],
        text: 'Are all the top edges {y}, but the middle row isn’t done? Then an edge is in the wrong place or turned the wrong way. Hold it at the front right and do “go right” once. It pops out on top.' },
    ],
  },
  {
    title: 'Yellow cross', stage: 4,
    pages: [
      { id: 'goal-yellow', title: 'The goal', show: TOP_CROSS, setup: cube, steps: [],
        text: 'Make a {y} cross on top. Look only at the four edges, not at the corners.' },
      { id: 'cross-line', title: 'A line', show: TOP_CROSS, setup: before(cube, ALG.cross), steps: one(ALG.cross, 'The line becomes a cross.'),
        text: 'Hold the line so it runs from left to right. Do the cross moves once.' },
      { id: 'cross-l', title: 'An L', show: TOP_CROSS, setup: before(cube, times(ALG.cross, 2)), steps: one(times(ALG.cross, 2), 'The L becomes a line. The line becomes a cross.', { group: 6 }),
        text: 'Hold the L so it points to the back and the left. Do the cross moves twice.' },
      { id: 'cross-dot', title: 'Only a dot', show: TOP_CROSS, solver: ['cross-dot', ['cross-line']],
        text: 'No yellow edge at all? Do the cross moves once, however you hold it. Then look again: now you have an L.' },
    ],
  },
  {
    title: 'Yellow edges', stage: 5,
    pages: [
      { id: 'goal-edges', title: 'The goal', show: TOP_EDGES, setup: cube, steps: [],
        text: 'The cross is there, but do its sides match the middles? Turn the top until at least two of them do.' },
      { id: 'edges-swap', title: 'Two next to each other', show: TOP_EDGES, setup: before(cube, ALG.swapEdges), steps: one(ALG.swapEdges, 'The front edge and the left edge swap.'),
        text: 'Do two neighbours match? Hold them at the back and the right. These moves swap the other two.',
        why: 'The last U is easy to forget. Without it the edges are right, but the top is still one turn off.' },
      { id: 'edges-opposite', title: 'Two across', show: TOP_EDGES, solver: ['edges-opposite', ['edges-swap']],
        text: 'Do the two matching edges sit across from each other? Do the edge moves once. Then turn the top until two neighbours match.' },
    ],
  },
  {
    title: 'Corners home', stage: 6,
    pages: [
      { id: 'goal-home', title: 'The goal', show: ALL, setup: before(cube, times(ALG.twist, 2) + ' U ' + times(ALG.twist, 4) + " U'"), steps: [],
        text: 'Get every corner between its own three colours. It may still be twisted. We fix that last.' },
      { id: 'home-one', title: 'One is home', show: ALL, setup: before(cube, ALG.cycleCorners), steps: one(ALG.cycleCorners, 'Three corners travel. The front right one stays.'),
        text: 'Find the corner that is already home and hold it at the front right. The other three swap places. Not done yet? Do it once more.' },
      { id: 'home-none', title: 'None is home', show: ALL, solver: ['home-none', ['home-one']],
        text: 'No corner is home? Do the moves once, however you hold it. Then one will be.' },
    ],
  },
  {
    title: 'Corner twist', stage: 7,
    pages: [
      { id: 'goal-twist', title: 'Before you start', show: ALL, setup: cube, steps: [],
        text: 'The last stage! Keep the same side facing you the whole time. The cube will look broken on the way. That is meant to happen, so keep going.' },
      { id: 'twist-corner', title: 'Twist and turn', show: ALL, setup: before(cube, `${times(ALG.twist, 2)} U ${times(ALG.twist, 4)} U'`), steps: [
        { moves: parse(times(ALG.twist, 2)), group: 4, focus: pieceStickers('ygo'), say: 'Twist until this corner is {y} on top.' },
        { moves: ['U'], focus: [], say: 'Turn only the top to bring the next corner. Don’t turn the whole cube!' },
        { moves: parse(times(ALG.twist, 4)), group: 4, focus: pieceStickers('yob'), say: 'Twist again until {y} is on top. See how everything comes back?' },
        { moves: ["U'"], focus: [], say: 'Turn the top, and it’s solved!' }],
        text: 'Hold a twisted corner at the front right. Repeat the twist moves until it is {y} on top. Then turn only the top to bring the next one.',
        why: 'Every pair of twist moves turns one corner a third of the way round and mixes up the bottom. When all the corners are right, the turns add up and the bottom puts itself back.' },
    ],
  },
];

// Solver pages are only worked out when somebody opens them.
export function openPage(page) {
  if (page.solver && !page.setup) Object.assign(page, fromSolver(...page.solver));
  return page;
}
