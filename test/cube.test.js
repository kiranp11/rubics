import test from 'node:test';
import assert from 'node:assert/strict';
import { SOLVED, MOVES, applyMove, inverse, isSolved, solve } from '../js/cube.js';
import { readCube, toState } from '../js/colours.js';

let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const scramble = (n = 40) => {
  let s = SOLVED;
  for (let i = 0; i < n; i++) s = applyMove(s, MOVES[Math.floor(rnd() * 6)]);
  return s;
};
const face = (s, f) => [...s.slice('URFDLB'.indexOf(f) * 4, 'URFDLB'.indexOf(f) * 4 + 4)].map(Number);
const RGB = [[215, 218, 222], [180, 28, 38], [25, 150, 75], [222, 208, 50], [240, 110, 35], [22, 80, 175]];
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

test('moves behave like a real cube', () => {
  for (const m of MOVES) {
    let s = SOLVED;
    for (let i = 1; i <= 4; i++) { s = applyMove(s, m); assert.equal(s === SOLVED, i === 4); }
    const x = scramble();
    assert.equal(applyMove(applyMove(x, m), inverse(m)), x);
  }
  // U sends the front to the left; R sends the front up; F sends the top to the right.
  assert.deepEqual(face(applyMove(SOLVED, 'U'), 'L').slice(0, 2), [2, 2]);
  assert.deepEqual([1, 3].map((i) => face(applyMove(SOLVED, 'R'), 'U')[i]), [2, 2]);
  assert.deepEqual([0, 2].map((i) => face(applyMove(SOLVED, 'F'), 'R')[i]), [0, 0]);
  // R U R' U' has order 6.
  let s = SOLVED;
  for (let i = 0; i < 6; i++) for (const m of ['R', 'U', "R'", "U'"]) s = applyMove(s, m);
  assert.equal(s, SOLVED);
});

test('solves 2000 random cubes in at most 14 turns', () => {
  let longest = 0, total = 0;
  for (let i = 0; i < 2000; i++) {
    const start = scramble();
    const moves = solve(start);
    assert.ok(isSolved(moves.reduce(applyMove, start)));
    assert.ok(moves.length <= 14);
    longest = Math.max(longest, moves.length); total += moves.length;
  }
  console.log(`longest ${longest}, average ${(total / 2000).toFixed(1)}`);
});

test('works out the cube from four sides in any order', () => {
  const rgb = (s, f) => face(s, f).map((c) => RGB[c]);
  for (const names of ['FRBL', 'FLBR', 'FBRL', 'FRLB', 'FBLR', 'FLRB']) {
    let right = 0, asked = 0;
    for (let i = 0; i < 60; i++) {
      const s = scramble();
      const sides = [...names].map((f) => rgb(s, f));
      let cube = readCube(sides);
      if (cube.unsure) { asked++; cube = readCube(sides, null, rgb(s, 'U')); }
      if (toState(cube, 0) === s) right++;
    }
    console.log(`${names}: ${right}/60 right, needed the top for ${asked}`);
    assert.ok(right >= 57);
  }
});

for (const [label, cast, noise] of [['mild', 0.08, 8], ['strong', 0.18, 14], ['harsh', 0.28, 18]]) {
  test(`reads colours in ${label} lighting`, () => {
    let ok = 0; const errs = [];
    const N = 150;
    for (let i = 0; i < N; i++) {
      const s = scramble();
      const gain = [0, 1, 2].map(() => 1 + (rnd() * 2 - 1) * cast);
      const bright = 0.75 + rnd() * 0.4;
      const samples = ['F', 'R', 'B', 'L'].map((f) => {
        const side = bright * (1 + (rnd() * 2 - 1) * cast);
        return face(s, f).map((c) => RGB[c].map((v, k) => Math.max(0, Math.min(255, v * gain[k] * side + gauss() * noise))));
      });
      const cube = readCube(samples);
      errs.push(cube.error);
      if (toState(cube, 0) === s) ok++;
    }
    errs.sort((a, b) => a - b);
    console.log(`${label}: ${ok}/${N} read correctly, error p50 ${errs[N / 2].toFixed(3)} p99 ${errs[Math.floor(N * 0.99)].toFixed(3)}`);
    if (label === 'mild') assert.ok(ok > N * 0.97);
  });
}

test('rejects squares that cannot make a cube', () => {
  const none = [0, 1, 2, 3].map(() => [null, null, null, null]);
  assert.equal(readCube(none, none.map(() => [0, 0, 0, 0])), null);
});

test('error for random junk colours', () => {
  const errs = [];
  for (let i = 0; i < 100; i++) errs.push(readCube([0, 1, 2, 3].map(() => [0, 1, 2, 3].map(() => RGB[Math.floor(rnd() * 6)]))).error);
  errs.sort((a, b) => a - b);
  console.log(`junk: p5 ${errs[5].toFixed(3)} p50 ${errs[50].toFixed(3)}`);
});
