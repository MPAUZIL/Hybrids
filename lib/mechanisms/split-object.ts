/**
 * Method 3 (Split) on the server: the strips, as the participants arranged them, become one
 * object. Gemini gets a picture of the strips and both objects (the photos, or the line drawings
 * when the object is to be a line drawing, so the photos' colours don't pull it back), a list of
 * the strips from top to bottom, how visible the cuts stay, and the place on the scale from
 * sculptural to functional; when the scale moves on an object, that object too.
 * Prompts are in settings (editable at /admin).
 */
import sharp from "sharp";
import { dataUrlToInline, generateImage, type InlineImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { lineDrawing, readLinePng } from "./lines";
import { getObject, objectForModel } from "./objects";
import type { Side } from "./types";

/** The line drawing on white, for the model. */
async function lineForModel(id: string): Promise<InlineImage> {
  await lineDrawing(id);
  const jpg = await sharp(await readLinePng(id)).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();
  return { mime: "image/jpeg", data: jpg.toString("base64") };
}

const CUTS = ["cutsSeams", "cutsLeaningSeams", "cutsBetween", "cutsLeaningBlended", "cutsBlended"] as const;
const FORMS = ["formSculptural", "formLeaningSculptural", "formBetween", "formLeaningFunctional", "formFunctional"] as const;
const LABELS = ["a sculpture", "mostly a sculpture", "between sculpture and use", "mostly a usable object", "a functional object"];
const at = (v: number, fallback = 2) => Math.max(0, Math.min(4, Number.isFinite(v) ? Math.round(v) : fallback));

export interface StripInfo {
  side: Side;
  /** 1-based band of the square it shows. */
  band: number;
  /** Sideways shift, share of the width (−0.5…0.5). */
  dx: number;
}

const describe = (s: StripInfo, i: number, n: number, names: Record<Side, string>) => {
  const shift = Math.abs(s.dx) < 0.03 ? "" : `, pushed ${s.dx > 0 ? "right" : "left"}${Math.abs(s.dx) > 0.25 ? " far" : ""}`;
  return `${i + 1}. ${names[s.side]}, band ${s.band} of ${n}${shift}`;
};

export async function makeSplitObject(opts: {
  ids: Record<Side, string>;
  arrangement: string;
  strips: StripInfo[];
  /** How many strips the square was cut into. */
  pages: number;
  cuts: number;
  /** 0 = photo, 1 = line drawing. */
  output: number;
  /** Place on the scale, sculptural (0) → functional (4). */
  form: number;
  /** The object on screen, when the scale moves on it (Gemini starts from it). */
  previous?: string;
  fromForm?: number;
}): Promise<string> {
  const { split: cfg } = await loadSettings();
  const [A, B, imgA, imgB] = await Promise.all([
    getObject(opts.ids.A),
    getObject(opts.ids.B),
    opts.output === 1 ? lineForModel(opts.ids.A) : objectForModel(opts.ids.A),
    opts.output === 1 ? lineForModel(opts.ids.B) : objectForModel(opts.ids.B),
  ]);
  const names = { A: A.name, B: B.name };
  const removed = opts.pages - opts.strips.length;
  const text = fill(cfg.objectPrompt, {
    nameA: A.name,
    nameB: B.name,
    strips: opts.strips.map((s, i) => describe(s, i, opts.pages, names)).join("; "),
    removed: removed > 0 ? fill(cfg.removedText, { count: String(removed) }) : "",
    cuts: cfg[CUTS[at(opts.cuts, 0)]],
    form: cfg[FORMS[at(opts.form)]],
    output: opts.output === 1 ? cfg.outputLine : cfg.outputPhoto,
  });
  const to = at(opts.form), from = at(opts.fromForm ?? 2);
  const shift = opts.previous
    ? "\n" +
      fill(cfg.shiftText, {
        from: LABELS[from],
        step: Math.abs(to - from) > 1 ? "a big step" : "a step",
        direction: to > from ? "towards use: more functional" : "towards sculpture: more sculptural",
      })
    : "";
  return generateImage({
    text: text + shift,
    images: [dataUrlToInline(opts.arrangement), imgA, imgB, ...(opts.previous ? [dataUrlToInline(opts.previous)] : [])],
    aspectRatio: "1:1",
  });
}
