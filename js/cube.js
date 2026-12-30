// 2x2 cube model and shortest-solution solver.
//
// A state is a string of 24 colour digits, four per face, faces in the order
// U R F D L B, each face read as top-left, top-right, bottom-left, bottom-right
// when you look straight at it.
//
// Colours: 0 white, 1 red, 2 green, 3 yellow, 4 orange, 5 blue.
// The opposite of colour c is always (c + 3) % 6.

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
const NORMALS = {
  U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
};
// For each face: the "right" and "down" directions as you look at it.
const AXES = {
  U: [[1, 0, 0], [0, 0, 1]],
  R: [[0, 0, -1], [0, -1, 0]],
  F: [[1, 0, 0], [0, -1, 0]],
  D: [[1, 0, 0], [0, 0, -1]],
  L: [[0, 0, 1], [0, -1, 0]],
  B: [[-1, 0, 0], [0, -1, 0]],
};

const key = (pos, normal) => `${pos}|${normal}`;
export const FACELETS = [];
const INDEX = new Map();
for (const face of FACES) {
  const n = NORMALS[face];
  const [right, down] = AXES[face];
  for (const [r, d] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const pos = n.map((v, i) => v + r * right[i] + d * down[i]);
    INDEX.set(key(pos, n), FACELETS.length);
    FACELETS.push({ face, pos, normal: n });
  }
}

/** Index of the sticker at a corner position (each coordinate +1 or -1) on a face. */
export function faceletAt(pos, face) {
  return INDEX.get(key(pos, NORMALS[face]));
}

export const SOLVED = '000011112222333344445555';

// Clockwise quarter turns, seen from outside the face being turned.
const TURN = {
  U: ([x, y, z]) => [-z, y, x],
  R: ([x, y, z]) => [x, z, -y],
  F: ([x, y, z]) => [y, -x, z],
  D: ([x, y, z]) => [z, y, -x],
  L: ([x, y, z]) => [x, -z, y],
};
const clean = (v) => v.map((n) => n + 0 || 0); // turn -0 into 0 so keys match

// PERM[move][i] is where the sticker now at i came from.
const PERM = {};
for (const face of ['U', 'R', 'F', 'D', 'L']) {
  const from = Array.from({ length: 24 }, (_, i) => i);
  const axis = NORMALS[face].findIndex((v) => v !== 0);
  FACELETS.forEach((f, i) => {
    if (f.pos[axis] !== NORMALS[face][axis]) return;
    from[INDEX.get(key(clean(TURN[face](f.pos)), clean(TURN[face](f.normal))))] = i;
  });
  PERM[face] = from;
  const back = [];
  from.forEach((src, dst) => { back[src] = dst; });
  PERM[`${face}'`] = back;
}

// Enough to reach every cube while one corner stays put.
export const MOVES = ['U', "U'", 'R', "R'", 'F', "F'"];
// The turns she is asked to make: rows and side columns, never the front.
export const EASY_MOVES = ['U', "U'", 'D', "D'", 'R', "R'", 'L', "L'"];
export const inverse = (move) => (move.endsWith("'") ? move[0] : `${move}'`);

export function applyMove(state, move) {
  const p = PERM[move];
  let out = '';
  for (let i = 0; i < 24; i++) out += state[p[i]];
  return out;
}

// The 24 ways to hold a cube, as lists of where each sticker comes from.
const HOLDS = [];
{
  const whole = (turn) => FACELETS.map((f) => {
    let v = [f.pos, f.normal];
    for (let i = 0; i < 3; i++) v = v.map((q) => clean(TURN[turn](q))); // three turns undo one
    return INDEX.get(key(v[0], v[1]));
  });
  const y = whole('U'), x = whole('R'), known = new Set();
  const queue = [FACELETS.map((_, i) => i)];
  while (queue.length) {
    const h = queue.shift();
    if (known.has(String(h))) continue;
    known.add(String(h));
    HOLDS.push(h);
    for (const q of [y, x]) queue.push(q.map((i) => h[i]));
  }
}
const hold = (state, h) => h.map((i) => state[i]).join('');

/** The same text for a cube however it is held. */
export function sameCube(state) {
  let least = null;
  for (const h of HOLDS) { const s = hold(state, h); if (least === null || s < least) least = s; }
  return least;
}

/** The cube as seen after turning the whole of it, keeping the top on top: 0 to 3 quarter turns. */
export function spin(state, times) {
  const y = HOLDS.find((h) => FACELETS.every((f, i) => FACELETS[h[i]].face === { U: 'U', D: 'D', F: 'R', R: 'B', B: 'L', L: 'F' }[f.face]));
  for (let i = 0; i < times; i++) state = hold(state, y);
  return state;
}

export function isSolved(state) {
  for (let f = 0; f < 24; f += 4) {
    if (state[f] !== state[f + 1] || state[f] !== state[f + 2] || state[f] !== state[f + 3]) return false;
  }
  return true;
}

// Only U, R and F ever turn, so the back-bottom-left corner never moves.
// Its three colours therefore tell us what every face must end up as.
function goalFor(state) {
  const corner = [-1, -1, -1];
  const d = +state[faceletAt(corner, 'D')];
  const l = +state[faceletAt(corner, 'L')];
  const b = +state[faceletAt(corner, 'B')];
  const opp = (c) => (c + 3) % 6;
  return [opp(d), opp(l), opp(b), d, l, b].map((c) => String(c).repeat(4)).join('');
}

/** Shortest list of quarter turns that solves the state, or null if it can't be solved. */
export function solve(start) {
  const goal = goalFor(start);
  if (start === goal) return [];
  // Search from both ends. 14 quarter turns is always enough, so 7 from each side.
  const ends = [start, goal].map((s) => ({ seen: new Map([[s, null]]), frontier: [s] }));

  const trail = (seen, state) => {
    const moves = [];
    let s = state;
    while (seen.get(s)) {
      const move = seen.get(s);
      moves.push(move);
      s = applyMove(s, inverse(move));
    }
    return moves; // last move first
  };

  for (let depth = 0; depth < 14; depth++) {
    const [me, other] = depth % 2 === 0 ? ends : [ends[1], ends[0]];
    const next = [];
    for (const state of me.frontier) {
      for (const move of MOVES) {
        const s = applyMove(state, move);
        if (me.seen.has(s)) continue;
        me.seen.set(s, move);
        if (other.seen.has(s)) {
          const first = trail(ends[0].seen, s).reverse();
          const second = trail(ends[1].seen, s).map(inverse);
          return [...first, ...second];
        }
        next.push(s);
      }
    }
    me.frontier = next;
  }
  return null;
}
