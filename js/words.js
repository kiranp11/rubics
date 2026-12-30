// Everything the page says. Each sentence here is also a recording in voice/;
// after changing one, run tools/record-voice.py.

import { NAME } from './config.js';
import { COLOURS } from './colours.js';

const comma = NAME ? `, ${NAME}` : '';
const colour = (c) => COLOURS[c].name;
const opposite = (c) => (c + 3) % 6;

// No left or right: the butterfly and the ladybug sit on either side of the cube.
export const TURNS = {
  U: 'Slide the top row to the butterfly',
  "U'": 'Slide the top row to the ladybug',
  D: 'Slide the bottom row to the ladybug',
  "D'": 'Slide the bottom row to the butterfly',
  R: 'Push the ladybug side up',
  "R'": 'Pull the ladybug side down',
  L: 'Pull the butterfly side down',
  "L'": 'Push the butterfly side up',
};

export const SAY = {
  hello: `Hi${comma}!`,
  side: ['', 'Show me the first side. Hold your cube up, and keep it still.', 'Got it! Turn the cube, and show me the next side.',
    'Lovely! Turn it again, and show me the next side.', 'Nearly there! Turn it once more, and show me the last side.'],
  again: 'Show me that side again.',
  seen: 'I’ve seen this side. Turn the cube to a new one.',
  top: 'Now show me the top of your cube.',
  missed: 'One side was hard to see. Turn the cube slowly, and I’ll find it.',
  unsure: 'I’m not sure about these colours. Can a grown-up help?',
  fix: 'Let’s fix the colours.',
  paint: 'Let’s colour in your cube.',
  impossible: 'Hmm, something isn’t right. Check each side again.',
  match: 'Hold your cube like this picture. Does it look the same?',
  hold: 'Hold it up so I can see.',
  press: 'Then press the pink button.',
  good: ['Yes! Well done.', 'Lovely turn!', 'That’s it!', 'Brilliant!'],
  notYet: 'Not turned yet. Watch the arrow.',
  slowly: 'Take your time.',
  check: 'Let’s check. Does your cube look like this now?',
  lookAgain: 'That’s okay. Let’s look again.',
  undo: 'Oh, that was a different turn. That’s okay, let’s turn it back.',
  last: 'Last one!',
  half: 'You’re halfway there!',
  repeat: 'The same again!',
  done: `You did it${comma}! Hooray!`,
};

/** Said once, when a new goal starts. */
export function goalWords(now, before) {
  if (now.undo || before?.goal === now.goal || before?.undo) return '';
  if (now.goal === 1) return `First, let’s make one side all ${colour(now.colour)}.`;
  if (now.goal === 2) return `The ${colour(opposite(now.colour))} side is done! Next, let’s make the other side all ${colour(now.colour)}. It gets a bit mixed up first, and that’s okay.`;
  return 'Two sides are done! Now the corners need to go home, so every side matches.';
}

const most = (state, c) => Math.max(...[0, 4, 8, 12, 16, 20].map((i) => [...state.slice(i, i + 4)].filter((x) => +x === c).length));

/**
 * What this turn does, or '' when there is nothing useful to say. before and
 * after are the cube either side of it; left counts the turns to the end of this
 * goal, this one included.
 */
export function whyWords(now, before, after, isLast, left) {
  if (now.undo) return 'This puts it back how it was.';
  if (isLast) return 'This one finishes the whole cube!';
  if (now.goal === 3) return left === 3 ? 'Three more turns, and your cube is solved!' : '';
  const had = most(before, now.colour), has = most(after, now.colour);
  if (has > had && has === 4) return `This finishes the ${colour(now.colour)} side!`;
  if (has > had) return `This puts ${['', '', 'two', 'three'][has]} ${colour(now.colour)} squares together.`;
  return left === 2 ? `Two more turns, and the ${colour(now.colour)} side is done!` : '';
}

/** Turns until the goal of step n is reached, that one included. */
export const turnsLeft = (steps, n) => steps.slice(n).filter((s) => s.goal === steps[n].goal).length;

export const sentences = (text) => text.match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()) || [];

/** Every sentence that can be spoken, for recording and testing. */
export function allSentences() {
  const texts = [...Object.values(SAY).flat(), ...Object.values(TURNS).map((t) => `${t}.`),
    'This puts it back how it was.', 'This one finishes the whole cube!',
    'Three more turns, and your cube is solved!', goalWords({ goal: 3 })];
  for (let c = 0; c < 6; c++) {
    texts.push(goalWords({ goal: 1, colour: c }), goalWords({ goal: 2, colour: c }), `This finishes the ${colour(c)} side!`,
      `Two more turns, and the ${colour(c)} side is done!`);
    for (const n of ['two', 'three']) texts.push(`This puts ${n} ${colour(c)} squares together.`);
  }
  return [...new Set(texts.flatMap(sentences))];
}
