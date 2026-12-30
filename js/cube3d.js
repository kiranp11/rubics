// The 3D cube on screen, drawn with CSS transforms.

import { FACELETS, applyMove } from './cube.js';
import { COLOURS } from './colours.js';

const FACE_TURN = {
  F: '', B: 'rotateY(180deg)', R: 'rotateY(90deg)', L: 'rotateY(-90deg)', U: 'rotateX(90deg)', D: 'rotateX(-90deg)',
};
// How each layer turns: CSS turn, degrees, which axis, and which end of it.
const AXIS = { U: ['rotateY', -90, 1, 1], D: ['rotateY', 90, 1, -1], R: ['rotateX', 90, 0, 1], L: ['rotateX', -90, 0, -1] };

// Arrows lie on the front of the cube and ride along with the turning part.
const ARROWS = {
  U: 'M176 50H34M66 18 32 50l34 32',
  "U'": 'M24 50h142M134 18l34 32-34 32',
  R: 'M150 176V34M118 66l32-34 32 34',
  "R'": 'M150 24v142M118 134l32 34 32-34',
  D: 'M24 150h142M134 118l34 32-34 32',
  "D'": 'M176 150H34M66 118l-34 32 34 32',
  L: 'M50 24v142M18 134l32 34 32-34',
  "L'": 'M50 176V34M18 66l32-34 32 34',
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Cube3D {
  constructor(host) {
    this.run = 0;
    this.playing = [];
    this.scene = document.createElement('div');
    this.scene.className = 'cube';
    this.stickers = [];
    this.cubies = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const el = document.createElement('div');
      el.className = 'cubie';
      const place = `translate3d(calc(var(--s) * ${x / 2}), calc(var(--s) * ${-y / 2}), calc(var(--s) * ${z / 2}))`;
      el.style.transform = place;
      for (const face of Object.keys(FACE_TURN)) {
        const side = document.createElement('div');
        side.className = 'side';
        side.style.transform = `${FACE_TURN[face]} translateZ(calc(var(--s) / 2))`;
        const i = FACELETS.findIndex((f) => f.face === face && String(f.pos) === String([x, y, z]));
        if (i >= 0) {
          const sticker = document.createElement('i');
          side.append(sticker);
          this.stickers[i] = sticker;
        }
        el.append(side);
      }
      this.cubies.push({ el, pos: [x, y, z], place });
      this.scene.append(el);
    }
    this.arrow = document.createElement('div');
    this.arrow.className = 'arrow';
    this.arrowPlace = 'translateZ(calc(var(--s) * 1.02))';
    this.arrow.style.transform = this.arrowPlace;
    this.scene.append(this.arrow);
    host.classList.add('cubehost');
    host.append(this.scene);
    this.allowDrag(host);
  }

  // Drag to peek at the other sides; it springs back when let go.
  allowDrag(host) {
    let from = null;
    host.addEventListener('pointerdown', (e) => {
      from = [e.clientX, e.clientY];
      host.setPointerCapture(e.pointerId);
      this.scene.classList.add('dragging');
    });
    host.addEventListener('pointermove', (e) => {
      if (!from) return;
      this.scene.style.setProperty('--dy', `${(e.clientX - from[0]) * 0.7}deg`);
      this.scene.style.setProperty('--dx', `${(from[1] - e.clientY) * 0.5}deg`);
    });
    const end = () => {
      from = null;
      this.scene.classList.remove('dragging');
      this.scene.style.removeProperty('--dx');
      this.scene.style.removeProperty('--dy');
    };
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', end);
  }

  show(state) {
    this.stop();
    this.paint(state);
  }

  paint(state) {
    this.state = state;
    this.stickers.forEach((el, i) => { el.style.background = COLOURS[state[i]].css; });
  }

  stop() {
    this.run++;
    this.playing.forEach((a) => a.cancel());
    this.playing = [];
    this.arrow.innerHTML = '';
  }

  /** Turn one layer. Resolves when the turn has finished; the turn stays shown. */
  async turn(move, ms) {
    const [fn, degrees, axis, end] = AXIS[move[0]];
    const angle = move.endsWith("'") ? -degrees : degrees;
    const frames = (place) => [{ transform: `${fn}(0deg) ${place}` }, { transform: `${fn}(${angle}deg) ${place}` }];
    const options = { duration: ms, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' };
    const moving = this.cubies.filter((c) => c.pos[axis] === end);
    this.playing = [
      ...moving.map((c) => c.el.animate(frames(c.place), options)),
      this.arrow.animate(frames(this.arrowPlace), options),
    ];
    await Promise.all(this.playing.map((a) => a.finished)).catch(() => {});
  }

  /** Keep demonstrating one move until something else is shown. */
  async demonstrate(state, move) {
    this.show(state);
    const run = this.run;
    while (run === this.run) {
      const d = ARROWS[move];
      this.arrow.innerHTML = `<svg viewBox="0 0 200 200"><path class="edge" d="${d}"/><path d="${d}"/></svg>`;
      await wait(1600);
      if (run !== this.run) return;
      await this.turn(move, 2000);
      if (run !== this.run) return;
      this.arrow.innerHTML = '';
      await wait(2000);
      if (run !== this.run) return;
      this.playing.forEach((a) => a.cancel());
      this.playing = [];
    }
  }

  /** Turn once, quickly, and keep the result. */
  async advance(state, move) {
    this.show(state);
    const run = this.run;
    await this.turn(move, 260);
    if (run === this.run) this.show(applyMove(state, move));
  }
}
