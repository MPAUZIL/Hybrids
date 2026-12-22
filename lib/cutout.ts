import sharp from "sharp";

/**
 * Turns a picture of one object on a flat chroma-green (or magenta) background into a transparent PNG.
 * The background colour is sampled from the border, so a muted green works too.
 * Pixels close to it become transparent (with soft edges), green spill on the edges is removed,
 * and the result is trimmed to the object with a small margin.
 */
export async function keyOutBackground(input: Buffer, maxSide = 1024): Promise<Buffer> {
  const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const px = (x: number, y: number) => (y * w + x) * 3;

  // Background = median of the border pixels.
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  const sample = (x: number, y: number) => {
    const i = px(x, y);
    rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
  };
  for (let x = 0; x < w; x += 2) { sample(x, 0); sample(x, 1); sample(x, h - 1); sample(x, h - 2); }
  for (let y = 0; y < h; y += 2) { sample(0, y); sample(1, y); sample(w - 1, y); sample(w - 2, y); }
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
  const bg = [med(rs), med(gs), med(bs)];

  // Keyed on "greenness" (green above the larger of red and blue), not on colour distance,
  // so shaded parts of the object that happen to be close to the background colour survive.
  // Green screen, or magenta for objects that are green themselves.
  const magenta = Math.min(bg[0], bg[2]) > bg[1];
  const keyDom = (r: number, g: number, b: number) => (magenta ? Math.min(r, b) - g : g - Math.max(r, b));
  const bgDom = Math.max(12, keyDom(bg[0], bg[1], bg[2]));
  const LO = bgDom * 0.3, HI = bgDom * 0.7; // greenness below LO = object, above HI = background

  const out = Buffer.alloc(w * h * 4);
  const colCount = new Uint32Array(w), rowCount = new Uint32Array(h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = px(x, y), o = (y * w + x) * 4;
      let r = data[i], g = data[i + 1], b = data[i + 2];
      const dom = keyDom(r, g, b);
      const a = 1 - Math.max(0, Math.min(1, (dom - LO) / (HI - LO)));
      // Despill: remove the key colour's tint from the edges and see-through parts.
      if (!magenta) {
        const cap = Math.max(r, b);
        if (g > cap) g = a < 1 ? cap : Math.round(cap + (g - cap) * 0.35);
      } else if (a < 1) {
        r = Math.min(r, g + 10); b = Math.min(b, g + 10);
      }
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = Math.round(a * 255);
      if (a > 0.9) { colCount[x]++; rowCount[y]++; }
    }
  }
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
  return sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left, top, width: cw, height: ch })
    .resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
}
