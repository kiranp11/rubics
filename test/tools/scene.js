// Draws made-up webcam pictures for testing: a hand-held cube in front of a person or photo.

export const PAINT = {
  stickers: [[222, 224, 226], [178, 26, 38], [22, 142, 72], [224, 206, 48], [238, 104, 34], [20, 74, 172]],
  stickerless: [[236, 238, 238], [214, 48, 56], [40, 184, 92], [236, 226, 60], [250, 136, 48], [36, 118, 214]],
};

export function makeRandom(seed) {
  return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
}

const RAINBOW = [[200, 40, 80], [235, 200, 50], [230, 100, 50], [50, 80, 190], [30, 150, 90]]; // the letters of the real name
const SKIN = [[224, 178, 150], [188, 138, 108], [140, 96, 72], [96, 64, 48]];

export function person(rnd, size) {
  const skin = SKIN[Math.floor(rnd() * 4)], hair = [40 + rnd() * 40, 28 + rnd() * 25, 22 + rnd() * 15];
  const wall = [150 + rnd() * 90, 150 + rnd() * 80, 140 + rnd() * 80];
  const shirt = [rnd() * 240, rnd() * 240, rnd() * 240], shirt2 = [rnd() * 240, rnd() * 240, rnd() * 240];
  const stripes = rnd() < 0.5 ? size * (0.02 + rnd() * 0.06) : 0;
  const fx = size * (0.35 + rnd() * 0.3), fy = size * (0.25 + rnd() * 0.15), r = size * (0.13 + rnd() * 0.1);
  return (x, y) => {
    const d = Math.hypot((x - fx) / r, (y - fy) / (r * 1.3));
    if (d < 1) {
      const eye = Math.min(Math.hypot(x - fx - r * 0.4, y - fy + r * 0.1), Math.hypot(x - fx + r * 0.4, y - fy + r * 0.1));
      if (eye < r * 0.13) return [40, 30, 28];
      if (Math.hypot(x - fx, (y - fy - r * 0.6) * 2.4) < r * 0.35) return [170, 80, 80];
      return skin.map((v) => v * (1.05 - 0.25 * (x - fx + r) / (2 * r)));
    }
    if (d < 1.28 && y < fy + r * 0.6) return hair;
    if (y > fy + r * 1.45 && Math.abs(x - fx) < r * 2.2) return stripes && Math.floor(y / stripes) % 2 ? shirt2 : shirt;
    return wall.map((v) => v * (0.8 + 0.25 * x / size));
  };
}

/** cube: { cx, cy, half, roll, yaw, pitch, colours, kind, light: [r, g, b], fingers, glare, haze: [strength, x, y],
 * logo: { at: which square, turn: quarter turns, tall, ink: [r, g, b], slant: true if it runs from corner to corner },
 * line: width of the dark lines, for kind 'stickers' } */
export function drawScene(size, background, cube, rnd, noise = 12) {
  const out = new Uint8ClampedArray(size * size * 4);
  const paint = cube && PAINT[cube.kind];
  const black = cube?.kind === 'stickers';
  const c = cube && Math.cos(cube.roll), s = cube && Math.sin(cube.roll);
  const shade = (rgb, k) => rgb.map((v) => v * k);
  const pixel = (x, y) => {
    let col = background(x, y);
    if (!cube) return col;
    const dx = x - cube.cx, dy = y - cube.cy;
    const w = cube.half * Math.cos(cube.yaw), h = cube.half * Math.cos(cube.pitch);
    const u = (dx * c + dy * s) / w, v = (-dx * s + dy * c) / h;
    const face = (a, b, colours, dim) => {
      const seam = Math.min(Math.abs(a), Math.abs(b)), edge = 1 - Math.max(Math.abs(a), Math.abs(b));
      const k = colours[(b > 0 ? 2 : 0) + (a > 0 ? 1 : 0)];
      const logo = colours === cube.colours && cube.logo;
      if (logo && k === 0 && logo.at === (b > 0 ? 2 : 0) + (a > 0 ? 1 : 0)) {
        // The maker's name: a row of letters across the middle of a white square.
        const p = Math.abs(a) * 2 - 1, q = Math.abs(b) * 2 - 1, [along, up] = logo.slant ? [(p + (logo.turn % 2 ? q : -q)) * 0.71, (q - (logo.turn % 2 ? p : -p)) * 0.71] : logo.turn % 2 ? [q, p] : [p, q];
        const letter = (along + 0.8) * 4.4;
        if (Math.abs(up) < logo.tall && Math.abs(along) < 0.8 && (letter % 1 < 0.45 || (letter % 1 < 0.8 && Math.abs(up) > logo.tall * 0.6))) return shade(logo.slant ? RAINBOW[Math.floor(letter) % 5] : logo.ink, dim);
      }
      if (black) return seam < (cube.line || 0.05) || edge < (cube.line || 0.06) ? [24, 24, 26] : shade(paint[k], dim);
      return shade(paint[k], seam < 0.03 || edge < 0.04 ? dim * 0.7 : dim);
    };
    const sideW = 2 * Math.abs(Math.tan(cube.yaw)), topH = 2 * Math.abs(Math.tan(cube.pitch));
    if (Math.abs(u) < 1 && Math.abs(v) < 1) {
      col = face(u, v, cube.colours, 1 + 0.12 * u * cube.slope);
      // A pale shine that fades across the side, as on a glossy cube near a window or screen.
      if (cube.haze) { const g = cube.haze[0] * Math.max(0, Math.min(1, 0.5 + (u * cube.haze[1] + v * cube.haze[2]) / 2)); col = col.map((q) => q + (255 - q) * g); }
      if (cube.glare) { const g = Math.exp(-((u - cube.glare[0]) ** 2 + (v - cube.glare[1]) ** 2) / 0.05) * 90; col = col.map((q) => q + g); }
    } else if (Math.abs(v) < 1 && u * Math.sign(cube.yaw) > 1 && Math.abs(u) < 1 + sideW) {
      col = face(((Math.abs(u) - 1) / sideW) * 2 - 1, v, cube.side, 0.75);
    } else if (Math.abs(u) < 1 && v * Math.sign(cube.pitch) > 1 && Math.abs(v) < 1 + topH) {
      col = face(u, ((Math.abs(v) - 1) / topH) * 2 - 1, cube.top, 0.85);
    }
    for (const f of cube.fingers || []) if (Math.hypot((u - f[0]) / 0.3, (v - f[1]) / 0.2) < 1) col = cube.skin;
    return col.map((q, i) => q * cube.light[i]);
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const a = pixel(x + 0.25, y + 0.25), b = pixel(x + 0.75, y + 0.75); // soften edges a little
    for (let k = 0; k < 3; k++) out[i + k] = (a[k] + b[k]) / 2 + (rnd() - 0.5) * noise * 2;
    out[i + 3] = 255;
  }
  return out;
}

export function randomCube(rnd, size, halfMin, halfMax) {
  const half = size * (halfMin + rnd() * (halfMax - halfMin));
  const four = () => [0, 1, 2, 3].map(() => Math.floor(rnd() * 6));
  const room = size / 2 - half * 1.25, bright = 0.75 + rnd() * 0.35;
  return {
    half, cx: size / 2 + (rnd() * 2 - 1) * room * 0.8, cy: size / 2 + (rnd() * 2 - 1) * room * 0.8,
    roll: (rnd() * 2 - 1) * 0.32, yaw: (rnd() * 2 - 1) * 0.4, pitch: (rnd() * 2 - 1) * 0.35, slope: rnd() * 2 - 1,
    colours: four(), side: four(), top: four(), kind: rnd() < 0.5 ? 'stickers' : 'stickerless',
    light: [1, 1, 1].map(() => bright * (1 + (rnd() * 2 - 1) * 0.1)),
    fingers: [[-1.1, 0.2 + rnd() * 0.5], [1.1, 0.2 + rnd() * 0.5]], skin: SKIN[Math.floor(rnd() * 4)],
    glare: rnd() < 0.4 ? [rnd() * 2 - 1, rnd() * 2 - 1] : null,
  };
}
