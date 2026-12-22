/** Prepared identity objects (transparent cutouts) in mechanisms/objects/. Server only. */
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { keyOutBackground } from "../cutout";
import { generateImage, dataUrlToInline, type InlineImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { galleryLabel, readGalleryFile } from "../phase-a/gallery";
import type { MechObject } from "./types";

export const OBJECTS_DIR = path.join(process.cwd(), "mechanisms", "objects");

const idOf = (file: string) => path.basename(file, path.extname(file));
const safeId = (id: string) => {
  if (!/^[\w.\- ]+$/.test(id)) throw new Error("Unknown object.");
  return id;
};

export async function listObjects(): Promise<MechObject[]> {
  let files: string[] = [];
  try {
    files = await fs.readdir(OBJECTS_DIR);
  } catch {
    return [];
  }
  return files
    .filter((f) => f.toLowerCase().endsWith(".png"))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => ({ id: idOf(f), name: galleryLabel(f), url: `/api/mechanisms/objects/${encodeURIComponent(idOf(f))}` }));
}

export async function readObjectPng(id: string): Promise<Buffer> {
  return fs.readFile(path.join(OBJECTS_DIR, `${safeId(id)}.png`));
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
  await fs.mkdir(OBJECTS_DIR, { recursive: true });
  const id = idOf(galleryFile);
  await fs.writeFile(path.join(OBJECTS_DIR, `${id}.png`), png);
  return getObject(id);
}
