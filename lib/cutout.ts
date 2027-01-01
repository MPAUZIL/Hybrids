import sharp from "sharp";

export type KeyColour = "green" | "blue" | "magenta";
export const KEY_NAMES: Record<KeyColour, string> = { green: "chroma-green (#00FF00)", blue: "chroma-blue (#0000FF)", magenta: "magenta (#FF00FF)" };

/** How much a colour leans to the key: green (or blue) above the larger of the other two, or red and blue above green. */
const lean = (key: KeyColour, r: number, g: number, b: number) =>
  key === "magenta" ? Math.min(r, b) - g : key === "blue" ? b - Math.max(r, g) : g - Math.max(r, b);
const KEYS: KeyColour[] = ["green", "blue", "magenta"];

/** The background colour to ask for: the one that appears least in the photo, so that nothing of the object is taken for background. */
export async function keyFor(photo: Buffer): Promise<KeyColour> {
  const { data, info } = await sharp(photo).resize(160, 160, { fit: "inside" }).flatten({ background: "#ffffff" }).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const seen = { green: 0, blue: 0, magenta: 0 };
  // The middle counts most: that is where the object is, and the grass or sky around it doesn't matter.
  let total = 0;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * info.channels;
      const far = Math.max(Math.abs(x / info.width - 0.5), Math.abs(y / info.height - 0.5)) * 2;
      const weight = far < 0.6 ? 1 : 0.15;
      total += weight;
      for (const k of KEYS) seen[k] += weight * Math.max(0, lean(k, data[i], data[i + 1], data[i + 2]) - 8);
    }
  // Green comes out cleanest and magenta shifts the object's colours most, so they have to be clearly rarer to be worth it.
  const cost = (k: KeyColour) => seen[k] / total + { green: 0, blue: 1, magenta: 4 }[k];
  return KEYS.reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

const median = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** For every pixel, whether a marked one is within `reach` of it. */
function grow(mask: Uint8Array, w: number, h: number, reach: number): Uint8Array {
  const pass = (src: Uint8Array, n: number, lines: number, step: number, lineStep: number) => {
    const out = new Uint8Array(src.length);
    for (let l = 0; l < lines; l++) {
      let last = -Infinity;
      for (let i = 0; i < n; i++) {
        const at = l * lineStep + i * step;
        if (src[at]) last = i;
        if (i - last <= reach) out[at] = 1;
      }
      last = Infinity;
      for (let i = n - 1; i >= 0; i--) {
        const at = l * lineStep + i * step;
        if (src[at]) last = i;
        if (last - i <= reach) out[at] = 1;
      }
    }
    return out;
  };
  return pass(pass(mask, w, h, 1, w), h, w, w, 1);
}

/** Clears specks: groups of visible pixels much smaller than the largest one (remains of a shadow, noise). */
function clearSpecks(rgba: Buffer, w: number, h: number) {
  const group = new Int32Array(w * h);
  const sizes = [0];
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (group[s] || rgba[s * 4 + 3] < 40) continue;
    const id = sizes.length;
    let size = 0;
    group[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < w * h && !group[q] && rgba[q * 4 + 3] >= 40) {
          group[q] = id;
          stack.push(q);
        }
    }
    sizes.push(size);
  }
  const min = sizes.reduce((a, b) => Math.max(a, b), 0) * 0.0004;
  for (let p = 0; p < w * h; p++) if (group[p] ? sizes[group[p]] < min : rgba[p * 4 + 3] < 40) rgba[p * 4 + 3] = 0;
}

/**
 * Turns a picture of one object on a flat chroma-green (blue, magenta) background into a transparent PNG.
 * The background colour is sampled from the border, so a muted green works too. Along the edges, and in
 * thin parts such as lace, the background is taken out of the colour in proportion; inside the object
 * colours stay as they are. The result is trimmed to the object with a small margin; with `frame` it is
 * centred in a picture of the original proportions, always at the same size.
 * Throws when the background is not a key colour (it leans to one by less than `minLean`).
 */
export async function keyOutBackground(input: Buffer, maxSide = 1024, { frame = false, minLean = 14 } = {}): Promise<Buffer> {
  const { data, info } = await sharp(input).flatten({ background: "#ffffff" }).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;

  /** Median colour of a rectangle (every other pixel). */
  const colourOf = (rects: [number, number, number, number][]) => {
    const c: number[][] = [[], [], []];
    for (const [x0, y0, x1, y1] of rects)
      for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) for (let k = 0; k < 3; k++) c[k].push(data[(y * w + x) * 3 + k]);
    return c.map(median) as [number, number, number];
  };
  const e = Math.max(2, Math.round(Math.min(w, h) * 0.01));
  const bg = colourOf([[0, 0, w, e], [0, h - e, w, h], [0, 0, e, h], [w - e, 0, w, h]]);
  const key = KEYS.reduce((a, b) => (lean(b, ...bg) > lean(a, ...bg) ? b : a));
  const bgLean = lean(key, ...bg);
  if (bgLean < minLean) throw new Error("The picture has no plain key-colour background.");

  // The background often gets darker towards one side: its colour is taken at the four corners and blended.
  const s = Math.max(4, Math.round(Math.min(w, h) * 0.05));
  const corner = ([[0, 0, s, s], [w - s, 0, w, s], [0, h - s, s, h], [w - s, h - s, w, h]] as [number, number, number, number][])
    .map((r) => colourOf([r]))
    .map((c) => (lean(key, ...c) < bgLean * 0.6 ? bg : c));

  const share = new Float32Array(w * h); // how much of the pixel is background, by its lean to the key
  const back = new Uint8Array(w * h);
  const bgAt = (x: number, y: number, k: number) => {
    const u = x / (w - 1), v = y / (h - 1);
    return (corner[0][k] * (1 - u) + corner[1][k] * u) * (1 - v) + (corner[2][k] * (1 - u) + corner[3][k] * u) * v;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const here = [bgAt(x, y, 0), bgAt(x, y, 1), bgAt(x, y, 2)] as const;
      let s = lean(key, data[p * 3], data[p * 3 + 1], data[p * 3 + 2]) / Math.max(14, lean(key, ...here));
      // How much background the pixel can hold: a pale blue part is not a dark blue background, even when it leans to
      // blue as much. Only a low limit counts, because the background itself can be lighter or darker in places.
      let most = 1;
      for (let k = 0; k < 3; k++) {
        const c = data[p * 3 + k];
        most = Math.min(most, (c + 6) / (here[k] + 1), (261 - c) / (256 - here[k]));
      }
      s = Math.min(s, most * (1 + 3 * clamp01((most - 0.35) / 0.25)));
      share[p] = s;
      back[p] = share[p] > 0.5 ? 1 : 0;
    }
  const edge = grow(back, w, h, Math.max(2, Math.round(Math.max(w, h) / 340)));

  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x, o = p * 4;
      const c = [data[p * 3], data[p * 3 + 1], data[p * 3 + 2]];
      let a = 1;
      if (edge[p]) {
        a = 1 - clamp01((share[p] - 0.08) / 0.72);
        if (a > 0 && a < 1) for (let k = 0; k < 3; k++) c[k] = Math.max(0, Math.min(255, (c[k] - (1 - a) * bgAt(x, y, k)) / a));
      }
      // A slight tint is light from the background; a strong one is the object's own colour.
      const tint = lean(key, c[0], c[1], c[2]);
      const keep = edge[p] ? 0 : 0.35 + 0.65 * clamp01(share[p] / 0.3 - 1);
      if (tint > 0) {
        const less = tint * (1 - keep);
        if (key !== "green") c[2] -= less;
        if (key === "green") c[1] -= less;
        if (key === "magenta") c[0] -= less;
      }
      for (let k = 0; k < 3; k++) out[o + k] = Math.round(c[k]);
      out[o + 3] = Math.round(a * 255);
    }
  clearSpecks(out, w, h);

  const colCount = new Uint32Array(w), rowCount = new Uint32Array(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (out[(y * w + x) * 4 + 3] > 230) { colCount[x]++; rowCount[y]++; }
  // Trim box: ignore rows/columns with only a few stray opaque pixels (noise at the edges).
  const minCol = h * 0.01, minRow = w * 0.01;
  let x0 = 0, x1 = w - 1, y0 = 0, y1 = h - 1;
  while (x0 < w && colCount[x0] < minCol) x0++;
  while (x1 > x0 && colCount[x1] < minCol) x1--;
  while (y0 < h && rowCount[y0] < minRow) y0++;
  while (y1 > y0 && rowCount[y1] < minRow) y1--;
  if (x0 >= x1 || y0 >= y1) throw new Error("No object found on the background.");

  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03);
  const left = Math.max(0, x0 - pad), top = Math.max(0, y0 - pad);
  const cw = Math.min(w, x1 + pad + 1) - left, ch = Math.min(h, y1 + pad + 1) - top;
  let img = sharp(out, { raw: { width: w, height: h, channels: 4 } }).extract({ left, top, width: cw, height: ch });
  if (frame) {
    const scale = Math.max(cw / w, ch / h) * 1.12;
    const fw = Math.max(cw, Math.round(w * scale)), fh = Math.max(ch, Math.round(h * scale));
    const l = (fw - cw) >> 1, t = (fh - ch) >> 1;
    img = sharp(await img.extend({ left: l, right: fw - cw - l, top: t, bottom: fh - ch - t, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer());
  }
  return img.resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true }).png().toBuffer();
}
