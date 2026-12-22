/**
 * Method 2 (Self-Organization) on the server: split an object into components.
 * Claude lists the components; Gemini draws each one alone on a key colour; it is keyed out to a
 * transparent PNG. The result is cached in mechanisms/components/<object id>/, so each object is
 * decomposed once.
 */
import { promises as fs } from "fs";
import path from "path";
import { askClaude } from "../claude";
import { keyOutBackground } from "../cutout";
import { dataUrlToInline, generateImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { getObject, objectForModel } from "./objects";
import type { Component } from "./types";

const ROOT = path.join(process.cwd(), "mechanisms", "components");
const dirOf = (id: string) => {
  if (!/^[\w.\- ]+$/.test(id)) throw new Error("Unknown object.");
  return path.join(ROOT, id);
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "part";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["components"],
  properties: {
    components: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "look", "count", "size"],
        properties: {
          name: { type: "string" },
          look: { type: "string" },
          count: { type: "integer" },
          size: { type: "number" },
        },
      },
    },
  },
};

interface Saved {
  components: (Omit<Component, "url"> & { file: string })[];
}

const withUrls = (id: string, saved: Saved): Component[] =>
  saved.components.map(({ file, ...c }) => ({
    ...c,
    url: `/api/mechanisms/components/${encodeURIComponent(id)}/${encodeURIComponent(file)}`,
  }));

// One decomposition at a time per object, so two quick clicks don't pay twice.
const running = new Map<string, Promise<Component[]>>();

export function decompose(id: string, fresh = false): Promise<Component[]> {
  const key = `${id}|${fresh}`;
  if (!running.has(key)) running.set(key, run(id, fresh).finally(() => running.delete(key)));
  return running.get(key)!;
}

async function run(id: string, fresh: boolean): Promise<Component[]> {
  const dir = dirOf(id);
  const file = path.join(dir, "components.json");
  if (!fresh) {
    try {
      return withUrls(id, JSON.parse(await fs.readFile(file, "utf8")));
    } catch {
      /* not decomposed yet */
    }
  }
  const { selfOrganization: cfg } = await loadSettings();
  const obj = await getObject(id);
  const img = await objectForModel(id);
  const { components } = await askClaude<{ components: Omit<Component, "url">[] }>({
    model: cfg.model,
    effort: cfg.effort,
    system: fill(cfg.decomposeSystem, { name: obj.name }),
    schema: SCHEMA,
    content: [
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: img.data } },
      { type: "text", text: `Decompose "${obj.name}" into components.` },
    ],
  });

  await fs.mkdir(dir, { recursive: true });
  const used = new Set<string>();
  const drawn = await Promise.all(
    components.slice(0, 6).map(async (c) => {
      const prompt = fill(cfg.componentPrompt, { objectName: obj.name, component: c.name, look: c.look });
      const out = await generateImage({ text: prompt, images: [img], aspectRatio: "1:1" });
      const png = await keyOutBackground(Buffer.from(dataUrlToInline(out).data, "base64"), 512);
      let name = slug(c.name);
      while (used.has(name)) name += "_";
      used.add(name);
      await fs.writeFile(path.join(dir, `${name}.png`), png);
      return {
        name: c.name,
        look: c.look,
        count: Math.max(1, Math.min(10, Math.round(c.count) || 1)),
        size: Math.max(0.08, Math.min(1, Number(c.size) || 0.3)),
        file: `${name}.png`,
      };
    }),
  );
  const saved: Saved = { components: drawn };
  await fs.writeFile(file, JSON.stringify(saved, null, 2));
  return withUrls(id, saved);
}

export async function readComponentPng(id: string, file: string): Promise<Buffer> {
  if (!/^[\w]+\.png$/.test(file)) throw new Error("Unknown component.");
  return fs.readFile(path.join(dirOf(id), file));
}
