/** Step 13: the participant edits the labels directly on the picture. One change at a time; no AI. */
import { FEATURE_CATEGORIES, type FeatureCategory, type PhysicalFeatures } from "./types";

export const MAX_LABELS = 12;

export type LabelEdit =
  | { op: "update"; cat: FeatureCategory; index: number; label?: string; point?: [number, number] }
  | { op: "delete"; cat: FeatureCategory; index: number }
  | { op: "add"; cat: FeatureCategory; label: string; point: [number, number] };

export class LabelError extends Error {}

const clean = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
const words = (s: string) => s.split(" ").filter(Boolean).length;

function point(v: unknown): [number, number] {
  if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => typeof n === "number" && Number.isFinite(n)))
    throw new LabelError("Tap the picture to place the arrow.");
  return [Math.round(Math.min(1000, Math.max(0, v[0]))), Math.round(Math.min(1000, Math.max(0, v[1])))];
}

/** Checks a change sent by the page and returns it in a safe form. */
export function parseEdit(v: unknown): LabelEdit {
  const e = (v ?? {}) as Record<string, unknown>;
  const cat = e.cat as FeatureCategory;
  if (!FEATURE_CATEGORIES.includes(cat)) throw new LabelError("Unknown kind of feature.");
  const index = Number(e.index);
  if (e.op === "add") {
    const label = clean(e.label);
    if (!label) throw new LabelError("Please write the feature first.");
    if (words(label) > 3 || label.length > 40) throw new LabelError("Please keep it to one to three words.");
    return { op: "add", cat, label, point: point(e.point) };
  }
  if (!Number.isInteger(index) || index < 0) throw new LabelError("Unknown label.");
  if (e.op === "delete") return { op: "delete", cat, index };
  if (e.op === "update") {
    const out: LabelEdit = { op: "update", cat, index };
    if (e.label !== undefined) {
      const label = clean(e.label);
      if (!label) throw new LabelError("A label can't be empty. Delete it instead.");
      if (label.length > 40) throw new LabelError("Please keep the label short.");
      out.label = label;
    }
    if (e.point !== undefined) out.point = point(e.point);
    return out;
  }
  throw new LabelError("Unknown change.");
}

/** Applies one change. Changing a colour's words drops its hex code (it may no longer match). */
export function applyEdit(f: PhysicalFeatures, e: LabelEdit): PhysicalFeatures {
  const next = Object.fromEntries(FEATURE_CATEGORIES.map((c) => [c, f[c].map((x) => ({ ...x }))])) as PhysicalFeatures;
  const list = next[e.cat];
  if (e.op === "add") {
    if (FEATURE_CATEGORIES.reduce((n, c) => n + next[c].length, 0) >= MAX_LABELS)
      throw new LabelError(`There can be at most ${MAX_LABELS} labels. Delete one first.`);
    list.push({ label: e.label, point: e.point });
    return next;
  }
  const item = list[e.index];
  if (!item) throw new LabelError("This label no longer exists. Please try again.");
  if (e.op === "delete") {
    list.splice(e.index, 1);
    return next;
  }
  if (e.label !== undefined && e.label !== item.label) {
    item.label = e.label;
    if (e.cat === "colours") delete item.hex;
  }
  if (e.point) item.point = e.point;
  return next;
}
