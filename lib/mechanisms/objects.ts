/**
 * The identity objects the mechanisms work with, as transparent cutouts. In step B3 they are the pair's own
 * objects ("project_7.1" = participant 1 of project 7), from the studio picture of step A12; at /mechanisms,
 * for testing, the fixed ones in mechanisms/objects/. Server only.
 */
import path from "path";
import sharp from "sharp";
import { keyOutBackground } from "../cutout";
import { generateImage, dataUrlToInline, type InlineImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { runOnce, storage } from "../storage";
import { galleryLabel, readGalleryFile } from "../phase-a/gallery";
import { drawStudioPicture } from "../phase-a/rendering";
import { readImage, readProject } from "../phase-a/store";
import { sharedAnswers } from "../phase-a/types";
import type { MechObject, Side } from "./types";

const PREFIX = "mechanisms/objects/";
const keyOf = (id: string) => `${placeOf("objects", id)}.png`;

const idOf = (file: string) => path.basename(file, path.extname(file));
const safeId = (id: string) => {
  if (!/^[\w.\- ]+$/.test(id)) throw new Error("Unknown object.");
  return id;
};

const projectId = (n: number, pid: 1 | 2) => `project_${n}.${pid}`;
const parseProjectId = (id: string) => {
  const m = /^project_(\d+)\.([12])$/.exec(id);
  return m ? { n: Number(m[1]), pid: Number(m[2]) as 1 | 2 } : null;
};

/** Where what is made once for an object is kept: with its project, so it never passes to another project, or in mechanisms/. */
export function placeOf(kind: "objects" | "components" | "layers" | "lines" | "open", id: string) {
  const p = parseProjectId(id);
  return p ? `data/project_${p.n}/mechanisms/p${p.pid}/${kind}` : `mechanisms/${kind}/${safeId(id)}`;
}

const participantObject = async ({ n, pid }: { n: number; pid: 1 | 2 }) => (await readProject(n)).participants[pid - 1].object;
const urlOf = (id: string) => `/api/mechanisms/objects/${encodeURIComponent(id)}`;

/** Only the object, without the empty frame around it. */
const trimmed = (png: Buffer) =>
  sharp(png).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 10 }).resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).png().toBuffer();

/**
 * Makes sure an object of a project has its clean picture: the transparent one of step A12, or, when there is
 * none (Gemini failed there, or the project is older), one made now. Phase A's own picture and labels don't
 * change. When that fails too, readObjectPng gives the picture there is.
 */
async function prepare(n: number, pid: 1 | 2) {
  const key = keyOf(projectId(n, pid));
  if ((await storage.fileTime(key)) !== null) return;
  await runOnce(`clean-picture:${n}:${pid}`, async () => {
    if ((await storage.fileTime(key)) !== null) return;
    const o = await participantObject({ n, pid });
    try {
      if (o.rendering?.source === "gemini" && o.rendering.file.endsWith(".png")) return await storage.writeFile(key, await trimmed(await readImage(n, o.rendering.file)));
      const [settings, photo] = await Promise.all([loadSettings(), readImage(n, o.imageFile)]);
      await storage.writeFile(key, await trimmed(await drawStudioPicture(settings.rendering, settings.image.model, photo, o.name)));
    } catch (e) {
      console.warn(`[mechanisms] no clean picture for project ${n} p${pid}:`, e instanceof Error ? e.message : e);
    }
  });
}

/** The two objects of a project, ready for the mechanisms. A = Participant 1, B = Participant 2. */
export async function projectObjects(n: number): Promise<Record<Side, MechObject>> {
  await Promise.all([prepare(n, 1), prepare(n, 2)]);
  const [A, B] = await Promise.all([getObject(projectId(n, 1)), getObject(projectId(n, 2))]);
  return { A, B };
}

export const projectIds = (n: number): Record<Side, string> => ({ A: projectId(n, 1), B: projectId(n, 2) });

/** What the participant told about the object in step A10, without the memory (A11); empty for the fixed objects. Only Method 4 sends it to Claude. */
export async function toldOf(id: string): Promise<string> {
  const p = parseProjectId(id);
  if (!p) return "";
  const [object, { phaseA }] = await Promise.all([participantObject(p), loadSettings()]);
  return sharedAnswers(object, phaseA.answersQuestions).map(({ q, a }) => (q ? `${q}\n${a}` : a)).join("\n");
}

export async function listObjects(): Promise<MechObject[]> {
  return (await storage.list(PREFIX))
    .map((k) => k.slice(PREFIX.length))
    .filter((f) => f.toLowerCase().endsWith(".png"))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => ({ id: idOf(f), name: galleryLabel(f), url: urlOf(idOf(f)) }));
}

export async function readObjectPng(id: string): Promise<Buffer> {
  const png = await storage.readFile(keyOf(id));
  const p = parseProjectId(id);
  if (!png && p) {
    const o = await participantObject(p);
    return sharp(await readImage(p.n, o.rendering?.file || o.imageFile)).png().toBuffer();
  }
  if (!png) throw new Error("Unknown object.");
  return png;
}

export async function getObject(id: string): Promise<MechObject> {
  const p = parseProjectId(id);
  if (p) return { id, name: (await participantObject(p)).name, url: urlOf(id) };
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
