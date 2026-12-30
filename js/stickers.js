// Finds the side of a cube that has dark lines between its squares, whatever the
// colours are: four even patches of the same size, two by two, with something
// darker between them. A name printed on a square doesn't matter, because the
// patch simply flows round it.

// Tried in turn: the colour step allowed between neighbouring dots of one patch,
// and the brightness below which a dot belongs to no patch.
const PASSES = [[22, 65], [14, 80], [32, 50]];
const SMALL = 9, LARGE = 130; // width of a square, in dots
const GAP = 0.62;      // how dark the line must be, next to the squares beside it
const LEAN = 0.48;     // most the cube may be tilted, in radians

/** Every even, roughly square patch in the picture. */
function patches(data, size, [smooth, dark]) {
  const n = size * size, seen = new Uint8Array(n), stack = new Int32Array(n), found = [];
  for (let i = 0; i < n; i++) if (Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) < dark) seen[i] = 1;
  for (let start = 0; start < n; start += 3) {
    if (seen[start]) continue;
    let top = 0, count = 0, r = 0, g = 0, b = 0, x0 = size, x1 = 0, y0 = size, y1 = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top) {
      const i = stack[--top], x = i % size, y = (i - x) / size, p = i * 4;
      const R = data[p], G = data[p + 1], B = data[p + 2];
      count++; r += R; g += G; b += B;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let k = 0; k < 4; k++) {
        if (k === 0 ? x === 0 : k === 1 ? x === size - 1 : k === 2 ? y === 0 : y === size - 1) continue;
        const j = k === 0 ? i - 1 : k === 1 ? i + 1 : k === 2 ? i - size : i + size, q = j * 4;
        if (seen[j] || Math.abs(data[q] - R) + Math.abs(data[q + 1] - G) + Math.abs(data[q + 2] - B) > smooth) continue;
        seen[j] = 1;
        stack[top++] = j;
      }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (Math.min(w, h) < SMALL || Math.max(w, h) > LARGE * 1.3 || w > h * 1.8 || h > w * 1.8 || count < 0.45 * w * h) continue;
    found.push({ x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2, wide: (w + h) / 2, rgb: [r / count, g / count, b / count] });
  }
  return found;
}

/** Is there a line between two squares that is darker than both? */
function darkBetween(data, size, a, b) {
  const own = Math.min(Math.max(...a.rgb), Math.max(...b.rgb));
  for (let k = 0.3; k <= 0.7; k += 0.02) {
    const x = Math.round(a.x + (b.x - a.x) * k), y = Math.round(a.y + (b.y - a.y) * k);
    const p = (y * size + x) * 4;
    if (Math.max(data[p], data[p + 1], data[p + 2]) < own * GAP) return true;
  }
  return false;
}

/** The best side in the picture, or null. Squares are top-left, top-right, bottom-left, bottom-right. */
export function findStickers(data, size) {
  for (const pass of PASSES) {
    const found = twoByTwo(patches(data, size, pass), data, size);
    if (found) return found;
  }
  return null;
}

function twoByTwo(all, data, size) {
  let best = null;
  for (const a of all) {
    for (const b of all) {
      const ux = b.x - a.x, uy = b.y - a.y, u = Math.hypot(ux, uy), lean = Math.atan2(uy, ux);
      if (a === b || Math.abs(lean) > LEAN) continue;
      const wide = (a.wide + b.wide) / 2 / (Math.cos(lean) + Math.abs(Math.sin(lean))); // a tilted square fills a bigger box
      if (u < wide * 0.9 || u > wide * 1.6 || Math.abs(a.wide - b.wide) > wide * 0.4) continue;
      for (const c of all) {
        const vx = c.x - a.x, vy = c.y - a.y, v = Math.hypot(vx, vy);
        if (c === a || c === b || v < u * 0.7 || v > u * 1.43 || Math.abs(c.wide - a.wide) > wide * 0.4) continue;
        const skew = Math.abs(ux * vx + uy * vy) / (u * v);
        if (ux * vy - uy * vx <= 0 || skew > 0.35) continue;
        for (const d of all) {
          if (d === a || d === b || d === c || Math.abs(d.wide - a.wide) > wide * 0.5) continue;
          const off = Math.hypot(b.x + c.x - a.x - d.x, b.y + c.y - a.y - d.y) / u;
          if (off > 0.3) continue;
          const uneven = off + skew * 0.5 + Math.abs(Math.log(v / u)) * 0.7 + (Math.max(a.wide, b.wide, c.wide, d.wide) - Math.min(a.wide, b.wide, c.wide, d.wide)) / wide * 0.5;
          if (best && uneven >= best.uneven) continue;
          if (![[a, b], [c, d], [a, c], [b, d]].every(([p, q]) => darkBetween(data, size, p, q))) continue;
          best = {
            uneven, cells: [a, b, c, d], half: (u + v) / 2, tilt: lean,
            cx: (a.x + b.x + c.x + d.x) / 4, cy: (a.y + b.y + c.y + d.y) / 4,
          };
        }
      }
    }
  }
  return best;
}
