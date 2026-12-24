/**
 * Method 2 (Self-Organization) on the server: the arrangement the parts fell into becomes one
 * object. Gemini gets a picture of the arrangement and both objects, and the place on the scale
 * from sculptural to functional; when the scale moves on an object, that object too. Prompts are in settings (editable at /admin).
 */
import { dataUrlToInline, generateImage } from "../gemini";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { getObject, objectForModel } from "./objects";
import type { Side } from "./types";

const FORMS = ["formSculptural", "formLeaningSculptural", "formBetween", "formLeaningFunctional", "formFunctional"] as const;
const LABELS = ["a sculpture", "mostly a sculpture", "between sculpture and use", "mostly a usable object", "a functional object"];

/** previous: the object on screen, when the scale moves on it (Gemini starts from it). */
export async function makeObject(opts: {
  ids: Record<Side, string>;
  arrangement: string;
  form: number;
  previous?: string;
  /** Where the previous object was on the scale. */
  fromForm?: number;
}): Promise<string> {
  const { selfOrganization: cfg } = await loadSettings();
  const at = (n: number) => Math.max(0, Math.min(4, Math.round(n) || 0));
  const to = at(opts.form), from = at(opts.fromForm ?? 2);
  const form = cfg[FORMS[to]];
  const shift = opts.previous
    ? "\n" +
      fill(cfg.shiftText, {
        from: LABELS[from],
        step: Math.abs(to - from) > 1 ? "a big step" : "a step",
        direction: to > from ? "towards use: more functional" : "towards sculpture: more sculptural",
      })
    : "";
  const [A, B, imgA, imgB] = await Promise.all([
    getObject(opts.ids.A),
    getObject(opts.ids.B),
    objectForModel(opts.ids.A),
    objectForModel(opts.ids.B),
  ]);
  return generateImage({
    text: fill(cfg.objectPrompt, { nameA: A.name, nameB: B.name, form }) + shift,
    images: [dataUrlToInline(opts.arrangement), imgA, imgB, ...(opts.previous ? [dataUrlToInline(opts.previous)] : [])],
    aspectRatio: "1:1",
  });
}
