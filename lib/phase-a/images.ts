import sharp from "sharp";
import { imageUrl, writeImage } from "./store";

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

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;
export function normalizeHex(hex: string | undefined) {
  const m = HEX.exec((hex || "").trim());
  if (!m) return "#888888";
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
}
