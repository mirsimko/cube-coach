// Small flat pictures of a cube, for lesson tiles. Drawn from a state, like the 3D cube.

import { NORMAL, STICKERS, STICKER_COLOUR } from './cube.js';

export function picture(state, show, below) {
  const shown = show && new Set(show);
  const flat = ([x, y, z]) => `${(0.866 * (x - z)).toFixed(2)},${((below ? -0.5 : 0.5) * (x + z) - y).toFixed(2)}`;
  const quads = STICKERS.map(({ pos, face }, i) => {
    if (!(below ? 'DFR' : 'UFR').includes(face)) return '';
    const n = NORMAL[face];
    const axis = n.findIndex((v) => v);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => {
      const v = pos.map((c, k) => c + n[k] * 0.5);
      v[(axis + 1) % 3] += p * 0.42;
      v[(axis + 2) % 3] += q * 0.42;
      return flat(v);
    });
    const id = state[i];
    return `<polygon class="${shown && !shown.has(id) ? 'off' : STICKER_COLOUR[id]}" points="${corners.join(' ')}"/>`;
  });
  const hull = below
    ? [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [1, -1, -1], [-1, -1, -1], [-1, -1, 1]]
    : [[-1, 1, 1], [-1, 1, -1], [1, 1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]];
  const outline = hull.map((v) => flat(v.map((c) => c * 1.52))).join(' ');
  return `<svg class="mini" viewBox="-2.9 -3.2 5.8 6.4" aria-hidden="true"><polygon class="body" points="${outline}"/>${quads.join('')}</svg>`;
}
