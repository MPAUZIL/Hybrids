/**
 * Method 6 (Plus and Minus) on the server: an object as flat, print-like parts.
 * Claude names 3–5 parts; Gemini draws each one alone, flat and seen from the front, on a key
 * colour; it is keyed out to a transparent PNG (the see-through effect is added on screen).
 * Kept in mechanisms/layers/<object id>/, so each object is made once. The list is saved before
 * the pictures, so if one picture fails, only the missing ones are drawn on the next try.
 */
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { askClaude } from "../claude";
import { keyOutBackground } from "../cutout";
import { dataUrlToInline, generateImage, type InlineImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { getObject, objectForModel } from "./objects";
import type { FlatPart } from "./types";

const ROOT = path.join(process.cwd(), "mechanisms", "layers");
const dirOf = (id: string) => {
  if (!/^[\w.\- ]+$/.test(id) || /^\.+$/.test(id)) throw new Error("Unknown object.");
  return path.join(ROOT, id);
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

const exists = (f: string) => fs.access(f).then(() => true, () => false);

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
  const listFile = path.join(dir, "parts.json");

  let parts: SavedPart[] = [];
  try {
    parts = JSON.parse(await fs.readFile(listFile, "utf8")).parts;
  } catch {
    /* not made yet */
  }
  if (!parts.length) {
    parts = await findParts(id, obj.name, cfg);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(listFile, JSON.stringify({ parts }, null, 2));
  }

  const results = await Promise.allSettled(
    parts.map(async (p) => {
      const file = path.join(dir, p.file);
      if (await exists(file)) return;
      const draw = async () => {
        const out = await generateImage({
          text: fill(cfg.partPrompt, { objectName: obj.name, part: p.name, look: p.look }),
          images: [await objectForModel(id)],
          aspectRatio: "1:1",
        });
        return keyOutBackground(Buffer.from(dataUrlToInline(out).data, "base64"), 768);
      };
      // Gemini sometimes answers without a picture; one more try usually brings it.
      await fs.writeFile(file, await draw().catch(draw));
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
  const { parts } = JSON.parse(await fs.readFile(path.join(dirOf(id), "parts.json"), "utf8")) as { parts: SavedPart[] };
  const part = parts.find((p) => p.name === name);
  if (!part) throw new Error("Unknown part.");
  const jpg = await sharp(await readLayerPng(id, part.file)).flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer();
  return { mime: "image/jpeg", data: jpg.toString("base64") };
}

export async function readLayerPng(id: string, file: string): Promise<Buffer> {
  if (!/^\w+\.png$/.test(file)) throw new Error("Unknown part.");
  return fs.readFile(path.join(dirOf(id), file));
}
