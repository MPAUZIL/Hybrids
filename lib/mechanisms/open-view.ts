/**
 * What the designs need to know about an object, whatever it is. Its card says what it does, which
 * part does it and where, and what is soft, rigid or heavy; Claude writes it once from the photo.
 *
 * Soft objects (a scarf, a bag, a hat) laid open, for the image model. Photos show them as they are
 * worn, and Gemini keeps that shape whatever the text says: a curtain came out as a scarf on an
 * invisible head. The card says whether the object is soft, and then Gemini draws it spread out
 * flat. The result is kept in mechanisms/open/<object>.json and .jpg; delete both to make it again.
 * Server only.
 */
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { askClaude } from "../claude";
import { dataUrlToInline, generateImage, type InlineImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { getObject, objectForModel } from "./objects";

const DIR = path.join(process.cwd(), "mechanisms", "open");

interface Card {
  does: string;
  works: string;
  materials: string;
  soft: boolean;
  /** Its parts laid open, in words. */
  open: string;
}

const FIELDS = { does: { type: "string" }, works: { type: "string" }, materials: { type: "string" }, soft: { type: "boolean" }, open: { type: "string" } };

/** Requests on their way, so that every object is asked about and drawn once. */
function once<T>(make: (id: string) => Promise<T>) {
  const running = new Map<string, Promise<T>>();
  return (id: string) => {
    let job = running.get(id);
    if (!job) {
      job = make(id).finally(() => running.delete(id));
      running.set(id, job);
    }
    return job;
  };
}

const getCard = once(async (id: string): Promise<Card> => {
  const object = await getObject(id);
  const json = path.join(DIR, `${object.id}.json`);
  const kept: Card | null = await fs.readFile(json, "utf8").then(JSON.parse).catch(() => null);
  if (kept?.does && kept.works) return kept;

  const [{ sideBySide: cfg }, photo] = await Promise.all([loadSettings(), objectForModel(id)]);
  const card = await askClaude<Card>({
    model: cfg.model,
    effort: "low",
    system: fill(cfg.openSystem, { name: object.name }),
    schema: { type: "object", additionalProperties: false, required: Object.keys(FIELDS), properties: FIELDS },
    content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: photo.data } }],
  });
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(json, JSON.stringify(card, null, 2));
  return card;
});

const getOpenView = once(async (id: string): Promise<InlineImage | null> => {
  const [object, card] = await Promise.all([getObject(id), getCard(id)]);
  if (!card.soft) return null;
  const jpg = path.join(DIR, `${object.id}.jpg`);
  const read = async (): Promise<InlineImage> => ({ mime: "image/jpeg", data: (await fs.readFile(jpg)).toString("base64") });
  const kept = await read().catch(() => null);
  if (kept) return kept;

  const [{ sideBySide: cfg }, photo] = await Promise.all([loadSettings(), objectForModel(id)]);
  const drawn = await generateImage({ text: fill(cfg.openPrompt, { name: object.name, open: card.open }), images: [photo], aspectRatio: "1:1" });
  await fs.writeFile(jpg, await sharp(Buffer.from(dataUrlToInline(drawn).data, "base64")).resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer());
  return read();
});

/** The object's card as text for the prompts; empty when it could not be made, so that it never stops the pair. */
export async function objectCard(id: string): Promise<string> {
  try {
    const c = await getCard(id);
    return [c.does, c.works, c.materials].join(" ");
  } catch (e) {
    console.warn(`[side-by-side] No card of ${id}:`, e instanceof Error ? e.message : e);
    return "";
  }
}

/** The object laid open when it is soft, otherwise (or when that fails) its photo. */
export async function openObjectForModel(id: string): Promise<InlineImage> {
  const open = await getOpenView(id).catch((e) => {
    console.warn(`[side-by-side] No open view of ${id}:`, e instanceof Error ? e.message : e);
    return null;
  });
  return open ?? objectForModel(id);
}
