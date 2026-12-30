import { NAME } from './config.js';
import { SOLVED, applyMove, inverse, spin } from './cube.js';
import { plan, prepare } from './lesson.js';
import { judge } from './check.js';
import { log } from './log.js';
import { COLOURS, nameColours, oddOneOut, readCube, toState } from './colours.js';
import { Cube3D } from './cube3d.js';
import { Scanner } from './scan.js';
import { bee, butterfly, ladybug } from './art.js';
import { say, setVoice, wakeVoice } from './voice.js';
import { SAY, TURNS, goalWords, turnsLeft, whyWords } from './words.js';

const $ = (id) => document.getElementById(id);
const comma = NAME ? `, ${NAME}` : '';

const UNSURE = 0.03; // above this the colours don't fit a cube well: real good scans give under 0.02, bad ones over 0.04
const RETRIES = 2;   // how often to ask for a misread side again before asking a grown-up

let sides = [];        // { colours, photo } for each scanned side
let top = null;        // a scan of the top, asked for only when the sides leave doubt
let wantTop = false;
let pins = [];         // colours chosen by hand
let guess = null;      // colours shown on the fixing screen
let painting = false;  // true when colouring in without the camera
let start = SOLVED, steps = [], step = 0;
let paint = 0;
let shifts = null;     // how this camera's colours differ from the usual ones
let reminder = 0;

const scanner = new Scanner($('video'), $('overlay'), { onSide, onRepeat, onWatch });
const cubes = {
  hero: new Cube3D($('heroCube')),
  match: new Cube3D($('matchCube')),
  step: new Cube3D($('stepCube')),
  check: new Cube3D($('checkCube')),
  done: new Cube3D($('doneCube')),
};

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  $('restart').hidden = id === 'home';
  if (['home', 'noCamera', 'done'].includes(id)) scanner.close();
  log('screen', { id });
  scanner.setMode({ scan: 'scan', steps: 'watch' }[id] || 'idle');
  clearTimeout(reminder);
  if (id !== 'steps') cubes.step.stop();
  window.scrollTo(0, 0);
}

// Home

function home() {
  show('home');
  $('hello').textContent = NAME ? `Hi ${NAME}!` : 'Hello!';
  $('start').innerHTML = `Let’s go${ladybug()}`;
  $('heroWings').innerHTML = butterfly({ body: false });
  cubes.hero.show("RUF'U".match(/[URF]'?/g).reduce(applyMove, SOLVED));
}

// Scanning

const SCAN_WORDS = ['Show me side 1', 'Turn it. Show me side 2', 'Turn it. Show me side 3', 'Turn it. Show me side 4'];

let missing = null; // which side was misread and must be shown again
let retries = 0;
let lastShown = 3;  // the side facing the camera when the scan ended

async function beginScan() {
  missing = null;
  retries = 0;
  painting = false;
  sides = [];
  top = null;
  wantTop = false;
  pins = blank();
  show('scan');
  scanner.attach($('video'), $('overlay'));
  drawScan('Turning on the camera. Press Allow if it asks');
  wakeVoice();
  say(SAY.hello);
  try {
    if (!await scanner.open()) return;
    $('scanText').textContent = SCAN_WORDS[0];
    say(SAY.hello, SAY.side[1]);
    for (const c of document.querySelectorAll('.camera')) c.classList.toggle('mirrored', scanner.mirrored);
    $('flip').hidden = !await scanner.hasOtherCamera();
  } catch (e) {
    show('noCamera');
    $('cameraHelp').textContent = {
      NotAllowedError: 'Ask a grown-up to allow the camera for this page in the browser settings.',
      NotFoundError: 'This device doesn’t seem to have a camera.',
      NotReadableError: 'Another app is using the camera. Close it and try again.',
    }[e.name] || (window.isSecureContext
      ? 'The camera didn’t start.'
      : 'The camera only works on a page that starts with https, or on localhost.');
  }
}

function drawScan(text) {
  $('scanText').textContent = text;
  $('scanButterfly').innerHTML = butterfly({ filled: sides.length });
  $('undo').disabled = sides.length === 0;
  $('turnArrow').toggleAttribute('hidden', sides.length === 0);
}

function onSide(side) {
  if (wantTop) {
    wantTop = false;
    top = side;
    scanner.setMode('idle');
    finishReading();
    return;
  }
  if (sides.length === 4) return;
  lastShown = missing ?? sides.length;
  sides.splice(lastShown, 0, side);
  missing = null;
  log('side taken', { number: sides.length });
  drawScan(sides.length < 4 ? SCAN_WORDS[sides.length] : 'All four wings!');
  if (sides.length < 4) {
    say(SAY.side[sides.length + 1]);
    return;
  }
  scanner.setMode('idle');
  setTimeout(prepare, 50); // work out the lesson during the pause
  $('turnArrow').toggleAttribute('hidden', true);
  setTimeout(() => { if (sides.length === 4 && !$('scan').hidden) finishReading(); }, 900);
}

function onRepeat() {
  $('scanText').textContent = wantTop ? 'That’s a side. Show me the top' : `I’ve seen this one. Turn it to side ${sides.length + 1}`;
  say(wantTop ? SAY.top : SAY.seen);
}

let front = 0;
function finishReading() {
  const cube = readCube(sides.map((s) => s.colours), pins, top?.colours);
  log('read', { sides: cube.sides.map((side) => side.map((c) => COLOURS[c].name)), order: cube.order, error: Math.round(cube.error * 1000) / 1000, unsure: cube.unsure, doubt: cube.doubt, withTop: Boolean(top) });
  const doubtful = cube.error > UNSURE || cube.doubt !== undefined;
  if (cube.unsure && !doubtful && !top) {
    wantTop = true;
    $('scanText').textContent = 'Now show me the top';
    say(SAY.top);
    scanner.setMode('scan');
    return;
  }
  // With a front camera, the side facing you is the one opposite the last side shown.
  front = scanner.mirrored ? cube.order[(cube.order.indexOf(lastShown) + 2) % 4] : lastShown;
  if (doubtful && retries < RETRIES) {
    // Keep the three good sides and look for the odd one out again.
    retries++;
    missing = cube.error > UNSURE ? oddOneOut(sides.map((s) => s.colours)) : cube.doubt;
    log('misread', { side: missing + 1 });
    scanner.forget(sides.splice(missing, 1)[0].colours);
    top = null;
    drawScan('One more look. Turn it to the side I missed');
    say(SAY.missed);
    scanner.setMode('scan');
    return;
  }
  if (doubtful) {
    // Show what the camera saw, not our best guess, so mistakes are easy to spot.
    guess = sides.map((s) => nameColours(s.colours, cube.shifts));
    openFix('I’m not sure about these colours', SAY.unsure);
    return;
  }
  guess = cube.sides;
  shifts = cube.shifts;
  start = toState(cube, front);
  openMatch();
}

// Fixing and colouring in

const blank = () => [0, 1, 2, 3].map(() => [null, null, null, null]);

function openPaint() {
  scanner.close();
  painting = true;
  top = null;
  front = 0;
  sides = blank().map((colours) => ({ colours, photo: null }));
  pins = blank();
  guess = blank();
  openFix('Colour in your cube', SAY.paint);
}

function openFix(title = 'Fix the colours', words = SAY.fix) {
  show('fix');
  $('fixTitle').textContent = title;
  $('fixHelp').textContent = painting
    ? 'Pick a colour, then tap the squares. After each side, turn the cube to the left to see the next one. Keep the top on top.'
    : 'Pick a colour, then tap any square that is wrong.';
  $('fixError').textContent = '';
  $('rescan').hidden = painting;
  say(words);
  $('sides').replaceChildren(...sides.map((side, s) => {
    const box = document.createElement('div');
    box.className = 'face';
    if (side.photo) box.append(side.photo);
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (let q = 0; q < 4; q++) {
      const b = document.createElement('button');
      const colour = () => {
        const c = guess[s][q];
        b.style.background = c === null ? '' : COLOURS[c].css;
        const where = ['top left', 'top right', 'bottom left', 'bottom right'][q];
        b.setAttribute('aria-label', `Side ${s + 1}, ${where}: ${c === null ? 'empty' : COLOURS[c].name}`);
      };
      b.onclick = () => { guess[s][q] = pins[s][q] = paint; colour(); };
      colour();
      grid.append(b);
    }
    box.append(grid);
    return box;
  }));
  $('palette').replaceChildren(...COLOURS.map((c, i) => {
    const b = document.createElement('button');
    b.style.background = c.css;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', c.name);
    b.setAttribute('aria-checked', i === paint);
    b.onclick = () => {
      paint = i;
      [...$('palette').children].forEach((el, k) => el.setAttribute('aria-checked', k === i));
    };
    return b;
  }));
}

function fixDone() {
  if (guess.flat().includes(null)) {
    $('fixError').textContent = 'Some squares are still empty.';
    return;
  }
  // Everything on this screen has now been looked at, so take it as it is shown.
  log('fixed by hand', { sides: guess.map((side) => side.map((c) => COLOURS[c].name)) });
  pins = guess.map((side) => [...side]);
  const cube = readCube(sides.map((s) => s.colours), pins, top?.colours);
  if (!cube) {
    $('fixError').textContent = 'These colours can’t make a real cube. Check each side again.';
    say(SAY.impossible);
    return;
  }
  shifts = cube.shifts;
  start = toState(cube, front);
  openMatch();
}

// Matching the picture, then the steps

function openMatch() {
  // Start from whichever side in front lets the camera see every turn.
  const lesson = plan(start);
  start = spin(start, lesson.spins);
  steps = lesson.steps;
  log('plan', { start, spins: lesson.spins, moves: steps.map((s) => `${s.goal}${s.move}${s.seen ? '' : '?'}`).join(' ') });
  show('match');
  cubes.match.show(start);
  say(SAY.match);
}

function beginSteps() {
  step = furthest = 0;
  if (!steps.length) { finish(); return; }
  show('steps');
  navigator.wakeLock?.request('screen').catch(() => {});
  scanner.attach($('video2'), $('overlay2'));
  drawStep();
}

const stateAt = (n) => steps.slice(0, n).reduce((state, s) => applyMove(state, s.move), start);

// One turn at a time. She holds the cube up as usual, the camera watches the back
// of it, and we only move on when the colours are right. Without the camera, she
// compares her cube with a picture.

let lookedAway = false; // true once the camera has seen something other than the unturned cube
let hintAt = 0;         // no spoken hints before this time
let askAt = 0;          // no picture question before this time
let resting = false;    // true during the pause after a good turn
let lastSeen = '';
let furthest = 0;       // the latest step shown, to catch up after the back button

const watching = () => Boolean(scanner.stream && shifts && !painting);

function drawStep(...before) {
  if ($('steps').hidden) show('steps');
  const now = steps[step], cube = stateAt(step), after = stateAt(step + 1);
  const again = steps[step - 1]?.move === now.move;
  const why = whyWords(now, cube, after, step === steps.length - 1, turnsLeft(steps, step));
  resting = false;
  lookedAway = false;
  lastSeen = '';
  furthest = Math.max(furthest, step);
  hintAt = performance.now() + 6000;
  askAt = performance.now() + (before.includes(SAY.lookAgain) ? 12000 : 6000);
  $('stepText').textContent = TURNS[now.move];
  $('why').textContent = why;
  $('showMe').hidden = !watching();
  $('showText').textContent = now.seen ? 'Hold it up so I can see' : 'Then press the pink button';
  $('tick').toggleAttribute('hidden', true);
  $('back').disabled = step === 0;
  $('next').disabled = false;
  const place = (i) => (i / steps.length) * 100;
  $('trail').innerHTML = steps.map((s, i) => `<i class="${i <= step ? 'past' : ''}" style="left:${place(i)}%"></i>` +
    (steps[i + 1]?.goal === s.goal ? '' : `<b style="left:${place(i + 1)}%"></b>`)).join('') + `<span>${bee()}</span>`;
  moveBee(step);
  $('trail').setAttribute('aria-label', `Step ${step + 1} of ${steps.length}`);
  cubes.step.demonstrate(cube, now.move);
  log('step', { number: step + 1, of: steps.length, goal: now.goal, move: now.move, before: cube.slice(20, 24), after: after.slice(20, 24), front: after.slice(8, 12) });
  const cheer = step === steps.length - 1 ? SAY.last : step > 0 && step === Math.floor(steps.length / 2) ? SAY.half : '';
  const ask = watching() && now.seen ? SAY.hold : SAY.press;
  say(...before, cheer, goalWords(now, steps[step - 1]), again && SAY.repeat, `${TURNS[now.move]}.`, why, ask);
  remind(`${TURNS[now.move]}.`, ask);
}

const moveBee = (n) => $('trail').style.setProperty('--at', `${(n / steps.length) * 100}%`);

function remind(...words) {
  clearTimeout(reminder);
  reminder = setTimeout(() => { say(SAY.slowly, ...words); remind(...words); }, 25000);
}

function onWatch(colours, heldFor) {
  if (resting || $('steps').hidden || !shifts || !steps[step].seen) return;
  const seen = colours && judge(stateAt(step), steps[step].move, colours, shifts);
  const words = colours ? seen?.wrong ? `wrong ${seen.wrong}` : seen || 'not sure' : 'no cube';
  if (words !== lastSeen) {
    lastSeen = words;
    log('checking', { saw: words, looksLike: colours && nameColours(colours, shifts).map((c) => COLOURS[c].name), colours: colours?.map((c) => c.map(Math.round)) });
  }
  if (seen !== 'same') lookedAway = true;
  if (seen === 'yes' && heldFor > 350) { goodTurn(); return; }
  // She pressed back, but her cube is already further on: catch up with it.
  if (!seen && colours && heldFor > 1000) {
    for (let i = step + 1; i <= furthest; i++) {
      if (!steps[i].seen || judge(stateAt(i), steps[i].move, colours, shifts) !== 'yes') continue;
      log('caught up', { from: step + 1, to: i + 1 });
      step = i;
      goodTurn();
      return;
    }
  }
  const now = performance.now();
  // It may well be right, but the camera can't be sure: let her compare.
  if (seen === 'maybe' && heldFor > 1500 && now > askAt) { openCheck(); return; }
  if (now < hintAt) return;
  if (seen === 'same' && lookedAway && heldFor > 2500) {
    hintAt = now + 12000;
    say(SAY.notYet, `${TURNS[steps[step].move]}.`);
  } else if (seen?.wrong && heldFor > 1800) {
    undo(seen.wrong);
  }
}

async function goodTurn() {
  resting = true;
  clearTimeout(reminder);
  $('next').disabled = $('back').disabled = true;
  const at = step, lesson = steps;
  log('good turn', { number: step + 1 });
  cubes.step.show(stateAt(step + 1));
  moveBee(step + 1);
  $('tick').toggleAttribute('hidden', !watching());
  $('stepText').textContent = 'Yes!';
  $('why').textContent = '';
  say(SAY.good[step % SAY.good.length]);
  await new Promise((r) => setTimeout(r, 2400));
  if ($('steps').hidden || step !== at || lesson !== steps || !resting) return;
  step++;
  if (step === steps.length) finish();
  else drawStep();
}

/** Put a wrong turn in the list, followed by the turn that undoes it. */
function undo(wrong) {
  log('wrong turn', { wrong });
  const cube = applyMove(stateAt(step), wrong), back = applyMove(cube, inverse(wrong));
  const { goal, colour } = steps[step];
  const extra = [wrong, inverse(wrong)].map((move) => ({ move, goal, colour, undo: true, seen: cube.slice(20) !== back.slice(20) }));
  steps = [...steps.slice(0, step), ...extra, ...steps.slice(step)];
  furthest += extra.length;
  step++;
  drawStep(SAY.undo);
}

function openCheck() {
  log('compare');
  show('check');
  cubes.check.show(stateAt(step + 1));
  say(SAY.check);
}

function checkYes() {
  show('steps');
  goodTurn();
}

function finish() {
  show('done');
  $('doneText').textContent = `You did it${comma}!`;
  log('finished');
  cubes.done.show(stateAt(steps.length));
  say(SAY.done);
  const colours = [['#ff8dbb', '#b8125a'], ['#c9a7f5', '#6b3fb5'], ['#fff', '#ff8dbb'], ['#b8125a', '#ffdcea']];
  $('party').innerHTML = Array.from({ length: 24 }, (_, i) => {
    const [colour, spot] = colours[i % 4];
    const at = `left:${(i * 37) % 100}%;--size:${44 + ((i * 29) % 50)}px;--delay:${(i % 11) * 0.22}s;--drift:${((i * 53) % 160) - 80}px`;
    return `<span style="${at}">${i % 2 ? ladybug() : butterfly({ colour, spot })}</span>`;
  }).join('');
}

// Buttons

$('start').onclick = beginScan;
$('retry').onclick = beginScan;
$('again').onclick = beginScan;
$('lost').onclick = beginScan;
$('rescan').onclick = beginScan;
$('paintInstead').onclick = openPaint;
$('paintFallback').onclick = openPaint;
$('restart').onclick = () => { say(''); home(); };
$('snap').onclick = () => scanner.snap();
$('undo').onclick = () => {
  if (sides.length === 4 && !wantTop) return;
  wantTop = false;
  missing = null;
  scanner.forget(sides.pop().colours);
  drawScan(`Show me side ${sides.length + 1} again`);
  say(SAY.again);
};
$('flip').onclick = () => {
  scanner.facing = scanner.facing === 'user' ? 'environment' : 'user';
  beginScan();
};
$('fixDone').onclick = fixDone;
$('matchYes').onclick = beginSteps;
$('matchNo').onclick = () => openFix();
$('next').onclick = () => { if (!resting) openCheck(); };
$('back').onclick = () => { if (!resting && step > 0) { step--; drawStep(); } };
$('checkYes').onclick = checkYes;
$('checkNo').onclick = () => drawStep(SAY.lookAgain);
$('sound').onclick = () => {
  const on = $('sound').getAttribute('aria-pressed') !== 'true';
  $('sound').setAttribute('aria-pressed', on);
  setVoice(on);
};
document.addEventListener('keydown', (e) => {
  if (e.repeat || $('steps').hidden) return;
  if (e.key === 'ArrowRight') $('next').click();
  if (e.key === 'ArrowLeft') $('back').click();
});

for (const stage of document.querySelectorAll('.pals')) {
  stage.insertAdjacentHTML('beforeend', `<div class="pal one">${butterfly()}</div><div class="pal two">${ladybug()}</div>`);
}

home();
