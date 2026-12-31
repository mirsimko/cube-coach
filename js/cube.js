// The cube itself: 54 stickers and one move table. No DOM, no 3D.
// x points right, y up, z towards the person holding the cube.
//
// A state is an array of 54 numbers: state[slot] = id of the sticker sitting in
// that slot. In a solved cube every sticker is in its own slot, so state[i] === i.

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
export const NORMAL = {
  U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
};

// How we hold a solved cube: yellow on top, green in front.
export const HOME_COLOUR = { U: 'y', R: 'o', F: 'g', D: 'w', L: 'r', B: 'b' };
export const COLOUR_NAME = { y: 'yellow', o: 'orange', g: 'green', w: 'white', r: 'red', b: 'blue' };

export const STICKERS = [];
for (const face of FACES) {
  const axis = NORMAL[face].findIndex((v) => v !== 0);
  for (let a = 1; a >= -1; a--) {
    for (let b = -1; b <= 1; b++) {
      const pos = [0, 0, 0];
      pos[axis] = NORMAL[face][axis];
      pos[(axis + 1) % 3] = a;
      pos[(axis + 2) % 3] = b;
      STICKERS.push({ pos, face });
    }
  }
}

const key = (pos, face) => `${pos.join()}${face}`;
const SLOT_AT = new Map(STICKERS.map((s, i) => [key(s.pos, s.face), i]));
export const STICKER_COLOUR = STICKERS.map((s) => HOME_COLOUR[s.face]);

// The only definition of a move. The state, the solver and the 3D view all read it.
// `quarters` are right-handed quarter turns around the positive axis.
const BASE = {
  U: { axis: 1, layers: [1], quarters: -1 },
  R: { axis: 0, layers: [1], quarters: -1 },
  F: { axis: 2, layers: [1], quarters: -1 },
  D: { axis: 1, layers: [-1], quarters: 1 },
  L: { axis: 0, layers: [-1], quarters: 1 },
  B: { axis: 2, layers: [-1], quarters: 1 },
  M: { axis: 0, layers: [0], quarters: 1 },
  E: { axis: 1, layers: [0], quarters: 1 },
  S: { axis: 2, layers: [0], quarters: -1 },
  x: { axis: 0, layers: [-1, 0, 1], quarters: -1 },
  y: { axis: 1, layers: [-1, 0, 1], quarters: -1 },
  z: { axis: 2, layers: [-1, 0, 1], quarters: -1 },
};
const SUFFIX = { '': 1, "'": -1, 2: 2 };

export function rotate(v, axis, quarters) {
  let out = [...v];
  const b = (axis + 1) % 3;
  const c = (axis + 2) % 3;
  for (let n = ((quarters % 4) + 4) % 4; n > 0; n--) {
    const next = [...out];
    next[b] = -out[c] || 0;
    next[c] = out[b];
    out = next;
  }
  return out;
}

export const MOVES = {};
for (const [letter, base] of Object.entries(BASE)) {
  for (const [suffix, times] of Object.entries(SUFFIX)) {
    const quarters = base.quarters * times;
    const target = STICKERS.map(({ pos, face }, i) => {
      if (!base.layers.includes(pos[base.axis])) return i;
      const normal = rotate(NORMAL[face], base.axis, quarters);
      const toFace = FACES.find((f) => NORMAL[f].every((v, k) => v === normal[k]));
      return SLOT_AT.get(key(rotate(pos, base.axis, quarters), toFace));
    });
    MOVES[letter + suffix] = { axis: base.axis, layers: base.layers, quarters, target };
  }
}

export const solved = () => STICKERS.map((_, i) => i);

export function parse(text) {
  const moves = text.trim().split(/\s+/).filter(Boolean);
  for (const m of moves) if (!MOVES[m]) throw new Error(`Unknown move: ${m}`);
  return moves;
}

export function applyMove(state, move) {
  const { target } = MOVES[move];
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[target[i]] = state[i];
  return out;
}

export function apply(state, moves) {
  return (typeof moves === 'string' ? parse(moves) : moves).reduce(applyMove, state);
}

export const inverseMove = (m) => (m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`);
export const invert = (moves) => (typeof moves === 'string' ? parse(moves) : moves).map(inverseMove).reverse();

// The move that turns one layer (or, with layer null, the whole cube) by some quarters.
export function moveFor(axis, layer, quarters) {
  const n = ((quarters % 4) + 4) % 4;
  if (n === 0) return null;
  return Object.keys(MOVES).find((name) => {
    const m = MOVES[name];
    const sameLayer = layer === null ? m.layers.length === 3 : m.layers.length === 1 && m.layers[0] === layer;
    return m.axis === axis && sameLayer && ((m.quarters % 4) + 4) % 4 === n;
  });
}

// A slot is written with its faces, e.g. 'UF' or 'DFR'. slot(where, face) is one sticker of it.
const slotCache = new Map();
export function slot(where, face) {
  let found = slotCache.get(where + face);
  if (found === undefined) {
    const pos = [0, 0, 0];
    for (const f of where) NORMAL[f].forEach((v, k) => { pos[k] += v; });
    found = SLOT_AT.get(key(pos, face));
    slotCache.set(where + face, found);
  }
  return found;
}
export const colourAt = (state, where, face) => STICKER_COLOUR[state[slot(where, face)]];
export const centre = (state, face) => colourAt(state, face, face);
export const faceOf = (state, colour) => FACES.find((f) => centre(state, f) === colour);

export const EDGES = ['UF', 'UR', 'UB', 'UL', 'FR', 'BR', 'BL', 'FL', 'DF', 'DR', 'DB', 'DL'];
export const CORNERS = ['UFR', 'UBR', 'UBL', 'UFL', 'DFR', 'DBR', 'DBL', 'DFL'];
const PLACES = [...FACES, ...EDGES, ...CORNERS];

const sorted = (letters) => [...letters].sort().join('');
export const coloursIn = (state, where) => sorted([...where].map((f) => colourAt(state, where, f)));

// Find a piece by its colours, e.g. 'wg'. `at.w` is the face its white sticker is on.
export function findPiece(state, colours) {
  const want = sorted(colours);
  const where = PLACES.find((p) => p.length === colours.length && coloursIn(state, p) === want);
  const at = {};
  for (const f of where) at[colourAt(state, where, f)] = f;
  return { where, at };
}

// Sticker ids of a piece, so the view can highlight it wherever it goes.
const home = solved();
export function pieceStickers(colours) {
  const { where } = findPiece(home, colours);
  return [...where].map((f) => slot(where, f));
}

export const isPlaced = (state, where) => [...where].every((f) => colourAt(state, where, f) === centre(state, f));
export const isSolved = (state) => STICKERS.every(({ face }, i) => STICKER_COLOUR[state[i]] === centre(state, face));

const OPPOSITE = { U: 'D', D: 'U', L: 'R', R: 'L', F: 'B', B: 'F' };
export function scramble(length = 25, random = Math.random) {
  const moves = [];
  while (moves.length < length) {
    const face = FACES[Math.floor(random() * 6)];
    const last = moves.at(-1)?.[0];
    if (face === last || (face === OPPOSITE[last] && face === moves.at(-2)?.[0])) continue;
    moves.push(face + ['', "'", '2'][Math.floor(random() * 3)]);
  }
  return moves;
}
