// Did she make the right turn? She holds the cube with the front facing her, so
// the camera sees the back. Row and column turns all change the back, so we
// compare it with what it should look like after the turn, before it, and after
// other turns. If she shows the front instead, that counts too.

import { EASY_MOVES, applyMove, inverse } from './cube.js';
import { mismatch } from './colours.js';

const START = { U: 0, R: 4, F: 8, D: 12, L: 16, B: 20 };
const side = (state, face) => [...state.slice(START[face], START[face] + 4)].map(Number);

const CLOSE = 0.085; // how near the colours must be
const CLEAR = 0.012; // how much better than any other explanation

/**
 * colours: four [r, g, b] squares from the camera. shifts: colour corrections
 * from the scan. Returns 'yes', 'same' (not turned yet), { wrong: move },
 * 'maybe' (it looks right, but so does something else, as when only yellow and
 * white swap in a bright picture), or null when it can't tell.
 */
export function judge(before, move, colours, shifts) {
  const known = new Map();
  const off = (state, face) => {
    const want = side(state, face), id = want.join('');
    if (!known.has(id)) known.set(id, mismatch(colours, want, shifts));
    return known.get(id);
  };
  const either = (state) => Math.min(off(state, 'B'), off(state, 'F'));

  // From the front, the backwards turn can look just like the right turn from the
  // back, so compare the two from the same place.
  const after = applyMove(before, move);
  const from = off(after, 'B') <= off(after, 'F') ? 'B' : 'F';
  const right = off(after, from);
  const same = either(before);
  const wrong = EASY_MOVES.filter((m) => m !== move)
    .map((m) => ({ m, off: off(applyMove(before, m), 'B') }))
    .sort((a, b) => a.off - b.off);
  const reverse = off(applyMove(before, inverse(move)), from);

  if (right < CLOSE && right + CLEAR < Math.min(same, reverse) && right <= wrong[0].off) return 'yes';
  if (same < CLOSE && same + CLEAR < Math.min(right, wrong[0].off)) return 'same';
  if (right < CLOSE && right - CLEAR <= Math.min(same, reverse, wrong[0].off)) return 'maybe';
  // Turning one row one way can look like turning the other row the other way
  // from behind, so only name a wrong turn when nothing else comes close.
  if (wrong[0].off < CLOSE && wrong[0].off + CLEAR < Math.min(right, same, wrong[1].off)) return { wrong: wrong[0].m };
  return null;
}
