/**
 * Method 6 (Plus and Minus) in the browser: the see-through sheets and the pile.
 * Lengths are shares of the table's height; places in the pile are measured from the table's
 * centre, so the pile keeps its shape when the window changes size.
 */
import type { FlatPart, Side } from "@/lib/mechanisms/types";
import { loadImage } from "./pages";

export interface Sheet extends FlatPart {
  /** Which sheet it is (the same for all its copies in the pile). */
  key: string;
  /** The complete object, not a part of it. */
  whole?: boolean;
  side: Side;
  img: HTMLImageElement;
  /** Size of the sheet; the part sits inside it with a margin. */
  w: number;
  h: number;
  margin: number;
}

/** One copy of a sheet in the pile. The pile is a list from the bottom to the top. */
export interface Placed {
  id: string;
  key: string;
  x: number;
  y: number;
  /** Degrees. */
  rot: number;
  /** Share of the sheet's original size. */
  scale: number;
}

export async function toSheet(part: FlatPart & { whole?: boolean }, side: Side, i: number): Promise<Sheet> {
  const img = await loadImage(part.url);
  // Small parts are enlarged somewhat, so every sheet can be read and grabbed.
  const longest = 0.22 + 0.42 * part.size;
  const k = longest / Math.max(img.naturalWidth, img.naturalHeight);
  const margin = 0.018;
  return { ...part, side, key: `${side}-${i}`, img, margin, w: img.naturalWidth * k + 2 * margin, h: img.naturalHeight * k + 2 * margin };
}

type Box = { x: number; y: number; w: number; h: number; rot: number };

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Is the point on this turned rectangle? */
export function contains(b: Box, px: number, py: number): boolean {
  const c = Math.cos(rad(-b.rot)), s = Math.sin(rad(-b.rot));
  const dx = px - b.x, dy = py - b.y;
  return Math.abs(dx * c - dy * s) <= b.w / 2 && Math.abs(dx * s + dy * c) <= b.h / 2;
}

export function corners(b: Box): [number, number][] {
  const c = Math.cos(rad(b.rot)), s = Math.sin(rad(b.rot));
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const x = (i * b.w) / 2, y = (j * b.h) / 2;
    return [b.x + x * c - y * s, b.y + x * s + y * c];
  });
}

/** Do two turned rectangles overlap? (Separating axes.) */
export function overlap(a: Box, b: Box): boolean {
  const A = corners(a), B = corners(b);
  return [a.rot, a.rot + 90, b.rot, b.rot + 90].every((deg) => {
    const ax = Math.cos(rad(deg)), ay = Math.sin(rad(deg));
    const p = A.map(([x, y]) => x * ax + y * ay), q = B.map(([x, y]) => x * ax + y * ay);
    return Math.max(...p) > Math.min(...q) && Math.max(...q) > Math.min(...p);
  });
}

export const boxOf = (p: Placed, sheets: Sheet[]): Box => {
  const s = sheets.find((x) => x.key === p.key)!;
  return { ...p, w: s.w * p.scale, h: s.h * p.scale };
};

/**
 * Where "one layer up" (dir 1) or "one layer down" (−1) takes a sheet: just past the next sheet
 * that overlaps it, so every click changes the picture. −1 when nothing overlaps it on that side.
 */
export function nextLayer(pile: Placed[], id: string, dir: 1 | -1, sheets: Sheet[]): number {
  const from = pile.findIndex((p) => p.id === id);
  if (from < 0) return -1;
  const me = boxOf(pile[from], sheets);
  for (let i = from + dir; i >= 0 && i < pile.length; i += dir) if (overlap(me, boxOf(pile[i], sheets))) return i;
  return -1;
}

export function moveTo(pile: Placed[], id: string, index: number): Placed[] {
  const next = pile.filter((p) => p.id !== id);
  next.splice(index, 0, pile.find((p) => p.id === id)!);
  return next;
}

/** The pile as one picture on white, as see-through as on screen, without the sheets' frames. */
export function drawPile(pile: Placed[], sheets: Sheet[], opacity: number): string {
  const pts = pile.flatMap((p) => corners(boxOf(p, sheets)));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const pad = 0.03;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const w = Math.max(...xs) + pad - x0, h = Math.max(...ys) + pad - y0;
  const k = Math.min(1500, 1400 / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high";
  g.globalAlpha = opacity;
  for (const p of pile) {
    const s = sheets.find((x) => x.key === p.key)!;
    const iw = (s.w - 2 * s.margin) * p.scale * k, ih = (s.h - 2 * s.margin) * p.scale * k;
    g.save();
    g.translate((p.x - x0) * k, (p.y - y0) * k);
    g.rotate(rad(p.rot));
    g.drawImage(s.img, -iw / 2, -ih / 2, iw, ih);
    g.restore();
  }
  return c.toDataURL("image/jpeg", 0.92);
}
