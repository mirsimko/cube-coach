// Walks through a list of steps one turn at a time. Pure logic: the app does the
// animation and tells the player when a turn has finished.

import { applyMove, inverseMove, isSolved } from './cube.js';

export class Player {
  constructor(start, steps) {
    this.steps = steps;
    this.moves = steps.flatMap((step, index) => step.moves.map((move, k) => ({ move, index, k })));
    this.states = [start];
    for (const { move } of this.moves) this.states.push(applyMove(this.states.at(-1), move));
    this.position = 0;
    this.half = null; // set when a learner has done one quarter of a half turn
  }

  get atEnd() { return this.position === this.moves.length; }
  get state() {
    const s = this.states[this.position];
    return this.half ? applyMove(s, this.half) : s;
  }
  get current() { return this.moves[Math.min(this.position, this.moves.length - 1)]; }
  get step() { return this.steps[this.current.index]; }
  get expected() { return this.atEnd ? null : this.half ?? this.moves[this.position].move; }

  // The expected turn has been made.
  advance() {
    this.half = null;
    this.position++;
  }

  // Which turn takes us back, or null at the start. Call retreat() once it is done.
  get undo() {
    if (this.half) return inverseMove(this.half);
    return this.position ? inverseMove(this.moves[this.position - 1].move) : null;
  }
  retreat() {
    if (this.half) this.half = null;
    else this.position--;
  }

  // A learner turned the cube. 'done' and 'half' are right, 'wrong' must be taken back.
  judge(move) {
    const want = this.expected;
    if (!want) return 'wrong';
    if (move === want) return 'done';
    if (want.endsWith('2') && move[0] === want[0]) return 'half';
    return 'wrong';
  }
  acceptHalf(move) { this.half = move; }

  startOfStage(stage) {
    const index = this.steps.findIndex((s) => s.stage >= stage);
    return index < 0 ? this.moves.length : this.moves.findIndex((m) => m.index === index);
  }
  jump(position) {
    this.half = null;
    this.position = position;
  }

  get finishedCube() { return this.atEnd && isSolved(this.state); }
}

const WORDS = {
  R: ['Right side up', 'Right side down'],
  L: ['Left side down', 'Left side up'],
  U: ['Top to the left', 'Top to the right'],
  D: ['Bottom to the right', 'Bottom to the left'],
  F: ['Front, like a clock', 'Front, against the clock'],
  B: ['Back, over to the left', 'Back, over to the right'],
  x: ['Whole cube: tip it back', 'Whole cube: tip it forward'],
  y: ['Whole cube to the left', 'Whole cube to the right'],
  z: ['Whole cube: roll right', 'Whole cube: roll left'],
};
export function moveWords(move) {
  const [normal, prime] = WORDS[move[0]];
  if (move.endsWith("'")) return prime;
  return move.endsWith('2') ? `${normal}, twice` : normal;
}
