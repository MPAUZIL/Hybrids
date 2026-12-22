/**
 * Step 12: draws the labelled picture as SVG. Safe to import from client and server.
 * The picture sits in the middle of a black canvas; labels stand in the black margins on both sides,
 * each with an arrow to its point on the object. Labels never cover the object.
 */
import { FEATURE_CATEGORIES, type FeatureCategory, type PhysicalFeatures } from "./types";

const CATEGORY_NAME: Record<FeatureCategory, string> = {
  parts: "PART",
  materials: "MATERIAL",
  colours: "COLOUR",
  textures: "TEXTURE",
};

const xml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Splits a label into at most two lines of about `max` characters. */
function wrap(text: string, max: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur && (cur + " " + w).length > max) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) return [lines[0], lines.slice(1).join(" ")];
  return lines;
}

interface Item {
  cat: FeatureCategory;
  index: number; // position in features[cat]

  label: string;
  px: number; // point on the canvas
  py: number;
  lines: string[];
  h: number; // block height
  y: number; // block top
}

/** Spreads label blocks vertically so they don't overlap, staying as close as possible to their points. */
function spread(items: Item[], top: number, bottom: number, gap: number) {
  items.sort((a, b) => a.py - b.py);
  let y = top;
  for (const it of items) {
    it.y = Math.max(y, it.py - it.h / 2);
    y = it.y + it.h + gap;
  }
  let limit = bottom;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.y + it.h > limit) it.y = limit - it.h;
    limit = it.y - gap;
  }
  if (items.length && items[0].y < top) {
    // Too many to fit: share the height evenly.
    const step = (bottom - top) / items.length;
    items.forEach((it, i) => (it.y = top + i * step));
  }
}

export interface AnnotationOptions {
  /** Where the picture is loaded from: a URL, a relative file name or a data URL. */
  href: string;
  /** Picture size in pixels. */
  width: number;
  height: number;
  /** Margin colour; the picture's edge colour makes the margins blend in. */
  background?: string;
  /** Step 13: the label being edited ("cat:index"), drawn highlighted. */
  selected?: string;
}

/** Where the picture sits on the canvas, to turn a tap on the drawing into a point (0–1000) on the picture. */
export const pictureFrame = (w: number) => ({ x: Math.round(w * 0.4) });

export function buildAnnotationSvg(features: PhysicalFeatures, { href, width: w, height: h, background, selected }: AnnotationOptions) {
  const bg = /^#[0-9a-f]{6}$/i.test(background ?? "") ? background! : "#000000";
  const margin = pictureFrame(w).x;
  const W = w + 2 * margin;
  // Start with large text; make it smaller until every label fits in its column without overlapping.
  let fs = Math.max(14, Math.round(w * 0.054));
  let small = 0, lineH = 0, pad = 0, gap = 0;
  let left: Item[] = [];
  let right: Item[] = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    small = Math.round(fs * 0.68);
    lineH = Math.round(fs * 1.15);
    pad = Math.round(fs * 0.7);
    gap = Math.round(fs * 0.6);
    const maxChars = Math.max(8, Math.floor((margin - 2 * pad) / (fs * 0.5)));

    const items: Item[] = [];
    for (const cat of FEATURE_CATEGORIES) {
      for (const [index, f] of features[cat].entries()) {
        if (!f.point) continue;
        const lines = wrap(f.label, maxChars);
        items.push({
          cat,
          index,
          label: f.label,
          px: margin + (f.point[0] / 1000) * w,
          py: (f.point[1] / 1000) * h,
          lines,
          h: small + 4 + lines.length * lineH + Math.round(lineH * 0.2),
          y: 0,
        });
      }
    }

    // Left column for points on the left half, right column for the rest; then balance the two sides.
    left = items.filter((it) => it.px < margin + w / 2);
    right = items.filter((it) => it.px >= margin + w / 2);
    const byCentre = (x: Item, y: Item) => Math.abs(x.px - W / 2) - Math.abs(y.px - W / 2);
    while (left.length > right.length + 2) {
      const it = [...left].sort(byCentre)[0];
      left = left.filter((x) => x !== it);
      right.push(it);
    }
    while (right.length > left.length + 2) {
      const it = [...right].sort(byCentre)[0];
      right = right.filter((x) => x !== it);
      left.push(it);
    }
    const need = (side: Item[]) => side.reduce((sum, it) => sum + it.h, 0) + gap * Math.max(0, side.length - 1);
    if (Math.max(need(left), need(right)) <= h - 2 * pad || fs <= 10) break;
    fs = Math.max(10, Math.floor(fs * 0.9));
  }
  spread(left, pad, h - pad, gap);
  spread(right, pad, h - pad, gap);

  const block = (it: Item, side: "left" | "right") => {
    const anchorX = side === "left" ? margin - pad : margin + w + pad;
    const textAnchor = side === "left" ? "end" : "start";
    const key = `${it.cat}:${it.index}`;
    const on = key === selected;
    const ink = on ? "#22c55e" : "#ffffff";
    const lineY = it.y + small + 4 + lineH * 0.5 - fs * 0.35;
    const label = it.lines
      .map((l, i) => `<text x="${anchorX}" y="${(it.y + small + 4 + (i + 1) * lineH - lineH * 0.22).toFixed(1)}" font-size="${fs}" fill="${ink}" text-anchor="${textAnchor}">${xml(l)}</text>`)
      .join("");
    const startX = side === "left" ? margin - pad * 0.4 : margin + w + pad * 0.4;
    // Stop the arrow just before the dot so its head stays visible.
    const dx = it.px - startX;
    const dy = it.py - lineY;
    const len = Math.hypot(dx, dy) || 1;
    const back = fs * 0.4;
    const endX = it.px - (dx / len) * back;
    const endY = it.py - (dy / len) * back;
    const path = `M${startX.toFixed(1)},${lineY.toFixed(1)} L${endX.toFixed(1)},${endY.toFixed(1)}`;
    // A tap anywhere on the label block selects it (step 13); the rectangle is invisible.
    const hitX = side === "left" ? 0 : margin + w;
    return [
      `<g data-key="${key}" style="cursor:pointer"><rect x="${hitX}" y="${it.y.toFixed(1)}" width="${margin}" height="${it.h.toFixed(1)}" fill="#000" fill-opacity="0"/>`,
      `<text x="${anchorX}" y="${(it.y + small).toFixed(1)}" font-size="${small}" fill="#9aa39d" letter-spacing="1" text-anchor="${textAnchor}">${CATEGORY_NAME[it.cat]}</text>`,
      label,
      `<path d="${path}" stroke="#000000" stroke-opacity="0.55" stroke-width="${(fs * 0.22).toFixed(1)}" fill="none"/>`,
      `<path d="${path}" stroke="${ink}" stroke-width="${(fs * 0.09).toFixed(1)}" fill="none" marker-end="url(#${on ? "ahs" : "ah"})"/>`,
      `<circle cx="${it.px.toFixed(1)}" cy="${it.py.toFixed(1)}" r="${(fs * (on ? 0.32 : 0.22)).toFixed(1)}" fill="${ink}" stroke="#000000" stroke-width="${(fs * 0.08).toFixed(1)}"/>`,
      `</g>`,
    ].join("");
  };

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" font-family="Arial, Helvetica, sans-serif">`,
    `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#ffffff"/></marker><marker id="ahs" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#22c55e"/></marker></defs>`,
    `<rect width="${W}" height="${h}" fill="${bg}"/>`,
    `<image data-picture="1" href="${xml(href)}" xlink:href="${xml(href)}" x="${margin}" y="0" width="${w}" height="${h}"/>`,
    ...left.map((it) => block(it, "left")),
    ...right.map((it) => block(it, "right")),
    `</svg>`,
  ].join("\n");
}

/** True when the labels belong to the studio picture (older projects have crop boxes instead of points). */
export const labelsReady = (f: PhysicalFeatures) => {
  const all = FEATURE_CATEGORIES.flatMap((c) => f[c]);
  return all.length > 0 && all.every((x) => Array.isArray(x.point));
};
