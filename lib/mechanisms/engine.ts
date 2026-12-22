/** Mechanism 1 (Clash) on the server: Claude plans the alternatives, Gemini draws each version. */
import { askClaude } from "../claude";
import { fill } from "../settings-defaults";
import { loadSettings } from "../settings-store";
import { dataUrlToInline, generateImage } from "../gemini";
import { getObject, objectForModel } from "./objects";
import { PARAMS } from "./clash";
import type { ObjectAnalysis, Params, Side, Variation } from "./types";

const ANALYSIS = {
  type: "object",
  additionalProperties: false,
  required: ["parts", "features"],
  properties: {
    parts: { type: "array", items: { type: "string" } },
    features: { type: "array", items: { type: "string" } },
  },
};
// Structured outputs do not accept minimum/maximum; values are clamped below.
const LEVEL = { type: "integer" };
const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["A", "B", "alternatives"],
  properties: {
    A: ANALYSIS,
    B: ANALYSIS,
    alternatives: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "title", "description", "base", "feature", "place", "action",
          "scale", "contrast", "finish", "func", "order", "idea",
        ],
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          base: { type: "string", enum: ["A", "B"] },
          feature: { type: "string" },
          place: { type: "string" },
          action: { type: "integer" },
          scale: LEVEL,
          contrast: LEVEL,
          finish: LEVEL,
          func: LEVEL,
          order: LEVEL,
          idea: { type: "string" },
        },
      },
    },
  },
};

interface PlanResult {
  A: ObjectAnalysis;
  B: ObjectAnalysis;
  alternatives: (Params & { title: string; description: string; idea: string })[];
}

export async function planAlternatives(ids: Record<Side, string>) {
  const { clash: cfg } = await loadSettings();
  const [oa, ob] = await Promise.all([getObject(ids.A), getObject(ids.B)]);
  const [ia, ib] = await Promise.all([objectForModel(ids.A), objectForModel(ids.B)]);
  const actions = PARAMS.find((p) => p.key === "action")!.stops!.map((s) => s.label.toLowerCase()).join(", ");
  const res = await askClaude<PlanResult>({
    model: cfg.model,
    effort: cfg.effort,
    system: fill(cfg.system, {
      name: cfg.name,
      inspiration: cfg.inspiration,
      principle: cfg.principle,
      rules: cfg.rules
        .split("\n")
        .filter((l) => l.trim())
        .map((l, i) => `${i + 1}. ${l.trim()}`)
        .join("\n"),
      actions,
    }),
    schema: PLAN_SCHEMA,
    content: [
      { type: "text", text: `Object A: ${oa.name}` },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: ia.data } },
      { type: "text", text: `Object B: ${ob.name}` },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: ib.data } },
      { type: "text", text: fill(cfg.userTemplate, { nameA: oa.name, nameB: ob.name }) },
    ],
  });
  const analysis: Record<Side, ObjectAnalysis> = { A: res.A, B: res.B };
  const clamp = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || lo));
  const variations: Variation[] = res.alternatives.slice(0, 4).map(({ title, description, idea, ...raw }) => {
    const params: Params = {
      ...raw,
      action: clamp(raw.action, 0, 2),
      ...Object.fromEntries(["scale", "contrast", "finish", "func", "order"].map((k) => [k, clamp(raw[k], 0, 4)])),
    };
    // Keep the lists consistent with what Claude chose, even if it wrote a label slightly differently.
    const base = params.base as Side;
    const donor: Side = base === "A" ? "B" : "A";
    if (!analysis[base].parts.includes(String(params.place))) analysis[base].parts.push(String(params.place));
    if (!analysis[donor].features.includes(String(params.feature))) analysis[donor].features.push(String(params.feature));
    return { title, description, idea, params };
  });
  return { analysis, variations };
}

/** Builds the Gemini prompt from the parameters and draws one version. */
export async function drawVersion(opts: {
  ids: Record<Side, string>;
  params: Params;
  idea: string;
  /** The current version's image, sent as photo 3 to keep continuity. */
  previous?: string;
  /** The current version's parameters, to tell Gemini what changed. */
  fromParams?: Params;
}) {
  const { clash: cfg } = await loadSettings();
  const p = opts.params;
  const base: Side = p.base === "B" ? "B" : "A";
  const donor: Side = base === "A" ? "B" : "A";
  const [baseObj, donorObj] = await Promise.all([getObject(opts.ids[base]), getObject(opts.ids[donor])]);
  const stop = (key: string) => {
    const def = PARAMS.find((d) => d.key === key)!;
    const i = Math.max(0, Math.min(def.stops!.length - 1, Math.round(Number(p[key]) || 0)));
    return def.stops![i].prompt;
  };
  const text = fill(cfg.imageTemplate, {
    baseName: baseObj.name,
    donorName: donorObj.name,
    feature: String(p.feature || ""),
    place: String(p.place || ""),
    action: stop("action"),
    scale: stop("scale"),
    contrast: stop("contrast"),
    finish: stop("finish"),
    func: stop("func"),
    order: stop("order"),
    idea: opts.idea || "(none)",
    previous: opts.previous ? fill(cfg.previousText, { changes: describeChanges(opts.fromParams, p) }) : "",
  });
  const images = [await objectForModel(opts.ids[base]), await objectForModel(opts.ids[donor])];
  if (opts.previous) images.push(dataUrlToInline(opts.previous));
  return generateImage({ text, images, aspectRatio: "1:1" });
}

/** "Action: Overlay → Replace; Connection place: rectangular base → ball feet" */
function describeChanges(from: Params | undefined, to: Params) {
  if (!from) return "(not specified)";
  const label = (key: string, v: unknown) => {
    const def = PARAMS.find((d) => d.key === key)!;
    return def.kind === "fixed" ? def.stops![Math.round(Number(v)) || 0]?.label : String(v);
  };
  const list = PARAMS.filter((d) => d.kind !== "base" && String(from[d.key]) !== String(to[d.key])).map(
    (d) => `${d.label}: ${label(d.key, from[d.key])} → ${label(d.key, to[d.key])}`,
  );
  return list.length ? list.join("; ") : "none: make a fresh variation of the same settings";
}
