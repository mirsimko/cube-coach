// Replays a solution and checks that every instruction is true of the cube.
import assert from 'node:assert/strict';
import { STICKER_COLOUR, apply, centre, colourAt, coloursIn, findPiece, isPlaced, isSolved } from '../js/cube.js';
import { STAGES, solve } from '../js/solver.js';

const TOP = ['UF', 'UR', 'UB', 'UL'];

// What each instruction promises about the cube, before and after its moves.
export const PROMISE = {
  'yellow-up': (_, b) => centre(b, 'U') === 'y',
  'daisy-middle': (a, b, f) => !/[UD]/.test(findPiece(a, f).where) && findPiece(b, f).at.w === 'U',
  'daisy-under': (a, b, f) => findPiece(a, f).at.w === 'D' && findPiece(b, f).at.w === 'U',
  'daisy-flipped': (a, b, f) => !'UD'.includes(findPiece(a, f).at.w) && /[UD]/.test(findPiece(a, f).where) && findPiece(b, f).at.w === 'U',
  'cross-match': (_, b) => TOP.some((e) => colourAt(b, e, 'U') === 'w' && colourAt(b, e, e[1]) === centre(b, e[1])),
  'cross-drop': (a, b) => colourAt(a, 'UF', 'F') === centre(a, 'F') && isPlaced(b, 'DF'),
  'corner-above': (a, b) => coloursIn(b, 'UFR') === ['w', centre(b, 'F'), centre(b, 'R')].sort().join(''),
  'corner-right': (a, b) => colourAt(a, 'UFR', 'R') === 'w' && isPlaced(b, 'DFR'),
  'corner-front': (a, b) => colourAt(a, 'UFR', 'F') === 'w' && isPlaced(b, 'DFR'),
  'corner-up': (a, b) => colourAt(a, 'UFR', 'U') === 'w' && isPlaced(b, 'DFR'),
  'corner-stuck': (a) => coloursIn(a, 'DFR').includes('w') && !isPlaced(a, 'DFR'),
  'middle-match': (_, b) => TOP.some((e) => !coloursIn(b, e).includes('y') && colourAt(b, e, e[1]) === centre(b, e[1])),
  'middle-right': (a, b) => colourAt(a, 'UF', 'U') === centre(a, 'R') && isPlaced(b, 'FR'),
  'middle-left': (a, b) => colourAt(a, 'UF', 'U') === centre(a, 'L') && isPlaced(b, 'FL'),
  'middle-stuck': (a) => !coloursIn(a, 'FR').includes('y') && !isPlaced(a, 'FR'),
  'cross-dot': (a) => TOP.every((e) => colourAt(a, e, 'U') !== 'y'),
  'cross-l': (a) => TOP.filter((e) => colourAt(a, e, 'U') === 'y').join() === 'UB,UL',
  'cross-line': (a, b) => TOP.filter((e) => colourAt(a, e, 'U') === 'y').join() === 'UR,UL' && STAGES[4].done(b),
  'edges-swap': (a, b) => isPlaced(a, 'UB') && isPlaced(a, 'UR') && isPlaced(b, 'UB') && isPlaced(b, 'UR')
    && coloursIn(a, 'UF') === coloursIn(b, 'UL') && coloursIn(a, 'UL') === coloursIn(b, 'UF'),
  'edges-opposite': (a) => isPlaced(a, 'UF') === isPlaced(a, 'UB'),
  'edges-finish': (_, b) => STAGES[5].done(b),
  'home-one': (a, b) => coloursIn(a, 'UFR') === coloursIn(b, 'UFR') && ['UFL', 'UBL', 'UBR'].every((c) => coloursIn(a, c) !== coloursIn(b, c)),
  'twist-corner': (a, b) => colourAt(a, 'UFR', 'U') !== 'y' && colourAt(b, 'UFR', 'U') === 'y',
  'twist-finish': (_, b) => isSolved(b),
};

export function check(start, label) {
  let s = start;
  const plan = solve(start);
  plan.forEach((step, i) => {
    const before = s;
    s = apply(s, step.moves);
    const where = `${label}, step ${i} ${step.id}`;
    const promise = PROMISE[step.id];
    const piece = step.focus.slice(0, 2).map((id) => STICKER_COLOUR[id]).join('');
    if (promise) assert.ok(promise(before, s, piece), `${where}: the instruction is not true`);
    // Finished stages stay finished. Only the last stage may break things on the way.
    if (step.stage > 0 && step.stage < 7) for (let k = 1; k < step.stage; k++) assert.ok(STAGES[k].done(s), `${where} broke ${STAGES[k].name}`);
    if (step.stage === 7) assert.ok(!step.moves.some((m) => 'xyz'.includes(m[0])), `${where}: the cube must not be turned here`);
    if (plan[i + 1]?.stage !== step.stage) assert.ok(STAGES[step.stage].done(s), `${where}: stage ended early`);
  });
  assert.ok(isSolved(s), `${label} is not solved`);
  return plan;
}
