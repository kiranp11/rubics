// Finds a 2x2 cube face anywhere in a square camera frame, at any size from
// about a twelfth of the frame upwards, tilted up to about 20 degrees.
//
// A cube face is four flat patches that meet at a point, with a line or a colour
// change between neighbours, and an outline that stands out from what is behind
// it. People, clothes and furniture almost never have all of those together.
//
// A cube with dark lines between its squares is much easier, so stickers.js looks
// for that first. The search here is for all-plastic cubes without dark lines.

import { toLab, difference } from './colours.js';
import { findStickers } from './stickers.js';

export const FRAME = 320;
const HALVES = [];
for (let h = 12.5; h < 130; h *= 1.16) HALVES.push(h);
export const TILTS = [0, 0.26, -0.26];

const MAX_SPREAD = 1500;    // colour variance allowed inside one square
const MAX_PLAIN = 500;      // and in the plain part of a square with printing on it
const MIN_GAP = 7;          // brightness change that counts as a line
const MIN_DIFFERENT = 0.05; // colour change that counts as a different square
const MIN_OUTLINE = 6;      // of 8 outer edges that must stand out

const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
const INNER = [[0, 1], [2, 3], [0, 2], [1, 3]];
// Outer edges: which square, and which way is out.
const OUTER = [[0, 0, -1], [1, 0, -1], [0, -1, 0], [2, -1, 0], [1, 1, 0], [3, 1, 0], [2, 0, 1], [3, 0, 1]];

/** Turn the frame about its middle. Pixels from outside the frame are transparent. */
function tilted(data, angle) {
  if (!angle) return data;
  const out = new Uint8ClampedArray(data.length);
  const c = Math.cos(angle), s = Math.sin(angle), m = FRAME / 2;
  for (let y = 0; y < FRAME; y++) {
    for (let x = 0; x < FRAME; x++) {
      const dx = x + 0.5 - m, dy = y + 0.5 - m;
      const sx = Math.floor(m + dx * c - dy * s), sy = Math.floor(m + dx * s + dy * c);
      if (sx < 0 || sy < 0 || sx >= FRAME || sy >= FRAME) continue;
      const from = (sy * FRAME + sx) * 4, to = (y * FRAME + x) * 4;
      out[to] = data[from]; out[to + 1] = data[from + 1]; out[to + 2] = data[from + 2]; out[to + 3] = 255;
    }
  }
  return out;
}

const W = FRAME + 1;

/** Running totals, so the average colour of any rectangle is quick to look up. */
function totals(data) {
  const t = new Float64Array(W * W * 4);
  for (let y = 0; y < FRAME; y++) {
    let r = 0, g = 0, b = 0, q = 0;
    for (let x = 0; x < FRAME; x++) {
      const i = (y * FRAME + x) * 4;
      const R = data[i], G = data[i + 1], B = data[i + 2];
      r += R; g += G; b += B; q += R * R + G * G + B * B;
      const at = ((y + 1) * W + x + 1) * 4, up = at - W * 4;
      t[at] = t[up] + r; t[at + 1] = t[up + 1] + g; t[at + 2] = t[up + 2] + b; t[at + 3] = t[up + 3] + q;
    }
  }
  return t;
}

function patch(t, cx, cy, rx, ry = rx) {
  const x0 = Math.max(0, Math.round(cx - rx)), y0 = Math.max(0, Math.round(cy - ry));
  const x1 = Math.min(FRAME, Math.max(x0 + 1, Math.round(cx + rx))), y1 = Math.min(FRAME, Math.max(y0 + 1, Math.round(cy + ry)));
  const a = (y0 * W + x0) * 4, b = (y0 * W + x1) * 4, c = (y1 * W + x0) * 4, d = (y1 * W + x1) * 4;
  const n = (x1 - x0) * (y1 - y0);
  const r = (t[d] - t[b] - t[c] + t[a]) / n;
  const g = (t[d + 1] - t[b + 1] - t[c + 1] + t[a + 1]) / n;
  const l = (t[d + 2] - t[b + 2] - t[c + 2] + t[a + 2]) / n;
  const spread = (t[d + 3] - t[b + 3] - t[c + 3] + t[a + 3]) / n - r * r - g * g - l * l;
  return { x: cx, y: cy, rgb: [r, g, l], spread };
}

/**
 * The white square with the maker's name printed on it: its colour is read from
 * the plain strips on either side of the printing. Null if it isn't one.
 */
function printed(t, c, h) {
  for (const [dx, dy] of [[0, 1], [1, 0]]) {
    const strips = [-1, 1].map((k) => {
      let best = null;
      for (const far of [0.28, 0.34, 0.4]) {
        const q = patch(t, c.x + dx * k * h * far, c.y + dy * k * h * far, h * (dx ? 0.05 : 0.27), h * (dy ? 0.05 : 0.27));
        if (q.spread < MAX_PLAIN && (!best || luma(q.rgb) > luma(best.rgb))) best = q;
      }
      return best;
    });
    if (strips.some((q) => !q || luma(q.rgb) < luma(c.rgb) + 4)) continue;
    const labs = strips.map((q) => toLab(q.rgb));
    if (labs.some((l) => l[0] < 0.6 || Math.hypot(l[1], l[2]) > 0.07) || difference(...labs) > 0.04) continue;
    return { ...c, printed: true, rgb: [0, 1, 2].map((k) => (strips[0].rgb[k] + strips[1].rgb[k]) / 2), spread: Math.max(strips[0].spread, strips[1].spread) };
  }
  return null;
}

const luma = (rgb) => 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];

/** How strongly a line shows between two points: the biggest brightness bump on the way. */
function lineBetween(t, a, b, width) {
  const across = Math.abs(a.x - b.x) > Math.abs(a.y - b.y);
  const from = across ? a.x : a.y, to = across ? b.x : b.y;
  const la = luma(a.rgb), lb = luma(b.rgb);
  const steps = Math.max(4, Math.round(Math.abs(to - from)));
  let bump = 0;
  for (let i = 1; i < steps; i++) {
    const p = from + ((to - from) * i) / steps;
    const here = across ? patch(t, p, a.y, 0.5, width) : patch(t, a.x, p, width, 0.5);
    bump = Math.max(bump, Math.abs(luma(here.rgb) - (la + ((lb - la) * i) / steps)));
  }
  return bump;
}

/** True if the change between two squares happens at the line, not gradually. */
function sharp(t, a, b, la, lb, d, line, h) {
  const across = Math.abs(a.x - b.x) > Math.abs(a.y - b.y);
  const reach = h * 0.32, thin = Math.max(0.5, h * 0.03), long = h * 0.24;
  for (const [from, sign, own, other] of [[a, 1, la, lb], [b, -1, lb, la]]) {
    if (from.printed) continue; // the letters may reach the edge
    const strip = across ? patch(t, from.x + sign * reach, from.y, thin, long) : patch(t, from.x, from.y + sign * reach, long, thin);
    if (d > MIN_DIFFERENT) {
      const lab = toLab(strip.rgb);
      if (difference(lab, own) > 0.3 * difference(lab, other)) return false;
    } else if (Math.abs(luma(strip.rgb) - luma(from.rgb)) > Math.max(5, line * 0.6)) return false;
  }
  return true;
}

/**
 * Could these four colours be cube squares? Pale skin and walls look a bit like
 * white, but real white is about as bright as the brightest square and clearly
 * brighter than red or blue in the same light.
 */
export function likeStickers(labs) {
  const pale = labs.filter((c) => Math.hypot(c[1], c[2]) < 0.07);
  if (!pale.length) return true;
  const light = pale.map((c) => c[0]);
  const low = Math.min(...light), high = Math.max(...light);
  if (high - low > 0.12) return false;
  if (pale.length === 4) return low > 0.8 && high - low < 0.08;
  return labs.every((c) => {
    if (pale.includes(c)) return true;
    const redOrBlue = c[2] < -0.05 || (c[1] > 0.08 && c[2] < 0.1);
    return low > c[0] + (redOrBlue ? 0.18 : c[0] > 0.75 && c[2] > 0.08 ? -0.1 : 0.05);
  });
}

/** Search one turned frame. Returns the best face in that frame's own coordinates. */
function search(t, tilt, near) {
  let best = null;
  for (const h of HALVES) {
    if (near && Math.abs(Math.log(h / near.half)) > 0.2) continue;
    const step = Math.max(2, h * 0.13), o = h / 2, r = h * 0.29;
    const [x0, x1, y0, y1] = near
      ? [near.tx - h * 0.4, near.tx + h * 0.4, near.ty - h * 0.4, near.ty + h * 0.4]
      : [h, FRAME - h, h, FRAME - h];
    for (let cy = Math.max(h, y0); cy <= Math.min(FRAME - h, y1); cy += step) {
      next: for (let cx = Math.max(h, x0); cx <= Math.min(FRAME - h, x1); cx += step) {
        const cells = [];
        let spread = 0, patchy = 0, busy = -1;
        for (const [dx, dy] of CORNERS) {
          const c = patch(t, cx + dx * o, cy + dy * o, r);
          // One square may be patchy: a printed name or shine.
          if (c.spread > MAX_SPREAD && ++patchy > 1) continue next;
          if (c.spread > MAX_PLAIN && (busy < 0 || c.spread > cells[busy].spread)) busy = cells.length;
          cells.push(c);
        }
        const name = busy >= 0 && printed(t, cells[busy], h);
        if (name) { cells[busy] = name; patchy = 1; }
        for (const c of cells) {
          if (c.spread > MAX_SPREAD * 4) continue next;
          spread += Math.min(c.spread, MAX_SPREAD);
        }
        const labs = [];
        let vivid = 0;
        for (const c of cells) {
          const lab = toLab(c.rgb);
          const chroma = Math.hypot(lab[1], lab[2]);
          if (lab[0] < 0.25) continue next;
          // Strongly coloured or white. Skin, wood and walls fall in between.
          // In a very bright picture yellow and white squares are nearly the same.
          const sticker = chroma > 0.09 || (chroma < 0.05 && lab[0] > 0.6) || lab[0] > 0.93;
          if (!sticker && (++patchy > 1 || (chroma < 0.05 && lab[0] < 0.5))) continue next;
          vivid += chroma < 0.05 || lab[0] > 0.93 ? 0.12 : Math.min(chroma, 0.16);
          labs.push(lab);
        }
        if (!likeStickers(labs)) continue;
        let inner = 0;
        for (const [a, b] of INNER) {
          const d = difference(labs[a], labs[b]);
          const line = d > 0.12 ? 0 : lineBetween(t, cells[a], cells[b], r * 0.8);
          if (d < MIN_DIFFERENT && line < MIN_GAP) continue next;
          if (!sharp(t, cells[a], cells[b], labs[a], labs[b], d, line, h)) continue next;
          inner += Math.min(0.15, Math.max(d, line / 250));
        }
        let outline = 0, edge = 0;
        for (const [k, dx, dy] of OUTER) {
          const c = cells[k];
          const out = patch(t, c.x + dx * h * 0.85, c.y + dy * h * 0.85, r * (dx ? 0.5 : 0.8), r * (dy ? 0.5 : 0.8));
          const d = difference(labs[k], toLab(out.rgb));
          const line = d > 0.12 ? 0 : lineBetween(t, c, out, r * 0.8);
          if (d > MIN_DIFFERENT || line > MIN_GAP) outline++;
          edge += Math.min(0.15, Math.max(d, line / 250));
        }
        if (outline < MIN_OUTLINE) continue;
        // A page of writing looks a little like a white side with a name on it.
        if (name && labs.every((l) => Math.hypot(l[1], l[2]) < 0.07)) patchy += 2;
        const score = inner + edge * 0.6 + vivid * 0.8 + outline * 0.05 - spread / 12000 - patchy * 0.1;
        if (!best || score > best.score) best = { tx: cx, ty: cy, half: h, tilt, cells, score };
      }
    }
  }
  return best;
}

/** Describe a face in the coordinates of the frame itself. */
function untilt(face) {
  if (!face) return null;
  const c = Math.cos(face.tilt), s = Math.sin(face.tilt), m = FRAME / 2;
  const back = (x, y) => [m + (x - m) * c - (y - m) * s, m + (x - m) * s + (y - m) * c];
  const [cx, cy] = back(face.tx, face.ty);
  return { ...face, cx, cy, cells: face.cells.map((q) => { const [x, y] = back(q.x, q.y); return { ...q, x, y }; }) };
}

/** Where a point of the frame lands after tilting it. */
function toTilted(x, y, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), m = FRAME / 2;
  return [m + (x - m) * c + (y - m) * s, m - (x - m) * s + (y - m) * c];
}

const MIN_SCORE = 1.6;
const KEEP_SCORE = 1.3; // enough to keep following a cube we already have
export const nearMiss = { score: 0 }; // the best thing in the last search, found or not

/**
 * Best cube face in the frame, or null. Cells are top-left, top-right,
 * bottom-left, bottom-right.
 *
 * Pass the last face found to look near it, which is quick. Otherwise the whole
 * frame is searched at the given tilts; searching one tilt per frame keeps a
 * slow tablet responsive. The face has lined: true if the cube has dark lines;
 * pass linedOnly to look for nothing else.
 */
export function findFace(data, last = null, tilts = TILTS, linedOnly = false) {
  const stickers = findStickers(data, FRAME);
  if (stickers) return { ...stickers, lined: true, score: 3 - stickers.uneven };
  if (linedOnly) { Object.assign(nearMiss, { score: 0, half: 0, cells: [] }); return null; }
  let best = null;
  for (const tilt of last ? TILTS : tilts) {
    let near = null;
    if (last) {
      const [tx, ty] = toTilted(last.cx, last.cy, tilt);
      near = { tx, ty, half: last.half };
    }
    const found = search(totals(tilted(data, tilt)), tilt, near);
    if (found && (!best || found.score > best.score + 0.03)) best = found;
  }
  Object.assign(nearMiss, best || { score: 0, half: 0, cells: [] });
  return best && best.score > (last ? KEEP_SCORE : MIN_SCORE) ? untilt(best) : null;
}

/** The four squares in the middle of the frame, whether or not a cube is there. */
export function sampleAt(data, half = 80) {
  const t = totals(data), m = FRAME / 2;
  return {
    cx: m, cy: m, half, tilt: 0,
    cells: CORNERS.map(([dx, dy]) => {
      const c = patch(t, m + (dx * half) / 2, m + (dy * half) / 2, half * 0.25);
      return printed(t, c, half) || c;
    }),
  };
}
