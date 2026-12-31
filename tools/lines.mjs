// Every line the games can say, found by playing many rounds.
//   node tools/lines.mjs    prints them as JSON for tools/record.py
import { CUES, GAMES, aloud } from '../js/little.js';
import { fileName } from '../js/voice.js';
import { seeded } from '../test/random.js';

export function lines() {
  const all = new Set([...Object.values(CUES), ...GAMES.map((g) => g.won)]);
  for (const g of GAMES) for (const { size } of g.levels) for (let seed = 1; seed <= 100; seed++) {
    for (const { say, alone } of g.round(size, seeded(seed)).steps) { all.add(say); if (alone) all.add(alone); }
  }
  return [...all].map(aloud).map((text) => ({ text, file: fileName(text) }));
}

if (process.argv[1] === import.meta.filename) console.log(JSON.stringify(lines(), null, 1));
