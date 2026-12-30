import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAME, findFace } from '../js/detect.js';
import { PAINT, makeRandom, person, drawScene, randomCube } from './tools/scene.js';

const rnd = makeRandom(5);
for (const [name, small, large] of [['small', 0.065, 0.125], ['medium', 0.125, 0.2], ['large', 0.2, 0.37]]) {
  test(`finds a ${name} cube held in front of a person`, () => {
    const N = 60;
    let found = 0, colours = 0;
    for (let i = 0; i < N; i++) {
      const cube = randomCube(rnd, FRAME, small, large);
      const face = findFace(drawScene(FRAME, person(rnd, FRAME), cube, rnd));
      if (!face || Math.hypot(face.cx - cube.cx, face.cy - cube.cy) > cube.half * 0.35) continue;
      found++;
      const near = (c, k) => c.rgb.every((v, d) => Math.abs(v - PAINT[cube.kind][cube.colours[k]][d] * cube.light[d]) < 45);
      if (face.cells.filter(near).length >= 3) colours++;
    }
    console.log(`${name}: found ${found}/${N}, colours right in ${colours}`);
    assert.ok(found >= N * 0.93 && colours >= found * 0.9);
  });
}

test('does not see a cube on people', () => {
  let wrong = 0;
  for (let i = 0; i < 80; i++) if (findFace(drawScene(FRAME, person(rnd, FRAME), null, rnd))) wrong++;
  assert.ok(wrong <= 1, `${wrong} false alarms`);
});

test('following a cube is quick', () => {
  const cube = randomCube(rnd, FRAME, 0.12, 0.13);
  const data = drawScene(FRAME, person(rnd, FRAME), cube, rnd);
  const face = findFace(data);
  let t = performance.now();
  for (let i = 0; i < 20; i++) assert.ok(findFace(data, face));
  const follow = (performance.now() - t) / 20;
  t = performance.now();
  for (let i = 0; i < 20; i++) findFace(data, null, [0]);
  console.log(`following ${follow.toFixed(1)} ms, searching ${((performance.now() - t) / 20).toFixed(1)} ms`);
});
