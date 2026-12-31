// Ties everything together: the panel, the modes and saved progress.

import { COLOUR_NAME, MOVES, applyMove, apply, inverseMove, isSolved, scramble, solved } from './cube.js';
import { STAGES, readyFor, solve } from './solver.js';
import { LESSONS, openPage } from './lessons.js';
import { Player, moveWords } from './player.js';
import { picture } from './picture.js';
import { CubeView } from './view.js';
import { CUES, GAMES, aloud } from './little.js';
import { hush, prepare, speak } from './voice.js';

const $ = (id) => document.getElementById(id);
const SPEEDS = {
  Slow: { turn: 750, gap: 450, read: 2600 },
  Medium: { turn: 420, gap: 160, read: 1500 },
  Fast: { turn: 170, gap: 15, read: 120 },
};

// ---- saved between visits, when the browser allows it ----

const KEY = 'cube-coach-1';
const saved = (() => {
  try {
    const data = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const real = Array.isArray(data.cube) && data.cube.length === 54 && data.cube.every(Number.isInteger) && new Set(data.cube).size === 54
      && data.cube.every((id) => id >= 0 && id < 54);
    if (!real) delete data.cube;
    if (!Array.isArray(data.done)) delete data.done;
    if (!Array.isArray(data.mix) || !data.mix.every((m) => MOVES[m])) delete data.mix;
    if (!Array.isArray(data.stars) || !data.stars.every((n) => Number.isInteger(n) && n >= 0)) delete data.stars;
    return data;
  } catch { return {}; }
})();
const mine = { cube: saved.cube ?? solved(), history: [], mix: saved.mix ?? null };
const done = new Set(saved.done ?? []);
let stars = GAMES.map((g, i) => Math.min(saved.stars?.[i] ?? 0, g.levels.length)); // rounds won in each game
let letters = saved.letters === true;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ cube: mine.cube, mix: mine.mix, done: [...done], letters, stars })); } catch { /* private browsing */ }
}

// ---- what is going on right now ----

let mode = 'play'; // play | guide | list | page | practice | little | game
let player = null;
let playing = false;
let speed = 'Medium';
let lesson = 0;
let page = 0;
let game = 0;
let helped = false; // a game shows its arrow after a wrong turn
let cue = ''; // the last moment that was read aloud
let run = 0; // goes up when the screen changes and running animations should give up
let tour = 0; // goes up when automatic playing starts or stops
let mixing = false;
let below = false;
let view;

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const chip = (c) => `<span class="chip ${c}">${COLOUR_NAME[c]}</span>`;
const rich = (text) => text.replaceAll('}/{', '} {').replace(/\{(\w)\}/g, (_, c) => chip(c));
const pretty = (move) => move.replace("'", '’');
const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5v14L6 12z"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  hand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11V4a1.7 1.7 0 0 1 3.4 0v5.5l5.2 1.1A3 3 0 0 1 20 13.7l-.7 4.6A4.3 4.3 0 0 1 15 22h-2.6a4.5 4.5 0 0 1-3.5-1.7L4.5 15a1.6 1.6 0 0 1 2.4-2.1z"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l10-7z"/></svg>',
};

function halt() {
  run++;
  tour++;
  playing = false;
  mixing = false;
  hush();
  view.stop();
}

let nudgeTimer;
function nudge(text) {
  $('nudge').textContent = text;
  $('nudge').classList.toggle('on', Boolean(text));
  clearTimeout(nudgeTimer);
  if (text) nudgeTimer = setTimeout(() => nudge(''), 3200);
}

// ---- free play ----

function playHtml() {
  const clean = isSolved(mine.cube);
  // The written turns only help while the cube still looks the way they leave it.
  const fresh = mine.mix && apply(solved(), mine.mix).join() === mine.cube.join();
  const pads = ['R', 'L', 'U', 'D', 'F', 'B'].map((f) => `<div>${[f, `${f}'`].map((m) => `<button type="button" data-turn="${m}" aria-label="${moveWords(m)}">${pretty(m)}</button>`).join('')}</div>`).join('');
  return `
    <h2>${mixing ? 'Mixing it up…' : clean ? 'Solved! Now mix it up.' : 'All mixed up. What next?'}</h2>
    <p>Swipe a layer to turn it. Drag beside the cube to look around.</p>
    <div class="big">
      <button type="button" data-act="scramble" class="${clean ? 'main' : ''}">Scramble</button>
      <button type="button" data-act="teach" class="${clean ? '' : 'main'}" ${clean ? 'disabled' : ''}>Teach me</button>
      <button type="button" data-act="watch" ${clean ? 'disabled' : ''}>Solve it for me</button>
    </div>
    <div class="row">
      <button type="button" data-act="undo" ${mine.history.length ? '' : 'disabled'}>Undo</button>
      <button type="button" data-act="fresh" ${clean && !mine.mix ? 'disabled' : ''}>Start with a solved cube</button>
    </div>
    <h3>Turn buttons</h3>
    <div class="pads">${pads}</div>
    ${fresh ? `<details><summary>Do the same scramble on a real cube</summary>
      <p>Start with a solved cube. Hold ${chip('y')} on top and ${chip('g')} in front, then do these turns. Now press “Teach me” and follow along.</p>
      <p class="tokens">${mine.mix.map((m) => `<span class="token">${pretty(m)}</span>`).join('')}</p></details>` : ''}`;
}

function showPlay() {
  halt();
  mode = 'play';
  player = null;
  below = false;
  view.setState(mine.cube);
  render();
}

async function mix() {
  halt();
  const my = run;
  mixing = true;
  mine.mix = scramble();
  mine.history = [];
  // Already count it as scrambled, so leaving halfway still fits the written turns.
  mine.cube = apply(solved(), mine.mix);
  save();
  view.setState(solved());
  render();
  for (const m of mine.mix) if (!(await view.turn(m, 95)) || my !== run) return;
  mixing = false;
  render();
}

let queue = Promise.resolve();
let waiting = 0;
function freeTurn(move) {
  if (mixing || waiting > 2) return;
  waiting++;
  const my = run;
  queue = queue.then(async () => {
    while (view.busy) await wait(16); // a swipe may still be finishing
    if (my === run && await view.turn(move, 200) && my === run) turned(move);
  }).finally(() => { waiting--; });
}

function turned(move) {
  if (mode !== 'play') return; // just trying things out in a lesson
  const was = isSolved(mine.cube);
  mine.cube = applyMove(mine.cube, move);
  mine.history.push(move);
  save();
  if (!was && isSolved(mine.cube)) view.celebrate();
  render();
}

async function undo() {
  const last = mine.history.at(-1);
  if (!last || view.busy || mixing) return;
  const my = run;
  if (!(await view.turn(inverseMove(last), 200)) || my !== run) return;
  mine.history.pop();
  mine.cube = applyMove(mine.cube, inverseMove(last));
  save();
  render();
}

// ---- step by step: solving, lesson pages and practice ----

function startGuide(auto) {
  halt();
  mode = 'guide';
  speed = auto ? 'Fast' : 'Medium';
  player = new Player(mine.cube, solve(mine.cube));
  beginPlayer();
  if (auto) play();
}

function startPractice() {
  halt();
  mode = 'practice';
  below = false;
  speed = 'Medium';
  const { stage } = LESSONS[lesson];
  let cube = null;
  while (!cube) cube = readyFor(stage, apply(solved(), scramble()));
  player = new Player(cube, solve(cube).filter((s) => s.stage === stage));
  beginPlayer();
}

function beginPlayer() {
  view.setState(player.state);
  render();
}

function showPage(index) {
  halt();
  mode = 'page';
  page = index;
  speed = 'Medium';
  const p = openPage(LESSONS[lesson].pages[page]);
  player = p.steps.length ? new Player(p.setup, p.steps) : null;
  if (LESSONS[lesson].stage === undefined && page === LESSONS[lesson].pages.length - 1) { done.add(lesson); save(); }
  below = Boolean(p.below);
  view.setState(p.setup);
  render();
}

function showList() {
  halt();
  mode = 'list';
  player = null;
  below = false;
  view.setState(solved());
  render();
}

async function stepOnce() {
  const my = run;
  const move = player?.expected;
  if (!move || view.busy) return false;
  view.point(null);
  if (!(await view.turn(move, SPEEDS[speed].turn)) || my !== run) return false;
  player.advance();
  moved();
  return true;
}

async function stepBack() {
  pause();
  const my = run;
  const move = player.undo;
  if (!move || view.busy) return;
  view.point(null);
  if (!(await view.turn(move, 260)) || my !== run) return;
  player.retreat();
  moved();
}

async function play() {
  const my = ++tour;
  playing = true;
  renderSteps();
  while (view.busy) await wait(30); // let a turn that is already going finish
  if (my !== tour) return;
  if (player.atEnd) { player.jump(0); view.setState(player.state); renderSteps(); }
  while (my === tour && !player.atEnd) {
    const { index } = player.current;
    if (!(await stepOnce()) || my !== tour || player.atEnd) break;
    await wait(player.current.index === index ? SPEEDS[speed].gap : SPEEDS[speed].read);
  }
  if (my === tour) pause();
}

// Stops after the turn that is going on now.
function pause() {
  if (!playing) return;
  playing = false;
  tour++;
  renderSteps();
}

// The player has moved on by one turn, or back.
function moved() {
  nudge('');
  if (mode === 'game') { gameMoved(); return; }
  if (mode === 'guide') { mine.cube = player.state; mine.history = []; save(); }
  if (player.atEnd && mode === 'practice') { done.add(lesson); save(); }
  if (player.atEnd && mode !== 'page') { playing = false; if (mode === 'guide') view.celebrate(); render(); } else renderSteps();
}

function guideHtml() {
  if (mode === 'practice') {
    return `<div class="title"><h2>Practice: ${LESSONS[lesson].title}</h2><button type="button" class="crumb" data-act="lesson">Stop here</button></div><div id="steps"></div>`;
  }
  return `<div class="stages" role="group" aria-label="Stages">${STAGES.map((s, i) => `<button type="button" data-stage="${i}"><i></i><span>${s.name}</span></button>`).join('')}</div>
    <div class="title"><h2 id="stage-name"></h2><button type="button" class="crumb" data-act="stop">Stop here</button></div><div id="steps"></div>`;
}

// What to do in this step, in words.
function sayHtml() {
  if (!player) return '';
  if (mode === 'game') return gameSay();
  if (player.atEnd && mode === 'guide') {
    return `<p class="say">The cube is solved! It took ${player.moves.filter((m) => !'xyz'.includes(m.move[0])).length} turns.</p>`;
  }
  if (player.atEnd && mode === 'practice') return '<p class="say">You did it! Want to try another cube?</p>';
  return `<p class="say">${rich(player.step.say)}</p>`;
}

// The turns of this step. A repeated pattern is shown once, with a round counter.
function turnsHtml() {
  const { step, current, atEnd } = player;
  const at = atEnd ? step.moves.length : current.k;
  const size = step.group ?? step.moves.length;
  const rounds = step.moves.length / size;
  const round = Math.min(Math.floor(at / size), rounds - 1);
  const tokens = step.moves.slice(round * size, (round + 1) * size).map((m, i) => {
    const n = round * size + i;
    const state = n < at ? 'past' : n === at ? 'now' : '';
    return `<span class="token ${state}" ${n === at ? 'aria-current="step"' : ''}>${pretty(m)}</span>`;
  }).join('');
  const next = player.expected;
  return `<div class="tokens">${tokens}${rounds > 1 ? `<span class="round">Round ${round + 1} of ${rounds}</span>` : ''}</div>
    <p class="next">${atEnd ? 'Done! Press play to see it again.' : `<b>${pretty(next)}</b> ${moveWords(next)}${{ y: '. Drag beside the cube.', x: '. Press Next.', z: '. Press Next.' }[next[0]] ?? ''}`}</p>`;
}

function controlsHtml() {
  if (!player) return '';
  if (mode === 'game') return gameControls();
  if (player.atEnd && mode === 'guide') {
    return '<div class="row"><button type="button" class="main" data-act="scramble">Scramble again</button><button type="button" data-act="stop">Back to free play</button></div>';
  }
  if (player.atEnd && mode === 'practice') {
    return '<div class="row"><button type="button" class="main" data-act="practice">Another cube</button><button type="button" data-act="lesson">Back to the lesson</button></div>';
  }
  return `${turnsHtml()}
    <div class="row transport">
      <button type="button" data-act="back" ${player.undo ? '' : 'disabled'}>${ICON.back}Back</button>
      <button type="button" data-act="${playing ? 'pause' : 'play'}" class="main">${playing ? `${ICON.pause}Pause` : `${ICON.play}Play`}</button>
      <button type="button" data-act="next" ${player.atEnd ? 'disabled' : ''}>Next${ICON.next}</button>
      <button type="button" data-act="speed" class="speed"><small>Speed</small> ${speed}</button>
    </div>`;
}

// Redrawing replaces the buttons. Give the focus back to the same one.
function keepFocus(box) {
  const active = document.activeElement;
  if (!box.contains(active) || !active.dataset) return () => {};
  const [name, value] = Object.entries(active.dataset)[0] ?? [];
  const same = { play: 'pause', pause: 'play' }[value] ?? value;
  return () => name && [...box.querySelectorAll(`[data-${name}]`)].find((b) => [value, same].includes(b.dataset[name]))?.focus({ preventScroll: true });
}

function renderSteps() {
  const el = $('steps');
  if (el) el.innerHTML = sayHtml();
  const refocus = keepFocus($('controls'));
  $('controls').innerHTML = controlsHtml();
  $('controls').hidden = !player;
  refocus();
  if (mode === 'guide') {
    const now = player.atEnd ? STAGES.length : player.step.stage;
    $('stage-name').textContent = player.atEnd ? 'Solved!' : STAGES[now].name;
    document.querySelectorAll('[data-stage]').forEach((b, i) => {
      b.className = i < now ? 'past' : i === now ? 'now' : '';
      b.toggleAttribute('aria-current', i === now);
    });
  }
  const p = mode === 'page' ? LESSONS[lesson].pages[page] : null;
  const live = player && !player.atEnd && !mixing;
  const show = mode === 'game' ? GAMES[game].show : p?.show;
  view.setMarks({ show, focus: live ? player.step.focus : null });
  look();
  const hidden = mode === 'game' ? player.step.auto || !(player.arrow || helped) : playing && speed === 'Fast';
  view.point(live && !hidden ? player.expected : null);
}

// Left-hand steps are easier to see from the left.
function look() {
  const moves = player && !player.atEnd ? player.step.moves : [];
  const left = moves.some((m) => m[0] === 'L') && !moves.some((m) => m[0] === 'R');
  view.lookFrom(below ? 'below' : left ? 'left' : 'right');
  $('below').setAttribute('aria-pressed', String(below));
}

// ---- lessons ----

const tile = (attr, svg, name, extra = '') => `<button type="button" class="tile ${extra}" ${attr}>${svg}<span>${name}</span></button>`;

function listHtml() {
  return `<h2>Learn the steps</h2>
    <p>Ten short lessons. Start at the top, or pick the one that looks like your cube.</p>
    <div class="tiles">${LESSONS.map((l, i) => {
    const p = l.pages[0];
    return tile(`data-lesson="${i}"`, picture(p.setup, p.show, p.below), l.title, done.has(i) ? 'done' : '');
  }).join('')}</div>`;
}

function pageHtml() {
  const l = LESSONS[lesson];
  const p = l.pages[page];
  const last = page === l.pages.length - 1;
  return `<div class="title"><h2>${l.title}</h2><button type="button" class="crumb" data-act="list">All lessons</button></div>
    ${l.stage === undefined ? '' : '<p class="hint">Which picture looks like your cube?</p>'}
    <div class="strip">${l.pages.map((q, i) => {
    openPage(q);
    return tile(`data-page="${i}" aria-pressed="${i === page}"`, picture(q.setup, q.show, q.below), q.title);
  }).join('')}</div>
    <h3>${p.title}</h3>
    <p>${rich(p.text)}</p>
    ${p.why ? `<details><summary>Why does this work?</summary><p>${rich(p.why)}</p></details>` : ''}
    ${p.pad ? `<div class="pads">${['R', 'L', 'U', 'D', 'F', 'B'].map((f) => `<div>${[f, `${f}'`].map((m) => `<button type="button" data-turn="${m}" aria-label="${moveWords(m)}">${pretty(m)}</button>`).join('')}</div>`).join('')}</div>` : ''}
    <div id="steps"></div>
    <div class="row onward">
      ${last ? '' : '<button type="button" data-act="next-page">Next page</button>'}
      ${l.stage === undefined ? '' : '<button type="button" data-act="practice">Practise on a mixed cube</button>'}
      ${last && lesson < LESSONS.length - 1 ? '<button type="button" data-act="next-lesson">Next lesson</button>' : ''}
    </div>`;
}

// ---- games for little ones ----

const starsHtml = (i) => `<span class="stars" role="img" aria-label="${stars[i]} of ${GAMES[i].levels.length} stars">${GAMES[i].levels.map((_, n) => `<i class="${n < stars[i] ? 'won' : ''}">★</i>`).join('')}</span>`;

function littleHtml() {
  return `<h2>Little ones</h2>
    <p>Pick a picture and listen.</p>
    <div class="games">${GAMES.map((g, i) => tile(`data-game="${i}"`, picture(g.tile, g.show, g.below), g.title + starsHtml(i))).join('')}</div>
    <details><summary>For grown-ups</summary>
      <p>These games are for about age four, with you sitting next to them. Turn the sound on. A wrong turn goes back by itself, and “Show me” does a turn for them.</p>
      <p>“Flower” and “Plant it” are the first two steps of really solving a cube. “Dance” is the four turns that solve the next step. A whole cube is a lot for most four-year-olds, so let them make the flower on a real cube, and finish the rest together with “Teach me”.</p>
      <p>Stop while it is still fun. When all four games are easy, carry on with “White corners” in Learn.</p>
      <button type="button" data-act="no-stars" ${stars.some(Boolean) ? '' : 'disabled'}>Start the stars again</button></details>`;
}

function showLittle() {
  halt();
  mode = 'little';
  player = null;
  below = false;
  view.setState(solved());
  render();
}

async function startGame(index) {
  halt();
  const my = run;
  mode = 'game';
  game = index;
  speed = 'Slow';
  below = false;
  helped = false;
  const { round, levels } = GAMES[game];
  const { arrow, size } = levels[Math.min(stars[game], levels.length - 1)];
  const { setup, steps, intro } = round(size, Math.random);
  player = new Player(setup, steps);
  player.arrow = arrow;
  mixing = Boolean(intro);
  view.setState(intro ? intro.from : setup);
  render();
  prepare([...steps.flatMap((s) => [s.say, s.alone ?? s.say]), GAMES[game].won, ...Object.values(CUES)].map(aloud));
  if (!intro) return;
  await wait(900);
  for (const m of intro.moves) if (my !== run || !(await view.turn(m, intro.moves.length > 3 ? 220 : 600))) return;
  if (my !== run) return;
  mixing = false;
  renderSteps();
}

// What the voice says now.
function gameLine() {
  if (mixing) return CUES.watch;
  if (player.atEnd) return GAMES[game].won;
  if (player.half) return CUES.more;
  return (!player.arrow && !helped && player.step.alone) || player.step.say;
}

function gameHtml() {
  return `<div class="title">${starsHtml(game)}<button type="button" class="crumb" data-act="little">All games</button></div><div id="steps"></div>`;
}

function gameSay() {
  const now = [run, player.position, player.half, mixing].join();
  if (now !== cue) { cue = now; speak(aloud(gameLine())); }
  const { beat } = player.step;
  const beats = beat === undefined ? '' : `<div class="beats" aria-hidden="true">${['↑', '←', '↓', '→'].map((a, i) => `<span class="${!mixing && !player.atEnd && i === beat ? 'now' : ''}">${a}</span>`).join('')}</div>`;
  return `<p class="say">${rich(gameLine())}</p>${beats}`;
}

function gameControls() {
  if (player.atEnd) return `<div class="row"><button type="button" class="main" data-act="again">${ICON.play}Again!</button></div>`;
  return `<div class="row"><button type="button" data-act="say">${ICON.sound}Say it</button>
    <button type="button" data-act="next" ${mixing || player.step.auto ? 'disabled' : ''}>${ICON.hand}Show me</button></div>`;
}

async function gameMoved() {
  const my = run;
  helped = false;
  if (player.atEnd) {
    const { levels } = GAMES[game];
    stars[game] = Math.min(stars[game] + 1, levels.length);
    save();
    view.celebrate();
    render();
    return;
  }
  renderSteps();
  if (!player.step.auto) return;
  await wait(700);
  if (my !== run || !(await view.turn(player.expected, 700)) || my !== run) return;
  player.advance();
  gameMoved();
}

// ---- drawing the panel ----

function render() {
  const html = { play: playHtml, guide: guideHtml, practice: guideHtml, list: listHtml, page: pageHtml, little: littleHtml, game: gameHtml }[mode]();
  const content = $('content');
  const screen = `${mode}${lesson}${page}`;
  const strip = content.querySelector('.strip')?.scrollLeft ?? 0;
  const top = content.dataset.screen === screen ? content.scrollTop : 0;
  const open = content.dataset.screen === screen && content.querySelector('details')?.open;
  const refocus = keepFocus(content);
  content.innerHTML = html;
  refocus();
  content.dataset.screen = screen;
  content.scrollTop = top;
  if (open) content.querySelector('details')?.setAttribute('open', '');
  const row = content.querySelector('.strip');
  if (row) {
    row.scrollLeft = strip;
    const chosen = row.children[page];
    if (chosen.offsetLeft < row.scrollLeft || chosen.offsetLeft + chosen.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = chosen.offsetLeft - 16;
  }
  document.body.dataset.mode = mode;
  view.steady = mode === 'game';
  view.setLetters(letters && mode !== 'game');
  const learning = ['list', 'page', 'practice'].includes(mode);
  const little = ['little', 'game'].includes(mode);
  $('tab-play').setAttribute('aria-pressed', String(!learning && !little));
  $('tab-little').setAttribute('aria-pressed', String(little));
  $('tab-learn').setAttribute('aria-pressed', String(learning));
  renderSteps();
}

// ---- buttons and swipes ----

const ACTIONS = {
  scramble: () => { if (mode !== 'play') showPlay(); mix(); },
  teach: () => startGuide(false),
  watch: () => startGuide(true),
  stop: showPlay,
  undo,
  fresh: () => { halt(); Object.assign(mine, { cube: solved(), history: [], mix: null }); save(); showPlay(); },
  play,
  pause,
  next: () => { pause(); stepOnce(); },
  back: stepBack,
  list: showList,
  lesson: () => showPage(page),
  practice: startPractice,
  speed: () => {
    const names = Object.keys(SPEEDS);
    speed = names[(names.indexOf(speed) + 1) % names.length];
    renderSteps();
  },
  'next-page': () => showPage(page + 1),
  'next-lesson': () => { lesson++; showPage(0); },
  little: showLittle,
  again: () => startGame(game),
  say: () => speak(aloud(gameLine())),
  'no-stars': () => { stars = stars.map(() => 0); save(); render(); },
};

document.querySelector('.panel').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { act, turn, stage, lesson: l, page: p, game: g } = b.dataset;
  if (act) ACTIONS[act]();
  else if (turn) freeTurn(turn);
  else if (g) startGame(Number(g));
  else if (l) { lesson = Number(l); showPage(0); } else if (p) showPage(Number(p));
  else if (stage) {
    halt();
    player.jump(player.startOfStage(Number(stage)));
    view.setState(player.state);
    moved();
  }
});

function onSwipe(move) {
  if (mixing) return false;
  if (mode === 'play') return true;
  if (!player) return mode === 'list' || mode === 'little' || Boolean(LESSONS[lesson].pages[page].pad);
  pause();
  if (player.atEnd) return false;
  if (mode === 'game' && player.step.auto) return false;
  if (player.judge(move) !== 'wrong') return true;
  if (mode === 'game') {
    helped = true;
    renderSteps();
    speak(CUES.wrong);
    return false;
  }
  nudge(`Not that one. Try ${pretty(player.expected)}: ${moveWords(player.expected).toLowerCase()}.`);
  return false;
}
// Dragging beside the cube far enough can turn the whole cube. In a guided step
// that only counts when it is the next turn. Otherwise it is just a look around.
function onLook(move) {
  if (mixing || playing || mode === 'game') return false;
  if (player) return player.judge(move) !== 'wrong';
  return mode === 'play' || mode === 'list' || mode === 'little';
}
function onSwiped(move) {
  if (!player) { turned(move); return; }
  if (player.judge(move) === 'half') player.acceptHalf(move);
  else player.advance();
  moved();
}

function start() {
  try {
    view = new CubeView($('cube'), { onSwipe, onLook, onSwiped });
  } catch (error) {
    console.error(error);
    window.cubeFailed('This browser cannot show the 3D cube. Try the newest Safari or Chrome.');
    return;
  }
  window.cubeReady = true;
  $('tab-play').addEventListener('click', showPlay);
  $('tab-learn').addEventListener('click', showList);
  $('tab-little').addEventListener('click', showLittle);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
  $('below').addEventListener('click', () => { below = !below; look(); });
  $('letters').addEventListener('click', () => {
    letters = !letters;
    $('letters').setAttribute('aria-pressed', String(letters));
    view.setLetters(letters);
    save();
  });
  $('letters').setAttribute('aria-pressed', String(letters));
  view.setLetters(letters);
  showPlay();
}
start();
