import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { imagesDir, imageUrl, readImage, writeImage } from "./store";
import { FEATURE_CATEGORIES, type Box, type PhysicalFeatures } from "./types";

const MAX_INPUT_BYTES = 25 * 1024 * 1024;

/** Rotates by EXIF, caps the size at 1600px and stores as JPEG so every image works the same way later. */
export async function normalizeImage(input: Buffer): Promise<Buffer> {
  if (input.length > MAX_INPUT_BYTES) throw new Error("That picture is too large (max 25 MB).");
  try {
    return await sharp(input, { failOn: "none" })
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 88 })
      .toBuffer();
  } catch {
    throw new Error("That file couldn't be read as an image.");
  }
}

/** Saves the newly selected image as p<id>_selected.jpg, replacing any previous selection. */
export async function saveSelection(n: number, pid: 1 | 2, input: Buffer) {
  const data = await normalizeImage(input);
  const fileName = `p${pid}_selected.jpg`;
  await writeImage(n, fileName, data);
  return { fileName, url: imageUrl(n, fileName) };
}

/** One axis of a 0–1000 box → pixel start and size that always lie inside the image (min 8px, or the whole side if smaller). */
function span(a: number, b: number, size: number) {
  const n = (v: number) => (Number.isFinite(v) ? Math.min(1000, Math.max(0, v)) : 0);
  let start = Math.floor((Math.min(n(a), n(b)) / 1000) * size);
  let len = Math.ceil((Math.abs(n(b) - n(a)) / 1000) * size);
  len = Math.min(size, Math.max(Math.min(8, size), len));
  start = Math.min(Math.max(0, start), size - len); // shift back inside when the box touches the far edge
  return [start, len] as const;
}

const clampBox = (b: Box, w: number, h: number) => {
  const [left, width] = span(b[0], b[2], w);
  const [top, height] = span(b[1], b[3], h);
  return { left, top, width, height };
};

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;
export function normalizeHex(hex: string | undefined) {
  const m = HEX.exec((hex || "").trim());
  if (!m) return "#888888";
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
}

/**
 * Writes one small PNG per table cell: a simple crop of the object photo for parts, materials and
 * textures, and a flat swatch for colours. Updates thumbnailUrl in place.
 */
export async function makeThumbnails(n: number, pid: 1 | 2, imageFile: string, features: PhysicalFeatures) {
  // Remove the previous set first so deleted features don't leave files behind.
  try {
    for (const f of await fs.readdir(imagesDir(n))) {
      if (f.startsWith(`p${pid}_feat_`)) await fs.rm(path.join(imagesDir(n), f), { force: true });
    }
  } catch {}

  const src = await readImage(n, imageFile);
  const meta = await sharp(src).metadata();
  const w = meta.width ?? 1000;
  const h = meta.height ?? 1000;
  const version = Date.now();

  for (const cat of FEATURE_CATEGORIES) {
    for (const [i, feat] of features[cat].entries()) {
      const fileName = `p${pid}_feat_${cat}_${i + 1}.png`;
      let png: Buffer;
      if (cat === "colours") {
        feat.hex = normalizeHex(feat.hex);
        png = await sharp({ create: { width: 160, height: 160, channels: 3, background: feat.hex } }).png().toBuffer();
      } else {
        const box = feat.box ?? [0, 0, 1000, 1000];
        try {
          png = await sharp(src).extract(clampBox(box, w, h)).resize(160, 160, { fit: "cover" }).png().toBuffer();
        } catch {
          // Never let one odd box break the whole table: fall back to the whole picture.
          png = await sharp(src).resize(160, 160, { fit: "cover" }).png().toBuffer();
        }
      }
      await writeImage(n, fileName, png);
      feat.thumbnailUrl = imageUrl(n, fileName, version);
    }
  }
}
