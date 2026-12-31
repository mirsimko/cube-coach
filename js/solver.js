// Solves a cube the way the lessons teach it, and says why at every step.
// Each step is { stage, id, say, moves, focus, group? }:
//   id     which case this is (lessons use the same ids)
//   say    one short instruction. {g} is shown as a green swatch and the word "green"
//   focus  sticker ids to light up while the step plays
//   group  size of a repeated pattern inside `moves`

import {
  MOVES, apply, centre, coloursIn, colourAt, faceOf, findPiece, isPlaced, isSolved,
  parse, pieceStickers, slot,
} from './cube.js';

// Every sequence the learner has to remember. Lessons and tests import these.
export const ALG = {
  corner: "R U R' U'",
  edgeRight: "U R U' R' U' F' U F",
  edgeLeft: "U' L' U L U F U' F'",
  cross: "F R U R' U' F'",
  swapEdges: "R U R' U R U2 R' U",
  cycleCorners: "U R U' L' U R' U' L",
  twist: "R' D' R D",
};

const SIDES = ['F', 'L', 'B', 'R']; // the order in which U and y carry things round
const TOP_CORNERS = ['UFR', 'UFL', 'UBL', 'UBR'];
const BOTTOM_CORNERS = ['DFR', 'DFL', 'DBL', 'DBR'];
const TOP_EDGES = ['UF', 'UL', 'UB', 'UR'];
const MIDDLE_EDGES = ['FR', 'FL', 'BL', 'BR'];
const TURN = { 1: '', 2: '2', 3: "'" };
const steps = (list, from, to) => (list.indexOf(to) - list.indexOf(from) + 4) % 4;
const turns = (letter, n) => (n ? [letter + TURN[n]] : []);

const whiteUp = (s, e) => colourAt(s, e, 'U') === 'w';
const petals = (s) => TOP_EDGES.filter((e) => whiteUp(s, e)).length;
const crossDone = (s) => ['DF', 'DR', 'DB', 'DL'].every((e) => isPlaced(s, e));
const cornersDone = (s) => crossDone(s) && BOTTOM_CORNERS.every((c) => isPlaced(s, c));
const middleDone = (s) => cornersDone(s) && MIDDLE_EDGES.every((e) => isPlaced(s, e));
const yellowCross = (s) => middleDone(s) && TOP_EDGES.every((e) => colourAt(s, e, 'U') === 'y');
const edgesDone = (s) => yellowCross(s) && TOP_EDGES.every((e) => isPlaced(s, e));
const inHome = (s, where) => coloursIn(s, where) === [...where].map((f) => centre(s, f)).sort().join('');
const cornersHome = (s) => edgesDone(s) && TOP_CORNERS.every((c) => inHome(s, c));

export const STAGES = [
  { name: 'Daisy', done: (s) => petals(s) === 4 || crossDone(s) },
  { name: 'White cross', done: crossDone },
  { name: 'White corners', done: cornersDone },
  { name: 'Middle layer', done: middleDone },
  { name: 'Yellow cross', done: yellowCross },
  { name: 'Yellow edges', done: edgesDone },
  { name: 'Corners home', done: cornersHome },
  { name: 'Corner twist', done: isSolved },
];

// ---- Daisy: the one stage without a fixed recipe, so look for the shortest way ----

const DAISY_MOVES = Object.keys(MOVES).filter((m) => 'URFLB'.includes(m[0]));
const PETAL_SLOTS = new Set(TOP_EDGES.map((e) => slot(e, 'U')));

// Shortest sequences that add one petal and lose none. Only the four white edge
// stickers matter, which keeps the search tiny.
function petalPaths(state) {
  const whites = ['g', 'o', 'b', 'r'].map((c) => {
    const { where, at } = findPiece(state, `w${c}`);
    return slot(where, at.w);
  });
  const count = (list) => list.filter((i) => PETAL_SLOTS.has(i)).length;
  const goal = count(whites) + 1;
  let frontier = [{ whites, moves: [] }];
  const seen = new Set([whites.join()]);
  while (frontier.length) {
    const next = [];
    const found = [];
    for (const node of frontier) {
      for (const m of DAISY_MOVES) {
        if (m[0] === node.moves.at(-1)?.[0]) continue;
        const now = node.whites.map((i) => MOVES[m].target[i]);
        const path = { whites: now, moves: [...node.moves, m] };
        if (count(now) >= goal) found.push(path);
        else if (!seen.has(now.join())) { seen.add(now.join()); next.push(path); }
      }
    }
    if (found.length) return found.map((p) => p.moves);
    frontier = next;
  }
  throw new Error('No way to add a petal');
}

// The same turns after the whole cube has been turned by n quarter turns of y.
const afterY = (moves, n) => moves.map((m) => {
  const i = SIDES.indexOf(m[0]);
  return i < 0 ? m : SIDES[(i + n) % 4] + m.slice(1);
});

// Prefer turns on the front and right, where the learner can see them.
const awkward = { B: 5, L: 1 };
const effort = (moves, y) => (y ? 1.5 : 0) + moves.reduce((sum, m) => sum + (awkward[m[0]] ?? 0), 0);

// ---- The solver ----

export function solve(start) {
  let s = start;
  let stage = 0;
  const out = [];

  const step = (id, say, moves, focus = [], extra = {}) => {
    const list = typeof moves === 'string' ? parse(moves) : moves;
    if (!list.length) return;
    out.push({ stage, id, say, moves: list, focus, ...extra });
    s = apply(s, list);
  };
  const guard = (n) => { if (n > 24) throw new Error(`Stuck in stage ${stage}`); };
  const centreStickers = (...colours) => colours.flatMap((c) => pieceStickers(c));

  // Turn the whole cube until the given side faces the learner.
  const face = (side, focus = []) => {
    const n = steps(SIDES, side, 'F');
    step('turn-cube', `Turn the whole cube so {${centre(s, side)}} faces you.`, turns('y', n),
      [...centreStickers(centre(s, side)), ...focus]);
  };

  // 0. Yellow on top, whatever happened before.
  const yellow = faceOf(s, 'y');
  const upright = { D: 'x2', F: 'x', B: "x'", R: "z'", L: 'z' }[yellow];
  if (upright) step('yellow-up', 'Hold the cube so the {y} middle is on top.', upright, centreStickers('y'));

  // 1. Daisy
  for (let n = 0; !STAGES[0].done(s); n++) {
    guard(n);
    let best;
    for (const moves of petalPaths(s)) {
      for (let y = 0; y < 4; y++) {
        const seen = afterY(moves, y);
        const cost = effort(seen, y);
        if (!best || cost < best.cost) best = { moves: seen, y, cost };
      }
    }
    // Which edge is about to become a petal?
    const turned = apply(s, turns('y', best.y));
    const after = apply(turned, best.moves);
    const side = ['g', 'o', 'b', 'r'].find((c) => findPiece(turned, `w${c}`).at.w !== 'U' && findPiece(after, `w${c}`).at.w === 'U');
    const piece = pieceStickers(`w${side}`);
    if (best.y) face(SIDES[(4 - best.y) % 4], piece);
    const { where, at } = findPiece(s, `w${side}`);
    const gap = best.moves.some((m) => m[0] === 'U') ? ' The top turn makes room so no petal gets knocked out.' : '';
    const name = `{w}/{${side}} edge`;
    if (at.w === 'D') {
      step('daisy-under', `The ${name} is hiding underneath. Turn its side twice to bring it up.${gap}`, best.moves, piece);
    } else if (where.includes('U') || where.includes('D')) {
      step('daisy-flipped', `The ${name} has its white side facing out. Move it to the middle row, then swing it up.${gap}`, best.moves, piece);
    } else {
      step('daisy-middle', `The ${name} is in the middle row. Swing it up next to yellow.${gap}`, best.moves, piece);
    }
  }

  // 2. White cross
  stage = 1;
  for (let n = 0; !STAGES[1].done(s); n++) {
    guard(n);
    // Take the petal that needs the smallest top turn.
    const options = TOP_EDGES.filter((e) => whiteUp(s, e)).map((e) => {
      const colour = colourAt(s, e, e[1]);
      return { colour, n: steps(SIDES, e[1], faceOf(s, colour)) };
    });
    const { colour, n: k } = options.sort((a, b) => (a.n === 2 ? 1.5 : a.n && 1) - (b.n === 2 ? 1.5 : b.n && 1))[0];
    const focus = [...pieceStickers(`w${colour}`), ...centreStickers(colour)];
    step('cross-match', `Look at the side of this petal: it is {${colour}}. Turn the top until it meets the {${colour}} middle.`, turns('U', k), focus);
    face(faceOf(s, colour), focus);
    step('cross-drop', `{${colour}} matches {${colour}}. Turn the front twice, and the petal drops to the bottom.`, 'F2', focus);
  }

  // 3. White corners
  stage = 2;
  for (let n = 0; !STAGES[2].done(s); n++) {
    guard(n);
    const corner = TOP_CORNERS.find((c) => coloursIn(s, c).includes('w'));
    if (!corner) {
      const stuck = BOTTOM_CORNERS.find((c) => !isPlaced(s, c));
      const focus = pieceStickers(coloursIn(s, stuck));
      face(SIDES[(BOTTOM_CORNERS.indexOf(stuck)) % 4], focus);
      step('corner-stuck', 'This white corner is in the wrong place or turned the wrong way. Do the corner moves once to pop it out.', ALG.corner, focus, { group: 4 });
      continue;
    }
    const colours = coloursIn(s, corner);
    const [a, b] = [...colours].filter((c) => c !== 'w');
    const piece = pieceStickers(colours);
    const focus = [...piece, ...centreStickers(a, b)];
    const homeFaces = [faceOf(s, a), faceOf(s, b)];
    const target = BOTTOM_CORNERS.find((c) => homeFaces.every((f) => c.includes(f)));
    const name = `{w}/{${a}}/{${b}} corner`;
    const front = SIDES[BOTTOM_CORNERS.indexOf(target)];
    if (front !== 'F') {
      step('corner-home', `The ${name} lives between {${a}} and {${b}}. Turn the whole cube until that spot is at the front right.`,
        turns('y', steps(SIDES, front, 'F')), focus);
    }
    const now = findPiece(s, colours).where;
    const at = TOP_CORNERS.find((c) => [...c].every((f) => now.includes(f)));
    step('corner-above', `Turn the top until the ${name} sits right above its home.`, turns('U', steps(TOP_CORNERS, at, 'UFR')), focus);
    const white = findPiece(s, colours).at.w;
    let count = 0;
    for (let t = s; !isPlaced(t, 'DFR'); count++) { guard(count); t = apply(t, ALG.corner); }
    const id = { R: 'corner-right', F: 'corner-front', U: 'corner-up' }[white];
    const times = count === 1 ? 'Do the corner moves once' : `Repeat the corner moves ${count} times`;
    step(id, `${times}. Stop when white is underneath and the sides match.`,
      Array(count).fill(parse(ALG.corner)).flat(), focus, { group: 4 });
  }

  // 4. Middle layer
  stage = 3;
  for (let n = 0; !STAGES[3].done(s); n++) {
    guard(n);
    const edge = TOP_EDGES.find((e) => !coloursIn(s, e).includes('y'));
    if (!edge) {
      const stuck = MIDDLE_EDGES.find((e) => !isPlaced(s, e));
      const focus = pieceStickers(coloursIn(s, stuck));
      face(SIDES[MIDDLE_EDGES.indexOf(stuck)], focus);
      step('middle-stuck', 'This edge is in the wrong place or turned the wrong way. Do the "go right" moves once to pop it out.', ALG.edgeRight, focus);
      continue;
    }
    const side = colourAt(s, edge, edge[1]);
    const top = colourAt(s, edge, 'U');
    const focus = [...pieceStickers(side + top), ...centreStickers(side, top)];
    step('middle-match', `This edge has no yellow. Turn the top until its side meets the {${side}} middle.`,
      turns('U', steps(SIDES, edge[1], faceOf(s, side))), focus);
    face(faceOf(s, side), focus);
    const right = faceOf(s, top) === 'R';
    step(right ? 'middle-right' : 'middle-left',
      `The top of the edge is {${top}}, and {${top}} is on the ${right ? 'right' : 'left'}. So this edge goes ${right ? 'right' : 'left'}.`,
      right ? ALG.edgeRight : ALG.edgeLeft, focus);
  }

  // 5. Yellow cross
  stage = 4;
  for (let n = 0; !STAGES[4].done(s); n++) {
    guard(n);
    const up = TOP_EDGES.filter((e) => colourAt(s, e, 'U') === 'y');
    const focus = [slot('U', 'U'), ...TOP_EDGES.map((e) => slot(e, 'U'))].map((i) => s[i]);
    if (up.length === 0) {
      step('cross-dot', 'Only a yellow dot on top. Do the cross moves once.', ALG.cross, focus);
    } else if (up.includes('UF') !== up.includes('UB')) {
      let k = 0;
      while (!['UL', 'UB'].every((e) => colourAt(apply(s, turns('U', k)), e, 'U') === 'y')) k++;
      step('cross-l-hold', 'Yellow makes an L. Turn the top until the L points to the back and the left.', turns('U', k), focus);
      step('cross-l', 'The L is at the back and left. Do the cross moves.', ALG.cross, focus);
    } else {
      step('cross-line-hold', 'Yellow makes a line. Turn the top until it runs from left to right.', turns('U', up.includes('UF') ? 1 : 0), focus);
      step('cross-line', 'The line runs left to right. Do the cross moves.', ALG.cross, focus);
    }
  }

  // 6. Yellow edges
  stage = 5;
  for (let n = 0; !STAGES[5].done(s); n++) {
    guard(n);
    const matching = (k) => TOP_EDGES.filter((e) => isPlaced(apply(s, turns('U', k)), e));
    const k = [0, 1, 3, 2].reduce((best, t) => (matching(t).length > matching(best).length ? t : best), 0);
    const focus = [...TOP_EDGES.flatMap((e) => pieceStickers(coloursIn(s, e))), ...centreStickers('g', 'o', 'b', 'r')];
    const all = matching(k).length === 4;
    step(all ? 'edges-finish' : 'edges-match',
      all ? 'Turn the top once more, and all four sides match.' : 'Turn the top until two sides match their middles.', turns('U', k), focus);
    if (all) continue;
    const good = matching(0);
    if (good.includes('UF') === good.includes('UB')) {
      step('edges-opposite', 'The two matching sides are across from each other. Do the edge moves once, then look again.', ALG.swapEdges, focus);
    } else {
      // Hold the matching pair at the back and the right.
      const front = SIDES.find((f, i) => !good.includes(`U${f}`) && !good.includes(`U${SIDES[(i + 1) % 4]}`));
      if (front !== 'F') {
        step('edges-hold', 'Turn the whole cube until the two matching sides are at the back and the right.', turns('y', steps(SIDES, front, 'F')), focus);
      }
      step('edges-swap', 'The back and right match. These moves swap the other two.', ALG.swapEdges, focus);
    }
  }

  // 7. Corners home
  stage = 6;
  for (let n = 0; !STAGES[6].done(s); n++) {
    guard(n);
    const focus = TOP_CORNERS.flatMap((c) => pieceStickers(coloursIn(s, c)));
    const good = TOP_CORNERS.find((c) => inHome(s, c));
    if (!good) {
      step('home-none', 'No corner is between its own three colours yet. Do the corner trip once.', ALG.cycleCorners, focus);
      continue;
    }
    const mine = coloursIn(s, good);
    const front = SIDES[TOP_CORNERS.indexOf(good)];
    if (front !== 'F') {
      step('home-hold', 'This corner is home, even if it is twisted. Turn the whole cube to put it at the front right.',
        turns('y', steps(SIDES, front, 'F')), pieceStickers(mine));
    }
    step('home-one', 'The front right corner stays. The other three swap places.', ALG.cycleCorners, focus);
  }

  // 8. Corner twist. Only the top turns between corners, never the whole cube.
  stage = 7;
  for (let n = 0; !STAGES[7].done(s); n++) {
    guard(n);
    const spun = [1, 2, 3].find((k) => isSolved(apply(s, turns('U', k))));
    if (spun) { step('twist-finish', 'Turn the top to finish the cube!', turns('U', spun)); continue; }
    const twisted = (k) => colourAt(apply(s, turns('U', k)), 'UFR', 'U') !== 'y';
    const k = [0, 1, 2, 3].find(twisted);
    if (k) {
      const next = apply(s, turns('U', k));
      step('twist-next', 'Turn only the top to bring the next twisted corner to the front right. Keep holding the cube the same way.',
        turns('U', k), pieceStickers(coloursIn(next, 'UFR')));
    }
    let count = 0;
    for (let t = s; colourAt(t, 'UFR', 'U') !== 'y'; count++) { guard(count); t = apply(t, ALG.twist); }
    step('twist-corner', `Repeat the twist moves ${count} times, until this corner is yellow on top. The rest looks messy. That is meant to happen!`,
      Array(count).fill(parse(ALG.twist)).flat(), pieceStickers(coloursIn(s, 'UFR')), { group: 4 });
  }
  return out;
}

// A cube that is ready for one stage: everything before it is done, that stage is not.
export function readyFor(stage, scrambled) {
  let s = scrambled;
  for (const st of solve(s)) {
    if (st.stage >= stage) break;
    s = apply(s, st.moves);
  }
  return STAGES[stage].done(s) ? null : s;
}
