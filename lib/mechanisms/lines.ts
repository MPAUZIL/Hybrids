/**
 * Method 3 (Split) on the server: the abstracted version of an object, a black line drawing in the
 * manner of Andrea Branzi's little men (few, bold, even lines on white, no fills, no colour).
 * Gemini draws it from the cutout; the white is turned transparent so only the line remains.
 * Kept in mechanisms/lines/<object id>.png, so each object is drawn once.
 */
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { dataUrlToInline, generateImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { getObject, objectForModel } from "./objects";

const DIR = path.join(process.cwd(), "mechanisms", "lines");
const fileOf = (id: string) => {
  if (!/^[\w.\- ]+$/.test(id)) throw new Error("Unknown object.");
  return path.join(DIR, `${id}.png`);
};
export const lineUrl = (id: string, v = 0) => `/api/mechanisms/lines/${encodeURIComponent(id)}${v ? `?v=${v}` : ""}`;

/** Dark pixels become opaque black, light ones transparent (soft at the edge of the line). */
async function lineToAlpha(input: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(input)
    .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let p = 0; p < info.width * info.height; p++) {
    const g = data[p * info.channels];
    // Below 90 is line, above 200 is paper; in between, the anti-aliased edge.
    const a = g <= 90 ? 255 : g >= 200 ? 0 : Math.round(((200 - g) / 110) * 255);
    out[p * 4 + 3] = a;
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

const running = new Map<string, Promise<string>>();

/** The URL of the object's line drawing; drawn now if there is none yet (or fresh). */
export function lineDrawing(id: string, fresh = false): Promise<string> {
  const key = `${id}|${fresh}`;
  if (!running.has(key)) running.set(key, draw(id, fresh).finally(() => running.delete(key)));
  return running.get(key)!;
}

async function draw(id: string, fresh: boolean): Promise<string> {
  const file = fileOf(id);
  if (!fresh) {
    try {
      const st = await fs.stat(file);
      return lineUrl(id, Math.round(st.mtimeMs));
    } catch {
      /* not drawn yet */
    }
  }
  const { split } = await loadSettings();
  const obj = await getObject(id);
  const out = await generateImage({
    text: fill(split.linePrompt, { name: obj.name }),
    images: [await objectForModel(id)],
    aspectRatio: "1:1",
  });
  const png = await lineToAlpha(Buffer.from(dataUrlToInline(out).data, "base64"));
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(file, png);
  return lineUrl(id, Date.now());
}

export async function readLinePng(id: string): Promise<Buffer> {
  return fs.readFile(fileOf(id));
}
