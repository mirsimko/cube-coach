# Plan and decisions

Drawn up from four independent proposals (Opus 5.6, Opus 5.5, Fable 5.2, GPT-6.3 Astra) on 31 December 2026.

## Teaching method

Yellow stays on top from start to finish, so left and right never swap in the middle of a lesson.

| Stage | Turns to remember |
|---|---|
| Daisy | none, worked out case by case |
| White cross | match, then `F2` |
| White corners | `R U R' U'`, one, three or five times |
| Middle layer | right `U R U' R' U' F' U F`, left `U' L' U L U F U' F'` |
| Yellow cross | `F R U R' U' F'` |
| Yellow edges | `R U R' U R U2 R' U` |
| Corners home | `U R U' L' U R' U' L` |
| Corner twist | `R' D' R D`, two or four times, turning only the top in between |

## Decisions

- **The solver follows the lessons.** A computer solution needs about 20 turns, but nobody could explain them to a child.
- **One move table.** The state, solver and animation share it. The view repaints from the state after every turn, so the two cannot drift apart.
- **Whole-cube turns are real moves.** Looking around in a lesson springs back, so "right" always means right.
- **A wrong turn is taken back with a hint.** Working out a new solution in the middle of a step is unsafe, because the last stage breaks finished layers on purpose.
- **Finished stages are skipped.** Without this a solved cube would be taken apart for the daisy.
- **Swipes and buttons both work.** Small fingers can use either.
- **Plain modules, no build step.** The files that are edited are the files that are published.

## Left out for now

- Typing in the colours of a real scrambled cube
- Working offline, which needs hosting that allows a service worker
- Reading the steps aloud
