/**
 * Method 6 (Plus and Minus) on the server: the pile of sheets becomes one object. Gemini gets a
 * picture of the pile, each different sheet in it once (a whole object only when its sheet is in
 * the pile, so what the pair left out stays out), the list of sheets from top to bottom (the order decides what is in front) and the place on the scale
 * from sculptural to functional. Every place on the scale is made anew from the pile: when Gemini
 * was also shown the object on screen, it only copied it. Prompts are in settings (editable at /admin).
 */
import { dataUrlToInline, generateImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { partForModel } from "./layers";
import { getObject, objectForModel } from "./objects";
import { FIRST_USEFUL } from "./plus-and-minus";
import type { Side } from "./types";

const FORMS = ["formSculptural", "formLeaningSculptural", "formBetween", "formLeaningFunctional", "formFunctional"] as const;
const at = (v: number | undefined) => (Number.isFinite(v) ? Math.max(0, Math.min(4, Math.round(v!))) : 2);

export interface LayerInfo {
  side: Side;
  /** The part's name (not used for the complete object). */
  name: string;
  /** The complete object, not a part of it. */
  whole: boolean;
  /** Share of the sheet's original size. */
  scale: number;
}

/** The sheets in words, e.g. "1. flower rosette (Chanukah lamp), enlarged; 2. the complete Keffiyeh". */
export const describeLayers = (layers: LayerInfo[], names: Record<Side, string>) =>
  layers
    .map((l, i) => {
      const size = l.scale > 1.2 ? ", enlarged" : l.scale < 0.8 ? ", made small" : "";
      return `${i + 1}. ${l.whole ? `the complete ${names[l.side]}` : `${l.name} (${names[l.side]})`}${size}`;
    })
    .join("; ");

export async function makePlusMinusObject(opts: {
  ids: Record<Side, string>;
  arrangement: string;
  /** From the top of the pile to the bottom. */
  layers: LayerInfo[];
  form: number;
  /** What the pair decided it is for; empty when Gemini decides (or it has no use). */
  use?: string;
}): Promise<string> {
  const { plusMinus: cfg } = await loadSettings();
  const keyOf = (l: LayerInfo) => `${l.side}|${l.whole ? "" : l.name}`;
  const different = opts.layers.filter((l, i, all) => all.findIndex((x) => keyOf(x) === keyOf(l)) === i);
  const [A, B, pictures] = await Promise.all([
    getObject(opts.ids.A),
    getObject(opts.ids.B),
    Promise.all(different.map((l) => (l.whole ? objectForModel(opts.ids[l.side]) : partForModel(opts.ids[l.side], l.name)))),
  ]);
  const names = { A: A.name, B: B.name };
  // A plain count as well: from the list alone, Gemini tends to lose repeated parts.
  const counts = different.map((l) => `${opts.layers.filter((x) => keyOf(x) === keyOf(l)).length} × ${l.whole ? `the complete ${names[l.side]}` : l.name}`).join(", ");
  const form = at(opts.form);
  const text = fill(cfg.objectPrompt, {
    nameA: A.name,
    nameB: B.name,
    layers: describeLayers(opts.layers, names),
    counts,
    form: cfg[FORMS[form]] + (opts.use && form >= FIRST_USEFUL ? ` ${fill(cfg.useText, { use: opts.use })}` : ""),
  });
  return generateImage({
    text,
    images: [dataUrlToInline(opts.arrangement), ...pictures],
    aspectRatio: "1:1",
  });
}
