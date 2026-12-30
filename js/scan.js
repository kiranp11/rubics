// Watches the camera and takes a picture of each side when the cube is held still.

import { FRAME, TILTS, findFace, nearMiss, sampleAt } from './detect.js';
import { keepPicture, log } from './log.js';
import { COLOURS, nameColours, toLab, difference } from './colours.js';

const HOLD = 700;          // ms the cube must be still
const REMIND = 2500;       // ms of showing a side we already have before saying so
const PAUSE = 900;         // rest after each picture
const GONE = 5;            // frames without a cube before we start over
const GONE_WATCHING = 9;   // more patient while checking a turn

const alike = (a, b, limit) => a.every((rgb, i) => difference(toLab(rgb), toLab(b[i])) < limit);

export class Scanner {
  constructor(video, overlay, { onSide, onRepeat, onWatch }) {
    this.attach(video, overlay);
    this.onWatch = onWatch;
    this.mode = 'idle'; // 'scan' takes pictures, 'watch' only reports what it sees
    this.onSide = onSide;
    this.onRepeat = onRepeat;
    this.small = document.createElement('canvas');
    this.small.width = this.small.height = FRAME;
    this.smallCtx = this.small.getContext('2d', { willReadFrequently: true });
    this.facing = 'user';
  }

  /** Show the camera in a different place on the page. */
  attach(video, overlay) {
    if (this.video && this.video !== video) this.video.srcObject = null;
    this.video = video;
    this.overlay = overlay;
    this.ctx = overlay.getContext('2d');
    if (this.stream && video.srcObject !== this.stream) {
      video.srcObject = this.stream;
      video.play().catch(() => {});
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.still = null;
    this.missing = 0;
  }

  async open() {
    this.close();
    const turn = this.turn;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: this.facing, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (turn !== this.turn) { stream.getTracks().forEach((t) => t.stop()); return false; }
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    if (turn !== this.turn) return false;
    // Laptops don't say which way the camera faces; treat those as facing you.
    this.mirrored = stream.getVideoTracks()[0].getSettings().facingMode !== 'environment';
    this.reset();
    this.loop(turn);
    return true;
  }

  close() {
    this.turn = (this.turn || 0) + 1;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  async hasOtherCamera() {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === 'videoinput').length > 1;
  }

  /** Forget a side, so it can be shown again. */
  forget(colours) {
    this.taken = this.taken.filter((t) => t !== colours);
    this.still = null;
  }

  reset() {
    this.taken = [];
    this.lined = 0;
    this.repeatSince = null;
    this.missing = 0;
    this.still = null;
    this.restUntil = 0;
  }

  grab() {
    const { videoWidth: w, videoHeight: h } = this.video;
    if (!w) return null;
    const size = Math.min(w, h);
    this.crop = [(w - size) / 2, (h - size) / 2, size, size];
    this.smallCtx.drawImage(this.video, ...this.crop, 0, 0, FRAME, FRAME);
    return this.smallCtx.getImageData(0, 0, FRAME, FRAME).data;
  }

  loop(turn) {
    if (turn !== this.turn) return;
    const data = this.grab();
    if (data && this.mode !== 'idle') this.look(data, performance.now());
    setTimeout(() => this.loop(turn), 60);
  }

  look(data, now) {
    this.frame = (this.frame || 0) + 1;
    // Once it's clear that this cube has dark lines, look for nothing else.
    const lined = this.lined >= 5;
    const face = (this.seen && !lined && findFace(data, this.seen)) || findFace(data, null, [TILTS[this.frame % 3]], lined);
    if (face?.lined) this.lined++;
    this.seen = face;
    this.note(face, now);
    keepPicture(this.video, this.crop, this.mode, Boolean(face));
    if (!face) {
      if (++this.missing >= (this.mode === 'watch' ? GONE_WATCHING : GONE)) {
        this.still = null;
        if (this.mode === 'watch') this.onWatch(null, 0);
      }
      this.draw(null, 0);
      return;
    }
    this.missing = 0;
    const seen = face.cells.map((c) => c.rgb);
    if (!this.still || !alike(seen, this.still.mean, 0.07)) {
      this.still = { since: now, mean: seen, n: 1 };
    } else {
      const s = this.still;
      s.n = Math.min(s.n + 1, 12);
      s.mean = s.mean.map((rgb, i) => rgb.map((v, k) => v + (seen[i][k] - v) / s.n));
    }
    if (this.mode === 'watch') {
      this.draw(face, 0);
      if (this.still.n >= 3) this.onWatch(this.still.mean, now - this.still.since);
      return;
    }
    if (now < this.restUntil) { this.still.since = now; this.draw(null, 0); return; }

    // A side we already have is never taken twice by itself. Two sides that
    // really are identical are very rare; the camera button handles those.
    if (this.taken.some((side) => alike(this.still.mean, side, 0.085))) {
      this.still.since = now;
      this.repeatSince ??= now;
      if (now - this.repeatSince > REMIND) { this.repeatSince = now + REMIND; this.onRepeat(); }
      this.draw(null, 0);
      return;
    }
    this.repeatSince = null;
    const progress = (now - this.still.since) / HOLD;
    this.draw(face, Math.min(1, progress));
    if (progress >= 1 && this.still.n >= 4) this.take(this.still.mean, face);
  }

  /** Every two seconds, log how well the cube is being seen. */
  note(face, now) {
    const n = (this.notes ||= { from: now, frames: 0, found: 0, nearMiss: 0, half: 0, slowest: 0 });
    n.frames++;
    n.slowest = Math.max(n.slowest, Math.round(performance.now() - now));
    if (face) { n.found++; n.half = Math.round(face.half); n.tilt = face.tilt; n.at = [Math.round(face.cx), Math.round(face.cy)]; n.colours = face.cells.map((c) => c.rgb.map(Math.round)); }
    else if (nearMiss.score > n.nearMiss) {
      n.nearMiss = Math.round(nearMiss.score * 100) / 100;
      n.nearly = { half: Math.round(nearMiss.half), at: [Math.round(nearMiss.tx), Math.round(nearMiss.ty)], colours: nearMiss.cells.map((c) => c.rgb.map(Math.round)) };
    }
    if (now - n.from < 2000) return;
    const { from, ...rest } = n;
    log('seeing', { mode: this.mode, ...rest });
    this.notes = null;
  }

  /** Take a picture now, whether or not a cube was noticed. */
  snap() {
    const data = this.grab();
    if (!data) return;
    const face = findFace(data) || sampleAt(data);
    this.take(face.cells.map((c) => c.rgb), face);
  }

  take(colours, face) {
    const [x, y, size] = this.crop;
    const scale = size / FRAME, half = face.half * 1.25;
    const photo = document.createElement('canvas');
    photo.width = photo.height = 160;
    photo.getContext('2d').drawImage(this.video,
      x + (face.cx - half) * scale, y + (face.cy - half) * scale, half * 2 * scale, half * 2 * scale, 0, 0, 160, 160);
    this.taken.push(colours);
    log('picture', { half: Math.round(face.half), score: face.score && Math.round(face.score * 100) / 100, colours: colours.map((c) => c.map(Math.round)) });
    this.repeatSince = null;
    this.still = null;
    this.restUntil = performance.now() + PAUSE;
    this.draw(null, 0);
    this.onSide({ colours, photo });
  }

  draw(face, progress) {
    const { ctx } = this;
    const k = this.overlay.width / FRAME;
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    const { cx, cy, half } = face || { cx: FRAME / 2, cy: FRAME / 2, half: 70 };
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const h = half * k * 1.05;
    ctx.save();
    ctx.translate(cx * k, cy * k);
    ctx.rotate(face?.tilt || 0);
    ctx.beginPath();
    ctx.roundRect(-h, -h, h * 2, h * 2, h * 0.18);
    ctx.restore();
    ctx.setLineDash(face ? [] : [2, 26]);
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    if (!face) return;
    if (progress > 0) {
      ctx.setLineDash([8 * h * progress, 1e4]);
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#b8125a';
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth = Math.min(6, h * 0.05);
    ctx.strokeStyle = '#fff';
    const names = nameColours(face.cells.map((c) => c.rgb));
    for (const [i, c] of face.cells.entries()) {
      ctx.beginPath();
      ctx.arc(c.x * k, c.y * k, Math.min(24, h * 0.22), 0, 7);
      ctx.fillStyle = COLOURS[names[i]].css;
      ctx.fill();
      ctx.stroke();
    }
  }
}
