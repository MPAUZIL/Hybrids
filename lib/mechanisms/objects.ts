/** Prepared identity objects (transparent cutouts) in mechanisms/objects/. Server only. */
import path from "path";
import sharp from "sharp";
import { keyOutBackground } from "../cutout";
import { generateImage, dataUrlToInline, type InlineImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { storage } from "../storage";
import { galleryLabel, readGalleryFile } from "../phase-a/gallery";
import type { MechObject } from "./types";

const PREFIX = "mechanisms/objects/";
const keyOf = (id: string) => `${PREFIX}${safeId(id)}.png`;

const idOf = (file: string) => path.basename(file, path.extname(file));
const safeId = (id: string) => {
  if (!/^[\w.\- ]+$/.test(id)) throw new Error("Unknown object.");
  return id;
};

export async function listObjects(): Promise<MechObject[]> {
  return (await storage.list(PREFIX))
    .map((k) => k.slice(PREFIX.length))
    .filter((f) => f.toLowerCase().endsWith(".png"))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => ({ id: idOf(f), name: galleryLabel(f), url: `/api/mechanisms/objects/${encodeURIComponent(idOf(f))}` }));
}

export async function readObjectPng(id: string): Promise<Buffer> {
  const png = await storage.readFile(keyOf(id));
  if (!png) throw new Error("Unknown object.");
  return png;
}

export async function getObject(id: string): Promise<MechObject> {
  const o = (await listObjects()).find((x) => x.id === id);
  if (!o) throw new Error("Unknown object.");
  return o;
}

/** The cutout flattened on white, for the models (they handle transparency unevenly). */
export async function objectForModel(id: string): Promise<InlineImage> {
  const jpg = await sharp(await readObjectPng(id))
    .flatten({ background: "#ffffff" })
    .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
  return { mime: "image/jpeg", data: jpg.toString("base64") };
}

/** Makes a cutout of a gallery picture: Gemini isolates the object on a key colour, then it is keyed out. */
export async function prepareFromGallery(galleryFile: string): Promise<MechObject> {
  const { data } = await readGalleryFile(galleryFile);
  const name = galleryLabel(galleryFile);
  const { mechanisms } = await loadSettings();
  const src = await sharp(data).resize({ width: 1400, height: 1400, fit: "inside" }).jpeg().toBuffer();
  const isolated = await generateImage({
    text: fill(mechanisms.isolatePrompt, { name }),
    images: [{ mime: "image/jpeg", data: src.toString("base64") }],
    aspectRatio: "",
  });
  const png = await keyOutBackground(Buffer.from(dataUrlToInline(isolated).data, "base64"));
  const id = idOf(galleryFile);
  await storage.writeFile(keyOf(id), png);
  return getObject(id);
}
