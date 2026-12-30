import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAME, findFace } from '../js/detect.js';
import { findStickers } from '../js/stickers.js';
import { nameColours } from '../js/colours.js';
import { makeRandom, person, drawScene, randomCube } from './tools/scene.js';

const rnd = makeRandom(21);
// Sharada's cube: dark lines, and a name from corner to corner of one white square.
const hers = (small, large, colours) => {
  const cube = randomCube(rnd, FRAME, small, large);
  const at = Math.floor(rnd() * 4);
  cube.kind = 'stickers';
  cube.line = 0.07;
  cube.colours = colours || cube.colours;
  if (cube.colours[at] === 0) cube.logo = { at, turn: Math.floor(rnd() * 2), tall: 0.25, slant: true };
  cube.glare = null;
  return cube;
};
const hit = (face, cube) => face && Math.hypot(face.cx - cube.cx, face.cy - cube.cy) < cube.half * 0.35 && Math.abs(Math.log(face.half / cube.half)) < 0.35;

for (const [name, small, large] of [['small', 0.09, 0.15], ['medium', 0.15, 0.27], ['very close', 0.3, 0.4]]) {
  test(`cube with dark lines, ${name}: any colours, and all white with a name on it`, () => {
    let any = 0, white = 0, named = 0;
    const N = 100;
    for (let i = 0; i < N; i++) {
      const cube = hers(small, large);
      if (hit(findFace(drawScene(FRAME, person(rnd, FRAME), cube, rnd, 6)), cube)) any++;
      const plain = hers(small, large, [0, 0, 0, 0]);
      // Close up, a phone turns white into lilac.
      plain.light = i % 2 ? [0.71, 0.73, 1.02] : [0.9, 0.88, 0.95];
      const face = findFace(drawScene(FRAME, person(rnd, FRAME), plain, rnd, 6));
      if (!hit(face, plain)) continue;
      white++;
      if (nameColours(face.cells.map((c) => c.rgb)).join('') === '0000') named++;
    }
    console.log(`${name}: any ${any}/${N}, all white ${white}/${N}, called white ${named}`);
    assert.ok(any >= N * 0.95 && white >= N * 0.95);
  });
}

test('no cube with dark lines on people', () => {
  let wrong = 0;
  for (let i = 0; i < 200; i++) if (findStickers(drawScene(FRAME, person(rnd, FRAME), null, rnd, 6), FRAME)) wrong++;
  assert.ok(wrong <= 1, `${wrong} false alarms`);
});
