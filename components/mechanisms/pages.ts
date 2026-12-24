/**
 * Method 3 (Split) in the browser: puts each object (cutout or line drawing) on a square page.
 * Pages are transparent; the white is added on screen.
 */

export const PAGE = 900;
export const PAPER = "#ffffff";
const MARGIN = 0.06;

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
const ctx2d = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!;

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(`Could not load ${url}`));
    img.src = url;
  });
}

/** The cutout cropped to its visible pixels. */
export function trim(img: HTMLImageElement): HTMLCanvasElement {
  const c = canvas(img.naturalWidth, img.naturalHeight);
  const x = ctx2d(c);
  x.drawImage(img, 0, 0);
  const { data, width, height } = x.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let i = 0; i < width; i++)
      if (data[(y * width + i) * 4 + 3] > 24) {
        if (i < x0) x0 = i;
        if (i > x1) x1 = i;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return c;
  const out = canvas(x1 - x0 + 1, y1 - y0 + 1);
  ctx2d(out).drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/**
 * The objects placed on square pages: whole (each contained), or same height (both as tall as the
 * shorter fit allows, so neither is cropped and their tops and bottoms meet).
 */
export function layOut(srcs: HTMLCanvasElement[], fit: number): HTMLCanvasElement[] {
  const box = PAGE * (1 - 2 * MARGIN);
  const contain = (c: HTMLCanvasElement) => Math.min(box / c.width, box / c.height);
  const height = Math.min(...srcs.map((c) => c.height * contain(c)));
  return srcs.map((src) => {
    const page = canvas(PAGE, PAGE);
    const x = ctx2d(page);
    x.imageSmoothingQuality = "high";
    const s = fit === 1 ? height / src.height : contain(src);
    const w = src.width * s, h = src.height * s;
    x.drawImage(src, (PAGE - w) / 2, (PAGE - h) / 2, w, h);
    return page;
  });
}

/** One strip: which band of the page it shows, which face (0 = B, 1 = A), and its sideways shift (share of the width). */
export interface StripState {
  band: number;
  face: number;
  dx: number;
}

/**
 * The square as the participants see it, strips from top to bottom (removed strips are left out,
 * so the rest close up). n is how many strips the square was cut into. The image widens when
 * strips are pushed out of the square, so nothing is cut off.
 */
export function composite(pages: HTMLCanvasElement[], strips: StripState[], n: number): string {
  const left = Math.min(0, ...strips.map((s) => s.dx)) * PAGE;
  const right = Math.max(0, ...strips.map((s) => s.dx)) * PAGE;
  const y = (i: number) => Math.round((i * PAGE) / n);
  const out = canvas(PAGE + right - left, y(strips.length));
  const x = ctx2d(out);
  x.fillStyle = PAPER;
  x.fillRect(0, 0, out.width, out.height);
  strips.forEach((s, slot) => {
    const sy = y(s.band), sh = y(s.band + 1) - sy;
    const dy = y(slot), dh = y(slot + 1) - dy;
    x.drawImage(pages[s.face], 0, sy, PAGE, sh, s.dx * PAGE - left, dy, PAGE, dh);
    if (slot) {
      x.fillStyle = "rgba(0,0,0,.12)";
      x.fillRect(0, dy, out.width, 1.5);
    }
  });
  return out.toDataURL("image/png");
}
