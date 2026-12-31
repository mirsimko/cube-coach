# Cube Coach

An interactive 3D Rubik's cube that teaches the beginner's method, made for an iPad and an Android phone.

- **Play:** swipe layers, scramble, undo. "Teach me" explains the solution turn by turn. "Solve it for me" plays it.
- **Learn:** ten short lessons with pictures of each case, then practice on cubes that are ready for that stage.
- **Little ones:** four spoken games for children of about four who can’t read yet. They cover the first two steps and the corner moves.
- **Real cube:** after a scramble, open "Do the same scramble on a real cube" and follow along by hand.

The solver uses the same method as the lessons, so every turn has a reason. It is not the shortest solution: expect about 180 turns.

## Run it

```bash
npm run dev    # http://localhost:5178
npm test       # needs Node 22 or newer, no install step
```

There is no build step and nothing to install. three.js r187 is included in `vendor/`.

## Where things are

| File | What it does |
|---|---|
| `js/cube.js` | The cube and the only move table |
| `js/solver.js` | Solves in eight stages and explains each step |
| `js/lessons.js` | Lesson text, cases and starting cubes |
| `js/little.js` | The games for little ones: rounds, levels and what the voice says |
| `js/voice.js` | Plays the recorded lines in `audio/` |
| `js/player.js` | Steps forward and back, checks the learner's turns |
| `js/view.js` | 3D drawing, arrows and touch |
| `js/picture.js` | Small cube pictures for the lesson tiles |
| `js/app.js` | Screens and buttons |

## The voice

The games speak with recordings of [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), voice `af_heart`. After changing a spoken line, record again and delete the clips that `npm test` calls left over:

```bash
uv run tools/record.py MODELS    # the folder with kokoro-v1.0.onnx and voices-v1.0.bin
```

The script runs on your own computer and checks each clip with speech recognition. `--voice` picks another voice.

[docs/plan.md](docs/plan.md) explains why it works this way.
