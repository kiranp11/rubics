import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SOLVED, MOVES, applyMove, spin } from '../js/cube.js';
import { plan } from '../js/lesson.js';
import { SAY, TURNS, allSentences, goalWords, sentences, turnsLeft, whyWords } from '../js/words.js';

const list = JSON.parse(readFileSync(new URL('../voice/list.json', import.meta.url)));

test('every sentence has a recording', () => {
  for (const s of allSentences()) {
    assert.ok(list[s], `no recording: ${s}`);
    assert.ok(existsSync(new URL(`../voice/${list[s]}`, import.meta.url)));
  }
});

test('everything said in real lessons has a recording', () => {
  for (let i = 0; i < 150; i++) {
    let s = SOLVED;
    for (let k = 0; k < 30; k++) s = applyMove(s, MOVES[Math.floor(Math.random() * 6)]);
    const { spins, steps } = plan(s);
    s = spin(s, spins);
    steps.forEach((now, n) => {
      const after = applyMove(s, now.move);
      const text = [goalWords(now, steps[n - 1]), `${TURNS[now.move]}.`, whyWords(now, s, after, n === steps.length - 1, turnsLeft(steps, n))].join(' ');
      for (const line of sentences(text)) assert.ok(list[line], `no recording: ${line}`);
      s = after;
    });
  }
  assert.ok(SAY.done);
});
