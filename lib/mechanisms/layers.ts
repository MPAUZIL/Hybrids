/**
 * Method 6 (Plus and Minus) on the server: an object as flat, print-like parts.
 * Claude names 3–5 parts; Gemini draws each one alone, flat and seen from the front, on a key
 * colour; it is keyed out to a transparent PNG (the see-through effect is added on screen).
 * Kept in mechanisms/layers/<object id>/, so each object is made once. The list is saved before
 * the pictures, so if one picture fails, only the missing ones are drawn on the next try.
 */
import sharp from "sharp";
import { askClaude } from "../claude";
import { keyOutBackground } from "../cutout";
import { dataUrlToInline, generateImage, type InlineImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { storage } from "../storage";
import { getObject, objectForModel } from "./objects";
import type { FlatPart } from "./types";

const dirOf = (id: string) => {
  if (!/^[\w.\- ]+$/.test(id) || /^\.+$/.test(id)) throw new Error("Unknown object.");
  return `mechanisms/layers/${id}`;
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "part";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["parts"],
  properties: {
    parts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "look", "size"],
        properties: { name: { type: "string" }, look: { type: "string" }, size: { type: "number" } },
      },
    },
  },
};

interface SavedPart extends Omit<FlatPart, "url"> {
  file: string;
}

// One run at a time per object, so two quick clicks don't pay twice.
const running = new Map<string, Promise<FlatPart[]>>();

export function layersOf(id: string): Promise<FlatPart[]> {
  if (!running.has(id)) running.set(id, run(id).finally(() => running.delete(id)));
  return running.get(id)!;
}

async function run(id: string): Promise<FlatPart[]> {
  const dir = dirOf(id);
  const obj = await getObject(id);
  const { plusMinus: cfg } = await loadSettings();
  const listKey = `${dir}/parts.json`;

  let parts = (await storage.readJson<{ parts: SavedPart[] }>(listKey))?.parts ?? [];
  if (!parts.length) {
    parts = await findParts(id, obj.name, cfg);
    await storage.writeJson(listKey, { parts });
  }

  const results = await Promise.allSettled(
    parts.map(async (p) => {
      const file = `${dir}/${p.file}`;
      if ((await storage.fileTime(file)) !== null) return;
      const draw = async () => {
        const out = await generateImage({
          text: fill(cfg.partPrompt, { objectName: obj.name, part: p.name, look: p.look }),
          images: [await objectForModel(id)],
          aspectRatio: "1:1",
        });
        return keyOutBackground(Buffer.from(dataUrlToInline(out).data, "base64"), 768);
      };
      // Gemini sometimes answers without a picture; one more try usually brings it.
      await storage.writeFile(file, await draw().catch(draw));
    }),
  );
  const failed = results.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;

  return parts.map(({ file, ...p }) => ({ ...p, url: `/api/mechanisms/layers/${encodeURIComponent(id)}/${encodeURIComponent(file)}` }));
}

async function findParts(id: string, name: string, cfg: Awaited<ReturnType<typeof loadSettings>>["plusMinus"]): Promise<SavedPart[]> {
  const img = await objectForModel(id);
  const { parts } = await askClaude<{ parts: Omit<FlatPart, "url">[] }>({
    model: cfg.model,
    effort: cfg.effort,
    system: fill(cfg.partsSystem, { name }),
    schema: SCHEMA,
    content: [
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: img.data } },
      { type: "text", text: `Find the parts of "${name}".` },
    ],
  });
  if (parts.length < 3) throw new Error("Claude found fewer than 3 parts. Try again.");
  const used = new Set<string>();
  return parts.slice(0, 5).map((p) => {
    let file = slug(p.name);
    while (used.has(file)) file += "_";
    used.add(file);
    return { name: p.name, look: p.look, size: Math.max(0.1, Math.min(1, Number(p.size) || 0.5)), file: `${file}.png` };
  });
}

/** One part on white, not see-through, for the image model. */
export async function partForModel(id: string, name: string): Promise<InlineImage> {
  const saved = await storage.readJson<{ parts: SavedPart[] }>(`${dirOf(id)}/parts.json`);
  const part = saved?.parts.find((p) => p.name === name);
  if (!part) throw new Error("Unknown part.");
  const jpg = await sharp(await readLayerPng(id, part.file)).flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer();
  return { mime: "image/jpeg", data: jpg.toString("base64") };
}

export async function readLayerPng(id: string, file: string): Promise<Buffer> {
  if (!/^\w+\.png$/.test(file)) throw new Error("Unknown part.");
  const png = await storage.readFile(`${dirOf(id)}/${file}`);
  if (!png) throw new Error("Unknown part.");
  return png;
}
