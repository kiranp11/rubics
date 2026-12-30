import test from 'node:test';
import assert from 'node:assert/strict';
import { SOLVED, MOVES, EASY_MOVES, applyMove, inverse, isSolved, spin } from '../js/cube.js';
import { plan } from '../js/lesson.js';

let seed = 5;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const sides = (s) => [0, 4, 8, 12, 16, 20].map((i) => s.slice(i, i + 4));

test('row and column turns behave like a real cube', () => {
  for (const m of EASY_MOVES) {
    let s = SOLVED;
    for (let i = 1; i <= 4; i++) { s = applyMove(s, m); assert.equal(s === SOLVED, i === 4); }
    assert.equal(applyMove(applyMove(SOLVED, m), inverse(m)), SOLVED);
  }
  assert.equal(applyMove(SOLVED, 'L').slice(8, 12), '0202'); // L brings the top down the front
  assert.equal(applyMove(SOLVED, 'D').slice(4, 8), '1122'); // D sends the front to the right
  // Turning top and bottom together the same way is the same as turning the whole cube.
  assert.equal(applyMove(applyMove(SOLVED, 'U'), "D'"), spin(SOLVED, 1));
});

test('three goals: each is reached, the front never turns, and the cube ends solved', () => {
  let total = 0, longest = 0, unseen = 0, spun = 0, bottom = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    let s = SOLVED;
    for (let k = 0; k < 40; k++) s = applyMove(s, MOVES[Math.floor(rnd() * 6)]);
    const { spins, steps } = plan(s);
    s = spin(s, spins);
    if (spins) spun++;
    steps.forEach((step, n) => {
      assert.ok(EASY_MOVES.includes(step.move));
      s = applyMove(s, step.move);
      if (!step.seen) unseen++;
      if (step.move[0] === 'D') bottom++;
      if (step.goal < 3 && steps[n + 1]?.goal !== step.goal) assert.ok(sides(s).includes(String(step.colour).repeat(4)));
    });
    assert.ok(isSolved(s));
    total += steps.length;
    longest = Math.max(longest, steps.length);
  }
  console.log(`average ${(total / N).toFixed(1)} turns, longest ${longest}, can't be seen ${(100 * unseen / total).toFixed(1)}%, bottom ${(100 * bottom / total).toFixed(0)}%, starts with a spin ${(100 * spun / N).toFixed(0)}%`);
});

test('a solved cube needs no turns', () => assert.deepEqual(plan(SOLVED).steps, []));
