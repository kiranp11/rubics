import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SOLVED, MOVES, EASY_MOVES, applyMove, inverse } from '../js/cube.js';
import { oddOneOut, readCube, toLab } from '../js/colours.js';
import { likeStickers } from '../js/detect.js';
import { judge } from '../js/check.js';

let seed = 11;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const real = JSON.parse(readFileSync(new URL('./real-colours.json', import.meta.url)));
const NAMES = 'WRGYOB';
const side = (s, f) => [...s.slice('URFDLB'.indexOf(f) * 4, 'URFDLB'.indexOf(f) * 4 + 4)].map(Number);

const PAINT = [
  [[215, 218, 222], [180, 28, 38], [25, 150, 75], [222, 208, 50], [240, 110, 35], [22, 80, 175]],
  [[253, 250, 254], [254, 75, 95], [128, 228, 162], [255, 251, 233], [254, 212, 110], [8, 163, 254]],
];
const see = (state, face, paint) => {
  const light = 0.92 + rnd() * 0.16;
  return side(state, face).map((c) => paint[c].map((v) => Math.min(255, Math.max(0, v * light + (rnd() - 0.5) * 12))));
};

test('real pictures: reads the whole cube', () => {
  let right = 0;
  const N = 40, truth = Object.values(real.truth).join('');
  for (let i = 0; i < N; i++) {
    const cube = readCube(Object.values(real.sides).map((list) => list[Math.floor(rnd() * list.length)]));
    if (cube.sides.flat().map((c) => NAMES[c]).join('') === truth) right++;
  }
  console.log(`real sides read right: ${right}/${N}`);
  assert.ok(right >= N * 0.95);
});

test('real pictures: tells a turned cube from an unturned one', () => {
  const { shifts } = readCube(Object.values(real.sides).map((list) => list[0]));
  const back = (s) => side(s, 'B').join('');
  let yes = 0, asked = 0, falseYes = 0, unturned = 0;
  for (const { back: seen, colours } of real.checks) {
    const now = [...seen].map((c) => NAMES.indexOf(c)).join('');
    // Any cube whose back looks like this, reached by an easy turn the back can show.
    for (let i = 0; i < 400; i++) {
      let s = SOLVED;
      for (let k = 0; k < 12; k++) s = applyMove(s, MOVES[Math.floor(rnd() * 6)]);
      s = s.slice(0, 20) + now; // only the back matters here
      const move = EASY_MOVES[i % 8], before = applyMove(s, inverse(move));
      if (i < 8 && back(before) !== now && back(applyMove(before, inverse(move))) !== now) {
        asked++;
        if (judge(before, move, colours, shifts) === 'yes') yes++;
      }
      if (i >= 8 && i < 16 && back(applyMove(s, move)) !== now) {
        unturned++;
        if (judge(s, move, colours, shifts) === 'yes') falseYes++;
      }
      if (i >= 16) break;
    }
  }
  console.log(`real views: accepted ${yes}/${asked} finished turns, wrongly accepted ${falseYes}/${unturned} unturned`);
  assert.ok(yes > asked * 0.9 && falseYes < unturned * 0.02);
});

test('made-up pictures: finished, unturned and backwards turns', () => {
  const n = { yes: 0, unturnedYes: 0, reverseYes: 0, wrongNamed: 0, misnamed: 0 };
  let N = 0;
  while (N < 2000) {
    let s = SOLVED;
    for (let k = 0; k < 30; k++) s = applyMove(s, MOVES[Math.floor(rnd() * 6)]);
    const m = EASY_MOVES[Math.floor(rnd() * 8)], paint = PAINT[N % 2];
    const after = applyMove(s, m), other = applyMove(s, inverse(m));
    if ([s, other].some((q) => side(q, 'B').join('') === side(after, 'B').join(''))) continue;
    N++;
    if (judge(s, m, see(after, 'B', paint)) === 'yes') n.yes++;
    if (judge(s, m, see(s, 'B', paint)) === 'yes') n.unturnedYes++;
    const verdict = judge(s, m, see(other, 'B', paint));
    if (verdict === 'yes') n.reverseYes++;
    if (verdict?.wrong === inverse(m)) n.wrongNamed++; else if (verdict?.wrong) n.misnamed++;
  }
  console.log(Object.entries(n).map(([k, v]) => `${k} ${(100 * v / N).toFixed(1)}%`).join(', '));
  assert.ok(n.yes > N * 0.95 && n.unturnedYes < N * 0.01 && n.reverseYes < N * 0.01);
});

test('a yellow and white swap in a bright picture is a maybe, not a guess', () => {
  // From a real run: the back went from blue yellow blue green to blue white blue green.
  const shifts = [[-0.003, -0.002, -0.005], [-0.024, -0.002, -0.016], [-0.02, -0.011, -0.026], [0.004, 0.008, -0.022], [0.005, 0.011, -0.019], [-0.017, 0.004, -0.011]];
  const start = '400432522551134354301012';
  const before = ["D'", "R'", "D'", 'L', 'U', 'L'].reduce(applyMove, start);
  assert.equal(before.slice(20), '5352');
  assert.equal(judge(before, 'L', [[14, 180, 254], [251, 249, 254], [36, 179, 248], [122, 234, 194]], shifts), 'maybe');
  // Here the backwards turn would look almost the same.
  const second = applyMove(start, "D'");
  assert.equal(judge(second, "R'", [[254, 208, 105], [253, 250, 254], [254, 251, 250], [253, 250, 254]], shifts), 'maybe');
});

test('real pictures: skin and walls are not white squares', () => {
  const like = (colours) => likeStickers(colours.map(toLab));
  // Taken for a side in real runs: skin, red squares next to skin, and a wall.
  assert.ok(!like([[197, 165, 162], [185, 164, 166], [233, 197, 212], [217, 185, 184]]));
  assert.ok(!like([[247, 121, 157], [186, 157, 164], [245, 109, 146], [174, 146, 156]]));
  assert.ok(!like([[146, 151, 166], [164, 170, 187], [130, 134, 147], [131, 136, 151]]));
  // Real sides, in bright and in ordinary light.
  for (const list of Object.values(real.sides)) for (const side of list) assert.ok(like(side));
  for (const { colours } of real.checks) assert.ok(like(colours));
  assert.ok(like([[215, 212, 206], [30, 86, 176], [32, 150, 80], [215, 212, 206]]));
});

test('real pictures: a misread side is noticed and named', () => {
  const good = Object.values(real.sides).map((list) => list[0]);
  assert.ok(readCube(good).error < 0.03);
  const skin = [[247, 121, 157], [186, 157, 164], [245, 109, 146], [174, 146, 156]];
  for (let s = 0; s < 4; s++) {
    const sides = good.map((side, i) => (i === s ? skin : side));
    assert.ok(readCube(sides).error > 0.03);
    assert.equal(oddOneOut(sides), s);
  }
});

test('a right turn is not a maybe just because a backwards one looks the same from the front', () => {
  // From a real run: back orange red orange white, as asked.
  const start = '454533402120051103214253';
  const before = ['D', "R'", 'U', 'R', "D'", 'L'].reduce(applyMove, start);
  const after = applyMove(before, 'D'), other = applyMove(before, "D'");
  assert.equal(after.slice(20), other.slice(8, 12));
  const none = Array.from({ length: 6 }, () => [0, 0, 0]);
  assert.equal(judge(before, 'D', [[211, 86, 7], [163, 18, 40], [222, 88, 5], [203, 185, 211]], none), 'yes');
});

test('white and yellow under a warm or dim lamp: right, or asked again, but not guessed', () => {
  const lin = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4, gam = (v) => 255 * (1.055 * Math.min(1, Math.max(0.003, v)) ** (1 / 2.4) - 0.055);
  const paint = PAINT[0].map((c) => c.map(lin));
  for (const [name, warm, bright] of [['warm lamp', 0.7, 0.8], ['dim lamp', 0.5, 0.3], ['very dim lamp', 0.6, 0.15]]) {
    const N = 60;
    let right = 0, asked = 0, guessed = 0;
    for (let i = 0; i < N; i++) {
      let s = SOLVED;
      for (let k = 0; k < 25; k++) s = applyMove(s, MOVES[Math.floor(rnd() * MOVES.length)]);
      const truth = ['F', 'R', 'B', 'L'].map((f) => side(s, f));
      const cube = readCube(truth.map((cs) => {
        const w = warm + (rnd() - 0.5) * 0.2, g = bright * (0.85 + rnd() * 0.3), light = [g * (1 + 0.45 * w), g, g * (1 - 0.72 * w)];
        return cs.map((c) => paint[c].map((v, k) => gam((v * light[k] + 0.012) * (0.92 + rnd() * 0.16)) + (rnd() - 0.5) * 10));
      }));
      const again = !cube || cube.error > 0.03 || cube.doubt !== undefined;
      if (again) asked++;
      else if (cube.sides.join() === truth.join()) right++;
      else guessed++;
    }
    console.log(`${name}: right ${right}/${N}, asked again ${asked}, wrong ${guessed}`);
    assert.ok(right >= N * 0.9 && guessed <= 1);
  }
});
