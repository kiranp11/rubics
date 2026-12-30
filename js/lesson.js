// Solves the cube in three small goals that a child can see and understand:
//   1. make one side a single colour
//   2. make the opposite side a single colour too
//   3. move the corners round until every side matches
//
// The plan is made with top, right and front turns, then reworded so the front
// never turns: only the top and bottom rows and the two side columns do. Those
// are easy to show, and a camera facing the back of the cube can see them all.
//
// This takes a few more turns than the shortest solution, but every turn has a
// reason. Only the top, right and front ever turn, so one corner never moves.
// Seen from that corner there are 3,674,160 cubes, and we work out the best
// next turn for all of them once.

import { EASY_MOVES, MOVES, SOLVED, applyMove, faceletAt, inverse, sameCube, spin } from './cube.js';

const FIXED = [-1, -1, -1];
const SPOTS = []; // the seven corners that move: their three stickers, clockwise, top or bottom first
for (const y of [1, -1]) for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
  if (y === -1 && x === -1 && z === -1) continue;
  const side = faceletAt([x, y, z], x > 0 ? 'R' : 'L'), front = faceletAt([x, y, z], z > 0 ? 'F' : 'B');
  const cap = faceletAt([x, y, z], y > 0 ? 'U' : 'D');
  SPOTS.push(x * y * z > 0 ? [cap, side, front] : [cap, front, side]);
}
const PIECES = SPOTS.map((s) => s.map((i) => +SOLVED[i]));
const PERMS = 5040, TWISTS = 729, SIZE = PERMS * TWISTS;

function permIndex(p) {
  let n = 0;
  for (let i = 0; i < 6; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 7; j++) if (p[j] < p[i]) smaller++;
    n = n * (7 - i) + smaller;
  }
  return n;
}
function permAt(n) {
  const digits = [];
  for (let base = 2; base <= 7; base++) { digits.unshift(n % base); n = Math.floor(n / base); }
  const left = [0, 1, 2, 3, 4, 5, 6];
  return [...digits.map((d) => left.splice(d, 1)[0]), left[0]];
}
const twistIndex = (t) => t.slice(0, 6).reduce((n, d) => n * 3 + d, 0);
function twistAt(n) {
  const t = [];
  for (let i = 0; i < 6; i++) { t.unshift(n % 3); n = Math.floor(n / 3); }
  return [...t, (3 - (t.reduce((a, b) => a + b, 0) % 3)) % 3];
}

function write(p, t) {
  const s = [...SOLVED];
  SPOTS.forEach((spot, i) => PIECES[p[i]].forEach((c, k) => { s[spot[(k + t[i]) % 3]] = c; }));
  return s.join('');
}
function read(s) {
  const p = [], t = [];
  for (const spot of SPOTS) {
    const c = spot.map((i) => +s[i]);
    const twist = c.findIndex((v) => v % 3 === 0);
    p.push(PIECES.findIndex((q) => q.every((v, k) => v === c[(k + twist) % 3])));
    t.push(twist);
  }
  return [permIndex(p), twistIndex(t)];
}

/** Rename colours so the finished cube, seen from the fixed corner, is always the same. */
function rename(state) {
  const map = [];
  for (const f of ['D', 'L', 'B']) {
    const i = faceletAt(FIXED, f), from = +state[i], to = +SOLVED[i];
    map[from] = to;
    map[(from + 3) % 6] = (to + 3) % 6;
  }
  return [...state].map((c) => map[c]).join('');
}

const START = { U: 0, R: 4, F: 8, D: 12, L: 16, B: 20 };
const OPPOSITE = { U: 'D', R: 'L', F: 'B' };
const oneColour = (s, f) => [0, 1, 2, 3].every((i) => s[START[f] + i] === SOLVED[START[f]]);

/** For every cube: is this face all in the colour it will finish as? */
function mark(face) {
  const at = START[face];
  const permTables = Array.from({ length: PERMS }, (_, n) => permAt(n));
  const twistTables = Array.from({ length: TWISTS }, (_, n) => twistAt(n));
  // Each square on this face belongs to a spot (or the fixed corner).
  const squares = [0, 1, 2, 3].map((q) => {
    const spot = SPOTS.findIndex((s) => s.includes(at + q));
    return spot < 0 ? null : [spot, SPOTS[spot].indexOf(at + q)];
  });
  const out = new Uint8Array(SIZE);
  const wanted = +SOLVED[at];
  const moving = squares.filter(Boolean);
  for (let p = 0; p < PERMS; p++) {
    const perm = permTables[p];
    for (let t = 0; t < TWISTS; t++) {
      const twist = twistTables[t];
      let same = 1;
      for (const [spot, k] of moving) {
        if (PIECES[perm[spot]][(k - twist[spot] + 3) % 3] !== wanted) { same = 0; break; }
      }
      out[p * TWISTS + t] = same;
    }
  }
  return out;
}

let tables = null;

/** Cost to finish from every cube, given starting costs and a price per turn. */
function spread(costs, price, permMoves, twistMoves) {
  const buckets = [];
  for (let i = 0; i < SIZE; i++) if (costs[i] < 255) (buckets[costs[i]] ||= []).push(i);
  for (let cost = 0; cost < buckets.length; cost++) {
    const bucket = buckets[cost];
    if (!bucket) continue;
    for (let n = 0; n < bucket.length; n++) {
      const i = bucket[n];
      if (costs[i] !== cost) continue;
      const p = Math.floor(i / TWISTS), t = i % TWISTS;
      for (let m = 0; m < 6; m++) {
        const j = permMoves[p * 6 + m] * TWISTS + twistMoves[t * 6 + m];
        if (costs[j] > cost + price) { costs[j] = cost + price; (buckets[cost + price] ||= []).push(j); }
      }
    }
    buckets[cost] = null;
  }
  return costs;
}

export function prepare(price1 = 5, price2 = 2) {
  if (tables) return tables;
  const permMoves = new Uint16Array(PERMS * 6), twistMoves = new Uint16Array(TWISTS * 6);
  const flat = twistAt(0), home = permAt(0);
  for (let p = 0; p < PERMS; p++) { const s = write(permAt(p), flat); MOVES.forEach((m, k) => { permMoves[p * 6 + k] = read(applyMove(s, m))[0]; }); }
  for (let t = 0; t < TWISTS; t++) { const s = write(home, twistAt(t)); MOVES.forEach((m, k) => { twistMoves[t * 6 + k] = read(applyMove(s, m))[1]; }); }

  const finish = new Uint8Array(SIZE).fill(255);
  const [p0, t0] = read(SOLVED);
  finish[p0 * TWISTS + t0] = 0;
  spread(finish, 1, permMoves, twistMoves);

  const both = {}, first = new Uint8Array(SIZE).fill(255);
  for (const f of ['U', 'R', 'F']) {
    const here = mark(f), there = mark(OPPOSITE[f]);
    const costs = new Uint8Array(SIZE).fill(255);
    for (let i = 0; i < SIZE; i++) if (here[i] && there[i]) costs[i] = finish[i];
    both[f] = spread(costs, price2, permMoves, twistMoves);
    for (let i = 0; i < SIZE; i++) if (here[i] && costs[i] < first[i]) first[i] = costs[i];
  }
  spread(first, price1, permMoves, twistMoves);
  tables = { finish, both, first, price1, price2 };
  return tables;
}

const lookup = (table, s) => { const [p, t] = read(s); return table[p * TWISTS + t]; };

/** The turns, as [{ move, goal, colour }], using top, right and front turns. */
function planGoals(state) {
  const { finish, both, first, price1, price2 } = prepare();
  const steps = [];
  let s = rename(state), real = state;
  const go = (table, price, info, done) => {
    while (!done(s)) {
      const cost = lookup(table, s);
      const move = MOVES.find((m) => lookup(table, applyMove(s, m)) === cost - price);
      s = applyMove(s, move);
      real = applyMove(real, move);
      steps.push({ move, ...info });
    }
  };
  let side = null;
  const ready = (x) => (side = ['U', 'R', 'F'].find((f) => oneColour(x, f) && lookup(both[f], x) === lookup(first, x))) !== undefined;
  go(first, price1, { goal: 1 }, ready);
  const colour = +real[START[side]];
  for (const step of steps) step.colour = colour;
  const opposite = OPPOSITE[side];
  go(both[side], price2, { goal: 2, colour: (colour + 3) % 6 },
    (x) => oneColour(x, side) && oneColour(x, opposite) && lookup(finish, x) === lookup(both[side], x));
  go(finish, 1, { goal: 3 }, (x) => x === SOLVED);
  return steps;
}

const back = (s) => s.slice(20, 24);

/**
 * Plan the lesson. Returns { spins, steps }: how many times to turn the whole
 * cube (to the next side, top staying on top) before starting, and the turns as
 * [{ move, goal, colour, seen }]. goal is 1, 2 or 3; colour is the side being
 * made. seen is false when the back looks the same with or without the turn.
 */
export function plan(state) {
  const goals = planGoals(state);
  // The same cube after each planned turn, however it is held.
  const wanted = [];
  let s = state;
  for (const g of goals) { s = applyMove(s, g.move); wanted.push(sameCube(s)); }

  const known = new Map();
  const best = (held, n) => { // cheapest way to finish from here: { cost, move, next }
    if (n === goals.length) return { cost: 0 };
    const id = n + held;
    if (known.has(id)) return known.get(id);
    let choice = { cost: Infinity };
    known.set(id, choice);
    for (const move of EASY_MOVES) {
      const after = applyMove(held, move);
      if (sameCube(after) !== wanted[n]) continue;
      const rest = best(after, n + 1);
      const seen = back(after) !== back(held) && back(after) !== back(applyMove(held, inverse(move)));
      const cost = rest.cost + (seen ? 0 : 3) + (move[0] === 'D' ? 0.5 : 0);
      if (cost < choice.cost) choice = { cost, move, after, seen };
    }
    known.set(id, choice);
    return choice;
  };

  let spins = 0, least = Infinity;
  for (const n of [0, 1, 3, 2]) {
    const { cost } = best(spin(state, n), 0);
    if (cost + (n ? 2 : 0) < least) { least = cost + (n ? 2 : 0); spins = n; }
  }
  let held = spin(state, spins);
  const steps = goals.map(({ goal, colour }, n) => {
    const { move, after, seen } = best(held, n);
    held = after;
    return { move, goal, colour, seen };
  });
  return { spins, steps };
}
