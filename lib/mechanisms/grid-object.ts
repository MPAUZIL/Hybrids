/**
 * Method 8 (Grid) on the server: the square, as the participants revealed it, becomes one object.
 * Gemini gets a picture of the square (without the grid lines) and both objects, in colour or in
 * black and white like the square, how visible the cuts stay, and the place on the scale from
 * sculptural to functional; when the scale moves on an object, that object too.
 * Prompts are in settings (editable at /admin).
 */
import sharp from "sharp";
import { dataUrlToInline, generateImage, type InlineImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { SQUARES } from "./grid";
import { getObject, objectForModel } from "./objects";
import type { Side } from "./types";

const CUTS = ["cutsSeams", "cutsLeaningSeams", "cutsBetween", "cutsLeaningBlended", "cutsBlended"] as const;
const FORMS = ["formSculptural", "formLeaningSculptural", "formBetween", "formLeaningFunctional", "formFunctional"] as const;
const LABELS = ["a sculpture", "mostly a sculpture", "between sculpture and use", "mostly a usable object", "a functional object"];
const at = (v: number, fallback = 2) => Math.max(0, Math.min(4, Number.isFinite(v) ? Math.round(v) : fallback));

const greyscale = async (i: InlineImage): Promise<InlineImage> => ({
  mime: "image/jpeg",
  data: (await sharp(Buffer.from(i.data, "base64")).greyscale().jpeg({ quality: 88 }).toBuffer()).toString("base64"),
});

/** The grid in words: strips one by one, squares as a share. */
function describe(type: number, density: number, sides: Side[], names: Record<Side, string>) {
  if (type === SQUARES) {
    const a = Math.round((sides.filter((s) => s === "A").length / sides.length) * 100);
    return {
      grid: `a grid of ${density} × ${density} squares`,
      cells: `about ${a}% of the squares show the ${names.A} and ${100 - a}% show the ${names.B}`,
    };
  }
  const [kind, order] = [
    ["vertical strips", "from left to right"],
    ["horizontal strips", "from top to bottom"],
    ["diagonal strips", "from the top left corner to the bottom right corner"],
  ][type];
  return { grid: `${density} ${kind}`, cells: `${order} the strips show: ${sides.map((s, i) => `${i + 1}. ${names[s]}`).join("; ")}` };
}

export async function makeGridObject(opts: {
  ids: Record<Side, string>;
  arrangement: string;
  type: number;
  density: number;
  /** Whose object each cell shows. */
  sides: Side[];
  blackAndWhite: boolean;
  cuts: number;
  /** Place on the scale, sculptural (0) → functional (4). */
  form: number;
  /** The object on screen, when the scale moves on it (Gemini starts from it). */
  previous?: string;
  fromForm?: number;
}): Promise<string> {
  const { grid: cfg } = await loadSettings();
  const [A, B, ...photos] = await Promise.all([getObject(opts.ids.A), getObject(opts.ids.B), objectForModel(opts.ids.A), objectForModel(opts.ids.B)]);
  const objects = opts.blackAndWhite ? await Promise.all(photos.map(greyscale)) : photos;
  const text = fill(cfg.objectPrompt, {
    nameA: A.name,
    nameB: B.name,
    ...describe(opts.type, opts.density, opts.sides, { A: A.name, B: B.name }),
    cuts: cfg[CUTS[at(opts.cuts, 1)]],
    form: cfg[FORMS[at(opts.form)]],
    output: opts.blackAndWhite ? cfg.outputBlackWhite : cfg.outputColour,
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
    images: [dataUrlToInline(opts.arrangement), ...objects, ...(opts.previous ? [dataUrlToInline(opts.previous)] : [])],
    aspectRatio: "1:1",
  });
}
