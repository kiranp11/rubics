// Turning camera colours into a real cube.
//
// Only four sides are scanned. Each of the eight corner pieces shows on two of
// them, and two colours (in order) identify a piece, so the top and bottom can
// be worked out. All 16 squares are matched together: we look for the possible
// cube that is closest to what the camera saw. That settles most red/orange
// and white/yellow doubts without asking.

import { faceletAt } from './cube.js';

export const COLOURS = [
  { name: 'white', css: '#ffffff' },
  { name: 'red', css: '#d0142c' },
  { name: 'green', css: '#12a150' },
  { name: 'yellow', css: '#ffdd1f' },
  { name: 'orange', css: '#ff7a14' },
  { name: 'blue', css: '#1557c9' },
];

// How the six colours look through a webcam: cubes with stickers, brighter
// all-plastic cubes, and pictures that are too bright, where yellow turns nearly
// white and orange turns pale yellow. The bright ones come from a real camera.
const USUAL = [
  [[215, 218, 222], [180, 28, 38], [25, 150, 75], [222, 208, 50], [240, 110, 35], [22, 80, 175]],
  [[232, 235, 236], [214, 48, 58], [50, 190, 100], [228, 224, 70], [250, 138, 56], [45, 125, 215]],
];
const BRIGHT = [
  [[250, 247, 250], [250, 30, 50], [95, 208, 130], [254, 250, 200], [254, 180, 35], [1, 140, 248]],
  [[253, 250, 254], [254, 75, 95], [128, 228, 162], [255, 251, 233], [254, 212, 110], [8, 163, 254]],
  [[254, 251, 255], [255, 140, 145], [160, 245, 190], [255, 252, 244], [254, 246, 148], [60, 186, 254]],
];
// Plain, yellowish and bluish room light, then a warm lamp, and dim light from
// warm to plain.
const LIGHTS = [[1, 1, 1], [1.08, 1, 0.8], [0.85, 0.98, 1.1], [1.1, 0.95, 0.55], [0.72, 0.62, 0.42], [0.6, 0.58, 0.55], [0.45, 0.38, 0.25]];

export function toLab([r, g, b]) {
  const lin = (v) => {
    v = Math.min(255, Math.max(0, v)) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7821717662 * m - 0.808675766 * s,
  ];
}

// Stretch weak colours apart, so that white and nearly-white yellow differ clearly.
const STRETCH = 0.7;
function stretch([l, a, b]) {
  const c = Math.hypot(a, b);
  const k = c > 1e-6 ? (0.2 ** (1 - STRETCH) * c ** STRETCH) / c : 0;
  return [l, a * k, b * k];
}
const see = (rgb) => stretch(toLab(rgb));

const LOOKS = [
  ...USUAL.flatMap((set) => LIGHTS.map((light) => set.map((rgb) => rgb.map((v, k) => v * light[k])))),
  ...BRIGHT,
].map((set) => set.map(see));

/** Colour difference that mostly ignores brightness, because lighting changes it. */
export function difference(a, b) {
  return Math.hypot(0.35 * (a[0] - b[0]), a[1] - b[1], a[2] - b[2]);
}

const NO_SHIFT = Array.from({ length: 6 }, () => [0, 0, 0]);
const shifted = (ref, d) => [ref[0] + d[0], ref[1] + d[1], ref[2] + d[2]];

/**
 * How far four camera squares are from four given colours, under whichever
 * lighting fits best. shifts are the corrections learned from the scan.
 */
export function mismatch(squares, colours, shifts = NO_SHIFT) {
  const labs = squares.map(see);
  return Math.min(...LOOKS.map((look) => Math.sqrt(
    labs.reduce((sum, lab, i) => sum + difference(lab, shifted(look[colours[i]], shifts[colours[i]])) ** 2, 0) / labs.length)));
}

/** Best guess at the colour of each square, using one lighting for all of them. */
export function nameColours(squares, shifts = NO_SHIFT) {
  const labs = squares.map(see);
  let best = null;
  for (const look of LOOKS) {
    let miss = 0;
    const names = labs.map((lab) => {
      let c = 0, least = Infinity;
      look.forEach((ref, i) => { const d = difference(lab, shifted(ref, shifts[i])) ** 2; if (d < least) { least = d; c = i; } });
      miss += least;
      return c;
    });
    if (!best || miss < best.miss) best = { miss, names };
  }
  return best.names;
}

const VEC = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

/** The colour that follows a then b, going clockwise round a corner piece. */
function third(a, b) {
  const [ax, ay, az] = VEC[a], [bx, by, bz] = VEC[b];
  const c = [by * az - bz * ay, bz * ax - bx * az, bx * ay - by * ax];
  return VEC.findIndex((v) => v[0] === c[0] && v[1] === c[1] && v[2] === c[2]);
}

// Every way a corner can show two colours side by side, for top and bottom corners.
const OPTIONS = { top: [], bottom: [] };
for (let left = 0; left < 6; left++) {
  for (let right = 0; right < 6; right++) {
    if (left % 3 === right % 3) continue; // same or opposite colours never share a piece
    for (const row of ['top', 'bottom']) {
      const cap = row === 'top' ? third(right, left) : third(left, right);
      const clockwise = row === 'top' ? [cap, right, left] : [cap, left, right];
      const piece = clockwise.reduce((bits, c) => bits | (c >= 3 ? 1 << (c % 3) : 0), 0);
      const twist = clockwise.findIndex((c) => c % 3 === 0); // where the white/yellow is
      OPTIONS[row].push({ left, right, cap, piece, twist });
    }
  }
}

// Best possible cube for a table of costs[side][square][colour], sides going
// round the cube to the right. Picks one option per corner so that all eight
// pieces are used once and the twists add up.
function bestCube(costs) {
  const corners = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    corners.push({ row: 'top', i, l: costs[i][1], r: costs[j][0] });
    corners.push({ row: 'bottom', i, l: costs[i][3], r: costs[j][2] });
  }
  let layer = new Map([[0, { cost: 0, picks: null }]]); // key = piecesUsed * 3 + twist
  for (const c of corners) {
    const next = new Map();
    for (const [k, { cost, picks }] of layer) {
      const used = Math.floor(k / 3), twist = k % 3;
      for (const o of OPTIONS[c.row]) {
        if (used & (1 << o.piece)) continue;
        const total = cost + c.l[o.left] + c.r[o.right];
        if (total === Infinity) continue;
        const nk = (used | (1 << o.piece)) * 3 + ((twist + o.twist) % 3);
        const old = next.get(nk);
        if (!old || total < old.cost) next.set(nk, { cost: total, picks: { o, prev: picks } });
      }
    }
    layer = next;
  }
  const end = layer.get(255 * 3);
  if (!end) return null;
  const picks = [];
  for (let p = end.picks; p; p = p.prev) picks.unshift(p.o);
  return { cost: end.cost, picks };
}

// Orders the four sides may have been shown in, going round to the right.
// Turning steadily one way or the other is likeliest, so other orders must fit better.
const ORDERS = [
  { order: [0, 1, 2, 3], extra: 0 },
  { order: [0, 3, 2, 1], extra: 0.008 },
  ...[[0, 1, 3, 2], [0, 2, 1, 3], [0, 2, 3, 1], [0, 3, 1, 2]].map((order) => ({ order, extra: 0.02 })),
];
const DOUBT = 0.001; // two cubes this close in cost are equally likely
const ANCHOR = 1.5; // how strongly the colours are held near their usual look

function fit(labs, pins, order, start) {
  const looks = [...start]; // the lighting of each side
  let shifts = NO_SHIFT, result = null, sides = null, key = '';
  for (let round = 0; round < 6; round++) {
    result = bestCube(order.map((s) => [0, 1, 2, 3].map((q) => LOOKS[looks[s]].map((ref, c) => {
      const pin = pins?.[s][q] ?? null;
      if (pin !== null && pin !== c) return Infinity;
      return labs[s][q] ? difference(labs[s][q], shifted(ref, shifts[c])) ** 2 : 0;
    }))));
    if (!result) return null;
    sides = [[], [], [], []];
    result.picks.forEach((o, k) => {
      const i = k >> 1, low = k % 2 ? 2 : 0;
      sides[order[i]][1 + low] = o.left;
      sides[order[(i + 1) % 4]][low] = o.right;
    });
    if (labs.every((side) => !side[0])) break;
    // Given these colours, which lighting suits each side, and what is left over?
    labs.forEach((side, s) => {
      if (!side[0]) return;
      let least = Infinity;
      LOOKS.forEach((look, n) => {
        const miss = side.reduce((sum, lab, q) => sum + difference(lab, shifted(look[sides[s][q]], shifts[sides[s][q]])) ** 2, 0);
        if (miss < least) { least = miss; looks[s] = n; }
      });
    });
    shifts = NO_SHIFT.map((_, c) => {
      const sum = [0, 0, 0];
      let n = ANCHOR;
      labs.forEach((side, s) => side.forEach((lab, q) => {
        if (lab && sides[s][q] === c) { n++; lab.forEach((v, d) => { sum[d] += v - LOOKS[looks[s]][c][d]; }); }
      }));
      return sum.map((v) => v / n);
    });
    const now = JSON.stringify([sides, looks]);
    if (now === key) break;
    key = now;
  }
  const moved = shifts.reduce((sum, d) => sum + ANCHOR * difference(d, [0, 0, 0]) ** 2, 0);
  return { cost: result.cost + moved, error: Math.sqrt(result.cost / 16), sides, shifts, order, caps: result.picks.map((o) => o.cap) };
}

/**
 * Read a cube from four scanned sides, shown in any order.
 *
 * samples[side][square] is [r, g, b] or null. pins[side][square] is a colour
 * number chosen by hand, or null. top, if given, is a scan of the top, which
 * settles any doubt about the order.
 *
 * Returns { sides, order, shifts, caps, error, unsure, doubt } or null when no real
 * cube fits. unsure is true when another order fits nearly as well. doubt is the
 * side to look at again when other colours fit nearly as well, as when white and
 * yellow look alike in dim light.
 */
export function readCube(samples, pins = null, top = null) {
  const labs = samples.map((side) => side.map((rgb) => rgb && see(rgb)));
  const own = samples.map((side) => side[0] ? LOOKS.reduce((b, _, n) => (faceMiss(side, n) < faceMiss(side, b) ? n : b), 0) : 0);
  const starts = [own, ...LOOKS.map((_, n) => [n, n, n, n])];
  const found = [];
  for (const { order, extra } of ORDERS) {
    let best = null;
    const tried = [];
    for (const start of starts) {
      const f = fit(labs, pins, order, start);
      if (!f) break;
      tried.push(f);
      if (!best || f.cost < best.cost) best = f;
      if (samples.every((side) => !side[0])) break; // painted by hand: lighting doesn't matter
    }
    if (!best) continue;
    // How much better is this than the next best cube, and which side do they differ on most?
    const next = tried.filter((f) => f.sides.join() !== best.sides.join()).sort((a, b) => a.cost - b.cost)[0];
    if (next && next.cost - best.cost < DOUBT) {
      const apart = best.sides.map((side, s) => side.filter((c, q) => c !== next.sides[s][q]).length);
      best.doubt = apart.indexOf(Math.max(...apart));
    }
    best.score = best.cost + extra;
    if (top) best.score += topMismatch(best, top);
    found.push(best);
  }
  found.sort((a, b) => a.score - b.score);
  const [first, second] = found;
  if (!first) return null;
  first.unsure = Boolean(second) && second.score - first.score < 0.012;
  return first;
}

/** Which side was most likely misread: the one the other three fit best without. */
export function oddOneOut(samples) {
  const without = samples.map((_, s) => readCube(samples.map((side, i) => (i === s ? [null, null, null, null] : side)))?.error ?? Infinity);
  return without.indexOf(Math.min(...without));
}

const faceMiss = (squares, n) => squares.reduce((sum, rgb) => {
  const lab = see(rgb);
  return sum + Math.min(...LOOKS[n].map((ref) => difference(lab, ref) ** 2));
}, 0);

/** How badly a scan of the top (held any way round) fits this cube. */
function topMismatch({ caps, shifts }, squares) {
  const ring = [caps[0], caps[2], caps[4], caps[6]]; // top corners, going round
  let best = Infinity;
  for (let turn = 0; turn < 4; turn++) {
    // Clockwise in the picture is squares 0, 1, 3, 2; going round to the right is anticlockwise.
    const colours = [0, 1, 3, 2].reduce((c, q, i) => { c[q] = ring[(turn - i + 4) % 4]; return c; }, []);
    best = Math.min(best, 4 * mismatch(squares, colours, shifts) ** 2);
  }
  return best;
}

/** Turn a cube from readCube into a solver state with the given scanned side in front. */
export function toState({ sides, order, caps }, frontSide) {
  const start = order.indexOf(frontSide);
  const state = Array(24);
  const faces = ['F', 'R', 'B', 'L'];
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]]; // x, z of the corner to the right of each face
  for (let n = 0; n < 4; n++) {
    const i = (start + n) % 4;
    const side = sides[order[i]], after = sides[order[(i + 1) % 4]];
    const [x, z] = corners[n];
    for (const [y, low] of [[1, 0], [-1, 2]]) {
      const pos = [x, y, z];
      state[faceletAt(pos, faces[n])] = side[1 + low];
      state[faceletAt(pos, faces[(n + 1) % 4])] = after[low];
      state[faceletAt(pos, y === 1 ? 'U' : 'D')] = caps[i * 2 + (low ? 1 : 0)];
    }
  }
  return state.join('');
}
